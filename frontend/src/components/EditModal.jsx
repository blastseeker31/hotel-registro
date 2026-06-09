import { useState, useEffect, useMemo, useRef } from 'react';
import { updateRegistro, getNacionalidades, getHabitaciones } from '../api';

const DEPARTAMENTOS_HN = [
  'Atlántida', 'Colón', 'Comayagua', 'Copán', 'Cortés', 'Choluteca',
  'El Paraíso', 'Francisco Morazán', 'Gracias a Dios', 'Intibucá',
  'Islas de la Bahía', 'La Paz', 'Lempira', 'Ocotepeque', 'Olancho',
  'Santa Bárbara', 'Valle', 'Yoro',
];

const METODOS_PAGO = ['Efectivo', 'Tarjeta', 'Transferencia'];
const ESTADOS = ['Completado', 'Anulado'];
const TIPOS_IDENTIDAD = [
  { value: '', label: 'Sin identidad' },
  { value: 'ID HN', label: 'ID HN (13 dígitos)' },
  { value: 'RTN HN', label: 'RTN HN (14 dígitos)' },
  { value: 'Pasaporte', label: 'Pasaporte' },
  { value: 'ID Extranjera', label: 'ID Extranjera' },
];

// ─── ComboBox para nacionalidad ────────────────────────────────────────────
const NacionalidadComboBox = ({ options, value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    if (isOpen) setSearch(value || '');
  }, [isOpen, value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = search
    ? options.filter((opt) => opt.toLowerCase().includes(search.toLowerCase()))
    : options;

  const select = (opt) => {
    onChange(opt);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
        placeholder="Buscar nacionalidad..."
        value={isOpen ? search : (value || '')}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => { setSearch(e.target.value); if (!isOpen) setIsOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setIsOpen(false);
          else if (e.key === 'Enter' && filtered.length > 0 && isOpen) select(filtered[0]);
        }}
        onBlur={() => setTimeout(() => {
          if (!containerRef.current?.contains(document.activeElement)) setIsOpen(false);
        }, 150)}
      />
      {isOpen && filtered.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {filtered.map((opt) => (
            <button key={opt} type="button"
              className={`w-full text-left px-3 py-2 text-sm hover:bg-gold/10 ${opt === value ? 'bg-gold/10 text-gold font-semibold' : 'text-dark'}`}
              onMouseDown={(e) => { e.preventDefault(); select(opt); }}>
              {opt}
            </button>
          ))}
        </div>
      )}
      {isOpen && filtered.length === 0 && search && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-sm text-dark/50">Sin resultados</div>
      )}
    </div>
  );
};

export default function EditModal({ registro, onClose, onUpdated }) {
  const [form, setForm] = useState({});
  const [nacionalidades, setNacionalidades] = useState([]);
  const [habitaciones, setHabitaciones] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});

  // Mapa nombre → id para resolver habitaciones existentes
  const habNameToId = useMemo(() => {
    const map = {};
    habitaciones.forEach((h) => { map[h.nombre] = h.id; });
    return map;
  }, [habitaciones]);

  useEffect(() => {
    const factura = registro.numero_factura || '';
    const m = factura.match(/\d{4}$/);

    // Resolver habitaciones existentes a IDs
    const habitacionesReg = registro.habitaciones || [];
    const habitacionesIds = habitacionesReg.length > 0
      ? habitacionesReg.map((nombre) => String(habNameToId[nombre] || '')).filter(Boolean)
      : registro.nombre_habitacion
        ? [String(habNameToId[registro.nombre_habitacion] || '')].filter(Boolean)
        : [''];

    setForm({
      factura_digits: m ? m[0] : '',
      fecha_checkin: registro.fecha_checkin ? registro.fecha_checkin.split('T')[0] : '',
      fecha_checkout: registro.fecha_checkout ? registro.fecha_checkout.split('T')[0] : '',
      nombre_cliente: registro.nombre_cliente || '',
      tipo_identidad: registro.tipo_identidad || '',
      numero_identidad: registro.numero_identidad || '',
      nacionalidad: registro.nacionalidad || 'Honduras',
      procedencia: registro.procedencia || '',
      cantidad_habitaciones: String(Math.max(1, habitacionesIds.length)),
      habitaciones_ids: habitacionesIds.length > 0 ? habitacionesIds : [''],
      numero_personas: String(registro.numero_personas || 1),
      total: registro.total != null ? String(registro.total) : '',
      metodo_pago: registro.metodo_pago || 'Efectivo',
      estado: registro.estado_registro || 'Completado',
    });
  }, [registro, habNameToId]);

  useEffect(() => {
    getNacionalidades()
      .then((d) => {
        const list = d.nacionalidades || d || [];
        setNacionalidades(['Honduras', ...list.filter((n) => n !== 'Honduras')]);
      })
      .catch(() => {});
    getHabitaciones()
      .then((d) => setHabitaciones(d.habitaciones || d || []))
      .catch(() => {});
  }, []);

  const noches =
    form.fecha_checkin && form.fecha_checkout
      ? Math.max(0, Math.round(
          (new Date(form.fecha_checkout) - new Date(form.fecha_checkin)) / 86400000
        ))
      : 0;

  const updateField = (f, v) => {
    setForm((prev) => {
      const next = { ...prev, [f]: v };
      if (f === 'tipo_identidad' && v !== prev.tipo_identidad) {
        next.numero_identidad = '';
      }
      if (f === 'cantidad_habitaciones') {
        const cant = parseInt(v) || 1;
        const current = prev.habitaciones_ids || [''];
        if (cant > current.length) {
          next.habitaciones_ids = [...current, ...Array(cant - current.length).fill('')];
        } else {
          next.habitaciones_ids = current.slice(0, cant);
        }
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, [f]: undefined }));
  };

  const updateHabitacion = (index, value) => {
    setForm((prev) => {
      const ids = [...(prev.habitaciones_ids || [''])];
      ids[index] = value;
      return { ...prev, habitaciones_ids: ids };
    });
    setErrors((prev) => ({ ...prev, [`hab_${index}`]: undefined }));
  };

  const idPlaceholder = () => {
    switch (form.tipo_identidad) {
      case 'ID HN': return '0101199500123';
      case 'RTN HN': return '01011995001234';
      case 'Pasaporte': return 'AB123456';
      case 'ID Extranjera': return 'A12345678';
      default: return '';
    }
  };

  const idMaxLength = () => {
    switch (form.tipo_identidad) {
      case 'ID HN': return 13;
      case 'RTN HN': return 14;
      default: return 50;
    }
  };

  const idInputMode = () => {
    switch (form.tipo_identidad) {
      case 'ID HN':
      case 'RTN HN':
        return 'numeric';
      default:
        return 'text';
    }
  };

  const validate = () => {
    const e = {};
    if (!/^\d{4}$/.test(form.factura_digits)) e.factura_digits = 'Exactamente 4 digitos';
    if (!form.fecha_checkin) e.fecha_checkin = 'Requerido';
    if (!form.fecha_checkout) e.fecha_checkout = 'Requerido';
    if (form.fecha_checkin && form.fecha_checkout && noches <= 0)
      e.fecha_checkout = 'Debe ser posterior al check-in';
    if (!form.nombre_cliente || form.nombre_cliente.trim().length < 3)
      e.nombre_cliente = 'Minimo 3 caracteres';
    if (form.tipo_identidad && !form.numero_identidad)
      e.numero_identidad = 'Requerido si selecciona tipo de identidad';
    if (form.tipo_identidad === 'ID HN' && form.numero_identidad && form.numero_identidad.replace(/\D/g, '').length !== 13)
      e.numero_identidad = 'ID HN debe tener 13 digitos';
    if (form.tipo_identidad === 'RTN HN' && form.numero_identidad && form.numero_identidad.replace(/\D/g, '').length !== 14)
      e.numero_identidad = 'RTN HN debe tener 14 digitos';
    (form.habitaciones_ids || []).forEach((hid, i) => {
      if (!hid) {
        e[`hab_${i}`] = 'Seleccione una habitación';
      } else {
        const dupes = form.habitaciones_ids.filter((x, j) => x === hid && j < i);
        if (dupes.length > 0) {
          e[`hab_${i}`] = 'Habitación duplicada';
        }
      }
    });
    if (!form.nacionalidad) e.nacionalidad = 'Requerido';
    if (!form.procedencia) e.procedencia = 'Requerido';
    if (!form.numero_personas || parseInt(form.numero_personas) < 1)
      e.numero_personas = 'Minimo 1';
    if (!form.total || parseFloat(form.total) <= 0)
      e.total = 'Debe ser mayor a 0';
    if (!form.metodo_pago) e.metodo_pago = 'Requerido';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setError(null);
    try {
      const updated = await updateRegistro(registro.id, {
        numero_factura: `000-001-01-0001${form.factura_digits}`,
        fecha_checkin: form.fecha_checkin || undefined,
        fecha_checkout: form.fecha_checkout || undefined,
        nombre_cliente: form.nombre_cliente.trim(),
        tipo_identidad: form.tipo_identidad || undefined,
        numero_identidad: form.numero_identidad.replace(/[-\s]/g, '').toUpperCase() || undefined,
        nacionalidad: form.nacionalidad,
        procedencia: form.procedencia,
        habitaciones_ids: form.habitaciones_ids.map(Number),
        numero_personas: parseInt(form.numero_personas),
        total: parseFloat(form.total),
        metodo_pago: form.metodo_pago,
        estado: form.estado,
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const inputCls = (name) =>
    `w-full px-3.5 py-3 bg-white border rounded-lg text-sm text-dark placeholder:text-gray-400 
     outline-none transition-colors
     ${errors[name] ? 'border-red-400 focus:border-red-500 ring-1 ring-red-200' 
                    : 'border-gray-250 focus:border-gold'}`;

  const selectCls = (name) =>
    `${inputCls(name)} pr-8 bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23999%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_10px_center] bg-no-repeat`;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[3vh] overflow-y-auto">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-dark px-5 py-4 rounded-t-2xl flex items-center justify-between z-10">
          <h3 className="text-white text-base sm:text-lg font-semibold tracking-tight">
            Editar Registro
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1 -mr-1">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-5 space-y-3.5">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
          )}

          {/* Estado */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">Estado</label>
            <div className="grid grid-cols-2 gap-2">
              {ESTADOS.map((s) => (
                <button key={s} type="button"
                  onClick={() => updateField('estado', s)}
                  className={`py-2.5 px-3 rounded-lg text-sm font-medium border transition-all active:scale-95
                    ${form.estado === s
                      ? s === 'Completado' 
                        ? 'bg-emerald-600 text-white border-emerald-600' 
                        : 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-dark/70 border-gray-200 hover:border-gray-300'}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Factura */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Factura <span className="text-red-500">*</span>
            </label>
            <div className="flex">
              <span className="inline-flex items-center px-3 py-3 bg-gray-100 border border-r-0 border-gray-250 rounded-l-lg text-gray-400 font-mono text-xs">
                000-001-01-0001
              </span>
              <input type="text" inputMode="numeric" pattern="[0-9]*"
                value={form.factura_digits}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                  updateField('factura_digits', v);
                }}
                maxLength={4}
                className={`${inputCls('factura_digits')} rounded-l-none font-mono text-base tracking-[0.3em] text-center`} />
            </div>
            {errors.factura_digits && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.factura_digits}</p>}
          </div>

          {/* Fechas */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Check-in <span className="text-red-500">*</span>
              </label>
              <input type="date" value={form.fecha_checkin}
                onChange={(e) => updateField('fecha_checkin', e.target.value)}
                className={inputCls('fecha_checkin')} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Check-out <span className="text-red-500">*</span>
              </label>
              <input type="date" value={form.fecha_checkout}
                onChange={(e) => updateField('fecha_checkout', e.target.value)}
                className={inputCls('fecha_checkout')} />
            </div>
          </div>

          {/* Noches */}
          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50/50 border border-amber-200/60 rounded-lg text-sm">
            <span className="text-amber-600">&#9790;</span>
            <span className="text-dark/60">Noches:</span>
            <span className="text-dark font-bold ml-auto">{noches}</span>
          </div>

          {/* Nombre */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Nombre <span className="text-red-500">*</span>
            </label>
            <input type="text" value={form.nombre_cliente}
              onChange={(e) => updateField('nombre_cliente', e.target.value)}
              className={inputCls('nombre_cliente')} />
          </div>

          {/* Tipo Identidad + Numero */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Tipo de Identidad
            </label>
            <select value={form.tipo_identidad}
              onChange={(e) => updateField('tipo_identidad', e.target.value)}
              className={selectCls('tipo_identidad')}>
              {TIPOS_IDENTIDAD.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          {form.tipo_identidad && (
            <div>
              <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Numero de {form.tipo_identidad} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode={idInputMode()}
                value={form.numero_identidad}
                onChange={(e) => {
                  let v = e.target.value;
                  if (form.tipo_identidad === 'ID HN' || form.tipo_identidad === 'RTN HN') {
                    v = v.replace(/\D/g, '');
                  }
                  updateField('numero_identidad', v);
                }}
                placeholder={idPlaceholder()}
                maxLength={idMaxLength()}
                className={inputCls('numero_identidad')}
              />
              {errors.numero_identidad && (
                <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.numero_identidad}</p>
              )}
            </div>
          )}

          {/* Nacionalidad */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Nacionalidad <span className="text-red-500">*</span>
            </label>
            <NacionalidadComboBox
              options={nacionalidades}
              value={form.nacionalidad}
              onChange={(val) => updateField('nacionalidad', val)}
            />
          </div>

          {/* Procedencia */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Procedencia <span className="text-red-500">*</span>
            </label>
            <select value={form.procedencia}
              onChange={(e) => updateField('procedencia', e.target.value)}
              className={selectCls('procedencia')}>
              <option value="">Seleccione...</option>
              <optgroup label="Departamentos de Honduras">
                {DEPARTAMENTOS_HN.map((d) => (<option key={d} value={d}>{d}</option>))}
              </optgroup>
              <optgroup label="Paises">
                {nacionalidades.filter((n) => n !== 'Honduras').map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Cantidad de habitaciones */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Cantidad de habitaciones <span className="text-red-500">*</span>
            </label>
            <select value={form.cantidad_habitaciones}
              onChange={(e) => updateField('cantidad_habitaciones', e.target.value)}
              className={selectCls('cantidad_habitaciones')}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={String(n)}>{n}</option>
              ))}
            </select>
          </div>

          {/* Selectores dinámicos */}
          {(form.habitaciones_ids || []).map((hid, i) => (
            <div key={i}>
              <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Habitacion {i + 1} <span className="text-red-500">*</span>
              </label>
              <select
                value={hid}
                onChange={(e) => updateHabitacion(i, e.target.value)}
                className={selectCls(`hab_${i}`)}>
                <option value="">Seleccione...</option>
                {habitaciones.map((h) => (
                  <option key={h.id} value={String(h.id)}>{h.nombre}</option>
                ))}
              </select>
              {errors[`hab_${i}`] && (
                <p className="text-red-500 text-[11px] mt-1 ml-1">{errors[`hab_${i}`]}</p>
              )}
            </div>
          ))}

          {/* Personas + Total */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Personas <span className="text-red-500">*</span>
              </label>
              <input type="number" inputMode="numeric" min="1"
                value={form.numero_personas}
                onChange={(e) => updateField('numero_personas', e.target.value)}
                className={inputCls('numero_personas')} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Total (L) <span className="text-red-500">*</span>
              </label>
              <input type="number" inputMode="decimal" step="0.01" min="0.01"
                value={form.total}
                onChange={(e) => updateField('total', e.target.value)}
                placeholder="0.00"
                className={inputCls('total')} />
            </div>
          </div>

          {/* Metodo pago */}
          <div>
            <label className="block text-[11px] font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Metodo de Pago <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {METODOS_PAGO.map((m) => (
                <button key={m} type="button"
                  onClick={() => updateField('metodo_pago', m)}
                  className={`py-2.5 px-2 rounded-lg text-xs font-medium border transition-all active:scale-95
                    ${form.metodo_pago === m
                      ? 'bg-gold text-white border-gold'
                      : 'bg-white text-dark/70 border-gray-200 hover:border-gold/40'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl text-sm transition-colors"
              style={{ minHeight: 48 }}>
              Cancelar
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 py-3 bg-gold hover:bg-gold-light text-white font-bold rounded-xl text-sm transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm"
              style={{ minHeight: 48 }}>
              {loading ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
