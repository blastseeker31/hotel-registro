from sqlalchemy import Column, Integer, String
from app.database import Base


class Nacionalidad(Base):
    __tablename__ = "nacionalidades"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(100), unique=True, nullable=False)


class Departamento(Base):
    __tablename__ = "departamentos"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(100), unique=True, nullable=False)


class Habitacion(Base):
    __tablename__ = "habitaciones"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(100), unique=True, nullable=False)
    orden = Column(Integer, nullable=False, default=0)
