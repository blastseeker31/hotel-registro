from sqlalchemy import Column, Integer, String, Date, Numeric, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Registro(Base):
    __tablename__ = "registros"

    id = Column(Integer, primary_key=True, autoincrement=True)
    numero_factura = Column(String(20), nullable=False, unique=True)
    fecha_checkin = Column(Date, nullable=False)
    fecha_checkout = Column(Date, nullable=False)
    nombre_cliente = Column(String(200), nullable=False)
    tipo_identidad = Column(String(20), nullable=True)
    rtn_id = Column(String(30), nullable=True)
    nacionalidad = Column(String(100), nullable=False)
    procedencia = Column(String(100), nullable=False)
    nombre_habitacion = Column(String(100), nullable=False)
    numero_personas = Column(Integer, nullable=False)
    total = Column(Numeric(10, 2), nullable=False)
    metodo_pago = Column(String(30), nullable=False)
    estado_registro = Column(String(20), default="Completado", nullable=False)
    noches = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    habitaciones = relationship("RegistroHabitacion", back_populates="registro", cascade="all, delete-orphan")


class RegistroHabitacion(Base):
    __tablename__ = "registro_habitaciones"
    __table_args__ = (
        UniqueConstraint("registro_id", "habitacion_id", name="uq_registro_habitacion"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    registro_id = Column(Integer, ForeignKey("registros.id", ondelete="CASCADE"), nullable=False)
    habitacion_id = Column(Integer, ForeignKey("habitaciones.id", ondelete="RESTRICT"), nullable=False)

    registro = relationship("Registro", back_populates="habitaciones")
    habitacion = relationship("Habitacion", lazy="joined")


from app.models.catalogos import Habitacion
