import { useState, useEffect } from 'react';
import { getNacionalidades, getHabitaciones, createRegistro } from '../api';

const DEPARTAMENTOS_HN = [
  'Atlántida', 'Colón', 'Comayagua', 'Copán', 'Cortés', 'Choluteca',
  'El Paraíso', 'Francisco Morazán', 'Gracias a Dios', 'Intibucá',
  'Islas de la Bahía', 'La Paz', 'Lempira', 'Ocotepeque', 'Olancho',
  'Santa Bárbara', 'Valle', 'Yoro',
];

const METODOS_PAGO = ['Efectivo', 'Tarjeta', 'Transferencia'];
const TIPOS_IDENTIDAD = [
  { value: '', label: 'Sin identidad' },
  { value: 'ID HN', label: 'ID HN (13 dígitos)' },
  { value: 'RTN HN', label: 'RTN HN (14 dígitos)' },
  { value: 'Pasaporte', label: 'Pasaporte' },
  { value: 'ID Extranjera', label: 'ID Extranjera' },
];

const initialForm = {
  factura_digits: '',
  fecha_checkin: '',
  fecha_checkout: '',
  nombre_cliente: '',
  tipo_identidad: '',
  numero_identidad: '',
  nacionalidad: 'Honduras',
  procedencia: '',
  cantidad_habitaciones: '1',
  habitaciones_ids: [''],
  numero_personas: '1',
  total: '',
  metodo_pago: 'Efectivo',
};

export default function CaptureForm() {
  const [form, setForm] = useState(initialForm);
  const [nacionalidades, setNacionalidades] = useState(['Honduras']);
  const [habitaciones, setHabitaciones] = useState([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    getNacionalidades()
      .then((data) => {
        const list = data.nacionalidades || data || [];
        setNacionalidades(['Honduras', ...list.filter((n) => n !== 'Honduras')]);
      })
      .catch(() => {});
    getHabitaciones()
      .then((data) => {
        const list = data.habitaciones || data || [];
        setHabitaciones(list);
      })
      .catch(() => {});
  }, []);

  const noches =
    form.fecha_checkin && form.fecha_checkout
      ? Math.max(0, Math.round(
          (new Date(form.fecha_checkout) - new Date(form.fecha_checkin)) / 86400000
        ))
      : 0;

  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'tipo_identidad' && value !== prev.tipo_identidad) {
        next.numero_identidad = '';
      }
      if (field === 'cantidad_habitaciones') {
        const cant = parseInt(value) || 1;
        const current = prev.habitaciones_ids || [''];
        if (cant > current.length) {
          next.habitaciones_ids = [...current, ...Array(cant - current.length).fill('')];
        } else {
          next.habitaciones_ids = current.slice(0, cant);
        }
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, [field]: undefined }));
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
    if (!/^\d{4}$/.test(form.factura_digits))
      e.factura_digits = 'Exactamente 4 dígitos';
    if (!form.fecha_checkin) e.fecha_checkin = 'Requerido';
    if (!form.fecha_checkout) e.fecha_checkout = 'Requerido';
    if (form.fecha_checkin && form.fecha_checkout && noches <= 0)
      e.fecha_checkout = 'Debe ser posterior al check-in';
    if (!form.nombre_cliente || form.nombre_cliente.trim().length < 3)
      e.nombre_cliente = 'Mínimo 3 caracteres';
    if (form.tipo_identidad && !form.numero_identidad)
      e.numero_identidad = 'Requerido si selecciona tipo de identidad';
    if (form.tipo_identidad === 'ID HN' && form.numero_identidad && form.numero_identidad.replace(/\D/g, '').length !== 13)
      e.numero_identidad = 'ID HN debe tener 13 dígitos';
    if (form.tipo_identidad === 'RTN HN' && form.numero_identidad && form.numero_identidad.replace(/\D/g, '').length !== 14)
      e.numero_identidad = 'RTN HN debe tener 14 dígitos';
    (form.habitaciones_ids || []).forEach((hid, i) => {
      if (!hid) {
        e[`hab_${i}`] = 'Seleccione una habitación';
      } else {
        // Verificar duplicados
        const dupes = form.habitaciones_ids.filter((x, j) => x === hid && j < i);
        if (dupes.length > 0) {
          e[`hab_${i}`] = 'Habitación duplicada';
        }
      }
    });
    if (!form.nacionalidad) e.nacionalidad = 'Requerido';
    if (!form.procedencia) e.procedencia = 'Requerido';
    if (!form.numero_personas || parseInt(form.numero_personas) < 1)
      e.numero_personas = 'Mínimo 1';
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
    setFeedback(null);
    try {
      await createRegistro({
        numero_factura: `000-001-01-0001${form.factura_digits}`,
        fecha_checkin: form.fecha_checkin,
        fecha_checkout: form.fecha_checkout,
        noches,
        nombre_cliente: form.nombre_cliente.trim(),
        tipo_identidad: form.tipo_identidad || undefined,
        numero_identidad: form.numero_identidad.replace(/[-\s]/g, '').toUpperCase() || undefined,
        nacionalidad: form.nacionalidad,
        procedencia: form.procedencia,
        habitaciones_ids: form.habitaciones_ids.map(Number),
        numero_personas: parseInt(form.numero_personas),
        total: parseFloat(form.total),
        metodo_pago: form.metodo_pago,
      });
      setFeedback({ ok: true, text: 'Registro guardado exitosamente' });
      setForm(initialForm);
      setErrors({});
    } catch (err) {
      setFeedback({ ok: false, text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const inputCls = (name) =>
    `w-full px-4 py-3.5 bg-white border rounded-lg text-[15px] text-dark placeholder:text-gray-400 
     outline-none transition-colors appearance-none
     ${errors[name] 
       ? 'border-red-400 focus:border-red-500 ring-1 ring-red-200' 
       : 'border-gray-250 focus:border-gold ring-0'}`;

  const selectCls = (name) =>
    `${inputCls(name)} pr-10 bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23999%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:16px] bg-[right_12px_center] bg-no-repeat`;

  return (
    <div className="mx-auto px-3 py-4 sm:px-4 sm:py-6 max-w-lg">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-150 overflow-hidden">

        {/* Header */}
        <div className="bg-dark px-5 py-4 sm:px-6 sm:py-5">
          <h1 className="text-white text-lg sm:text-xl font-semibold tracking-tight">
            Hotel Principe — Registro de Huesped
          </h1>
          <p className="text-gray-400 text-xs sm:text-sm mt-0.5">
            Complete los campos para registrar un huesped
          </p>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-5 sm:px-6 sm:py-6 space-y-4">

          {/* Feedback */}
          {feedback && (
            <div className={`px-4 py-3 rounded-lg text-sm font-medium ${
              feedback.ok
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
              {feedback.ok ? '✓ ' : ''}{feedback.text}
            </div>
          )}

          {/* Factura */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Numero de Factura <span className="text-red-500">*</span>
            </label>
            <div className="flex">
              <span className="inline-flex items-center px-3 py-3.5 bg-gray-100 border border-r-0 border-gray-250 rounded-l-lg text-gray-400 font-mono text-xs sm:text-sm whitespace-nowrap">
                000-001-01-0001
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={form.factura_digits}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                  updateField('factura_digits', v);
                }}
                placeholder="0000"
                maxLength={4}
                className={`${inputCls('factura_digits')} rounded-l-none font-mono text-lg tracking-[0.3em] text-center`}
                autoComplete="off"
              />
            </div>
            {errors.factura_digits && (
              <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.factura_digits}</p>
            )}
          </div>

          {/* Fechas */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Check-in <span className="text-red-500">*</span>
              </label>
              <input type="date" value={form.fecha_checkin}
                onChange={(e) => updateField('fecha_checkin', e.target.value)}
                className={inputCls('fecha_checkin')} />
              {errors.fecha_checkin && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.fecha_checkin}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Check-out <span className="text-red-500">*</span>
              </label>
              <input type="date" value={form.fecha_checkout}
                onChange={(e) => updateField('fecha_checkout', e.target.value)}
                className={inputCls('fecha_checkout')} />
              {errors.fecha_checkout && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.fecha_checkout}</p>}
            </div>
          </div>

          {/* Noches */}
          {(form.fecha_checkin || form.fecha_checkout) && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50/50 border border-amber-200/60 rounded-lg text-sm">
              <span className="text-amber-600 text-base">&#9790;</span>
              <span className="text-dark/60">Noches:</span>
              <span className="text-dark font-bold text-base ml-auto">{noches}</span>
            </div>
          )}

          {/* Nombre */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Nombre Completo <span className="text-red-500">*</span>
            </label>
            <input type="text" value={form.nombre_cliente}
              onChange={(e) => updateField('nombre_cliente', e.target.value)}
              placeholder="Nombre completo del huesped"
              className={inputCls('nombre_cliente')} autoComplete="off" />
            {errors.nombre_cliente && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.nombre_cliente}</p>}
          </div>

          {/* Tipo Identidad + Numero */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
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
              <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Número de {form.tipo_identidad} <span className="text-red-500">*</span>
              </label>
              <input
                type={idInputMode() === 'numeric' ? 'text' : 'text'}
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
                autoComplete="off"
              />
              {errors.numero_identidad && (
                <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.numero_identidad}</p>
              )}
            </div>
          )}

          {/* Nacionalidad */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Nacionalidad <span className="text-red-500">*</span>
            </label>
            <select value={form.nacionalidad}
              onChange={(e) => updateField('nacionalidad', e.target.value)}
              className={selectCls('nacionalidad')}>
              {nacionalidades.map((n) => (<option key={n} value={n}>{n}</option>))}
            </select>
            {errors.nacionalidad && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.nacionalidad}</p>}
          </div>

          {/* Procedencia */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Procedencia <span className="text-red-500">*</span>
            </label>
            <select value={form.procedencia}
              onChange={(e) => updateField('procedencia', e.target.value)}
              className={selectCls('procedencia')}>
              <option value="">Seleccione procedencia...</option>
              <optgroup label="Departamentos de Honduras">
                {DEPARTAMENTOS_HN.map((d) => (<option key={d} value={d}>{d}</option>))}
              </optgroup>
              <optgroup label="Paises">
                {nacionalidades.filter((n) => n !== 'Honduras').map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </optgroup>
            </select>
            {errors.procedencia && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.procedencia}</p>}
          </div>

          {/* Cantidad de habitaciones */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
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

          {/* Selectores dinámicos de habitación */}
          {(form.habitaciones_ids || []).map((hid, i) => (
            <div key={i}>
              <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Habitación {i + 1} <span className="text-red-500">*</span>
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
              <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Personas <span className="text-red-500">*</span>
              </label>
              <input type="number" inputMode="numeric" min="1"
                value={form.numero_personas}
                onChange={(e) => updateField('numero_personas', e.target.value)}
                className={inputCls('numero_personas')} />
              {errors.numero_personas && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.numero_personas}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
                Total (L) <span className="text-red-500">*</span>
              </label>
              <input type="number" inputMode="decimal" step="0.01" min="0.01"
                value={form.total}
                onChange={(e) => updateField('total', e.target.value)}
                placeholder="0.00"
                className={inputCls('total')} />
              {errors.total && <p className="text-red-500 text-[11px] mt-1 ml-1">{errors.total}</p>}
            </div>
          </div>

          {/* Metodo de pago */}
          <div>
            <label className="block text-xs font-semibold text-dark/70 uppercase tracking-wide mb-1.5">
              Metodo de Pago <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {METODOS_PAGO.map((m) => (
                <button key={m} type="button"
                  onClick={() => updateField('metodo_pago', m)}
                  className={`py-3 px-2 rounded-lg text-sm font-medium border transition-all active:scale-95
                    ${form.metodo_pago === m
                      ? 'bg-gold text-white border-gold shadow-sm'
                      : 'bg-white text-dark/70 border-gray-200 hover:border-gold/40'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Submit */}
          <button type="submit" disabled={loading}
            className="w-full bg-gold hover:bg-gold-light active:bg-gold-dark text-white font-semibold 
                       text-base py-4 rounded-xl transition-all active:scale-[0.98] 
                       disabled:opacity-50 shadow-sm tracking-wide"
            style={{ minHeight: 52 }}>
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Guardando...
              </span>
            ) : 'Registrar Huesped'}
          </button>
        </form>
      </div>
    </div>
  );
}
