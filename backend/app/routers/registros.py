from typing import List, Optional
from datetime import date
import re

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select, func, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.database import get_db
from app.models.registro import Registro, RegistroHabitacion
from app.models.catalogos import Habitacion
from app.schemas.registro import RegistroCreate, RegistroUpdate, RegistroResponse, PaginatedResponse

limiter = Limiter(key_func=get_remote_address)

# Campos sensibles a excluir del broadcast WebSocket
_WS_SENSITIVE_FIELDS = {"numero_identidad", "total"}


def _ws_sanitize(data: dict) -> dict:
    """Elimina campos sensibles del payload para broadcast WebSocket."""
    return {k: v for k, v in data.items() if k not in _WS_SENSITIVE_FIELDS}
from app.services.websocket_manager import manager

router = APIRouter(prefix="/api/registros", tags=["registros"])


def _escape_like(value: str) -> str:
    """Escapa caracteres especiales de SQL LIKE: %, _, y backslash.
    Previene LIKE DoS y garantiza que las búsquedas literales funcionen."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _registro_to_response(registro: Registro) -> RegistroResponse:
    """Convierte modelo DB a response, mapeando rtn_id → numero_identidad."""
    habitaciones_nombres = [
        rh.habitacion.nombre for rh in registro.habitaciones
    ] if registro.habitaciones else [registro.nombre_habitacion] if registro.nombre_habitacion else []

    data = {
        "id": registro.id,
        "numero_factura": registro.numero_factura,
        "fecha_checkin": registro.fecha_checkin,
        "fecha_checkout": registro.fecha_checkout,
        "nombre_cliente": registro.nombre_cliente,
        "tipo_identidad": registro.tipo_identidad,
        "numero_identidad": registro.rtn_id,
        "nacionalidad": registro.nacionalidad,
        "procedencia": registro.procedencia,
        "nombre_habitacion": registro.nombre_habitacion,
        "numero_personas": registro.numero_personas,
        "total": registro.total,
        "metodo_pago": registro.metodo_pago,
        "noches": registro.noches,
        "estado_registro": registro.estado_registro,
        "created_at": registro.created_at,
        "habitaciones": habitaciones_nombres,
    }
    return RegistroResponse.model_validate(data)


async def _sync_habitaciones(
    db: AsyncSession,
    registro: Registro,
    habitaciones_ids: List[int],
) -> str:
    """Reemplaza las habitaciones del registro y devuelve el nombre de la primera."""
    # Validar que los IDs existen
    result = await db.execute(
        select(Habitacion).where(Habitacion.id.in_(habitaciones_ids))
    )
    habitaciones = {h.id: h for h in result.scalars().all()}
    
    missing = set(habitaciones_ids) - set(habitaciones.keys())
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Habitaciones no encontradas: {sorted(missing)}",
        )

    # Eliminar relaciones existentes
    await db.execute(
        delete(RegistroHabitacion).where(RegistroHabitacion.registro_id == registro.id)
    )

    # Crear nuevas relaciones
    for hid in habitaciones_ids:
        db.add(RegistroHabitacion(registro_id=registro.id, habitacion_id=hid))

    await db.flush()

    # Devolver nombre de la primera habitación
    return habitaciones[habitaciones_ids[0]].nombre


@router.post("/", response_model=RegistroResponse, status_code=201)
@limiter.limit("60/minute")
async def crear_registro(
    payload: RegistroCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    # Resolver nombre de la primera habitación
    result = await db.execute(
        select(Habitacion.nombre).where(Habitacion.id == payload.habitaciones_ids[0])
    )
    primer_nombre = result.scalar_one_or_none()
    if primer_nombre is None:
        raise HTTPException(status_code=422, detail="Primera habitación no encontrada")

    registro = Registro(
        numero_factura=payload.numero_factura,
        fecha_checkin=payload.fecha_checkin,
        fecha_checkout=payload.fecha_checkout,
        nombre_cliente=payload.nombre_cliente,
        tipo_identidad=payload.tipo_identidad,
        rtn_id=payload.numero_identidad,
        nacionalidad=payload.nacionalidad,
        procedencia=payload.procedencia,
        nombre_habitacion=primer_nombre,
        numero_personas=payload.numero_personas,
        total=payload.total,
        metodo_pago=payload.metodo_pago,
        noches=payload.noches,
    )
    db.add(registro)
    await db.flush()

    # Crear relaciones de habitaciones
    await _sync_habitaciones(db, registro, payload.habitaciones_ids)

    await db.commit()
    await db.refresh(registro)

    # Recargar con relaciones
    result = await db.execute(
        select(Registro)
        .options(selectinload(Registro.habitaciones))
        .where(Registro.id == registro.id)
    )
    registro = result.scalar_one()

    response = _registro_to_response(registro)
    await manager.broadcast({
        "tipo": "nuevo_registro",
        "registro": _ws_sanitize(response.model_dump(mode="json")),
    })

    return response


@router.get("/", response_model=PaginatedResponse)
async def listar_registros(
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    nombre: Optional[str] = Query(default=None, description="Filtrar por nombre del cliente (ILIKE)"),
    identidad: Optional[str] = Query(default=None, description="Filtrar por número de identidad / RTN (ILIKE)"),
    checkin: Optional[date] = Query(default=None, description="Filtrar por fecha de check-in exacta"),
    habitacion: Optional[str] = Query(default=None, description="Filtrar por nombre de habitación (ILIKE)"),
    orden: Optional[str] = Query(default="desc", description="Orden: 'desc' (más reciente primero) o 'asc' (más antiguo primero)"),
    db: AsyncSession = Depends(get_db),
):
    # Consulta base con carga eager de habitaciones
    stmt = (
        select(Registro)
        .options(selectinload(Registro.habitaciones))
    )

    # Contador base (mismos filtros que la consulta de datos)
    count_stmt = select(func.count(Registro.id))

    # Filtros opcionales combinados con AND
    # Fix S6: escapar % y _ para prevenir LIKE DoS
    if nombre:
        escaped = _escape_like(nombre)
        stmt = stmt.where(Registro.nombre_cliente.ilike(f"%{escaped}%"))
        count_stmt = count_stmt.where(Registro.nombre_cliente.ilike(f"%{escaped}%"))
    if identidad:
        escaped = _escape_like(identidad)
        stmt = stmt.where(Registro.rtn_id.ilike(f"%{escaped}%"))
        count_stmt = count_stmt.where(Registro.rtn_id.ilike(f"%{escaped}%"))
    if checkin:
        stmt = stmt.where(Registro.fecha_checkin == checkin)
        count_stmt = count_stmt.where(Registro.fecha_checkin == checkin)
    if habitacion:
        escaped = _escape_like(habitacion)
        stmt = (
            stmt.join(
                RegistroHabitacion,
                RegistroHabitacion.registro_id == Registro.id,
            )
            .join(
                Habitacion,
                Habitacion.id == RegistroHabitacion.habitacion_id,
            )
            .where(Habitacion.nombre.ilike(f"%{escaped}%"))
        )
        count_stmt = (
            count_stmt.join(
                RegistroHabitacion,
                RegistroHabitacion.registro_id == Registro.id,
            )
            .join(
                Habitacion,
                Habitacion.id == RegistroHabitacion.habitacion_id,
            )
            .where(Habitacion.nombre.ilike(f"%{escaped}%"))
        )

    # Orden por número de factura
    order_col = Registro.numero_factura.desc() if orden == "desc" else Registro.numero_factura.asc()

    # Count total (aplicando los mismos filtros)
    count_result = await db.execute(count_stmt)
    total = count_result.scalar() or 0

    # Paginación
    stmt = (
        stmt
        .order_by(order_col)
        .offset(offset)
        .limit(limit)
    )

    result = await db.execute(stmt)
    registros = result.scalars().unique().all()
    items = [_registro_to_response(r) for r in registros]

    page = (offset // limit) + 1 if limit > 0 else 1

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        offset=offset,
    )


@router.get("/count", response_model=int)
async def contar_registros(
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(func.count(Registro.id)))
    return result.scalar()


@router.get("/{registro_id}", response_model=RegistroResponse)
async def obtener_registro(
    registro_id: int,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Registro)
        .options(selectinload(Registro.habitaciones))
        .where(Registro.id == registro_id)
    )
    registro = result.scalar_one_or_none()
    if registro is None:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    return _registro_to_response(registro)


@router.put("/{registro_id}", response_model=RegistroResponse)
@limiter.limit("60/minute")
async def actualizar_registro(
    registro_id: int,
    payload: RegistroUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Registro)
        .options(selectinload(Registro.habitaciones))
        .where(Registro.id == registro_id)
    )
    registro = result.scalar_one_or_none()
    if registro is None:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    update_data = payload.model_dump(exclude_unset=True, by_alias=True)

    # Mapear alias 'estado' → 'estado_registro'
    if "estado" in update_data:
        update_data["estado_registro"] = update_data.pop("estado")

    # Mapear numero_identidad → rtn_id para la DB
    if "numero_identidad" in update_data:
        update_data["rtn_id"] = update_data.pop("numero_identidad")

    # Extraer habitaciones_ids antes de iterar
    habitaciones_ids = update_data.pop("habitaciones_ids", None)

    # FIX E11: Si se envía nombre_habitacion sin habitaciones_ids,
    # buscar la primera habitación relacionada y sincronizar su nombre
    nombre_habitacion_provided = update_data.pop("nombre_habitacion", None)

    # Merge with existing dates for validation
    fecha_checkin = update_data.get("fecha_checkin", registro.fecha_checkin)
    fecha_checkout = update_data.get("fecha_checkout", registro.fecha_checkout)

    if fecha_checkout <= fecha_checkin:
        raise HTTPException(
            status_code=422,
            detail="fecha_checkout debe ser posterior a fecha_checkin",
        )

    if "fecha_checkin" in update_data or "fecha_checkout" in update_data:
        update_data["noches"] = (fecha_checkout - fecha_checkin).days

    for field, value in update_data.items():
        setattr(registro, field, value)

    # Sincronizar habitaciones si se enviaron
    if habitaciones_ids:
        primer_nombre = await _sync_habitaciones(db, registro, habitaciones_ids)
        registro.nombre_habitacion = primer_nombre
    elif nombre_habitacion_provided is not None:
        # FIX E11: nombre_habitacion sin habitaciones_ids → sincronizar primera habitación
        registro.nombre_habitacion = nombre_habitacion_provided
        # Si hay habitaciones relacionadas, actualizar nombre de la primera
        if registro.habitaciones:
            primera_relacion = registro.habitaciones[0]
            primera_hab = primera_relacion.habitacion
            if primera_hab and primera_hab.nombre != nombre_habitacion_provided:
                primera_hab.nombre = nombre_habitacion_provided
    elif nombre_habitacion_provided is None:
        # No se envió nombre_habitacion ni habitaciones_ids — mantener consistencia
        # Si hay habitaciones relacionadas, asegurar que nombre_habitacion coincida
        if registro.habitaciones:
            registro.nombre_habitacion = registro.habitaciones[0].habitacion.nombre

    await db.commit()
    await db.refresh(registro)

    response = _registro_to_response(registro)
    await manager.broadcast({
        "tipo": "registro_actualizado",
        "registro": _ws_sanitize(response.model_dump(mode="json")),
    })

    return response


@router.delete("/{registro_id}", status_code=204)
@limiter.limit("60/minute")
async def eliminar_registro(
    registro_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Registro).where(Registro.id == registro_id))
    registro = result.scalar_one_or_none()
    if registro is None:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    await db.execute(delete(Registro).where(Registro.id == registro_id))
    await db.commit()

    await manager.broadcast({
        "tipo": "registro_eliminado",
        "registro_id": registro_id,
    })
