const API_BASE = import.meta.env.PROD ? '' : '';

async function request(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const msg = errData.detail || errData.message || `Error ${res.status}`;
    throw new Error(msg);
  }

  // 204 No Content — no body to parse
  if (res.status === 204) return null;

  return res.json();
}

// Registros — GET ahora devuelve { items, total, page, limit, offset }
export const getRegistros = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      query.append(key, val);
    }
  });
  const qs = query.toString();
  return request(`/api/registros/${qs ? `?${qs}` : ''}`);
};

export const getRegistro = (id) =>
  request(`/api/registros/${id}`);

export const createRegistro = (data) =>
  request('/api/registros/', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const updateRegistro = (id, data) =>
  request(`/api/registros/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });

export const deleteRegistro = (id) =>
  request(`/api/registros/${id}`, {
    method: 'DELETE',
  }).then(() => true);

// Count
export const getRegistrosCount = () =>
  request('/api/registros/count');

// Estadísticas
export const getEstadisticasResumen = () =>
  request('/api/estadisticas/resumen');

export const getMetodoPago = () =>
  request('/api/estadisticas/metodo-pago');

export const getTendenciaMensual = (meses = 12) =>
  request(`/api/estadisticas/tendencia-mensual?meses=${meses}`);

// Catálogos
export const getNacionalidades = () =>
  request('/api/catalogos/nacionalidades');

export const getHabitaciones = () =>
  request('/api/catalogos/habitaciones');
