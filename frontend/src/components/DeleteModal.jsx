import { useState, useEffect } from 'react';
import { deleteRegistro } from '../api';

export default function DeleteModal({ registro, onClose, onDeleted }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const handleDelete = async () => {
    setLoading(true);
    setError(null);
    try {
      await deleteRegistro(registro.id);
      onDeleted(registro.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        {/* Header */}
        <div className="bg-red-600 px-5 py-4">
          <h3 className="text-white text-base font-semibold tracking-tight">Confirmar Eliminacion</h3>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
          )}

          <div className="bg-red-50 border border-red-200 rounded-xl p-4">
            <p className="text-dark text-sm leading-relaxed">
              Esta seguro de eliminar el registro{' '}
              <span className="font-mono font-bold text-red-700">{registro.numero_factura || '—'}</span>
              {' '}de{' '}
              <span className="font-semibold">{registro.nombre_cliente || '—'}</span>?
            </p>
            <p className="text-red-600 text-xs mt-2 font-medium">
              Esta accion no se puede deshacer.
            </p>
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={onClose} disabled={loading}
              className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl text-sm transition-colors disabled:opacity-50"
              style={{ minHeight: 48 }}>
              Cancelar
            </button>
            <button type="button" onClick={handleDelete} disabled={loading}
              className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-sm transition-colors disabled:opacity-50 active:scale-[0.98]"
              style={{ minHeight: 48 }}>
              {loading ? 'Eliminando...' : 'Eliminar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
