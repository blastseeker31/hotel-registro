"""Endpoints de estadísticas para el hotel."""
from datetime import datetime
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func, extract
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.registro import Registro, RegistroHabitacion
from app.models.catalogos import Habitacion

router = APIRouter(prefix="/api/estadisticas", tags=["estadisticas"])


@router.get("/procedencia")
async def estadisticas_procedencia(db: AsyncSession = Depends(get_db)):
    """Conteo de registros agrupados por procedencia (top 15)."""
    stmt = (
        select(
            Registro.procedencia,
            func.count(Registro.id).label("total"),
        )
        .group_by(Registro.procedencia)
        .order_by(func.count(Registro.id).desc())
        .limit(15)
    )
    result = await db.execute(stmt)
    data = [{"procedencia": row[0], "total": row[1]} for row in result.all()]
    return {"data": data}


@router.get("/habitaciones")
async def estadisticas_habitaciones(db: AsyncSession = Depends(get_db)):
    """Top 10 habitaciones más usadas (desde registro_habitaciones)."""
    stmt = (
        select(
            Habitacion.nombre,
            func.count(RegistroHabitacion.id).label("total"),
        )
        .join(
            RegistroHabitacion,
            RegistroHabitacion.habitacion_id == Habitacion.id,
        )
        .group_by(Habitacion.id, Habitacion.nombre)
        .order_by(func.count(RegistroHabitacion.id).desc())
        .limit(10)
    )
    result = await db.execute(stmt)
    data = [{"nombre": row[0], "total": row[1]} for row in result.all()]
    return {"data": data}


@router.get("/metodo-pago")
async def estadisticas_metodo_pago(db: AsyncSession = Depends(get_db)):
    """Distribución por método de pago."""
    stmt = (
        select(
            Registro.metodo_pago,
            func.count(Registro.id).label("total"),
            func.coalesce(func.sum(Registro.total), 0).label("monto_total"),
        )
        .group_by(Registro.metodo_pago)
        .order_by(func.count(Registro.id).desc())
    )
    result = await db.execute(stmt)
    data = [{"metodo": row[0], "total": row[1], "monto_total": float(row[2])} for row in result.all()]
    return {"data": data}


@router.get("/tendencia-mensual")
async def estadisticas_tendencia_mensual(
    meses: int = Query(default=12, description="Cantidad de meses hacia atrás"),
    db: AsyncSession = Depends(get_db),
):
    """Registros agrupados por mes (año-mes) para gráfico de tendencia."""
    stmt = (
        select(
            func.to_char(Registro.created_at, "YYYY-MM").label("mes"),
            func.count(Registro.id).label("total"),
            func.coalesce(func.sum(Registro.total), 0).label("revenue"),
        )
        .group_by("mes")
        .order_by("mes")
        .limit(meses)
    )
    result = await db.execute(stmt)
    data = [{"mes": row[0], "total": row[1], "revenue": float(row[2])} for row in result.all()]
    return {"data": data}


@router.get("/resumen")
async def estadisticas_resumen(db: AsyncSession = Depends(get_db)):
    """KPIs agregados: noches promedio, personas promedio, revenue total, ocupación."""
    stmt_noches = select(
        func.count(Registro.id).label("total_registros"),
        func.coalesce(func.avg(Registro.noches), 0).label("promedio_noches"),
        func.coalesce(func.avg(Registro.numero_personas), 0).label("promedio_personas"),
        func.coalesce(func.sum(Registro.total), 0).label("revenue_total"),
    )
    result = await db.execute(stmt_noches)
    row = result.one()
    
    hab_count_stmt = select(func.count(Habitacion.id))
    hab_result = await db.execute(hab_count_stmt)
    total_habitaciones = hab_result.scalar() or 29
    
    hab_usadas_stmt = select(func.count(func.distinct(RegistroHabitacion.habitacion_id)))
    hab_usadas_result = await db.execute(hab_usadas_stmt)
    hab_usadas = hab_usadas_result.scalar() or 0

    ocupacion_pct = (hab_usadas / total_habitaciones * 100) if total_habitaciones > 0 else 0

    return {
        "data": {
            "total_registros": row[0],
            "promedio_noches": float(row[1]),
            "promedio_personas": float(row[2]),
            "revenue_total": float(row[3]),
            "total_habitaciones": total_habitaciones,
            "habitaciones_usadas": hab_usadas,
            "tasa_ocupacion": round(ocupacion_pct, 1),
        }
    }
