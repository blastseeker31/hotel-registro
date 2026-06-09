# Arquitectura del Sistema — Hotel Príncipe Registro de Huéspedes

Documento de arquitectura del sistema de registro de huéspedes del Hotel Príncipe. Describe la estructura de componentes, flujo de datos, modelo de base de datos y decisiones técnicas.

## Tabla de Contenido

1. [Diagrama de Componentes](#diagrama-de-componentes)
2. [Flujo de Datos](#flujo-de-datos)
3. [Modelo de Base de Datos](#modelo-de-base-de-datos)
4. [Backend: FastAPI](#backend-fastapi)
5. [Frontend: React](#frontend-react)
6. [Infraestructura Docker](#infraestructura-docker)
7. [Sistema WebSocket](#sistema-websocket)
8. [Decisiones Técnicas](#decisiones-técnicas)

---

## Diagrama de Componentes

```
┌──────────────────────────────────────────────────────┐
│                    CLIENTE (Navegador)                │
│                                                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐   │
│  │Captura   │  │Dashboard │  │Administración    │   │
│  │(Capture  │  │(Dashboard│  │(AdminPanel       │   │
│  │Form.jsx) │  │.jsx)     │  │.jsx)             │   │
│  └────┬─────┘  └────┬─────┘  └────┬─────────────┘   │
│       │              │              │                 │
│  ┌────┴──────────────┴──────────────┴─────────────┐  │
│  │              Cliente HTTP (api.js)              │  │
│  │         fetch() + manejo de errores             │  │
│  └────┬──────────────────────────────────┬────────┘  │
│       │            HTTP/REST              │ WS        │
│       │                                   │           │
│  ┌────┴──────────────────────┐   ┌───────┴────────┐  │
│  │  useWebSocket.js          │   │  WebSocket      │  │
│  │  (hook: connect/          │   │  /ws/registros  │  │
│  │   reconnect/onMessage)    │   │                 │  │
│  └───────────────────────────┘   └────────────────┘  │
└──────────────────────────────────────────────────────┘
           │                              │
     HTTP  │                              │ WebSocket
           ▼                              ▼
┌──────────────────────────────────────────────────────┐
│               NGINX (frontend Docker)                 │
│                                                      │
│  Puerto 80:                                          │
│    /          → SPA (static files, fallback index)   │
│    /api/*     → proxy_pass backend:8000              │
│    /ws/*      → proxy_pass backend:8000 (Upgrade)    │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│                BACKEND (FastAPI + Uvicorn)            │
│                    Puerto 8000                        │
│                                                      │
│  ┌──────────────────────────────────────────────┐    │
│  │  CORS Middleware (allow_origins=["*"])        │    │
│  └──────────────────────────────────────────────┘    │
│                                                      │
│  ┌────────────┐ ┌───────────┐ ┌─────────────────┐   │
│  │ Routers    │ │ Routers   │ │ Routers         │   │
│  │ /api/regist│ │ /api/cata │ │ /api/estadistic │   │
│  │ ros/       │ │ logos/    │ │ as/             │   │
│  │            │ │           │ │                 │   │
│  │ POST   /   │ │ GET /naci │ │ GET /procedenci │   │
│  │ GET    /   │ │ onalidade │ │ a               │   │
│  │ GET    /cnt│ │ GET /habi │ │ GET /habitacion │   │
│  │ GET    /:id│ │ taciones  │ │ es              │   │
│  │ PUT    /:id│ │ GET /proc │ │                 │   │
│  │ DELETE /:id│ │ edencias  │ │                 │   │
│  └─────┬──────┘ └───────────┘ └─────────────────┘   │
│        │                                              │
│  ┌─────┴───────────────────────────────────────────┐ │
│  │  Schemas (Pydantic)                             │ │
│  │  RegistroBase, RegistroCreate, RegistroUpdate,  │ │
│  │  RegistroResponse                               │ │
│  │  Validators: identidad, fechas, total, nombre   │ │
│  └─────────────────────────────────────────────────┘ │
│                                                      │
│  ┌──────────────────────────────────────────────────┐│
│  │  WebSocket Manager                              ││
│  │  ConnectionManager (singleton)                  ││
│  │  - connect(ws) / disconnect(ws)                 ││
│  │  - broadcast(message) → send_json a todos       ││
│  └──────────────────────────────────────────────────┘│
│                                                      │
│  ┌──────────────────────────────────────────────────┐│
│  │  Database Layer                                 ││
│  │  database.py: create_async_engine,              ││
│  │  async_sessionmaker, get_db (async generator)   ││
│  │  pool_size=10, max_overflow=20                  ││
│  └──────────────────────┬───────────────────────────┘│
└─────────────────────────┼────────────────────────────┘
                          │ asyncpg
                          ▼
┌──────────────────────────────────────────────────────┐
│           PostgreSQL 16 (alpine)                      │
│           Puerto 5432                                 │
│                                                      │
│  Tablas:                                             │
│    registros            (registro principal)          │
│    registro_habitaciones (N:M con habitaciones)      │
│    habitaciones         (29 nombres de ciudades HN)  │
│    nacionalidades       (193 países)                 │
│    departamentos        (18 departamentos HN)        │
│                                                      │
│  Volumen: postgres_data (persistente)                │
└──────────────────────────────────────────────────────┘
```

---

## Flujo de Datos

### 1. Creación de un Registro

```
Usuario (CaptureForm.jsx)
  │
  ├─ 1. Validación local (validate()):
  │     - factura_digits: 4 dígitos
  │     - fechas: checkout > checkin, noches ≥ 1
  │     - nombre: ≥ 3 caracteres
  │     - identidad: formato según tipo
  │     - habitaciones: no vacías, sin duplicados
  │     - total > 0
  │
  ├─ 2. POST /api/registros/
  │     Body: RegistroCreate (numero_factura completo,
  │           habitaciones_ids, datos validados)
  │
  ▼
Backend (registros.py::crear_registro)
  │
  ├─ 3. Pydantic valida el body contra RegistroCreate:
  │     - formato de factura (regex)
  │     - validate_dates_and_nights() → calcula noches
  │     - validate_identidad() → formato según tipo
  │     - validate_total_positive() → > 0
  │
  ├─ 4. Resuelve nombre de la primera habitación
  │     (SELECT nombre FROM habitaciones WHERE id = habitaciones_ids[0])
  │
  ├─ 5. Crea Registro en BD (INSERT)
  │     - Mapea numero_identidad → rtn_id (nombre de columna en BD)
  │
  ├─ 6. Sincroniza habitaciones (_sync_habitaciones):
  │     - Valida que todos los IDs existen
  │     - DELETE FROM registro_habitaciones WHERE registro_id = :id
  │     - INSERT nuevas relaciones (una por habitación)
  │
  ├─ 7. Commit + refresh
  │
  ├─ 8. Emite evento WebSocket:
  │     manager.broadcast({
  │       "tipo": "nuevo_registro",
  │       "registro": {...}
  │     })
  │
  └─ 9. Retorna RegistroResponse (201)
       │
       ▼
     Cliente (api.js): recibe JSON → CaptureForm muestra feedback ✓
```

### 2. Listado con Filtros (AdminPanel)

```
AdminPanel.jsx
  │
  ├─ Estado: filtros (nombre, identidad, checkin, habitacion, orden)
  │
  ├─ GET /api/registros/?limit=4&offset=N&nombre=X&...
  │    + GET /api/registros/count (si no hay filtros activos)
  │
  ▼
Backend (registros.py::listar_registros)
  │
  ├─ Construye query base: SELECT ... FROM registros
  │     .options(selectinload(Registro.habitaciones))  ← eager loading
  │
  ├─ Aplica filtros con AND:
  │   WHERE nombre_cliente ILIKE '%X%'
  │     AND rtn_id ILIKE '%Y%'
  │     AND fecha_checkin = '2026-06-01'
  │     AND (JOIN habitaciones WHERE nombre ILIKE '%Z%')
  │
  ├─ Orden: numero_factura DESC (default) o ASC
  │
  ├─ Paginación: .offset(N).limit(4)
  │
  └─ Retorna List[RegistroResponse]
       │
       ▼
     AdminPanel: dispatch SET → render tabla
     + Total count para paginación
```

### 3. Actualización en Tiempo Real (WebSocket)

```
Usuario A edita/elimina registro
  │
  ▼
PUT/DELETE /api/registros/{id}
  │
  ▼
Backend modifica BD → manager.broadcast(evento)
  │
  ▼
WebSocket envía JSON a TODOS los clientes conectados
  │
  ├─→ Usuario A: ya está actualizado por la respuesta HTTP
  │
  └─→ Usuario B (AdminPanel):
       useWebSocket hook recibe mensaje
       │
       ├─ tipo: "nuevo_registro"  → dispatch INSERT_FRONT
       ├─ tipo: "registro_actualizado" → dispatch UPDATE
       └─ tipo: "registro_eliminado"   → dispatch DELETE
       │
       ▼
     React re-renderiza la tabla automáticamente
```

### 4. Dashboard de Estadísticas

```
Dashboard.jsx
  │
  ├─ GET /api/estadisticas/procedencia
  │     → { data: [{procedencia, total}, ...] }  (top 15)
  │
  └─ GET /api/estadisticas/habitaciones
        → { data: [{nombre, total}, ...] }  (top 10)
  │
  ▼
Frontend (Dashboard.jsx):
  │
  ├─ Procedencia: agrupa top 10 + "Otros" → Doughnut chart
  │     - Colores: paleta dorada/ámbar institucional
  │     - Tooltip: "Procedencia: N (X%)"
  │
  └─ Habitaciones: ordena ascendente → Bar chart horizontal
        - Tooltip: "N registro(s)"
```

---

## Modelo de Base de Datos

### Diagrama Entidad-Relación

```
┌─────────────────────────────────────────┐
│              registros                   │
├─────────────────────────────────────────┤
│ PK  id              INTEGER (autoinc)   │
│     numero_factura  VARCHAR(20) NOT NULL│
│     fecha_checkin   DATE NOT NULL       │
│     fecha_checkout  DATE NOT NULL       │
│     nombre_cliente  VARCHAR(200) NOT NULL│
│     tipo_identidad  VARCHAR(20) NULL    │
│     rtn_id          VARCHAR(30) NULL    │
│     nacionalidad    VARCHAR(100) NOT NULL│
│     procedencia     VARCHAR(100) NOT NULL│
│     nombre_habitacion VARCHAR(100) NOT NULL │
│     numero_personas INTEGER NOT NULL    │
│     total           NUMERIC(10,2) NOT NULL│
│     metodo_pago     VARCHAR(30) NOT NULL│
│     estado_registro VARCHAR(20) DEFAULT 'Completado'│
│     noches          INTEGER NOT NULL    │
│     created_at      TIMESTAMPTZ DEFAULT NOW()│
└─────────────┬───────────────────────────┘
              │ 1
              │
              │ N
┌─────────────┴───────────────────────────┐
│        registro_habitaciones             │
├─────────────────────────────────────────┤
│ PK  id              INTEGER (autoinc)   │
│ FK  registro_id     INTEGER → registros.id ON DELETE CASCADE│
│ FK  habitacion_id   INTEGER → habitaciones.id ON DELETE RESTRICT│
│     UNIQUE(registro_id, habitacion_id)  │
└─────────────┬───────────────────────────┘
              │ N
              │
              │ 1
┌─────────────┴───────────────────────────┐
│           habitaciones                   │
├─────────────────────────────────────────┤
│ PK  id       INTEGER (autoinc)          │
│     nombre   VARCHAR(100) UNIQUE NOT NULL│
│     orden    INTEGER NOT NULL DEFAULT 0 │
└─────────────────────────────────────────┘

Tablas de catálogo simples:

┌─────────────────────────────────────────┐
│          nacionalidades                  │
├─────────────────────────────────────────┤
│ PK  id       INTEGER (autoinc)          │
│     nombre   VARCHAR(100) UNIQUE NOT NULL│
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│          departamentos                   │
├─────────────────────────────────────────┤
│ PK  id       INTEGER (autoinc)          │
│     nombre   VARCHAR(100) UNIQUE NOT NULL│
└─────────────────────────────────────────┘
```

### Relaciones

| Relación                        | Tipo    | Descripción                                       |
|---------------------------------|---------|---------------------------------------------------|
| `registros` → `registro_habitaciones` | 1:N     | Un registro puede tener 1-4 habitaciones          |
| `habitaciones` → `registro_habitaciones` | 1:N     | Una habitación puede estar en múltiples registros |
| `registro_habitaciones`         | N:M     | Tabla de unión con constraint UNIQUE              |

### Índices y Constraints

- `registros.id`: PRIMARY KEY con autoincremento.
- `registro_habitaciones`: UNIQUE(registro_id, habitacion_id) — evita duplicados en un mismo registro.
- `registro_habitaciones.registro_id`: FOREIGN KEY → registros.id ON DELETE CASCADE (elimina relaciones al borrar registro).
- `registro_habitaciones.habitacion_id`: FOREIGN KEY → habitaciones.id ON DELETE RESTRICT (no permite borrar habitación en uso).
- `habitaciones.nombre`: UNIQUE.
- `nacionalidades.nombre`: UNIQUE.
- `departamentos.nombre`: UNIQUE.

### Mapeo de Campos entre API y BD

| Campo en API (JSON)      | Columna en BD     | Nota                                            |
|--------------------------|-------------------|-------------------------------------------------|
| `numero_identidad`       | `rtn_id`          | Mapeo explícito en `_registro_to_response()`    |
| `estado` (en PUT)        | `estado_registro` | Alias `estado` en RegistroUpdate (alias_priority=1) |
| `habitaciones` (array)   | (tabla unión)     | Resuelto desde registro_habitaciones + habitaciones |
| `nombre_habitacion`      | `nombre_habitacion` | Campo legacy: nombre de la 1ra habitación      |

---

## Backend: FastAPI

### Estructura de Capas

```
Routers (capa de presentación)
  │  - Registro de endpoints (@router.get/post/put/delete)
  │  - Inyección de dependencias (Depends(get_db))
  │  - Llamada a broadcast WebSocket
  │
  ▼
Schemas (capa de validación)
  │  - Pydantic models con field_validator y model_validator
  │  - Validación de formato de factura (regex)
  │  - Validación de identidad (longitud según tipo)
  │  - Cálculo automático de noches
  │  - Sanitización de strings (trim, espacios múltiples)
  │
  ▼
Models (capa de datos)
  │  - SQLAlchemy ORM (declarative_base)
  │  - Definición de columnas, tipos, constraints
  │  - Relationships con lazy loading configurado
  │
  ▼
Database (capa de acceso a datos)
  │  - Engine async (asyncpg)
  │  - Session factory (async_sessionmaker)
  │  - Pool de conexiones (10 + 20 overflow)
  │
  ▼
PostgreSQL 16
```

### Configuración de la Base de Datos (`database.py`)

```python
engine = create_async_engine(
    DATABASE_URL,
    echo=False,          # Sin logging SQL en producción
    pool_size=10,        # Conexiones base en el pool
    max_overflow=20,     # Conexiones extra si se saturan las base
)

SessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,  # Objetos siguen siendo accesibles tras commit
)

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        yield session       # Inyección de dependencias en FastAPI
        # session.close() al finalizar el request
```

### Inicialización (startup)

En `main.py`, el evento `startup` ejecuta `Base.metadata.create_all()` para crear tablas si no existen. Esto se ejecuta dentro de una transacción con `engine.begin()`.

### Routers

| Router          | Prefijo             | Archivo          | Endpoints                                      |
|-----------------|---------------------|------------------|------------------------------------------------|
| `registros`     | `/api/registros`    | `registros.py`   | POST `/`, GET `/`, GET `/count`, GET `/{id}`, PUT `/{id}`, DELETE `/{id}` |
| `catalogos`     | `/api/catalogos`    | `catalogos.py`   | GET `/nacionalidades`, GET `/habitaciones`, GET `/procedencias` |
| `estadisticas`  | `/api/estadisticas` | `estadisticas.py`| GET `/procedencia`, GET `/habitaciones`        |
| `ws`            | (sin prefijo)       | `ws.py`          | WebSocket `/ws/registros`                      |

---

## Frontend: React

### Estructura de Componentes

```
App.jsx
├── <nav>  (Navegación: Captura | Dashboard | Administración)
├── <Routes>
│   ├── "/"           → CaptureForm.jsx
│   ├── "/dashboard"  → Dashboard.jsx
│   └── "/admin"      → AdminPanel.jsx
│                          ├── EditModal.jsx (edición inline)
│                          └── DeleteModal.jsx (confirmación)
└── <footer>
```

### Comunicación con el Backend

**`api.js`** — Cliente HTTP centralizado:

- Función `request(url, options)`: wrapper de `fetch` con manejo de errores y parseo de JSON.
- Soporta `204 No Content` (retorna `null` sin intentar parsear).
- Errores extraen `detail` del cuerpo de respuesta.
- Todos los métodos (`getRegistros`, `createRegistro`, `updateRegistro`, `deleteRegistro`, etc.) construyen la URL y delegan en `request()`.

**`useWebSocket.js`** — Hook personalizado:

- `useWebSocket(onMessage)` retorna `{ connected }`.
- En desarrollo: `ws://localhost:8000/ws/registros` (conexión directa al backend).
- En producción: construye URL relativa con `ws:` o `wss:` según protocolo de la página.
- Reconexión automática con backoff: 1s, 2s, 4s, 8s, 16s, 30s.
- `onMessage` se mantiene actualizado vía `useRef` (sin re-crear el WebSocket).

### Patrones de Estado

**AdminPanel.jsx** — `useReducer` para la lista de registros:

```
Action types:
  SET           → reemplaza toda la lista (carga inicial / cambio de página)
  INSERT_FRONT  → inserta al inicio si no existe (WebSocket: nuevo_registro)
  UPDATE        → reemplaza por ID (WebSocket: registro_actualizado)
  DELETE        → filtra por ID (WebSocket: registro_eliminado)
```

**Filtros en AdminPanel** — `useRef` para evitar re-renders:

- `filtrosRef` mantiene la referencia actual de los filtros sin causar dependencias en `useCallback`.
- Debounce de 300ms para filtros de texto (nombre, identidad).
- Filtros de fecha y habitación se aplican inmediatamente (sin debounce).
- `hasFiltros()`: si hay filtros activos, se omite el endpoint `/count` y se usa conteo estimado.

### Validación Frontend

Ambos `CaptureForm.jsx` y `EditModal.jsx` implementan validación local idéntica:

1. Factura: exactamente 4 dígitos (regex `/^\d{4}$/`).
2. Fechas: checkout > checkin, noches ≥ 1.
3. Nombre: mínimo 3 caracteres después de trim.
4. Identidad:
   - Si se selecciona tipo, el número es requerido.
   - ID HN: exactamente 13 dígitos.
   - RTN HN: exactamente 14 dígitos.
   - Pasaporte/ID Extranjera: sin validación de longitud (solo requerido).
5. Habitaciones: cada select debe tener valor; sin duplicados.
6. Personas: mínimo 1.
7. Total: > 0.
8. Método de pago: requerido.

### Visualización Responsive

AdminPanel implementa dos vistas:

- **Mobile** (`sm:hidden`): tarjetas (cards) con todos los datos en formato vertical.
- **Desktop** (`hidden sm:block`): tabla HTML con columnas optimizadas para pantallas anchas.

---

## Infraestructura Docker

### docker-compose.yml

Tres servicios en red `proyectitos` (externa):

```
┌─────────────────────────────────────────────────────────────────┐
│  Servicio: frontend                                             │
│  Container: hotel-registro-frontend                             │
│  Build: frontend/Dockerfile                                     │
│  Ports: 100.74.213.128:3000 → 80                                │
│  depends_on: backend                                            │
│                                                                 │
│  ┌──────────────────┐     ┌────────────────┐                   │
│  │  Nginx Alpine     │────▶│ /api/* →       │                   │
│  │  :80             │     │ backend:8000   │                   │
│  │  Static files     │     │                │                   │
│  │  /usr/share/      │     │ /ws/* →        │                   │
│  │  nginx/html       │     │ backend:8000   │                   │
│  └──────────────────┘     │ (WS upgrade)   │                   │
│                            └────────────────┘                   │
├─────────────────────────────────────────────────────────────────┤
│  Servicio: backend                                              │
│  Container: hotel-registro-backend                              │
│  Build: backend/Dockerfile                                      │
│  Python 3.12-slim + uvicorn (--host 0.0.0.0 --port 8000)       │
│  depends_on: db (service_healthy)                               │
│                                                                 │
│  ┌──────────────────────────────────┐                           │
│  │  FastAPI + Uvicorn :8000         │                           │
│  │  DATABASE_URL=postgresql+asyncpg │                           │
│  │  ://hotel:***@hotel-registro-db  │                           │
│  │  :5432/hotel_registro            │                           │
│  └──────────────┬───────────────────┘                           │
├─────────────────┼───────────────────────────────────────────────┤
│  Servicio: db   │                                               │
│  Container: hotel-registro-db                                   │
│  Image: postgres:16-alpine                                      │
│  Volumes: postgres_data → /var/lib/postgresql/data              │
│  Healthcheck: pg_isready -U hotel -d hotel_registro             │
│                                                                 │
│  ┌──────────────────────────────────┐                           │
│  │  PostgreSQL 16 :5432             │                           │
│  │  user: hotel                     │                           │
│  │  pass: hotel_registro_2026       │                           │
│  │  db: hotel_registro              │                           │
│  └──────────────────────────────────┘                           │
└─────────────────────────────────────────────────────────────────┘

Network: proyectitos (external: true)
Volume: postgres_data (local driver)
```

### Build Multi-stage del Frontend

```dockerfile
# Stage 1: Build
FROM node:20-alpine
COPY package*.json ./
RUN npm ci                    # Instalación limpia (no npm install)
COPY . .
RUN npm run build             # Vite build → /app/dist

# Stage 2: Serve
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
```

La imagen final contiene solo Nginx + archivos estáticos (~10-15 MB), sin Node.js ni dependencias de build.

### Configuración de Nginx

```nginx
# SPA: todas las rutas no encontradas → index.html (React Router maneja el ruteo)
location / {
    try_files $uri $uri/ /index.html;
}

# API: proxy inverso al backend
location /api/ {
    proxy_pass http://hotel-registro-backend:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# WebSocket: proxy con upgrade headers
location /ws/ {
    proxy_pass http://hotel-registro-backend:8000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 86400s;   # 24h timeout para conexiones WS
}
```

### Healthcheck de PostgreSQL

```
pg_isready -U hotel -d hotel_registro
```

El backend espera a que la DB esté healthy antes de iniciar (`depends_on: db, condition: service_healthy`).

---

## Sistema WebSocket

### Arquitectura de Broadcast

```
┌────────────────────────────────────────────────────────┐
│                ConnectionManager (singleton)            │
│                                                        │
│  active_connections: List[WebSocket] = []              │
│                                                        │
│  connect(ws):                                          │
│    await ws.accept()                                   │
│    active_connections.append(ws)                       │
│                                                        │
│  disconnect(ws):                                       │
│    active_connections.remove(ws)                       │
│                                                        │
│  broadcast(message: dict):                             │
│    for each connection:                                │
│      try: await connection.send_json(message)          │
│      except: disconnect(connection)  ← limpia muertos  │
└────────────────────────┬───────────────────────────────┘
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
      Cliente A     Cliente B     Cliente C
    (Captura)    (AdminPanel)  (Dashboard)
```

### Ciclo de Vida de una Conexión

1. **Apertura**: Cliente llama `new WebSocket(url)`.
2. **Handshake**: FastAPI acepta la conexión (`await ws.accept()`).
3. **Keep-alive**: El servidor espera mensajes entrantes en loop (`await ws.receive_text()`). El cliente puede enviar mensajes vacíos como ping.
4. **Cierre normal**: `WebSocketDisconnect` → `manager.disconnect(ws)`.
5. **Cierre anómalo**: Cualquier excepción → `manager.disconnect(ws)`.

### Reconexión Automática (Frontend)

El hook `useWebSocket.js` implementa:

- **Detección**: eventos `onclose` y `onerror`.
- **Backoff exponencial**: delays de 1s, 2s, 4s, 8s, 16s, 30s (se repite el último).
- **Prevención de fugas**: `useEffect` cleanup cierra el WebSocket y cancela timers pendientes.

### Eventos y su Origen

| Evento                  | Origen                          | Disparador                |
|-------------------------|---------------------------------|---------------------------|
| `nuevo_registro`        | POST /api/registros/            | Después de commit exitoso |
| `registro_actualizado`  | PUT /api/registros/{id}         | Después de commit exitoso |
| `registro_eliminado`    | DELETE /api/registros/{id}      | Después de commit exitoso |

### Integridad de los Broadcasts

El broadcast se realiza DESPUÉS del commit exitoso en la base de datos. Si el commit falla, no se emite el evento, garantizando consistencia entre lo que ven los clientes y lo que está en la BD.

Sin embargo, si el broadcast falla para algunos clientes (desconectados en ese momento), esos clientes al reconectarse verán datos frescos en la siguiente carga de página.

---

## Decisiones Técnicas

### ¿Por qué PostgreSQL con asyncpg?

- **asyncpg** es el driver asíncrono más rápido para PostgreSQL en Python.
- Compatible con SQLAlchemy async (`create_async_engine`).
- Permite manejar alta concurrencia en operaciones de I/O (consultas a BD) sin bloquear el event loop de FastAPI.

### ¿Por qué eager loading con `selectinload`?

Las consultas de registros siempre incluyen `selectinload(Registro.habitaciones)` para evitar el problema N+1. Con `joined` loading en la relación `RegistroHabitacion.habitacion`, se hace una sola consulta adicional para todas las habitaciones relacionadas de los registros en el resultset.

### ¿Por qué `nombre_habitacion` como campo legacy?

Originalmente cada registro tenía una sola habitación. Al migrar a soporte multi-habitación (1-4), se mantuvo `nombre_habitacion` como campo legacy que contiene el nombre de la primera habitación, mientras que la relación N:M en `registro_habitaciones` maneja todas las habitaciones del registro.

### ¿Por qué el campo `numero_identidad` en API vs `rtn_id` en BD?

La columna en BD se llama `rtn_id` por razones históricas (originalmente solo se capturaba RTN). El schema de API usa el nombre más semántico `numero_identidad`. El mapeo se hace explícitamente en `_registro_to_response()` y en los endpoints de creación/actualización.

### ¿Por qué estado solo permite "Completado" y "Anulado"?

El modelo original contemplaba "Registrado" como estado inicial, pero se simplificó a dos estados para reducir complejidad. El valor por defecto al crear es "Completado". Solo mediante edición se puede cambiar a "Anulado".

### ¿Por qué `expire_on_commit=False`?

Permite seguir accediendo a los atributos de los objetos SQLAlchemy después del commit sin que se refresquen automáticamente. Útil para construir la respuesta JSON inmediatamente después de persistir.

### ¿Por qué la red Docker es externa?

La red `proyectitos` es externa (`external: true`) para permitir que este proyecto comparta red con otros servicios del ecosistema del hotel sin necesidad de definirla en cada compose file.

### ¿Por qué validación en ambas capas?

- **Frontend**: feedback inmediato al usuario sin round-trip al servidor. Evita requests innecesarios.
- **Backend**: seguridad y consistencia de datos. Nunca se confía en la validación del cliente.

### ¿Por qué no se usa WebSocket para la creación/actualización?

La API REST es el canal primario para mutaciones (POST/PUT/DELETE). WebSocket es solo para notificaciones broadcast. Esto mantiene la semántica REST (códigos de estado, respuestas síncronas) mientras se beneficia de actualizaciones en tiempo real para otros clientes.
