import { useState, useEffect, useCallback, useReducer, useRef } from 'react';
import useWebSocket from '../useWebSocket';
import { getRegistros, getRegistrosCount, getHabitaciones } from '../api';
import EditModal from './EditModal';
import DeleteModal from './DeleteModal';

function registrosReducer(state, action) {
  switch (action.type) {
    case 'SET': return action.payload;
    case 'INSERT_FRONT': {
      if (state.find((r) => r.id === action.payload.id)) return state;
      return [action.payload, ...state];
    }
    case 'UPDATE':
      return state.map((r) => r.id === action.payload.id ? { ...r, ...action.payload } : r);
    case 'DELETE':
      return state.filter((r) => r.id !== action.payload);
    default:
      return state;
  }
}

const METODO_LABELS = { Efectivo: 'EF', Tarjeta: 'TJ', Transferencia: 'TR' };
const METODO_COLORS = { Efectivo: 'bg-green-100 text-green-700', Tarjeta: 'bg-blue-100 text-blue-700', Transferencia: 'bg-purple-100 text-purple-700' };

const PER_PAGE = 4;

const EMPTY_FILTROS = { nombre: '', identidad: '', checkin: '', habitacion: '' };

const hasFiltros = (f) => !!(f.nombre || f.identidad || f.checkin || f.habitacion);

export default function AdminPanel() {
  const [registros, dispatch] = useReducer(registrosReducer, []);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editRegistro, setEditRegistro] = useState(null);
  const [deleteRegistro, setDeleteRegistro] = useState(null);

  // Filtros
  const [filtros, setFiltros] = useState(EMPTY_FILTROS);
  const [orden, setOrden] = useState('desc');
  const filtrosRef = useRef(EMPTY_FILTROS);
  const debounceRef = useRef(null);
  const [habitaciones, setHabitaciones] = useState([]);

  const handleWsMessage = useCallback((data) => {
    switch (data.tipo) {
      case 'nuevo_registro':
        dispatch({ type: 'INSERT_FRONT', payload: data.registro });
        setTotalCount((c) => c + 1);
        break;
      case 'registro_actualizado':
        dispatch({ type: 'UPDATE', payload: data.registro });
        break;
      case 'registro_eliminado':
        dispatch({ type: 'DELETE', payload: data.registro_id });
        setTotalCount((c) => Math.max(0, c - 1));
        break;
    }
  }, []);

  const { connected } = useWebSocket(handleWsMessage);

  const totalPages = Math.max(1, Math.ceil(totalCount / PER_PAGE));

  const loadPage = useCallback((p, fOverride) => {
    const f = fOverride !== undefined ? fOverride : filtrosRef.current;
    const pageNum = Math.max(1, p);
    setLoading(true);
    const offset = (pageNum - 1) * PER_PAGE;
    const params = { limit: PER_PAGE, offset, orden };
    if (f.nombre) params.nombre = f.nombre;
    if (f.identidad) params.identidad = f.identidad;
    if (f.checkin) params.checkin = f.checkin;
    if (f.habitacion) params.habitacion = f.habitacion;

    const promises = [getRegistros(params)];
    if (!hasFiltros(f)) {
      promises.push(getRegistrosCount());
    }

    Promise.all(promises)
      .then(([data, count]) => {
        // data ahora es { items, total, page, limit, offset }
        const items = data?.items || [];
        dispatch({ type: 'SET', payload: items });
        if (!hasFiltros(f)) {
          // Usar total del backend cuando no hay filtros
          setTotalCount(data?.total || 0);
        } else {
          // With filters: usar total del backend
          setTotalCount(data?.total || 0);
        }
        setPage(pageNum);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Keep filtrosRef in sync
  useEffect(() => { filtrosRef.current = filtros; }, [filtros]);

  // Fetch habitaciones for filter dropdown
  useEffect(() => {
    getHabitaciones()
      .then((data) => setHabitaciones((data && data.habitaciones) || []))
      .catch(() => setHabitaciones([]));
  }, []);

  useEffect(() => { loadPage(1); }, []);

  // Filter handlers
  const applyFiltros = useCallback((newFiltros) => {
    setFiltros(newFiltros);
    filtrosRef.current = newFiltros;
    loadPage(1, newFiltros);
  }, [loadPage]);

  const handleTextFilter = useCallback((field, value) => {
    const newFiltros = { ...filtrosRef.current, [field]: value };
    setFiltros(newFiltros);
    filtrosRef.current = newFiltros;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadPage(1, newFiltros);
    }, 300);
  }, [loadPage]);

  const handleTextKeyDown = useCallback((e, field) => {
    if (e.key === 'Enter') {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      loadPage(1, filtrosRef.current);
    }
  }, [loadPage]);

  const handleImmediateFilter = useCallback((field, value) => {
    const newFiltros = { ...filtrosRef.current, [field]: value };
    setFiltros(newFiltros);
    filtrosRef.current = newFiltros;
    loadPage(1, newFiltros);
  }, [loadPage]);

  const clearFilters = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    applyFiltros(EMPTY_FILTROS);
  }, [applyFiltros]);

  const fmtDate = (d) => {
    if (!d) return '—';
    // Parse YYYY-MM-DD as local date to avoid UTC offset displacement
    const [y, m, day] = d.split('-');
    const date = new Date(+y, m - 1, +day);
    return date.toLocaleDateString('es-HN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const fmtMoney = (v) => {
    const n = parseFloat(v);
    if (isNaN(n)) return '—';
    return `L ${n.toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">

      {/* ─── Header compacto (Dashboard style) ─── */}
      <div className="flex-shrink-0 px-2 sm:px-3 pt-1.5 pb-1.5 flex items-center justify-between border-b border-dark/5">
        <div>
          <h1 className="text-sm font-semibold text-dark tracking-tight uppercase">
            Hotel Príncipe · Administración
          </h1>
          <p className="text-[10px] text-dark/40 tracking-wider mt-0.5">
            Gestión de registros en tiempo real
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-widest text-dark/40 font-semibold">
            {totalCount} registros
          </span>
          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 border
            ${connected ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-600'}`}>
            <span className={`w-1.5 h-1.5 ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
            {connected ? 'Conectado' : 'Desconectado'}
          </span>
        </div>
      </div>

      {/* ─── Filters (compact, Dashboard aesthetic) ─── */}
      <div className="flex-shrink-0 px-2 sm:px-3 pt-1.5 pb-1 border-b border-dark/5">
        <div className="flex flex-col sm:flex-row gap-1.5 sm:gap-2 items-stretch sm:items-end flex-wrap">
          {/* Nombre */}
          <div className="flex-1 min-w-0">
            <label className="label-capture">Nombre</label>
            <input
              type="text"
              placeholder="Buscar por nombre..."
              value={filtros.nombre}
              onChange={(e) => handleTextFilter('nombre', e.target.value)}
              onKeyDown={(e) => handleTextKeyDown(e, 'nombre')}
              className="w-full px-2.5 py-1.5 text-sm bg-[#FBFAF7] border border-b-2 border-gray-200 text-dark placeholder:text-dark/30 focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors"
            />
          </div>
          {/* Identidad */}
          <div className="flex-1 min-w-0">
            <label className="label-capture">Identidad</label>
            <input
              type="text"
              placeholder="ID / Pasaporte..."
              value={filtros.identidad}
              onChange={(e) => handleTextFilter('identidad', e.target.value)}
              onKeyDown={(e) => handleTextKeyDown(e, 'identidad')}
              className="w-full px-2.5 py-1.5 text-sm bg-[#FBFAF7] border border-b-2 border-gray-200 text-dark placeholder:text-dark/30 focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors"
            />
          </div>
          {/* Check-in */}
          <div className="sm:w-36 flex-shrink-0">
            <label className="label-capture">Check‑in</label>
            <input
              type="date"
              value={filtros.checkin}
              onChange={(e) => handleImmediateFilter('checkin', e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm bg-[#FBFAF7] border border-b-2 border-gray-200 text-dark focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors"
            />
          </div>
          {/* Habitación */}
          <div className="sm:w-36 flex-shrink-0">
            <label className="label-capture">Habitación</label>
            <select
              value={filtros.habitacion}
              onChange={(e) => handleImmediateFilter('habitacion', e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm bg-[#FBFAF7] border border-b-2 border-gray-200 text-dark focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 12 12%27><path fill=%27%239B7B3A%27 d=%27M6 8L1 3h10z%27/></svg>')] bg-no-repeat bg-[right_8px_center] bg-[length:10px] pr-7"
            >
              <option value="">Todas</option>
              {habitaciones.map((h) => (
                <option key={h.id} value={h.nombre}>{h.nombre}</option>
              ))}
            </select>
          </div>
          {/* Orden */}
          <div className="sm:w-32 flex-shrink-0">
            <label className="label-capture">Orden</label>
            <select
              value={orden}
              onChange={(e) => {
                const newOrden = e.target.value;
                setOrden(newOrden);
                // "Más antiguo" → última página; "Más reciente" → primera
                const targetPage = newOrden === 'asc' ? totalPages : 1;
                loadPage(targetPage, filtrosRef.current);
              }}
              className="w-full px-2.5 py-1.5 text-sm bg-[#FBFAF7] border border-b-2 border-gray-200 text-dark focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 12 12%27><path fill=%27%239B7B3A%27 d=%27M6 8L1 3h10z%27/></svg>')] bg-no-repeat bg-[right_8px_center] bg-[length:10px] pr-7"
            >
              <option value="desc">Más reciente</option>
              <option value="asc">Más antiguo</option>
            </select>
          </div>
          {/* Clear */}
          <div className="flex items-end sm:self-end">
            <button
              onClick={clearFilters}
              className="btn-capture btn-secondary text-[11px] px-3 py-1.5"
            >
              Limpiar filtros
            </button>
          </div>
        </div>
      </div>

      {/* ─── Content area (scrollable internally) ─── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 sm:px-3 pt-1.5 pb-1.5">

        {/* Loading */}
        {loading && (
          <div className="h-full flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-dark/40">
              <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span className="text-xs uppercase tracking-widest">Cargando registros...</span>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-center justify-center py-16">
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-xs">
              Error: {error}
            </div>
          </div>
        )}

        {/* Empty */}
        {!loading && !error && registros.length === 0 && (
          <div className="h-full flex items-center justify-center">
            <div className="text-center text-dark/40">
              <p className="text-2xl mb-1">📋</p>
              <p className="text-xs uppercase tracking-widest">Sin registros</p>
              <p className="text-[10px] mt-1 text-dark/25">Los registros aparecerán aquí en tiempo real</p>
            </div>
          </div>
        )}

        {!loading && registros.length > 0 && (
          <>
            {/* Mobile: cards */}
            <div className="sm:hidden space-y-1.5">
              {registros.map((r) => (
                <div key={r.id} className="bg-white border border-dark/5 p-3 space-y-1.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-sm font-bold text-dark">{r.numero_factura}</span>
                      <span className={`ml-2 inline-block text-[10px] font-semibold px-2 py-0.5
                        ${r.estado_registro === 'Completado' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                        {r.estado_registro}
                      </span>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 ${METODO_COLORS[r.metodo_pago] || 'bg-gray-100'}`}>
                      {METODO_LABELS[r.metodo_pago] || r.metodo_pago}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-dark">{r.nombre_cliente}</p>
                    <p className="text-xs text-gray-500">{r.nacionalidad} &middot; {r.procedencia}</p>
                    {r.tipo_identidad && (
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        {r.tipo_identidad}: {r.numero_identidad}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>{fmtDate(r.fecha_checkin)} → {fmtDate(r.fecha_checkout)}</span>
                    <span className="text-dark font-semibold">{r.noches}n</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-dark/5">
                    <span className="text-xs text-gray-500">{r.habitaciones?.join(' + ') || r.nombre_habitacion} &middot; {r.numero_personas}p</span>
                    <span className="font-bold text-dark">{fmtMoney(r.total)}</span>
                  </div>
                  <div className="flex gap-1.5 pt-1.5">
                    <button onClick={() => setEditRegistro(r)}
                      className="flex-1 btn-capture btn-secondary text-[11px] px-2 py-1.5">
                      Editar
                    </button>
                    <button onClick={() => setDeleteRegistro(r)}
                      className="flex-1 text-[11px] px-2 py-1.5 text-red-600 hover:text-white border border-red-200 hover:bg-red-500 font-semibold uppercase tracking-wider transition-colors active:scale-95">
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: table */}
            <div className="hidden sm:block bg-white border border-dark/5">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-dark/10 bg-gray-50/50">
                      <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Factura</th>
                      <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Huésped</th>
                      <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Estadía</th>
                      <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Habitación</th>
                      <th className="text-right px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Total</th>
                      <th className="text-center px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Estado</th>
                      <th className="text-center px-4 py-2.5 text-[10px] font-semibold text-dark/50 uppercase tracking-wider">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registros.map((r, i) => (
                      <tr key={r.id} className={`border-b border-dark/5 hover:bg-amber-50/30 transition-colors ${i % 2 === 0 ? 'bg-white' : 'bg-[#F7F4EF]/40'}`}>
                        <td className="px-4 py-2.5">
                          <span className="font-mono text-sm font-semibold text-dark">{r.numero_factura}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-dark">{r.nombre_cliente}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{r.nacionalidad} &middot; {r.procedencia}</p>
                          {r.tipo_identidad && (
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              {r.tipo_identidad}: {r.numero_identidad}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="text-dark text-xs">{fmtDate(r.fecha_checkin)} → {fmtDate(r.fecha_checkout)}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{r.noches} noches &middot; {r.numero_personas}p</p>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="text-dark text-xs">{r.habitaciones?.join(' + ') || r.nombre_habitacion}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span className="font-semibold text-dark">{fmtMoney(r.total)}</span>
                          <p className="text-[10px] text-gray-400 mt-0.5">{r.metodo_pago}</p>
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`inline-block text-[10px] font-semibold px-2 py-0.5
                            ${r.estado_registro === 'Completado' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                            {r.estado_registro}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => setEditRegistro(r)}
                              className="btn-capture btn-secondary text-[11px] px-2.5 py-1">
                              Editar
                            </button>
                            <button onClick={() => setDeleteRegistro(r)}
                              className="text-[11px] px-2.5 py-1 text-red-600 hover:text-white hover:bg-red-500 border border-red-200 font-semibold uppercase tracking-wider transition-colors active:scale-95">
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Paginación */}
        {!loading && totalCount > PER_PAGE && (
          <div className="flex items-center justify-center gap-3 pt-2 pb-1">
            <button
              onClick={() => loadPage(page - 1)}
              disabled={page <= 1}
              className="btn-capture btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              ← Anterior
            </button>
            <span className="text-xs text-dark/50 font-medium uppercase tracking-wider">
              Pág. {page} de {totalPages}
            </span>
            <button
              onClick={() => loadPage(page + 1)}
              disabled={page >= totalPages}
              className="btn-capture btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Siguiente →
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      {editRegistro && (
        <EditModal
          registro={editRegistro}
          onClose={() => setEditRegistro(null)}
          onUpdated={(updated) => dispatch({ type: 'UPDATE', payload: updated })}
        />
      )}
      {deleteRegistro && (
        <DeleteModal
          registro={deleteRegistro}
          onClose={() => setDeleteRegistro(null)}
          onDeleted={(id) => dispatch({ type: 'DELETE', payload: id })}
        />
      )}
    </div>
  );
}
