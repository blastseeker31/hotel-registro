"""
Seed script for hotel-registro database.
Run standalone: python seed.py
Uses sync SQLAlchemy + psycopg2. No FastAPI dependencies needed.
Reads DATABASE_URL from environment.
"""

import os
import sys

from sqlalchemy import create_engine, Column, Integer, String, text
from sqlalchemy.orm import declarative_base, Session

# ---------------------------------------------------------------------------
# Database URL — reads from env, with sensible default
# ---------------------------------------------------------------------------
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://hotel:hotel_registro_2026@db:5432/hotel_registro",
)

engine = create_engine(DATABASE_URL, echo=False)
Base = declarative_base()


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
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


# ---------------------------------------------------------------------------
# Data
# ---------------------------------------------------------------------------
NACIONALIDADES = [
    "Honduras",  # position #1
    "Afganistán",
    "Albania",
    "Alemania",
    "Andorra",
    "Angola",
    "Antigua y Barbuda",
    "Arabia Saudita",
    "Argelia",
    "Argentina",
    "Armenia",
    "Australia",
    "Austria",
    "Azerbaiyán",
    "Bahamas",
    "Bangladés",
    "Barbados",
    "Baréin",
    "Bélgica",
    "Belice",
    "Benín",
    "Bielorrusia",
    "Birmania (Myanmar)",
    "Bolivia",
    "Bosnia y Herzegovina",
    "Botsuana",
    "Brasil",
    "Brunéi",
    "Bulgaria",
    "Burkina Faso",
    "Burundi",
    "Bután",
    "Cabo Verde",
    "Camboya",
    "Camerún",
    "Canadá",
    "Catar",
    "Chad",
    "Chile",
    "China",
    "Chipre",
    "Colombia",
    "Comoras",
    "Corea del Norte",
    "Corea del Sur",
    "Costa de Marfil",
    "Costa Rica",
    "Croacia",
    "Cuba",
    "Dinamarca",
    "Dominica",
    "Ecuador",
    "Egipto",
    "El Salvador",
    "Emiratos Árabes Unidos",
    "Eritrea",
    "Eslovaquia",
    "Eslovenia",
    "España",
    "Estados Unidos",
    "Estonia",
    "Esuatini",
    "Etiopía",
    "Filipinas",
    "Finlandia",
    "Fiyi",
    "Francia",
    "Gabón",
    "Gambia",
    "Georgia",
    "Ghana",
    "Granada",
    "Grecia",
    "Guatemala",
    "Guinea",
    "Guinea-Bisáu",
    "Guinea Ecuatorial",
    "Guyana",
    "Haití",
    "Hungría",
    "India",
    "Indonesia",
    "Irak",
    "Irán",
    "Irlanda",
    "Islandia",
    "Islas Caimán",
    "Islas Marshall",
    "Islas Salomón",
    "Israel",
    "Italia",
    "Jamaica",
    "Japón",
    "Jordania",
    "Kazajistán",
    "Kenia",
    "Kirguistán",
    "Kiribati",
    "Kuwait",
    "Laos",
    "Lesoto",
    "Letonia",
    "Líbano",
    "Liberia",
    "Libia",
    "Liechtenstein",
    "Lituania",
    "Luxemburgo",
    "Macedonia del Norte",
    "Madagascar",
    "Malasia",
    "Malaui",
    "Maldivas",
    "Malí",
    "Malta",
    "Marruecos",
    "Mauricio",
    "Mauritania",
    "México",
    "Micronesia",
    "Moldavia",
    "Mónaco",
    "Mongolia",
    "Montenegro",
    "Mozambique",
    "Namibia",
    "Nauru",
    "Nepal",
    "Nicaragua",
    "Níger",
    "Nigeria",
    "Noruega",
    "Nueva Zelanda",
    "Omán",
    "Países Bajos",
    "Pakistán",
    "Palaos",
    "Palestina",
    "Panamá",
    "Papúa Nueva Guinea",
    "Paraguay",
    "Perú",
    "Polonia",
    "Portugal",
    "Reino Unido",
    "República Centroafricana",
    "República Checa",
    "República del Congo",
    "República Democrática del Congo",
    "República Dominicana",
    "Ruanda",
    "Rumania",
    "Rusia",
    "Samoa",
    "San Cristóbal y Nieves",
    "San Marino",
    "San Vicente y las Granadinas",
    "Santa Lucía",
    "Santo Tomé y Príncipe",
    "Senegal",
    "Serbia",
    "Seychelles",
    "Sierra Leona",
    "Singapur",
    "Siria",
    "Somalia",
    "Sri Lanka",
    "Sudáfrica",
    "Sudán",
    "Sudán del Sur",
    "Suecia",
    "Suiza",
    "Surinam",
    "Tailandia",
    "Tanzania",
    "Tayikistán",
    "Timor Oriental",
    "Togo",
    "Tonga",
    "Trinidad y Tobago",
    "Túnez",
    "Turkmenistán",
    "Turquía",
    "Tuvalu",
    "Ucrania",
    "Uganda",
    "Uruguay",
    "Uzbekistán",
    "Vanuatu",
    "Vaticano",
    "Venezuela",
    "Vietnam",
    "Yemen",
    "Yibuti",
    "Zambia",
    "Zimbabue",
]

DEPARTAMENTOS_HONDURAS = [
    "Atlántida",
    "Colón",
    "Comayagua",
    "Copán",
    "Cortés",
    "Choluteca",
    "El Paraíso",
    "Francisco Morazán",
    "Gracias a Dios",
    "Intibucá",
    "Islas de la Bahía",
    "La Paz",
    "Lempira",
    "Ocotepeque",
    "Olancho",
    "Santa Bárbara",
    "Valle",
    "Yoro",
]

HABITACIONES = [
    "La Ceiba",
    "Copán",
    "Trujillo",
    "Cayos Cochinos",
    "Guanaja",
    "Roatán",
    "Comayagua",
    "Tela",
    "Catacamas",
    "Juticalpa",
    "Choluteca",
    "Utila",
    "Amapala",
    "San Pedro Sula",
    "Tegucigalpa",
    "San Lorenzo",
    "La Esperanza",
    "Santa Rosa de Copán",
    "Tocoa",
    "Puerto Empira",
    "Valle de Ángeles",
    "Olanchito",
    "Siguatepeque",
    "Santa Rita",
    "Santa Lucía",
    "Yoro",
    "Danlí",
    "Nacaome",
    "La Mosquitia",
]


# ---------------------------------------------------------------------------
# Seed logic
# ---------------------------------------------------------------------------
def seed():
    # Create tables if they don't exist
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        # --- Nacionalidades ---
        existing = session.query(Nacionalidad).count()
        if existing == 0:
            for name in NACIONALIDADES:
                session.add(Nacionalidad(nombre=name))
            session.commit()
            print(f"Inserted {len(NACIONALIDADES)} nacionalidades.")
        else:
            print(f"Nacionalidades table already has {existing} rows — skipping.")

        # --- Departamentos ---
        existing = session.query(Departamento).count()
        if existing == 0:
            for name in DEPARTAMENTOS_HONDURAS:
                session.add(Departamento(nombre=name))
            session.commit()
            print(f"Inserted {len(DEPARTAMENTOS_HONDURAS)} departamentos.")
        else:
            print(f"Departamentos table already has {existing} rows — skipping.")

        # --- Habitaciones ---
        existing = session.query(Habitacion).count()
        if existing == 0:
            for idx, name in enumerate(HABITACIONES, start=1):
                session.add(Habitacion(nombre=name, orden=idx))
            session.commit()
            print(f"Inserted {len(HABITACIONES)} habitaciones.")
        else:
            print(f"Habitaciones table already has {existing} rows — skipping.")

    print("Seed complete.")


if __name__ == "__main__":
    seed()
