import { useState, useEffect, useMemo, useRef } from 'react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Filler } from 'chart.js';
import { Doughnut, Bar, Line } from 'react-chartjs-2';
import { getRegistrosCount, getEstadisticasResumen, getMetodoPago, getTendenciaMensual } from '../api';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Filler);

const DASHBOARD_PASSWORD = '01165';
const AUTH_KEY = 'dashboard_auth';

const API_BASE = '/api/estadisticas';

// ─── Paletas por sección ─────────────────────────────────────────────────────
// Slate/Blue — KPIs generales
const SLATE   = '#334155';
const BLUE_500 = '#3B82F6';
const BLUE_600 = '#2563EB';
const BLUE_50  = '#EFF6FF';

// Emerald/Green — Ocupación
const EMERALD_500 = '#10B981';
const EMERALD_600 = '#059669';
const EMERALD_50  = '#ECFDF5';
const EMERALD_400 = '#34D399';

// Amber — Revenue / Financiero
const AMBER_500 = '#F59E0B';
const AMBER_600 = '#D97706';
const AMBER_50  = '#FFFBEB';

// Violet — Geografía / Procedencia
const VIOLET_500 = '#8B5CF6';
const VIOLET_600 = '#7C3AED';
const VIOLET_400 = '#A78BFA';
const VIOLET_50  = '#F5F3FF';

// Rose — para gráficos secundarios
const ROSE_500  = '#F43F5E';
const ROSE_400  = '#FB7185';
const SKY_400   = '#38BDF8';
const SKY_500   = '#0EA5E9';

const DARK      = '#0F172A';
const DARK_60   = 'rgba(15,23,42,0.6)';
const DARK_40   = 'rgba(15,23,42,0.4)';

// Colores para doughnut de métodos de pago
const PAYMENT_COLORS = [AMBER_500, VIOLET_500, EMERALD_500, SKY_500, ROSE_500];

// Colores para doughnut de procedencia
const GEO_COLORS = [
  VIOLET_500, VIOLET_400, '#7C3AED', '#6D28D9', '#5B21B6',
  '#8B5CF6', '#A78BFA', '#C4B5FD', '#4C1D95', '#DDD6FE',
  '#7E22CE', '#9333EA', '#3B0764', '#9F7AEA', '#B794F4',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function aggregateTop(data, keyLabel, keyValue, topN = 10) {
  if (!data || data.length === 0) return { labels: [], values: [] };
  const sorted = [...data].sort((a, b) => (b[keyValue] ?? 0) - (a[keyValue] ?? 0));
  const top = sorted.slice(0, topN);
  const rest = sorted.slice(topN);
  const labels = top.map((item) => String(item[keyLabel] ?? ''));
  const values = top.map((item) => Number(item[keyValue] ?? 0));
  if (rest.length > 0) {
    labels.push('Otros');
    values.push(rest.reduce((sum, item) => sum + Number(item[keyValue] ?? 0), 0));
  }
  return { labels, values };
}

function formatCurrency(n) {
  if (n == null) return '—';
  return Number(n).toLocaleString('es-HN', { style: 'currency', currency: 'LPS', minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatPct(n) {
  if (n == null) return '—';
  return `${Number(n).toFixed(1)}%`;
}

// ─── KPI Card — Nuevos colores por tipo ─────────────────────────────────────
function KpiCard({ icon, label, value, sub, color = BLUE_500, bgColor = BLUE_50 }) {
  return (
    <div
      className="bg-white border shadow-sm px-2 sm:px-3 py-2 sm:py-2.5 flex items-center gap-2 sm:gap-2.5 transition-all duration-200 hover:shadow-md"
      style={{ borderColor: `${color}18` }}
    >
      <div
        className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg"
        style={{ backgroundColor: bgColor }}
      >
        <span className="text-sm">{icon}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-widest text-dark/40 font-semibold leading-tight">
          {label}
        </p>
        <p className="text-base sm:text-lg font-bold text-dark leading-tight truncate" style={{ color: color }}>
          {value ?? '—'}
        </p>
        {sub !== undefined && (
          <p className="text-[10px] text-dark/50 leading-tight mt-0.5">{sub}</p>
        )}
      </div>
    </div>
  );
}

// ─── Section Card wrapper ─────────────────────────────────────────────────────
function SectionCard({ title, subtitle, accentColor = '#94A3B8', accentBg = '#F1F5F9', children, className = '' }) {
  return (
    <div className={`bg-white border shadow-sm flex flex-col min-h-0 overflow-hidden ${className}`}
      style={{ borderColor: `${accentColor}18` }}
    >
      <div className="flex-shrink-0 flex items-center justify-between px-2 pt-2 pb-1">
        <div className="flex items-center gap-1.5">
          <div className="w-1 h-3 rounded-full" style={{ backgroundColor: accentColor }} />
          <h2 className="text-[10px] uppercase tracking-widest text-dark/50 font-semibold">
            {title}
          </h2>
        </div>
        {subtitle && <span className="text-[9px] text-dark/30">{subtitle}</span>}
      </div>
      <div className="flex-1 min-h-0 px-1.5 pb-1.5">
        {children}
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function Dashboard() {
  const [procedencia, setProcedencia] = useState(null);
  const [habitaciones, setHabitaciones] = useState(null);
  const [totalRegistros, setTotalRegistros] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [metodoPago, setMetodoPago] = useState(null);
  const [tendencia, setTendencia] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ─── Auth state ──────────────────────────────────────────────────────────
  const [authenticated, setAuthenticated] = useState(() => {
    return sessionStorage.getItem(AUTH_KEY) === 'true';
  });
  const [authModalVisible, setAuthModalVisible] = useState(!sessionStorage.getItem(AUTH_KEY));
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState(false);
  const [authShake, setAuthShake] = useState(false);
  const [authFadeOut, setAuthFadeOut] = useState(false);
  const passwordRef = useRef(null);

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    if (password === DASHBOARD_PASSWORD) {
      sessionStorage.setItem(AUTH_KEY, 'true');
      setAuthFadeOut(true);
      setTimeout(() => {
        setAuthenticated(true);
        setAuthModalVisible(false);
      }, 400);
    } else {
      setAuthError(true);
      setAuthShake(true);
      setPassword('');
      setTimeout(() => setAuthShake(false), 500);
      setTimeout(() => setAuthError(false), 2500);
      passwordRef.current?.focus();
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`${API_BASE}/procedencia`).then((r) => r.json()),
      fetch(`${API_BASE}/habitaciones`).then((r) => r.json()),
      getRegistrosCount().catch(() => null),
      getEstadisticasResumen().catch(() => null),
      getMetodoPago().catch(() => null),
      getTendenciaMensual(12).catch(() => null),
    ])
      .then(([procData, habData, countData, resumenData, metodoData, tendenciaData]) => {
        if (cancelled) return;
        setProcedencia(procData.data || []);
        setHabitaciones(habData.data || []);
        setTotalRegistros(typeof countData === 'number' ? countData : countData?.total ?? null);
        setResumen(resumenData?.data || null);
        setMetodoPago(metodoData?.data || []);
        setTendencia(tendenciaData?.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  // ─── Datos derivados ────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const proc = procedencia || [];
    const hab  = habitaciones || [];

    const sortedProc = [...proc].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
    const topProc = sortedProc[0]?.procedencia ?? '—';
    const topProcPct = sortedProc.length > 0
      ? ((sortedProc[0]?.total ?? 0) / sortedProc.reduce((s, x) => s + (x.total ?? 0), 0) * 100).toFixed(0)
      : null;

    const sortedHab = [...hab].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
    const topHab = sortedHab[0]?.nombre ?? '—';
    const totalUsosHab = hab.reduce((s, h) => s + (h.total ?? 0), 0);

    return { topProc, topProcPct, topHab, totalUsosHab, sortedProc, sortedHab };
  }, [procedencia, habitaciones]);

  // ─── Chart: Procedencia (Doughnut, violet palette) ────────────────────────
  const procChartData = useMemo(() => {
    const { labels, values } = aggregateTop(procedencia, 'procedencia', 'total', 8);
    if (labels.length === 0) return null;
    return {
      labels,
      datasets: [{
        data: values,
        backgroundColor: labels.map((_, i) => GEO_COLORS[i % GEO_COLORS.length]),
        borderColor: '#ffffff',
        borderWidth: 2,
        hoverBorderWidth: 3,
      }],
    };
  }, [procedencia]);

  // ─── Chart: Método de pago (Doughnut, amber palette) ─────────────────────
  const paymentChartData = useMemo(() => {
    if (!metodoPago || metodoPago.length === 0) return null;
    return {
      labels: metodoPago.map((m) => m.metodo),
      datasets: [{
        data: metodoPago.map((m) => m.total),
        backgroundColor: metodoPago.map((_, i) => PAYMENT_COLORS[i % PAYMENT_COLORS.length]),
        borderColor: '#ffffff',
        borderWidth: 2,
        hoverBorderWidth: 3,
      }],
    };
  }, [metodoPago]);

  // ─── Chart: Habitaciones más usadas (Bar horizontal, emerald) ────────────
  const habChartData = useMemo(() => {
    if (!habitaciones) return null;
    const sorted = [...habitaciones]
      .map((h) => ({ nombre: String(h.nombre ?? ''), total: Number(h.total ?? 0) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
    if (sorted.length === 0) return null;
    return {
      labels: sorted.map((h) => h.nombre),
      datasets: [{
        label: 'Usos',
        data: sorted.map((h) => h.total),
        backgroundColor: sorted.map((_, i) => {
          const alpha = 1 - (i * 0.06);
          return `rgba(16,185,129,${alpha.toFixed(2)})`;
        }),
        borderColor: 'transparent',
        borderWidth: 0,
        borderRadius: 4,
      }],
    };
  }, [habitaciones]);

  // ─── Chart: Tendencia mensual (Line, amber + emerald) ────────────────────
  const tendenciaChartData = useMemo(() => {
    if (!tendencia || tendencia.length === 0) return null;
    const labels = tendencia.map((t) => {
      const [y, m] = t.mes.split('-');
      const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return `${meses[parseInt(m, 10) - 1]} ${y.slice(2)}`;
    });
    return {
      labels,
      datasets: [
        {
          label: 'Registros',
          data: tendencia.map((t) => t.total),
          borderColor: AMBER_500,
          backgroundColor: 'rgba(245,158,11,0.10)',
          borderWidth: 2,
          fill: true,
          tension: 0.4,
          pointBackgroundColor: AMBER_500,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y',
        },
        {
          label: 'Revenue (L)',
          data: tendencia.map((t) => t.revenue),
          borderColor: EMERALD_500,
          backgroundColor: 'transparent',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointBackgroundColor: EMERALD_500,
          pointRadius: 3,
          pointHoverRadius: 5,
          borderDash: [5, 3],
          yAxisID: 'y1',
        },
      ],
    };
  }, [tendencia]);

  // ─── Chart options ────────────────────────────────────────────────────────
  const doughnutOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    cutout: '60%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          padding: 6,
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 8,
          font: { family: 'system-ui, sans-serif', size: 9 },
          color: DARK_60,
          generateLabels: (chart) => {
            const data = chart.data;
            return data.labels.slice(0, 6).map((label, i) => ({
              text: String(label).length > 14 ? String(label).slice(0, 13) + '\u2026' : label,
              fillStyle: data.datasets[0].backgroundColor[i],
              strokeStyle: data.datasets[0].backgroundColor[i],
              lineWidth: 0,
              hidden: false,
              index: i,
              pointStyle: 'circle',
              rotation: 0,
            }));
          },
        },
      },
      tooltip: {
        backgroundColor: DARK,
        titleFont: { family: 'system-ui, sans-serif', size: 11 },
        bodyFont: { family: 'system-ui, sans-serif', size: 11 },
        callbacks: {
          label: (ctx) => {
            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
            const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
            return ` ${ctx.label}: ${ctx.parsed} (${pct}%)`;
          },
        },
      },
    },
  }), []);

  const barOptions = useMemo(() => ({
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: DARK,
        titleFont: { family: 'system-ui, sans-serif', size: 11 },
        bodyFont: { family: 'system-ui, sans-serif', size: 11 },
        callbacks: {
          label: (ctx) => ` ${ctx.raw} uso${ctx.raw !== 1 ? 's' : ''}`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: {
          stepSize: 1,
          font: { family: 'system-ui, sans-serif', size: 9 },
          color: DARK_60,
        },
        grid: { color: 'rgba(15,23,42,0.05)' },
        border: { display: false },
      },
      y: {
        ticks: {
          font: { family: 'system-ui, sans-serif', size: 9, weight: '500' },
          color: DARK_60,
          padding: 2,
        },
        grid: { display: false },
        border: { display: false },
      },
    },
  }), []);

  const lineOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          padding: 8,
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 8,
          font: { family: 'system-ui, sans-serif', size: 9 },
          color: DARK_60,
        },
      },
      tooltip: {
        backgroundColor: DARK,
        titleFont: { family: 'system-ui, sans-serif', size: 11 },
        bodyFont: { family: 'system-ui, sans-serif', size: 11 },
        callbacks: {
          label: (ctx) => {
            if (ctx.dataset.yAxisID === 'y1') {
              return ` Revenue: ${formatCurrency(ctx.parsed.y)}`;
            }
            return ` Registros: ${ctx.parsed.y}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { color: 'rgba(15,23,42,0.04)' },
        ticks: {
          font: { family: 'system-ui, sans-serif', size: 9 },
          color: DARK_60,
        },
        border: { display: false },
      },
      y: {
        type: 'linear',
        position: 'left',
        beginAtZero: true,
        grid: { color: 'rgba(15,23,42,0.04)' },
        ticks: {
          font: { family: 'system-ui, sans-serif', size: 9 },
          color: DARK_60,
        },
        border: { display: false },
      },
      y1: {
        type: 'linear',
        position: 'right',
        beginAtZero: true,
        grid: { drawOnChartArea: false },
        ticks: {
          font: { family: 'system-ui, sans-serif', size: 9 },
          color: EMERALD_500,
          callback: (val) => `${(val/1000).toFixed(0)}k`,
        },
        border: { display: false },
      },
    },
  }), []);

  // ─── RENDER ──────────────────────────────────────────────────────────────────
  // Always render the dashboard container so the navbar (in App.jsx) stays visible.
  // The password modal is an absolute overlay inside this container, covering only
  // the content area below the navbar.
  const showAuthModal = !authenticated && authModalVisible;
  const showLoading = !showAuthModal && loading;
  const showError = !showAuthModal && !loading && error;

  const tieneDatos = !showAuthModal && !loading && !error
    ? ((procedencia && procedencia.length > 0) || (habitaciones && habitaciones.length > 0))
    : false;
  const showEmpty = !showAuthModal && !loading && !error && !tieneDatos;

  return (
    <div className="h-full flex flex-col overflow-hidden max-w-4xl mx-auto bg-gray-50/50 relative">
      {/* ─── Password modal overlay — absolute within the dashboard container, NOT covering navbar ─── */}
      {showAuthModal && (
        <div
          className={`absolute inset-0 z-30 flex items-center justify-center ${authFadeOut ? 'animate-authFadeOut' : 'animate-authFadeIn'}`}
          style={{ backgroundColor: 'rgba(15,23,42,0.85)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
        >
          <div className="w-full max-w-sm mx-4">
            {/* Card */}
            <div className="bg-[#FBFAF7] border border-[#9B7B3A]/20 shadow-2xl">
              {/* Header */}
              <div className="px-6 pt-8 pb-4 text-center">
                <div className="flex justify-center mb-4">
                  <img
                    src="/logo.png"
                    alt="Hotel Príncipe"
                    className="h-16 w-16 object-contain"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                </div>
                <h2 className="text-sm font-semibold text-[#0F172A] uppercase tracking-[0.2em] mb-1">
                  Hotel Príncipe
                </h2>
                <p className="text-[10px] uppercase tracking-[0.15em] text-[#0F172A]/40 font-medium">
                  Panel de Administración
                </p>
              </div>

              {/* Divider */}
              <div className="border-t border-[#9B7B3A]/10" />

              {/* Body */}
              <div className="px-6 pt-5 pb-6">
                <p className="text-[11px] text-[#0F172A]/50 text-center mb-5 tracking-wide">
                  Acceso Restringido
                </p>

                <form onSubmit={handlePasswordSubmit}>
                  <div className="mb-4">
                    <label className="label-capture text-center w-full block" htmlFor="dashboard-password">
                      Contraseña
                    </label>
                    <input
                      ref={passwordRef}
                      id="dashboard-password"
                      type="password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); if (authError) setAuthError(false); }}
                      autoFocus
                      autoComplete="off"
                      className={`w-full input-cream border-0 border-b-2 px-0 py-2.5 text-sm text-[#0F172A] placeholder-[#0F172A]/25 tracking-[0.08em] text-center transition-all duration-200 outline-none ${authShake ? 'animate-authShake' : ''}`}
                      style={{
                        borderBottomColor: authError ? '#F43F5E' : 'rgba(15,23,42,0.12)',
                        backgroundColor: '#FBFAF7',
                      }}
                      placeholder="•••••"
                    />
                    {authError && (
                      <p className="text-[10px] text-[#F43F5E] text-center mt-2 animate-authFadeIn tracking-wide">
                        Contraseña incorrecta
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full btn-capture btn-primary py-2.5 text-xs tracking-[0.12em]"
                    disabled={password.length === 0}
                  >
                    Acceder
                  </button>
                </form>
              </div>

              {/* Footer */}
              <div className="border-t border-[#9B7B3A]/10 px-6 py-3 flex items-center justify-center">
                <span className="text-[9px] text-[#0F172A]/25 uppercase tracking-[0.1em]">
                  Sesión protegida
                </span>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#10B981] ml-2" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Loading ──────────────────────────────────────────────────────────── */}
      {showLoading && (
        <div className="h-full flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-dark/40">
            <svg className="animate-spin h-5 w-5" style={{ color: SLATE }} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-xs uppercase tracking-widest">Cargando métricas...</span>
          </div>
        </div>
      )}

      {/* ─── Error ─────────────────────────────────────────────────────────────── */}
      {showError && (
        <div className="h-full flex items-center justify-center px-4">
          <div className="bg-red-50 border border-red-200 p-4 text-red-700 text-xs max-w-sm text-center rounded-lg">
            Error al cargar estadísticas: {error}
          </div>
        </div>
      )}

      {/* ─── Empty state ──────────────────────────────────────────────────────── */}
      {showEmpty && (
        <div className="h-full flex items-center justify-center">
          <div className="text-center text-dark/40">
            <p className="text-2xl mb-1">📊</p>
            <p className="text-xs uppercase tracking-widest">Sin datos aún</p>
            <p className="text-[10px] mt-1 text-dark/25">Registra huéspedes para ver estadísticas</p>
          </div>
        </div>
      )}

      {/* ─── Header compacto ─── */}
      {!showAuthModal && !showLoading && !showError && !showEmpty && (
        <>
          <div className="flex-shrink-0 px-2 sm:px-3 pt-1.5 pb-1.5 flex items-center justify-between">
            <div>
              <h1 className="text-sm font-semibold text-dark tracking-tight uppercase">
                Dashboard · Hotel Príncipe
              </h1>
              <p className="text-[10px] text-dark/40 tracking-wider mt-0.5">
                Métricas de negocio en tiempo real
              </p>
            </div>
            {totalRegistros !== null && (
              <div className="text-right" style={{ color: SLATE }}>
                <p className="text-[10px] uppercase tracking-widest text-dark/30 font-semibold">Total Registros</p>
                <p className="text-lg font-bold" style={{ color: BLUE_600 }}>{totalRegistros.toLocaleString()}</p>
              </div>
            )}
          </div>

          {/* ─── KPI Cards — Slate/Blue palette ─── */}
          <div className="flex-shrink-0 px-2 sm:px-3 pb-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 sm:gap-1.5">
              <KpiCard
                icon="🏨"
                label="Ocupación"
                value={resumen ? formatPct(resumen.tasa_ocupacion) : '—'}
                sub={`${resumen?.habitaciones_usadas ?? '?'}/${resumen?.total_habitaciones ?? '29'} habs usadas`}
                color={EMERALD_600}
                bgColor={EMERALD_50}
              />
              <KpiCard
                icon="🌙"
                label="Promedio Noches"
                value={resumen?.promedio_noches != null ? Number(resumen.promedio_noches).toFixed(1) : '—'}
                sub="Estancia promedio"
                color={BLUE_600}
                bgColor={BLUE_50}
              />
              <KpiCard
                icon="👥"
                label="Personas/Registro"
                value={resumen?.promedio_personas != null ? Number(resumen.promedio_personas).toFixed(1) : '—'}
                sub="Promedio por check-in"
                color={SLATE}
                bgColor="#F1F5F9"
              />
              <KpiCard
                icon="💰"
                label="Revenue Total"
                value={resumen ? formatCurrency(resumen.revenue_total) : '—'}
                sub="Suma de facturación"
                color={AMBER_600}
                bgColor={AMBER_50}
              />
            </div>
          </div>

          {/* ─── Charts grid ─── */}
          <div className="flex-1 min-h-0 px-2 sm:px-3 pb-1.5">
            <div className="grid grid-cols-2 gap-1 sm:gap-1.5 h-full" style={{ gridTemplateRows: '1fr 1.2fr' }}>
              
              {/* ─── Método de Pago (Doughnut, amber) ─── */}
              <SectionCard title="Método de Pago" subtitle="Distribución" accentColor={AMBER_500}>
                {paymentChartData ? (
                  <div className="h-full relative">
                    <Doughnut data={paymentChartData} options={doughnutOptions} />
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-[10px] text-dark/30">Sin datos</div>
                )}
              </SectionCard>

              {/* ─── Procedencia (Doughnut, violet) ─── */}
              <SectionCard title="Procedencia" subtitle="Top orígenes" accentColor={VIOLET_500}>
                {procChartData ? (
                  <div className="h-full relative">
                    <Doughnut data={procChartData} options={doughnutOptions} />
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-[10px] text-dark/30">Sin datos</div>
                )}
              </SectionCard>

              {/* ─── Tendencia Mensual (Line chart, amber + emerald) ─── */}
              <SectionCard title="Tendencia Mensual" subtitle="12 meses" accentColor={AMBER_500}>
                {tendenciaChartData ? (
                  <div className="h-full relative">
                    <Line data={tendenciaChartData} options={lineOptions} />
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-[10px] text-dark/30">Cargando tendencia...</div>
                )}
              </SectionCard>

              {/* ─── Habitaciones Top (Bar horizontal, emerald) ─── */}
              <SectionCard title="Habitaciones Top" subtitle="Más usadas" accentColor={EMERALD_500}>
                {habChartData ? (
                  <div className="h-full relative">
                    <Bar data={habChartData} options={barOptions} />
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-[10px] text-dark/30">Sin datos</div>
                )}
              </SectionCard>

            </div>
          </div>
        </>
      )}
    </div>
  );
}
