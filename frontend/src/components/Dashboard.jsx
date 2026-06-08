import { useState, useEffect } from 'react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

const API_BASE = '/api/estadisticas';

const DONA_COLORS = [
  '#9B7B3A', '#C4A35A', '#8B6914', '#D4B87A', '#1a1a2e',
  '#2d2d44', '#5C4A1E', '#A68B40', '#736028', '#E8D5A3',
];

function aggregateTop10(data, keyLabel, keyValue) {
  if (!data || data.length === 0) return { labels: [], values: [] };
  const sorted = [...data].sort((a, b) => (b[keyValue] ?? 0) - (a[keyValue] ?? 0));
  const top10 = sorted.slice(0, 10);
  const rest = sorted.slice(10);
  const labels = top10.map((item) => String(item[keyLabel] ?? ''));
  const values = top10.map((item) => Number(item[keyValue] ?? 0));
  if (rest.length > 0) {
    const restTotal = rest.reduce((sum, item) => sum + Number(item[keyValue] ?? 0), 0);
    labels.push('Otros');
    values.push(restTotal);
  }
  return { labels, values };
}

export default function Dashboard() {
  const [procedencia, setProcedencia] = useState(null);
  const [habitaciones, setHabitaciones] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`${API_BASE}/procedencia`).then((r) => r.json()),
      fetch(`${API_BASE}/habitaciones`).then((r) => r.json()),
    ])
      .then(([procData, habData]) => {
        if (cancelled) return;
        setProcedencia(procData.data || []);
        setHabitaciones(habData.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const procedenciaData = aggregateTop10(procedencia, 'procedencia', 'total');
  const habitacionesData = (habitaciones || [])
    .map((h) => ({ nombre: String(h.nombre ?? ''), total: Number(h.total ?? 0) }))
    .sort((a, b) => a.total - b.total)
    .slice(0, 10);

  const doughnutChartData = {
    labels: procedenciaData.labels,
    datasets: [
      {
        data: procedenciaData.values,
        backgroundColor: procedenciaData.labels.map(
          (_, i) => DONA_COLORS[i % DONA_COLORS.length]
        ),
        borderColor: '#ffffff',
        borderWidth: 2,
      },
    ],
  };

  const barChartData = {
    labels: habitacionesData.map((h) => h.nombre),
    datasets: [
      {
        label: 'Usos',
        data: habitacionesData.map((h) => h.total),
        backgroundColor: '#9B7B3A',
        borderColor: '#7D622E',
        borderWidth: 1,
        borderRadius: 4,
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          padding: 14,
          usePointStyle: true,
          pointStyleWidth: 10,
          font: { family: 'system-ui, sans-serif', size: 12 },
          color: '#444',
        },
      },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
            const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
            return ` ${ctx.label}: ${ctx.parsed} (${pct}%)`;
          },
        },
      },
    },
  };

  const barOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => ` ${ctx.raw} registro${ctx.raw !== 1 ? 's' : ''}`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: { stepSize: 1, font: { family: 'system-ui, sans-serif' } },
        grid: { color: '#e5e7eb' },
      },
      y: {
        ticks: { font: { family: 'system-ui, sans-serif', size: 11 } },
        grid: { display: false },
      },
    },
  };

  if (loading) {
    return (
      <div className="mx-auto px-3 py-8 sm:px-4 sm:py-12 max-w-5xl text-center text-dark/50">
        Cargando estadisticas...
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto px-3 py-8 sm:px-4 sm:py-12 max-w-5xl">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-red-700 text-sm">
          Error al cargar estadisticas: {error}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto px-3 py-4 sm:px-4 sm:py-6 max-w-6xl">
      <h1 className="text-xl sm:text-2xl font-semibold text-dark tracking-tight mb-4">
        Panel de Estadisticas
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Doughnut - Procedencia */}
        <div className="bg-white border border-gray-150 rounded-2xl shadow-sm p-4 sm:p-6">
          <h2 className="text-base sm:text-lg font-semibold text-dark mb-4">
            Procedencia de Huespedes
          </h2>
          <div className="relative w-full" style={{ height: 360 }}>
            {procedenciaData.values.length > 0 ? (
              <Doughnut data={doughnutChartData} options={doughnutOptions} />
            ) : (
              <div className="flex items-center justify-center h-full text-dark/40 text-sm">
                Sin datos disponibles
              </div>
            )}
          </div>
        </div>

        {/* Bar - Habitaciones */}
        <div className="bg-white border border-gray-150 rounded-2xl shadow-sm p-4 sm:p-6">
          <h2 className="text-base sm:text-lg font-semibold text-dark mb-4">
            Habitaciones mas utilizadas
          </h2>
          <div className="relative w-full" style={{ height: 360 }}>
            {habitacionesData.length > 0 ? (
              <Bar data={barChartData} options={barOptions} />
            ) : (
              <div className="flex items-center justify-center h-full text-dark/40 text-sm">
                Sin datos disponibles
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
