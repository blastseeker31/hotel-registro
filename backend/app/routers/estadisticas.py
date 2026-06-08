"""Endpoints de estadísticas para el hotel."""
from fastapi import APIRouter, Depends
from sqlalchemy import select, func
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
