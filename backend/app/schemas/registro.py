import re
from datetime import date, datetime
from decimal import Decimal
from typing import Optional, Literal, List

from pydantic import BaseModel, Field, field_validator, model_validator


TIPOS_IDENTIDAD = ["ID HN", "RTN HN", "Pasaporte", "ID Extranjera"]


class RegistroBase(BaseModel):
    numero_factura: str = Field(
        ...,
        pattern=r"^000-001-01-0001\d{4}$",
        description="Número de factura formato: 000-001-01-0001NNNN",
    )
    fecha_checkin: date
    fecha_checkout: date
    nombre_cliente: str = Field(..., min_length=3, max_length=200)
    tipo_identidad: Optional[Literal["ID HN", "RTN HN", "Pasaporte", "ID Extranjera"]] = None
    numero_identidad: Optional[str] = Field(default=None, max_length=50)
    nacionalidad: str = Field(..., min_length=1, max_length=100)
    procedencia: str = Field(..., min_length=1, max_length=100)
    nombre_habitacion: str = ""
    numero_personas: int = Field(..., ge=1)
    total: Decimal = Field(..., max_digits=10, decimal_places=2, gt=0)
    metodo_pago: Literal["Efectivo", "Tarjeta", "Transferencia"]
    noches: int = Field(default=0, ge=0, description="Calculado automáticamente de las fechas")

    @field_validator("nombre_cliente")
    @classmethod
    def sanitize_nombre_cliente(cls, v: str) -> str:
        if not isinstance(v, str):
            return v
        v = re.sub(r"\s{2,}", " ", v)
        v = v.strip()
        return v

    @field_validator("numero_identidad")
    @classmethod
    def clean_numero_identidad(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        if not isinstance(v, str):
            return v
        cleaned = re.sub(r"[-\s]", "", v)
        if not cleaned:
            return None
        return cleaned.upper()

    @model_validator(mode="after")
    def validate_identidad(self) -> "RegistroBase":
        tipo = self.tipo_identidad
        num = self.numero_identidad

        if tipo is None:
            return self

        if num is None:
            return self

        if tipo == "ID HN":
            if not re.match(r"^\d{13}$", num):
                raise ValueError(
                    f"ID HN debe tener exactamente 13 dígitos. "
                    f"Longitud actual: {len(num)}"
                )
        elif tipo == "RTN HN":
            if not re.match(r"^\d{14}$", num):
                raise ValueError(
                    f"RTN HN debe tener exactamente 14 dígitos. "
                    f"Longitud actual: {len(num)}"
                )
        elif tipo in ("Pasaporte", "ID Extranjera"):
            if len(num) < 3:
                raise ValueError(
                    f"{tipo} debe tener al menos 3 caracteres"
                )

        return self

    @model_validator(mode="after")
    def validate_dates_and_nights(self) -> "RegistroBase":
        if self.fecha_checkout <= self.fecha_checkin:
            raise ValueError("fecha_checkout debe ser posterior a fecha_checkin")
        self.noches = (self.fecha_checkout - self.fecha_checkin).days
        if self.noches < 1:
            raise ValueError("La estadía debe ser de al menos 1 noche")
        return self

    @field_validator("total")
    @classmethod
    def validate_total_positive(cls, v: Decimal) -> Decimal:
        if v <= 0:
            raise ValueError("El total debe ser mayor a 0")
        return v


class PaginatedResponse(BaseModel):
    items: list
    total: int
    page: int
    limit: int
    offset: int


class RegistroCreate(RegistroBase):
    habitaciones_ids: List[int] = Field(..., min_length=1, max_length=4)

    @model_validator(mode="after")
    def validate_personas_vs_habitaciones(self) -> "RegistroCreate":
        max_personas = len(self.habitaciones_ids) * 6
        if self.numero_personas > max_personas:
            raise ValueError(
                f"numero_personas ({self.numero_personas}) excede el máximo "
                f"para {len(self.habitaciones_ids)} habitación(es): {max_personas}"
            )
        return self


class RegistroUpdate(BaseModel):
    numero_factura: Optional[str] = Field(
        default=None, pattern=r"^000-001-01-0001\d{4}$"
    )
    fecha_checkin: Optional[date] = None
    fecha_checkout: Optional[date] = None
    nombre_cliente: Optional[str] = Field(default=None, min_length=3, max_length=200)
    tipo_identidad: Optional[Literal["ID HN", "RTN HN", "Pasaporte", "ID Extranjera"]] = None
    numero_identidad: Optional[str] = Field(default=None, max_length=50)
    nacionalidad: Optional[str] = Field(default=None, min_length=1, max_length=100)
    procedencia: Optional[str] = Field(default=None, min_length=1, max_length=100)
    nombre_habitacion: Optional[str] = Field(default=None, min_length=1, max_length=100)
    numero_personas: Optional[int] = Field(default=None, ge=1)
    total: Optional[Decimal] = Field(default=None, max_digits=10, decimal_places=2, gt=0)
    metodo_pago: Optional[Literal["Efectivo", "Tarjeta", "Transferencia"]] = None
    estado_registro: Optional[Literal["Completado", "Anulado"]] = Field(
        default=None, alias="estado", alias_priority=1
    )
    habitaciones_ids: Optional[List[int]] = Field(default=None, min_length=1, max_length=4)

    @field_validator("nombre_cliente")
    @classmethod
    def sanitize_nombre_cliente(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        v = re.sub(r"\s{2,}", " ", v)
        v = v.strip()
        return v

    @field_validator("numero_identidad")
    @classmethod
    def clean_numero_identidad(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = re.sub(r"[-\s]", "", v)
        if not cleaned:
            return None
        return cleaned.upper()

    @field_validator("total")
    @classmethod
    def validate_total_positive(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and v <= 0:
            raise ValueError("El total debe ser mayor a 0")
        return v

    @model_validator(mode="after")
    def validate_identidad_update(self) -> "RegistroUpdate":
        tipo = self.tipo_identidad
        num = self.numero_identidad

        if tipo is None or num is None:
            return self

        if tipo == "ID HN":
            if not re.match(r"^\d{13}$", num):
                raise ValueError(
                    f"ID HN debe tener exactamente 13 dígitos. "
                    f"Longitud actual: {len(num)}"
                )
        elif tipo == "RTN HN":
            if not re.match(r"^\d{14}$", num):
                raise ValueError(
                    f"RTN HN debe tener exactamente 14 dígitos. "
                    f"Longitud actual: {len(num)}"
                )
        elif tipo in ("Pasaporte", "ID Extranjera"):
            if len(num) < 3:
                raise ValueError(
                    f"{tipo} debe tener al menos 3 caracteres"
                )

        return self


class RegistroResponse(RegistroBase):
    id: int
    estado_registro: str = Field(default="Completado")
    created_at: datetime
    habitaciones: List[str] = Field(default_factory=list)

    class Config:
        from_attributes = True
