# API REST — Hotel Príncipe Registro de Huéspedes

API REST para el sistema de registro del Hotel Príncipe. Base URL: `/api`. WebSocket en `/ws`.

## Tabla de Contenidos

1. [Convenciones](#convenciones)
2. [Health Check](#health-check)
3. [Registros](#registros)
4. [Catálogos](#catálogos)
5. [Estadísticas](#estadísticas)
6. [WebSocket](#websocket)
7. [Códigos de Error](#códigos-de-error)
8. [Formatos de Datos](#formatos-de-datos)

---

## Convenciones

- **Content-Type**: Todos los endpoints REST aceptan y retornan `application/json`.
- **Formato de fechas**: `YYYY-MM-DD` (ISO 8601 date, sin componente de tiempo).
- **Formato de montos**: `Decimal` con máximo 10 dígitos y 2 decimales.
- **Ordenamiento**: Por defecto descendente (`desc`) por `numero_factura`.
- **Parámetros de consulta**: Filtros opcionales combinados con lógica AND.
- **204 No Content**: Las eliminaciones exitosas retornan 204 sin body.
- **201 Created**: Las creaciones exitosas retornan 201 con el recurso creado en el body.

---

## Health Check

### `GET /health`

Verifica que el servidor esté operativo.

**Respuesta exitosa** (200):
```json
{
  "status": "ok"
}
```

---

## Registros

Base path: `/api/registros`

### `POST /api/registros/` — Crear un registro

Crea un nuevo registro de huésped. Las noches se calculan automáticamente a partir de las fechas.

**Body** (`application/json`):

| Campo                | Tipo            | Requerido | Descripción                                                     |
|----------------------|-----------------|-----------|-----------------------------------------------------------------|
| `numero_factura`     | string          | Sí        | Formato: `000-001-01-0001XXXX` (4 dígitos finales variables)    |
| `fecha_checkin`      | date (string)   | Sí        | Fecha de entrada. Formato `YYYY-MM-DD`                          |
| `fecha_checkout`     | date (string)   | Sí        | Fecha de salida. Debe ser posterior al check-in                 |
| `nombre_cliente`     | string          | Sí        | Nombre completo del huésped. Mínimo 3, máximo 200 caracteres    |
| `tipo_identidad`     | string o null   | No        | `"ID HN"`, `"RTN HN"`, `"Pasaporte"`, `"ID Extranjera"`         |
| `numero_identidad`   | string o null   | No        | Número de identidad. ID HN = 13 dígitos. RTN HN = 14 dígitos    |
| `nacionalidad`       | string          | Sí        | País de nacionalidad. Máximo 100 caracteres                     |
| `procedencia`        | string          | Sí        | Departamento (HN) o país de procedencia. Máximo 100 caracteres  |
| `habitaciones_ids`   | array[int]      | Sí        | IDs de habitaciones. Mínimo 1, máximo 4. Sin duplicados         |
| `numero_personas`    | integer         | Sí        | Cantidad de personas. Mínimo 1                                  |
| `total`              | number          | Sí        | Monto total en Lempiras. > 0, máx. 2 decimales                  |
| `metodo_pago`        | string          | Sí        | `"Efectivo"`, `"Tarjeta"`, `"Transferencia"`                     |
| `noches`             | integer         | No        | Calculado automáticamente de las fechas si no se envía          |

**Ejemplo de request**:
```json
{
  "numero_factura": "000-001-01-00010001",
  "fecha_checkin": "2026-06-01",
  "fecha_checkout": "2026-06-04",
  "nombre_cliente": "Carlos Martínez",
  "tipo_identidad": "ID HN",
  "numero_identidad": "0101199000123",
  "nacionalidad": "Honduras",
  "procedencia": "Francisco Morazán",
  "habitaciones_ids": [1],
  "numero_personas": 2,
  "total": 4500.00,
  "metodo_pago": "Efectivo"
}
```

**Respuesta exitosa** (201):
```json
{
  "id": 42,
  "numero_factura": "000-001-01-00010001",
  "fecha_checkin": "2026-06-01",
  "fecha_checkout": "2026-06-04",
  "nombre_cliente": "Carlos Martínez",
  "tipo_identidad": "ID HN",
  "numero_identidad": "0101199000123",
  "nacionalidad": "Honduras",
  "procedencia": "Francisco Morazán",
  "nombre_habitacion": "La Ceiba",
  "numero_personas": 2,
  "total": "4500.00",
  "metodo_pago": "Efectivo",
  "noches": 3,
  "estado_registro": "Completado",
  "created_at": "2026-06-01T14:30:00-06:00",
  "habitaciones": ["La Ceiba"]
}
```

**Evento WebSocket emitido**: `nuevo_registro` con el registro completo.

---

### `GET /api/registros/` — Listar registros

Lista registros con filtros opcionales y paginación.

**Query Parameters**:

| Parámetro   | Tipo    | Default | Descripción                                                   |
|-------------|---------|---------|---------------------------------------------------------------|
| `limit`     | integer | 100     | Cantidad de registros por página. Rango: 1–1000               |
| `offset`    | integer | 0       | Desplazamiento para paginación. Mínimo 0                       |
| `nombre`    | string  | —       | Filtro por nombre del cliente (búsqueda parcial, case-insensitive) |
| `identidad` | string  | —       | Filtro por número de identidad/RTN (búsqueda parcial)          |
| `checkin`   | date    | —       | Filtro por fecha exacta de check-in. Formato `YYYY-MM-DD`      |
| `habitacion`| string  | —       | Filtro por nombre de habitación (búsqueda parcial)             |
| `orden`     | string  | `"desc"`| `"desc"` (más reciente primero) o `"asc"` (más antiguo)       |

Los filtros se combinan con lógica **AND**.

**Ejemplo**: `GET /api/registros/?limit=10&offset=0&nombre=carlos&orden=asc`

**Respuesta exitosa** (200):
```json
[
  {
    "id": 42,
    "numero_factura": "000-001-01-00010001",
    "fecha_checkin": "2026-06-01",
    "fecha_checkout": "2026-06-04",
    "nombre_cliente": "Carlos Martínez",
    "tipo_identidad": "ID HN",
    "numero_identidad": "0101199000123",
    "nacionalidad": "Honduras",
    "procedencia": "Francisco Morazán",
    "nombre_habitacion": "La Ceiba",
    "numero_personas": 2,
    "total": "4500.00",
    "metodo_pago": "Efectivo",
    "noches": 3,
    "estado_registro": "Completado",
    "created_at": "2026-06-01T14:30:00-06:00",
    "habitaciones": ["La Ceiba"]
  }
]
```

---

### `GET /api/registros/count` — Contar registros

Retorna el número total de registros en la base de datos.

**Respuesta exitosa** (200):
```json
150
```

**Nota**: Este endpoint devuelve un `int` puro, no un objeto JSON.

---

### `GET /api/registros/{registro_id}` — Obtener registro por ID

Recupera un registro específico por su ID numérico.

**Path Parameter**:
| Parámetro      | Tipo    | Descripción         |
|----------------|---------|---------------------|
| `registro_id`  | integer | ID del registro     |

**Respuesta exitosa** (200): igual que el response de creación.

**Errores**:
- `404`: "Registro no encontrado"

---

### `PUT /api/registros/{registro_id}` — Actualizar un registro

Actualiza total o parcialmente un registro existente. Todos los campos son opcionales (se envía solo lo que cambia).

**Path Parameter**:
| Parámetro      | Tipo    | Descripción         |
|----------------|---------|---------------------|
| `registro_id`  | integer | ID del registro     |

**Body** (`application/json`): Todos los campos son opcionales.

| Campo                | Tipo            | Descripción                                                     |
|----------------------|-----------------|-----------------------------------------------------------------|
| `numero_factura`     | string          | Formato: `000-001-01-0001XXXX`                                  |
| `fecha_checkin`      | date (string)   | Nueva fecha de entrada                                          |
| `fecha_checkout`     | date (string)   | Nueva fecha de salida                                           |
| `nombre_cliente`     | string          | Nombre completo. Mínimo 3, máximo 200 caracteres                |
| `tipo_identidad`     | string o null   | `"ID HN"`, `"RTN HN"`, `"Pasaporte"`, `"ID Extranjera"`         |
| `numero_identidad`   | string o null   | Número de identidad                                             |
| `nacionalidad`       | string          | País de nacionalidad                                            |
| `procedencia`        | string          | Procedencia                                                     |
| `habitaciones_ids`   | array[int]      | IDs de habitaciones. Mínimo 1, máximo 4                        |
| `numero_personas`    | integer         | Cantidad de personas. Mínimo 1                                  |
| `total`              | number          | Monto total. > 0                                                |
| `metodo_pago`        | string          | `"Efectivo"`, `"Tarjeta"`, `"Transferencia"`                     |
| `estado`             | string          | `"Completado"` o `"Anulado"`. Nota: el campo se llama `estado`  |

**Reglas de actualización**:
- Si se envían `fecha_checkin` y/o `fecha_checkout`, las noches se recalculan.
- `fecha_checkout` debe ser estrictamente posterior a `fecha_checkin`.
- Si se envían `habitaciones_ids`, se reemplazan todas las habitaciones del registro.
- El campo `estado` permite alternar entre `"Completado"` y `"Anulado"`.

**Ejemplo de request parcial**:
```json
{
  "total": 5200.00,
  "estado": "Anulado"
}
```

**Respuesta exitosa** (200): el registro completo actualizado.

**Evento WebSocket emitido**: `registro_actualizado` con el registro completo.

**Errores**:
- `404`: "Registro no encontrado"
- `422`: "fecha_checkout debe ser posterior a fecha_checkin"
- `422`: "Habitaciones no encontradas: [ids]"

---

### `DELETE /api/registros/{registro_id}` — Eliminar un registro

Elimina permanentemente un registro.

**Path Parameter**:
| Parámetro      | Tipo    | Descripción         |
|----------------|---------|---------------------|
| `registro_id`  | integer | ID del registro     |

**Respuesta exitosa** (204): sin contenido.

**Evento WebSocket emitido**: `registro_eliminado` con:
```json
{
  "tipo": "registro_eliminado",
  "registro_id": 42
}
```

**Errores**:
- `404`: "Registro no encontrado"

---

## Catálogos

Base path: `/api/catalogos`

### `GET /api/catalogos/nacionalidades` — Listar nacionalidades

Retorna todas las nacionalidades disponibles ordenadas alfabéticamente, con Honduras siempre en primera posición.

**Respuesta exitosa** (200):
```json
{
  "nacionalidades": [
    "Honduras",
    "Afganistán",
    "Albania",
    ...
    "Zimbabue"
  ]
}
```

**Total**: 193 nacionalidades.

---

### `GET /api/catalogos/habitaciones` — Listar habitaciones

Retorna todas las habitaciones disponibles con ID y nombre, ordenadas por el campo `orden`.

**Respuesta exitosa** (200):
```json
{
  "habitaciones": [
    { "id": 1, "nombre": "La Ceiba" },
    { "id": 2, "nombre": "Copán" },
    { "id": 3, "nombre": "Trujillo" },
    ...
    { "id": 29, "nombre": "La Mosquitia" }
  ]
}
```

**Total**: 29 habitaciones (nombres de ciudades/lugares hondureños).

---

### `GET /api/catalogos/procedencias` — Listar procedencias

Retorna una estructura combinada: departamentos de Honduras (18) y países del mundo (excluyendo Honduras).

**Respuesta exitosa** (200):
```json
{
  "departamentos": [
    "Atlántida",
    "Colón",
    "Comayagua",
    ...
    "Yoro"
  ],
  "paises": [
    "Afganistán",
    "Albania",
    ...
    "Zimbabue"
  ]
}
```

---

## Estadísticas

Base path: `/api/estadisticas`

### `GET /api/estadisticas/procedencia` — Procedencia de huéspedes

Retorna el conteo de registros agrupados por procedencia, ordenado de mayor a menor. Limitado a los top 15.

**Respuesta exitosa** (200):
```json
{
  "data": [
    { "procedencia": "Francisco Morazán", "total": 45 },
    { "procedencia": "Cortés", "total": 32 },
    { "procedencia": "Estados Unidos", "total": 18 },
    ...
  ]
}
```

**Uso en el Dashboard**: Gráfico Doughnut. Los datos se agrupan en top 10 + "Otros" para visualización.

---

### `GET /api/estadisticas/habitaciones` — Habitaciones más utilizadas

Retorna el top 10 de habitaciones más usadas, basado en la tabla `registro_habitaciones` (cuenta relaciones, no registros).

**Respuesta exitosa** (200):
```json
{
  "data": [
    { "nombre": "La Ceiba", "total": 28 },
    { "nombre": "Tegucigalpa", "total": 25 },
    { "nombre": "Roatán", "total": 22 },
    ...
  ]
}
```

**Uso en el Dashboard**: Gráfico de barras horizontal. Muestra el top 10 ordenado de menor a mayor uso.

---

## WebSocket

### Endpoint: `ws://host/ws/registros`

Conexión WebSocket para recibir eventos en tiempo real. El servidor mantiene la conexión abierta y realiza broadcast de eventos a todos los clientes conectados.

**Conexión**:
```javascript
const ws = new WebSocket('ws://localhost:8000/ws/registros');
```

**Reconexión** (implementada en el frontend): El hook `useWebSocket` implementa un backoff exponencial con delays de 1s, 2s, 4s, 8s, 16s y hasta 30 segundos entre reintentos.

**Protocolo**: El servidor solo escucha mensajes entrantes para mantener la conexión viva (ping implícito). No se espera que el cliente envíe mensajes estructurados.

### Eventos emitidos por el servidor

Todos los mensajes son JSON con un campo `tipo` que identifica el evento.

---

#### `nuevo_registro`

Emitido cuando se crea un nuevo registro (POST /api/registros/).

```json
{
  "tipo": "nuevo_registro",
  "registro": {
    "id": 42,
    "numero_factura": "000-001-01-00010001",
    "fecha_checkin": "2026-06-01",
    "fecha_checkout": "2026-06-04",
    "nombre_cliente": "Carlos Martínez",
    "tipo_identidad": "ID HN",
    "numero_identidad": "0101199000123",
    "nacionalidad": "Honduras",
    "procedencia": "Francisco Morazán",
    "nombre_habitacion": "La Ceiba",
    "numero_personas": 2,
    "total": "4500.00",
    "metodo_pago": "Efectivo",
    "noches": 3,
    "estado_registro": "Completado",
    "created_at": "2026-06-01T14:30:00-06:00",
    "habitaciones": ["La Ceiba"]
  }
}
```

**Comportamiento en el frontend**: Inserta el registro al inicio de la lista y actualiza el contador total.

---

#### `registro_actualizado`

Emitido cuando se modifica un registro existente (PUT /api/registros/{id}).

```json
{
  "tipo": "registro_actualizado",
  "registro": {
    "id": 42,
    ...campos completos del registro actualizado...
  }
}
```

**Comportamiento en el frontend**: Reemplaza el registro correspondiente en la lista por su ID.

---

#### `registro_eliminado`

Emitido cuando se elimina un registro (DELETE /api/registros/{id}).

```json
{
  "tipo": "registro_eliminado",
  "registro_id": 42
}
```

**Comportamiento en el frontend**: Elimina el registro de la lista y decrementa el contador total.

---

## Códigos de Error

| Código | Descripción                              | Body                                        |
|--------|------------------------------------------|---------------------------------------------|
| 200    | OK — Operación exitosa                   | Recurso(s) solicitado(s)                    |
| 201    | Created — Recurso creado                 | Recurso creado                              |
| 204    | No Content — Eliminación exitosa         | Sin body                                    |
| 404    | Not Found — Registro no existe           | `{"detail": "Registro no encontrado"}`      |
| 422    | Unprocessable Entity — Error de validación | `{"detail": "mensaje descriptivo"}`       |
| 500    | Internal Server Error                    | `{"detail": "Internal Server Error"}`       |

### Errores de validación comunes (422)

| Escenario                                              | Mensaje                                                      |
|--------------------------------------------------------|--------------------------------------------------------------|
| Factura con formato inválido                           | Validación de Pydantic: `String should match pattern '...'`  |
| fecha_checkout no posterior a fecha_checkin            | `"fecha_checkout debe ser posterior a fecha_checkin"`        |
| Estadía menor a 1 noche                                | `"La estadía debe ser de al menos 1 noche"`                  |
| Total ≤ 0                                              | `"El total debe ser mayor a 0"`                              |
| Rutina de identidad inválida (ID HN ≠ 13 dígitos)      | `"ID HN debe tener exactamente 13 dígitos..."`               |
| Rutina de identidad inválida (RTN HN ≠ 14 dígitos)     | `"RTN HN debe tener exactamente 14 dígitos..."`              |
| ID Extranjera/Pasaporte con menos de 3 caracteres      | `"Pasaporte/ID Extranjera debe tener al menos 3 caracteres"` |
| Habitaciones no encontradas en la BD                   | `"Habitaciones no encontradas: [ids]"`                       |
| Primera habitación no encontrada                       | `"Primera habitación no encontrada"`                         |
| Nombre del cliente con menos de 3 caracteres           | Validación de Pydantic: `String should have at least 3...`   |

---

## Formatos de Datos

### Número de Factura

Formato fijo: `000-001-01-0001XXXX`

- `000-001-01-0001`: prefijo inmutable.
- `XXXX`: 4 dígitos consecutivos asignados por el usuario (0001 a 9999).
- Validado por regex en backend y frontend: `^000-001-01-0001\d{4}$`.

### Estados de Registro

| Estado       | Descripción                                      |
|--------------|--------------------------------------------------|
| `Completado` | Registro activo y válido (valor por defecto)     |
| `Anulado`    | Registro anulado (solo disponible en edición)    |

**Nota**: La creación siempre asigna `Completado`. El campo `Anulado` solo se puede establecer mediante PUT con el campo `estado`.

### Métodos de Pago

| Valor           | Etiqueta en frontend |
|-----------------|-----------------------|
| `Efectivo`      | EF                    |
| `Tarjeta`       | TJ                    |
| `Transferencia` | TR                    |

### Tipos de Identidad

| Tipo              | Formato     | Longitud exacta | Ejemplo         |
|-------------------|-------------|-----------------|-----------------|
| `ID HN`           | Solo dígitos| 13              | `0101199500123` |
| `RTN HN`          | Solo dígitos| 14              | `01011995001234`|
| `Pasaporte`       | Alfanumérico| mínimo 3        | `AB123456`      |
| `ID Extranjera`   | Alfanumérico| mínimo 3        | `A12345678`     |

**Validación en backend**: Se eliminan guiones y espacios antes de validar. Se convierte a mayúsculas.

### Noches

Cálculo: `noches = (fecha_checkout - fecha_checkin).days`

- Calculado automáticamente en el backend (Pydantic `model_validator` después de validar fechas).
- También calculado en el frontend en JavaScript para mostrar el valor antes de enviar.
- Debe ser ≥ 1 (diferencia de al menos un día entre fechas).

### Respuesta del registro

El campo `numero_identidad` en el response corresponde al campo `rtn_id` en la base de datos. Este mapeo se realiza en la función `_registro_to_response()` del router.

El campo `habitaciones` en el response es un array de strings con los nombres de las habitaciones asociadas. Si el registro tiene relaciones en `registro_habitaciones`, se usan esos nombres. Si no, se usa el campo legacy `nombre_habitacion`.

### Timestamps

- `created_at`: `DateTime` con zona horaria (`TIMESTAMPTZ` en PostgreSQL).
- Se establece automáticamente con `server_default=func.now()` al insertar.
- Formato ISO 8601 en JSON: `"2026-06-01T14:30:00-06:00"`.

### Montos (total)

- Tipo en BD: `NUMERIC(10, 2)`.
- En JSON se serializa como string para preservar precisión decimal: `"4500.00"`.
- En los requests se acepta como número (float).
- Validación: debe ser > 0.
