# Auditoría de CaptureForm — Registro de Huéspedes

**Fecha:** 2026-06-09  
**Archivos analizados:**
- `frontend/src/components/CaptureForm.jsx` (475 líneas)
- `frontend/src/api.js` (65 líneas)
- `backend/app/routers/registros.py` (288 líneas)
- `backend/app/schemas/registro.py` (158 líneas)
- `backend/app/models/registro.py` (45 líneas)
- `backend/app/models/catalogos.py` (21 líneas)
- `frontend/src/components/Numpad.jsx` (107 líneas)

---

## 1. Bugs encontrados

### 🔴 Severidad ALTA

| # | Bug | Ubicación | Descripción |
|---|-----|-----------|-------------|
| **B1** | **Las habitaciones se envían como string al backend, el backend espera int** | `CaptureForm.jsx:177` → `form.habitaciones_ids.map(Number)` | El valor del `<select>` en la línea 402 es `String(h.id)`, por lo que `hid` siempre es string. Aunque hay un `.map(Number)`, si `hid === ''` (sin seleccionar), `Number('')` es `0`, que pasará la validación de Pydantic como un `int` válido. El backend intentará buscar `Habitacion.id == 0`, no encontrará nada, y lanzará error. El frontend no valida que las habitaciones no sean `''` antes del map, pero sí lo hace en `validate()` — sin embargo, si la validación pasa (porque el usuario seleccionó algo), el tipo de datos es correcto. **Pero** si `hid === ''` para alguna habitación y validation falla pero el submit igual procede (no debería por el `if (!validate()) return`), sería un problema. **Riesgo real:** si alguien modifica el DOM con DevTools y quita el required, el `Number('') = 0` llega al backend y Pydantic lo acepta como int. |
| **B2** | **PUT endpoint recalcula noches pero no valida consistencia con noches enviado** | `registros.py:249-250` | Si el PUT envía `fecha_checkin` y/o `fecha_checkout` pero también `noches`, este último se pisa con el recálculo. Peor aún: si el PUT solo envía `noches` (sin fechas), no se recalcula ni valida que `noches` sea coherente con las fechas existentes en DB. Esto permite inconsistencias donde `noches != (checkout - checkin)`. |
| **B3** | **Duplicados en habitaciones: validación buggy** | `CaptureForm.jsx:144` | La validación de duplicados usa `const dupes = form.habitaciones_ids.filter((x, j) => x === hid && j < i)`. Esto solo detecta duplicados hacia *atrás* (índices menores). Si tenés `['A','B','A']`, la posición 2 detecta el duplicado con posición 0 (correcto). Si tenés `['A','A','B']`, la posición 1 detecta el duplicado con posición 0 (correcto). Pero si `hid` es string vacío `''`, `'' === ''` es true, y marcará "Habitación duplicada" en vez de "Seleccione una habitación", porque la validación de vacío (línea 140) se ejecuta primero y setea el error, pero luego la validación de duplicados (línea 144) lo pisa. El orden es: `if (!hid)` → error = "Seleccione...", luego `else` → chequea duplicados. Si `hid` es `''`, entra al `if`, setea error, y NO ejecuta el else. OK, eso está bien. El problema real es: si dos habitaciones tienen el mismo ID válido, solo la *segunda* muestra error. La primera queda sin marcar, lo que es confuso — el usuario no sabe cuál eliminar. |
| **B4** | **Factura: el frontend envía prefijo fijo, no hay validación de unicidad real** | `CaptureForm.jsx:168` | La factura se construye como `` `000-001-01-0001${form.factura_digits}` ``. Si dos usuarios (o dos tabs) generan el mismo `factura_digits`, se crean dos registros con la misma factura. No hay `UNIQUE constraint` en la columna `numero_factura` del modelo SQLAlchemy, ni validación server-side de unicidad. Esto es un bug de integridad de datos. |

### 🟠 Severidad MEDIA

| # | Bug | Ubicación | Descripción |
|---|-----|-----------|-------------|
| **B5** | **`catch(() => {})` vacío silencia fallos de catálogos** | `CaptureForm.jsx:50,56` | Si `getNacionalidades()` o `getHabitaciones()` fallan, el error se traga silenciosamente. El usuario ve un formulario sin datos de habitaciones o solo con "Honduras", sin saber que algo falló. |
| **B6** | **Numpad: `Escape` cierra pero no hay bind visual al contexto** | `Numpad.jsx:38` | El Numpad tiene `keydown` bind global para `Escape` que llama a `onClose()`. Si hay múltiples instancias de Numpad en pantalla (improbable ahora pero código reutilizable), todas responderían. Además, el evento se registra en `window`, no en el componente; si el Numpad está oculto (no montado), el listener ya no existe, pero si está montado y el foco está en otro input, Escape cierra el Numpad — lo cual podría ser deseado o no. |
| **B7** | **El formulario no limpia `feedback` al empezar a editar** | `CaptureForm.jsx:83` | `updateField` solo limpia el error del campo específico, pero no limpia `feedback`. Si el usuario hizo submit, recibió un error del servidor, y luego edita un campo, el mensaje de error de servidor persiste en pantalla. |
| **B8** | **`initialForm` se reusa por referencia; mutación accidental** | `CaptureForm.jsx:183` | `setForm(initialForm)` asigna el mismo objeto. Si en algún momento futuro alguien muta `initialForm` (ej: `initialForm.algo = 'x'`), todos los resets subsecuentes usarían el valor mutado. Con el código actual no hay mutación, pero es frágil. |
| **B9** | **El import de `Numpad` está ausente en `CaptureForm.jsx`** | `CaptureForm.jsx` | Se menciona en el contexto pero `CaptureForm.jsx` no importa ni usa `Numpad.jsx`. Si está pensado para el campo `total`, el acople no está implementado. Queda como código muerto o feature incompleto. |
| **B10** | **PUT endpoint no ejecuta `validate_dates_and_nights` del schema** | `registros.py:212-269` | `RegistroUpdate` NO hereda de `RegistroBase`, y no tiene el `@model_validator("after")` de `validate_dates_and_nights`. Las validaciones de fechas y noches las hace manualmente el router (líneas 240-250), pero no valida tipo_identidad vs numero_identidad (ese validator tampoco está en `RegistroUpdate`). Si un PUT envía `tipo_identidad: "ID HN"` y `numero_identidad: "123"`, Pydantic no lo rechaza. |

### 🟡 Severidad BAJA

| # | Bug | Ubicación | Descripción |
|---|-----|-----------|-------------|
| **B11** | **El cálculo de noches usa `Math.round` innecesario** | `CaptureForm.jsx:61` | `(new Date(checkout) - new Date(checkin)) / 86400000` con fechas `YYYY-MM-DD` siempre da enteros exactos en UTC. El `Math.round` es redundante pero no daña. Sí podría enmascarar un bug si las fechas tuvieran componente horario. |
| **B12** | **`inputMode="decimal"` no funciona bien en Android** | `CaptureForm.jsx:427` | `inputMode="decimal"` en el campo `total` no es soportado consistentemente en todos los navegadores móviles; algunos muestran teclado estándar en vez de numérico. |
| **B13** | **`type="number"` con `step="0.01"` permite notación científica** | `CaptureForm.jsx:427` | El input `type="number"` permite pegar o escribir `1e5`, que se parsea como `100000`. El `min`/`max` del HTML no bloquea esto en todos los navegadores. Afortunadamente Pydantic sí lo rechazaría porque `Decimal("1e5")` es válido pero raro. |
| **B14** | **No se previene doble submit** | `CaptureForm.jsx:161` | `loading` se setea a `true` y el botón se deshabilita vía `disabled={loading}`, pero `loading` solo se activa después del `await`. Si el usuario hace doble-click muy rápido entre `setLoading(true)` y el `await`, podría colar un segundo request. En React 18 con batching esto es improbable, pero en modos concurrentes o con clicks muy rápidos podría pasar. |

---

## 2. Edge cases no manejados

| # | Edge case | Descripción | Impacto |
|---|-----------|-------------|---------|
| **E1** | **Check-in futuro lejano** | El usuario puede poner `fecha_checkin` en el año 2099. No hay límite máximo. Pydantic acepta cualquier `date`. | Bajo — hotel interno, pero podría ensuciar la DB con datos basura. |
| **E2** | **Check-in = hoy pero hora ya pasada** | No hay manejo de horas. Si el check-in es "hoy" y son las 23:50, técnicamente es válido pero el check-out mañana daría 1 noche. Correcto matemáticamente pero quizá no deseado operativamente. | Bajo |
| **E3** | **Espacios en blanco en nombre** | El backend sanitiza múltiples espacios (línea 37 del schema), pero el frontend no. Si el usuario escribe `"Juan   Perez"`, se envía así. El backend lo corrige, pero el usuario ve el texto sin corregir en el form. | Bajo — inconsistencia visual |
| **E4** | **Nacionalidad no en catálogo** | El frontend carga nacionalidades del backend, pero si la API falla, solo muestra `['Honduras']`. Si el huésped es de otro país, no puede ser registrado. El backend acepta cualquier string (no valida contra catálogo). | Medio |
| **E5** | **Habitación asignada a dos registros simultáneos** | No hay verificación de que una habitación no esté ya ocupada en las fechas dadas. Dos registros pueden asignar la misma habitación en fechas solapadas. | Alto — inconsistencia operativa |
| **E6** | **Número de personas inconsistente con habitaciones** | Se puede poner 1 habitación y 20 personas, o 4 habitaciones y 1 persona. No hay validación cruzada. | Bajo-Medio |
| **E7** | **Factura_digits con ceros a la izquierda** | El usuario puede poner `0000` y técnicamente pasa la validación regex `/^\d{4}$/`. La factura sería `000-001-01-00010000`. Si el prefijo cambia en el futuro, el formato fijo en el frontend queda desacoplado del backend. | Medio |
| **E8** | **Total con más de 2 decimales** | El input `type="number"` con `step="0.01"` intenta prevenir más de 2 decimales, pero el usuario puede pegar un valor con 4 decimales. El backend usa `Decimal` con `decimal_places=2` y lo redondearía/truncaría (dependiendo del contexto). | Bajo |
| **E9** | **Procedencia = Nacionalidad "Honduras" pero no es departamento** | Si la nacionalidad es Honduras, procedencia muestra solo departamentos. Pero si nacionalidad es "Honduras" y procedencia se deja vacío, la validación lo rechaza. OK. Pero si nacionalidad = "Honduras" y el usuario escribe a mano un valor en procedencia (imposible porque es `<select>`, no input), no hay problema. | N/A |
| **E10** | **GET /api/registros sin filtros ni paginación efectiva** | El default `limit=100`. Si hay 10,000 registros, solo se devuelven 100. No hay indicación de total ni metadata de paginación en la respuesta. El frontend no implementa paginación infinita ni "cargar más". Esto es más un problema del listado que del form, pero impacta la experiencia si el form es parte de un flujo mayor. | Medio |
| **E11** | **PUT sin `habitaciones_ids` deja el campo `nombre_habitacion` inconsistente** | Si un PUT cambia `nombre_habitacion` pero no `habitaciones_ids`, el campo `nombre_habitacion` se actualiza pero las habitaciones relacionadas (`RegistroHabitacion`) mantienen los nombres viejos. Hay divergencia entre `registro.nombre_habitacion` y `registro.habitaciones[0].habitacion.nombre`. | Alto |

---

## 3. Problemas de UX

| # | Problema | Ubicación | Descripción | Severidad |
|---|----------|-----------|-------------|------------|
| **UX1** | **Falta de indicador de carga al inicializar** | `CaptureForm.jsx:44-57` | Las nacionalidades y habitaciones se cargan asíncronamente. Si la red es lenta, los `<select>` de habitaciones aparecen vacíos sin indicación de que están cargando. | Alta |
| **UX2** | **El campo de habitación no muestra feedback de carga** | `CaptureForm.jsx:391-409` | Si `habitaciones` está vacío (aún cargando), los selects muestran solo "Seleccione..." sin opciones, lo que parece un error. | Alta |
| **UX3** | **El mensaje de "noches" usa un glifo Unicode que puede no renderizarse** | `CaptureForm.jsx:283` | `&#9790;` es el código decimal del carácter `☾`. En algunos sistemas/fuentes esto renderiza como un cuadrado o un carácter chino. | Baja |
| **UX4** | **No hay confirmación antes de submit** | `CaptureForm.jsx:456-470` | El botón "Registrar Huesped" ejecuta el POST inmediatamente. En un entorno de hotel donde un error puede significar perder datos, sería bueno un paso de revisión. | Media |
| **UX5** | **No hay guardado local (draft)** | `CaptureForm.jsx` | Si el usuario llena 10 campos y recarga la página accidentalmente, pierde todo. No hay `localStorage` ni `sessionStorage` para preservar el draft. | Media |
| **UX6** | **El formulario se resetea completamente tras éxito** | `CaptureForm.jsx:183` | `setForm(initialForm)` limpia todo. Si el recepcionista quiere registrar otro huésped con datos similares (misma nacionalidad, misma procedencia), tiene que re-llenar todo. | Media |
| **UX7** | **Select de nacionalidad es gigante si hay 100+ países** | `CaptureForm.jsx:347-351` | Un `<select>` nativo con 200 opciones es muy difícil de navegar. Sería mejor un input con autocomplete o búsqueda. | Media |
| **UX8** | **Errores de validación desaparecen al corregir pero no hay confirmación visual** | `CaptureForm.jsx:83` | Cuando un campo se corrige, el borde pasa de rojo a normal instantáneamente. No hay animación ni checkmark que confirme que el campo ya es válido. | Baja |
| **UX9** | **El campo factura muestra el prefijo fijo muy pegado al input** | `CaptureForm.jsx:234-251` | Visualmente, el prefijo `000-001-01-0001` está en una caja gris pegada al input. En mobile (< 400px) este prefijo ocupa ~50% del ancho, dejando poco espacio para los 4 dígitos. | Media |
| **UX10** | **El Numpad no está integrado al form** | `Numpad.jsx` | `Numpad.jsx` existe como componente pero `CaptureForm.jsx` no lo importa. Es código muerto en el contexto del form. Si la intención es usarlo para `total`, falta implementarlo. | Media |
| **UX11** | **No hay atajos de teclado para navegar el form** | `CaptureForm.jsx` | Los campos no tienen `tabIndex` explícito y no hay shortcuts tipo Ctrl+Enter para submit. La navegación depende del orden del DOM (que es correcto, los date inputs y selects siguen orden lógico), pero no se puede saltar rápidamente entre secciones. | Baja |
| **UX12** | **Validación en tiempo real vs al submit** | `CaptureForm.jsx:123-158` | La validación solo se ejecuta en `handleSubmit`. No hay validación on-blur ni on-change. El usuario solo ve errores después de clickear "Registrar Huesped", lo cual es frustrante si hay 5 campos con error. | Media |
| **UX13** | **`type="number"` inputs muestran controles de spinner nativos** | `CaptureForm.jsx:417,427` | Los inputs de "Personas" y "Total (L)" muestran las flechitas arriba/abajo del navegador. En "Personas", si el min es 1 y el usuario clickea la flecha hacia abajo, baja a 0 (si el navegador lo permite) o se queda en 1, lo cual es comportamiento inconsistente entre navegadores. | Baja |

---

## 4. Issues de seguridad

| # | Issue | Ubicación | Descripción | Severidad |
|---|-------|-----------|-------------|------------|
| **S1** | **Sin autenticación/autorización** | Todo el stack | La app no tiene auth. Cualquier persona en la red interna puede hacer POST/PUT/DELETE a `/api/registros/`. En el contexto de "app interna de hotel" esto puede ser aceptable, pero debe documentarse como riesgo. Si la red WiFi del hotel es compartida con huéspedes, un huésped podría modificar registros. | **Alta** |
| **S2** | **Sin rate limiting** | `registros.py` | No hay límites de requests. Un actor malicioso (o un script buggeado) podría bombardear el endpoint POST y llenar la DB con registros basura. | Media |
| **S3** | **CORS no verificado** | `api.js` | `fetch` a `API_BASE` sin configuración explícita de CORS. Si el backend no tiene CORS middleware correctamente configurado, podría permitir requests cross-origin maliciosos desde otras webs si un empleado visita un sitio comprometido en la misma red. | Media |
| **S4** | **Datos sensibles en WebSocket broadcast** | `registros.py:126-129, 264-267, 285-288` | El WebSocket transmite TODOS los campos del registro (nombre, identidad, total, método de pago) a TODOS los clientes conectados. Si hay clientes WebSocket no autorizados (ej: un huésped que descubrió el endpoint), reciben datos de otros huéspedes. | **Alta** |
| **S5** | **Validación insuficiente de `numero_identidad` en PUT** | `registros.py:212-269`, `schemas/registro.py:104-148` | `RegistroUpdate` tiene el `@field_validator("numero_identidad")` que limpia el string, pero no tiene el `@model_validator("after")` que cruza tipo_identidad con numero_identidad como sí lo tiene `RegistroBase`. Un PUT puede enviar `tipo_identidad: "ID HN"` con `numero_identidad: "abc"` y Pydantic lo acepta. | Media |
| **S6** | **SQL Injection: Bajo riesgo** | `registros.py` | SQLAlchemy ORM con parámetros bindeados (`ilike(f"%{nombre}%")`) es seguro contra SQL injection tradicional. Sin embargo, el patrón `ilike(f"%{user_input}%")` es vulnerable a ataques de denegación de servicio con patrones maliciosos (`%`, `_`) que pueden hacer queries extremadamente lentas (LIKE DoS). | Baja-Media |
| **S7** | **XSS: nombre_cliente y otros campos de texto** | `CaptureForm.jsx` | React por defecto escapa texto renderizado en JSX, así que `{form.nombre_cliente}` está protegido. Pero si en el futuro se usa `dangerouslySetInnerHTML` en otro componente para mostrar estos datos, habría XSS. No es un bug actual, pero es un riesgo a documentar. | Baja |
| **S8** | **CSRF: sin tokens** | `api.js` | No se usan tokens CSRF. Como no hay cookies de sesión (sin auth), el riesgo es bajo. Pero si en el futuro se agrega autenticación con cookies, sería necesario implementar CSRF protection. | Baja (por ahora) |
| **S9** | **Validación de `total`: sin límite superior realista** | `schemas/registro.py:27` | `max_digits=10` permite totales de hasta 99,999,999.99. Para un hotel esto es excesivo y podría usarse para introducir datos absurdos. No hay validación de negocio (ej: total máximo por noche × noches). | Baja |
| **S10** | **`numero_factura` no validado como único en DB** | `models/registro.py:12` | No hay `unique=True` en la columna `numero_factura`. Dos registros pueden tener la misma factura. | Alta |

---

## 5. Recomendaciones priorizadas

### ⚡ Quick Wins (bajo esfuerzo, alto impacto)

1. **Agregar `UNIQUE` constraint en `numero_factura`**  
   `models/registro.py:12`: `numero_factura = Column(String(20), unique=True, nullable=False)`  
   *Previene facturas duplicadas.*

2. **Limpiar `feedback` al editar cualquier campo**  
   `CaptureForm.jsx:66`: Agregar `setFeedback(null)` en `updateField`.  
   *El mensaje de error viejo no persiste.*

3. **Mostrar estado de carga en selects de catálogos**  
   Agregar `loading` state para `habitaciones` y mostrar "Cargando..." en los selects mientras `habitaciones.length === 0`.  
   *Elimina confusión cuando la red es lenta.*

4. **Agregar validación on-blur**  
   Validar cada campo al perder el foco (`onBlur`), mostrando errores inmediatamente.  
   *Reduce frustración: el usuario ve errores antes de submit.*

5. **Persistir draft en `localStorage`**  
   Guardar `form` en `localStorage` en cada cambio, restaurar al montar. Limpiar tras éxito.  
   *Previene pérdida de datos por recarga accidental.*

6. **Prevenir doble submit con flag sincrónico**  
   Usar `useRef` para un flag `submitting` que se setea a `true` ANTES del `await`, no dependiendo del estado asíncrono `loading`.

### 🔧 Cambios medianos (moderado esfuerzo)

7. **Validar disponibilidad de habitaciones por fechas**  
   En el backend, antes de crear/actualizar, verificar que las habitaciones no estén ocupadas en `[checkin, checkout)`. Devolver 409 Conflict si hay solapamiento.  
   *Previene overbooking.*

8. **Agregar autenticación mínima (API key o Basic Auth)**  
   Aunque sea app interna, un secreto compartido en el header (`X-API-Key`) añade una capa básica. También habilita proteger el WebSocket.

9. **Proteger WebSocket: filtrar datos broadcast**  
   No enviar `numero_identidad` ni `total` en el broadcast, o solo enviar a clientes autenticados.  
   *Mitiga fuga de datos sensibles.*

10. **Reimplementar `RegistroUpdate` con herencia de `RegistroBase`**  
    Que `RegistroUpdate` herede validaciones completas (identidad, fechas, noches) de `RegistroBase`.  
    *Elimina la inconsistencia donde PUT no valida tipo_identidad vs numero_identidad.*

11. **Agregar paginación con metadata en GET `/api/registros`**  
    Devolver `total`, `page`, `limit` en la respuesta.  
    *El frontend puede mostrar "Mostrando 100 de 520 registros".*

12. **Reemplazar `<select>` de nacionalidad por input con autocomplete**  
    Usar un combobox/datalist o un componente como `react-select` para manejar 100+ opciones.  
    *Mejora drásticamente la UX del campo nacionalidad.*

### 🏗️ Cambios mayores (alto esfuerzo, planning requerido)

13. **Rate limiting en FastAPI**  
    Usar `slowapi` o middleware similar para limitar requests por IP a endpoints POST/PUT/DELETE.

14. **Sistema de turnos / recepción multi-usuario**  
    Si hay múltiples recepcionistas, el número de factura debería generarse server-side (autoincremental) en vez de ser ingresado manualmente, para evitar colisiones.

15. **Integrar Numpad al campo Total**  
    Implementar el `Numpad.jsx` como input method alternativo para el campo `total`, con toggle entre teclado normal y numpad. Esto es especialmente útil en tablets del hotel.

16. **Revisión de consistencia `nombre_habitacion` vs `habitaciones` en PUT**  
    Si se actualiza `nombre_habitacion` sin `habitaciones_ids`, el campo queda inconsistente. Habría que: (a) sincronizar automáticamente, o (b) rechazar PUTs que actualicen uno sin el otro.

17. **Tests de integración**  
    No hay tests visibles en el repositorio. Agregar tests para:
    - Validación de formulario (jest + React Testing Library)
    - Flujo completo de API (pytest + httpx contra FastAPI)
    - Casos de borde: facturas duplicadas, fechas inválidas, habitaciones inexistentes.

---

## Resumen ejecutivo

| Categoría | Count | Criticidad |
|-----------|-------|------------|
| Bugs alta | 4 | Facturas duplicadas, IDs string→int, PUT inconsistente, validación duplicados confusa |
| Bugs media | 6 | Catálogos silenciosos, feedback no limpiado, etc. |
| Bugs baja | 4 | Math.round, inputMode, etc. |
| Edge cases | 11 | Overbooking es el más grave |
| UX issues | 13 | Carga sin feedback y pérdida de draft son los más impactantes |
| Seguridad | 10 | Sin auth, WebSocket leak, y missing UNIQUE en factura son críticos |

**Prioridad absoluta inmediata:**  
1. Agregar `UNIQUE` constraint en `numero_factura` (previene corrupción de datos).  
2. Proteger el WebSocket (fuga de datos personales).  
3. Agregar validación de disponibilidad de habitaciones (previene overbooking).
