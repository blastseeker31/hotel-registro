# Hotel Príncipe — Sistema de Registro de Huéspedes

Sistema completo para la gestión de registros de huéspedes del Hotel Príncipe. Permite capturar nuevos registros, administrarlos en tiempo real mediante WebSockets y visualizar estadísticas con gráficos interactivos.

## Stack Tecnológico

| Capa        | Tecnología                                            |
|-------------|-------------------------------------------------------|
| Backend     | Python 3.12, FastAPI, SQLAlchemy (async), Pydantic   |
| Base de datos | PostgreSQL 16 (con asyncpg)                         |
| Frontend    | React 18, Vite 5, Tailwind CSS 3, Chart.js           |
| Contenedores | Docker + Docker Compose                              |
| Proxy       | Nginx (SPA routing + WebSocket proxy)                |
| Validación  | Backend: Pydantic validators. Frontend: validación JS local |
| Tiempo real | WebSockets (broadcast de eventos CRUD)               |

## Requisitos

- Docker y Docker Compose instalados.
- Puerto 3000 disponible (o modificar `docker-compose.yml`).
- Red Docker externa llamada `proyectitos`:

  ```bash
  docker network create proyectitos
  ```

## Inicio Rápido

```bash
cd hotel-registro

# 1. Crear la red Docker (solo la primera vez)
docker network create proyectitos

# 2. Construir y levantar todos los servicios
docker compose up -d --build

# 3. Ejecutar el seed para poblar catálogos (29 habitaciones, nacionalidades, departamentos)
docker compose exec backend python seed.py

# 4. La aplicación estará disponible en:
#    http://localhost:3000
```

Para desarrollo local (sin Docker):

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# En otra terminal: seed
cd backend
DATABASE_URL=postgresql+asyncpg://hotel:hotel_registro_2026@localhost:5432/hotel_registro python seed.py

# Frontend
cd frontend
npm install
npm run dev     # http://localhost:5173 (con proxy a backend:8000)
```

## Estructura del Proyecto

```
hotel-registro/
├── docker-compose.yml
├── README.md
├── docs/
│   ├── API.md                # Documentación completa de la API REST y WebSocket
│   └── ARQUITECTURA.md       # Arquitectura del sistema, modelo de datos, flujo
│
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── seed.py               # Script de seed: 29 habitaciones, nacionalidades, departamentos
│   └── app/
│       ├── main.py           # Punto de entrada FastAPI: CORS, routers, startup
│       ├── config.py         # Configuración (DATABASE_URL desde env)
│       ├── database.py       # Engine async, SessionLocal, Base, get_db()
│       ├── models/
│       │   ├── __init__.py
│       │   ├── registro.py   # Modelos: Registro, RegistroHabitacion
│       │   └── catalogos.py  # Modelos: Nacionalidad, Departamento, Habitacion
│       ├── schemas/
│       │   ├── __init__.py
│       │   └── registro.py   # Schemas: RegistroBase, RegistroCreate, RegistroUpdate,
│       │                     #          RegistroResponse, validators
│       ├── routers/
│       │   ├── __init__.py
│       │   ├── registros.py  # CRUD completo: POST, GET (lista+detalle), PUT, DELETE
│       │   ├── catalogos.py  # Endpoints: nacionalidades, habitaciones, procedencias
│       │   ├── estadisticas.py # Endpoints: procedencia (top 15), habitaciones (top 10)
│       │   └── ws.py         # WebSocket endpoint: /ws/registros
│       └── services/
│           ├── __init__.py
│           └── websocket_manager.py  # ConnectionManager (broadcast a todos)
│
└── frontend/
    ├── Dockerfile            # Multi-stage: Node 20 build + Nginx Alpine serve
    ├── nginx.conf            # SPA fallback, API proxy, WebSocket proxy
    ├── package.json
    ├── vite.config.js        # Proxy dev: /api → localhost:8000, /ws → ws://localhost:8000
    ├── tailwind.config.js
    ├── postcss.config.js
    └── src/
        ├── main.jsx          # Entry point: BrowserRouter + App
        ├── App.jsx           # Rutas: / (Captura), /dashboard, /admin
        ├── api.js            # Cliente HTTP: fetch wrapper + métodos exportados
        ├── useWebSocket.js   # Hook: conexión WebSocket con reconexión automática
        └── components/
            ├── CaptureForm.jsx   # Formulario de captura con validación completa
            ├── AdminPanel.jsx    # Tabla paginada + filtros + WebSocket live updates
            ├── Dashboard.jsx     # Gráficos Doughnut (procedencia) + Bar (habitaciones)
            ├── EditModal.jsx     # Modal de edición con todos los campos + estado
            ├── DeleteModal.jsx   # Modal de confirmación de eliminación
            └── Numpad.jsx        # Teclado numérico táctil para montos
```

## Rutas del Frontend

| Ruta         | Componente     | Descripción                                    |
|--------------|----------------|------------------------------------------------|
| `/`          | CaptureForm    | Formulario de registro de huéspedes            |
| `/dashboard` | Dashboard      | Panel de estadísticas: gráficos interactivos   |
| `/admin`     | AdminPanel     | Administración: tabla, filtros, editar, eliminar |

## Catálogos y Datos Seed

El script `backend/seed.py` inserta:

- **193 nacionalidades** (todos los países del mundo, Honduras en posición #1)
- **18 departamentos** de Honduras
- **29 habitaciones** con nombres de ciudades y lugares hondureños:
  La Ceiba, Copán, Trujillo, Cayos Cochinos, Guanaja, Roatán, Comayagua, Tela,
  Catacamas, Juticalpa, Choluteca, Utila, Amapala, San Pedro Sula, Tegucigalpa,
  San Lorenzo, La Esperanza, Santa Rosa de Copán, Tocoa, Puerto Empira,
  Valle de Ángeles, Olanchito, Siguatepeque, Santa Rita, Santa Lucía, Yoro,
  Danlí, Nacaome, La Mosquitia

Es idempotente: si las tablas ya tienen datos no vuelve a insertar.

## Variables de Entorno

| Variable       | Descripción                     | Valor por defecto                                                     |
|----------------|---------------------------------|-----------------------------------------------------------------------|
| `DATABASE_URL` | Conexión a PostgreSQL (async)   | `postgresql+asyncpg://hotel:hotel_registro_2026@db:5432/hotel_registro` |

## Características Clave

- **Validación dual**: Pydantic en backend + JavaScript en frontend.
- **Noches automáticas**: calculadas de `fecha_checkout - fecha_checkin` en ambas capas.
- **Facturación**: formato fijo `000-001-01-0001XXXX` (4 dígitos variables).
- **Identidad**: validación de formato para ID HN (13 dígitos), RTN HN (14 dígitos).
- **Habitaciones múltiples**: 1 a 4 habitaciones por registro, sin duplicados.
- **Tiempo real**: WebSocket broadcast de eventos `nuevo_registro`, `registro_actualizado`, `registro_eliminado`.
- **Filtros combinados**: nombre, identidad, fecha check-in, habitación, orden ascendente/descendente.
- **Dashboard**: gráfico Doughnut de procedencia (top 10 + otros) y gráfico de barras horizontal de habitaciones más usadas (top 10).

## Licencia

Propietario — Hotel Príncipe.
