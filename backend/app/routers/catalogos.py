from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.catalogos import Nacionalidad, Departamento, Habitacion

router = APIRouter(prefix="/api/catalogos", tags=["catalogos"])

# Los departamentos de Honduras siempre en este orden
DEPARTAMENTOS_HN = [
    "Atlántida", "Colón", "Comayagua", "Copán", "Cortés", "Choluteca",
    "El Paraíso", "Francisco Morazán", "Gracias a Dios", "Intibucá",
    "Islas de la Bahía", "La Paz", "Lempira", "Ocotepeque", "Olancho",
    "Santa Bárbara", "Valle", "Yoro",
]


@router.get("/nacionalidades")
async def listar_nacionalidades(db: AsyncSession = Depends(get_db)):
    """Retorna la lista de nacionalidades: Honduras #1, resto alfabético."""
    result = await db.execute(
        select(Nacionalidad.nombre).order_by(Nacionalidad.nombre)
    )
    nombres = [row[0] for row in result.all()]
    # Forzar Honduras en posición #1
    if "Honduras" in nombres:
        nombres.remove("Honduras")
    return {"nacionalidades": ["Honduras"] + nombres}


@router.get("/habitaciones")
async def listar_habitaciones(db: AsyncSession = Depends(get_db)):
    """Retorna la lista de habitaciones disponibles con id y nombre."""
    result = await db.execute(
        select(Habitacion.id, Habitacion.nombre).order_by(Habitacion.orden)
    )
    items = [{"id": row[0], "nombre": row[1]} for row in result.all()]
    return {"habitaciones": items}


@router.get("/procedencias")
async def listar_procedencias(db: AsyncSession = Depends(get_db)):
    """Retorna departamentos de Honduras + países del mundo (excluyendo Honduras)."""
    result = await db.execute(
        select(Nacionalidad.nombre).order_by(Nacionalidad.nombre)
    )
    paises = [row[0] for row in result.all() if row[0] != "Honduras"]
    return {
        "departamentos": DEPARTAMENTOS_HN,
        "paises": paises,
    }
