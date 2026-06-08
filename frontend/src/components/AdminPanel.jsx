import { useState, useEffect, useCallback, useReducer, useRef } from 'react';
import { Link } from 'react-router-dom';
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
        dispatch({ type: 'SET', payload: data || [] });
        if (!hasFiltros(f)) {
          setTotalCount(count);
        } else {
          // With filters: if fewer than PER_PAGE results, that's the last page
          const hasMore = (data?.length || 0) === PER_PAGE;
          const filteredCount = (pageNum - 1) * PER_PAGE + (data?.length || 0);
          setTotalCount(hasMore ? filteredCount + 1 : filteredCount);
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
    <div className="mx-auto px-3 py-4 sm:px-4 sm:py-6 max-w-6xl">
      {/* Header */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-150 overflow-hidden mb-4">
        <div className="bg-dark px-5 py-4 sm:px-6 sm:py-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-white text-lg sm:text-xl font-semibold tracking-tight">
              Hotel Principe — Administracion
            </h1>
            <p className="text-gray-400 text-xs sm:text-sm mt-0.5">
              Gestion de registros en tiempo real
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/dashboard"
              className="text-xs font-medium px-3 py-1.5 rounded-full bg-gold/80 text-white hover:bg-gold transition-colors">
              Dashboard
            </Link>
            <span className="bg-white/10 text-white text-xs font-medium px-3 py-1.5 rounded-full">
              {totalCount} registros
            </span>
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full
              ${connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'}`} />
              {connected ? 'Conectado' : 'Desconectado'}
            </span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-150 overflow-hidden mb-4">
        <div className="bg-gray-50/50 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 items-stretch sm:items-end flex-wrap">
            {/* Nombre */}
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-semibold text-dark/50 uppercase tracking-wide mb-1">Nombre</label>
              <input
                type="text"
                placeholder="Buscar por nombre..."
                value={filtros.nombre}
                onChange={(e) => handleTextFilter('nombre', e.target.value)}
                onKeyDown={(e) => handleTextKeyDown(e, 'nombre')}
                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-colors"
                style={{ minHeight: 44 }}
              />
            </div>
            {/* Identidad */}
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-semibold text-dark/50 uppercase tracking-wide mb-1">Identidad</label>
              <input
                type="text"
                placeholder="ID / Pasaporte..."
                value={filtros.identidad}
                onChange={(e) => handleTextFilter('identidad', e.target.value)}
                onKeyDown={(e) => handleTextKeyDown(e, 'identidad')}
                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-colors"
                style={{ minHeight: 44 }}
              />
            </div>
            {/* Check-in */}
            <div className="sm:w-40 flex-shrink-0">
              <label className="block text-[10px] font-semibold text-dark/50 uppercase tracking-wide mb-1">Check‑in</label>
              <input
                type="date"
                value={filtros.checkin}
                onChange={(e) => handleImmediateFilter('checkin', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-colors"
                style={{ minHeight: 44 }}
              />
            </div>
            {/* Habitación */}
            <div className="sm:w-44 flex-shrink-0">
              <label className="block text-[10px] font-semibold text-dark/50 uppercase tracking-wide mb-1">Habitación</label>
              <select
                value={filtros.habitacion}
                onChange={(e) => handleImmediateFilter('habitacion', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-colors appearance-none"
                style={{ minHeight: 44 }}
              >
                <option value="">Todas</option>
                {habitaciones.map((h) => (
                  <option key={h.id} value={h.nombre}>{h.nombre}</option>
                ))}
              </select>
            </div>
            {/* Orden */}
            <div className="sm:w-32 flex-shrink-0">
              <label className="block text-[10px] font-semibold text-dark/50 uppercase tracking-wide mb-1">Orden</label>
              <select
                value={orden}
                onChange={(e) => {
                  const newOrden = e.target.value;
                  setOrden(newOrden);
                  // "Más antiguo" → última página; "Más reciente" → primera
                  const targetPage = newOrden === 'asc' ? totalPages : 1;
                  loadPage(targetPage, filtrosRef.current);
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-colors appearance-none"
                style={{ minHeight: 44 }}
              >
                <option value="desc">Más reciente</option>
                <option value="asc">Más antiguo</option>
              </select>
            </div>
            {/* Clear */}
            <div className="flex items-end sm:self-end">
              <button
                onClick={clearFilters}
                className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-dark/60 hover:text-dark bg-white border border-gray-200 hover:bg-gray-100 rounded-lg transition-colors active:scale-95"
                style={{ minHeight: 44, minWidth: 44 }}
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading && (
        <div className="flex items-center justify-center py-20 text-gray-400 text-sm">
          <svg className="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Cargando...
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm mb-4">{error}</div>
      )}

      {!loading && !error && registros.length === 0 && (
        <div className="text-center py-20 text-gray-400">
          <p className="text-lg font-medium">Sin registros</p>
          <p className="text-sm mt-1">Los registros apareceran aqui en tiempo real</p>
        </div>
      )}

      {!loading && registros.length > 0 && (
        <>
          {/* Mobile: cards */}
          <div className="sm:hidden space-y-3">
            {registros.map((r) => (
              <div key={r.id} className="bg-white rounded-xl shadow-sm border border-gray-150 p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-sm font-bold text-dark">{r.numero_factura}</span>
                    <span className={`ml-2 inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full
                      ${r.estado_registro === 'Completado' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {r.estado_registro}
                    </span>
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${METODO_COLORS[r.metodo_pago] || 'bg-gray-100'}`}>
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
                <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                  <span className="text-xs text-gray-500">{r.habitaciones?.join(' + ') || r.nombre_habitacion} &middot; {r.numero_personas}p</span>
                  <span className="font-bold text-dark">{fmtMoney(r.total)}</span>
                </div>
                <div className="flex gap-2 pt-2">
                  <button onClick={() => setEditRegistro(r)}
                    className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition-colors active:scale-95">
                    Editar
                  </button>
                  <button onClick={() => setDeleteRegistro(r)}
                    className="flex-1 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold rounded-lg transition-colors active:scale-95">
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden sm:block bg-white rounded-2xl shadow-sm border border-gray-150 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Factura</th>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Huesped</th>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Estadia</th>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Habitacion</th>
                    <th className="text-right px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Total</th>
                    <th className="text-center px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Estado</th>
                    <th className="text-center px-5 py-3.5 text-xs font-semibold text-dark/60 uppercase tracking-wide">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {registros.map((r, i) => (
                    <tr key={r.id} className={`border-b border-gray-50 hover:bg-amber-50/30 transition-colors ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-sm font-semibold text-dark">{r.numero_factura}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-dark">{r.nombre_cliente}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{r.nacionalidad} &middot; {r.procedencia}</p>
                        {r.tipo_identidad && (
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            {r.tipo_identidad}: {r.numero_identidad}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-dark text-xs">{fmtDate(r.fecha_checkin)} → {fmtDate(r.fecha_checkout)}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{r.noches} noches &middot; {r.numero_personas}p</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="text-dark text-xs">{r.habitaciones?.join(' + ') || r.nombre_habitacion}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="font-semibold text-dark">{fmtMoney(r.total)}</span>
                        <p className="text-[10px] text-gray-400 mt-0.5">{r.metodo_pago}</p>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span className={`inline-block text-[10px] font-semibold px-2.5 py-1 rounded-full
                          ${r.estado_registro === 'Completado' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                          {r.estado_registro}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button onClick={() => setEditRegistro(r)}
                            className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-dark hover:bg-gray-100 rounded-lg transition-colors">
                            Editar
                          </button>
                          <button onClick={() => setDeleteRegistro(r)}
                            className="px-3 py-1.5 text-xs font-medium text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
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

      {/* Paginacion */}
      {!loading && totalCount > PER_PAGE && (
        <div className="flex items-center justify-center gap-4 mt-4">
          <button
            onClick={() => loadPage(page - 1)}
            disabled={page <= 1}
            className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-dark/70 
                       hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            style={{ minHeight: 40, minWidth: 44 }}>
            ← Anterior
          </button>
          <span className="text-sm text-dark/60 font-medium">
            Página {page} de {totalPages}
          </span>
          <button
            onClick={() => loadPage(page + 1)}
            disabled={page >= totalPages}
            className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-dark/70 
                       hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            style={{ minHeight: 40, minWidth: 44 }}>
            Siguiente →
          </button>
        </div>
      )}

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
