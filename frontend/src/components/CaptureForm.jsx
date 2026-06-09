import { useState, useEffect, useCallback, useRef } from 'react';
import { getNacionalidades, getHabitaciones, createRegistro } from '../api';
import NacionalidadComboBox from './NacionalidadComboBox';

// ─── Constantes ───────────────────────────────────────────────────────────────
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

const INITIAL_FORM = {
  factura_digits: '',
  fecha_checkin: '',
  fecha_checkout: '',
  nombre_cliente: '',
  tipo_identidad: '',
  numero_identidad: '',
  nacionalidad: 'Honduras',
  procedencia: '',
  habitaciones_ids: [],
  numero_personas: '1',
  total: '',
  metodo_pago: 'Efectivo',
};

const STEPS = [
  { num: 1, label: 'Estancia' },
  { num: 2, label: 'Huésped' },
  { num: 3, label: 'Resumen' },
];

const DRAFT_KEY = 'hotel_registro_draft';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const calcularNoches = (checkin, checkout) => {
  if (!checkin || !checkout) return 0;
  return Math.max(0, (new Date(checkout) - new Date(checkin)) / 86400000);
};

const idPlaceholder = (tipo) => {
  switch (tipo) {
    case 'ID HN': return '0101199500123';
    case 'RTN HN': return '01011995001234';
    case 'Pasaporte': return 'AB123456';
    case 'ID Extranjera': return 'A12345678';
    default: return '';
  }
};

const sanitizeIdentidad = (tipo, val) => {
  if (tipo === 'ID HN' || tipo === 'RTN HN') return val.replace(/\D/g, '');
  return val;
};

const idMaxLength = (tipo) => {
  if (tipo === 'ID HN') return 13;
  if (tipo === 'RTN HN') return 14;
  return 50;
};

const capitalizeWords = (str) =>
  str.replace(/\b\w/g, (c) => c.toUpperCase());

const loadDraft = () => {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

const saveDraft = (form) => {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  } catch { /* noop */ }
};

// ─── Validaciones por campo ───────────────────────────────────────────────────
const validarCampo = (name, value, form) => {
  const noches = calcularNoches(form.fecha_checkin, form.fecha_checkout);

  switch (name) {
    case 'fecha_checkin':
      if (!value) return 'La fecha de entrada es requerida.';
      if (form.fecha_checkout && value >= form.fecha_checkout) return 'La entrada debe ser anterior a la salida.';
      return null;
    case 'fecha_checkout':
      if (!value) return 'La fecha de salida es requerida.';
      if (form.fecha_checkin && value <= form.fecha_checkin) return 'La salida debe ser posterior a la entrada.';
      return null;
    case 'nombre_cliente':
      if (!value.trim()) return 'El nombre del cliente es requerido.';
      return null;
    case 'numero_identidad':
      if (form.tipo_identidad && !value.trim()) return 'El número de identidad es requerido.';
      if (form.tipo_identidad === 'ID HN' && value.length !== 13) return 'Debe tener 13 dígitos.';
      if (form.tipo_identidad === 'RTN HN' && value.length !== 14) return 'Debe tener 14 dígitos.';
      return null;
    case 'nacionalidad':
      if (!value) return 'La nacionalidad es requerida.';
      return null;
    case 'procedencia':
      if (!value) return 'La procedencia es requerida.';
      return null;
    case 'factura_digits':
      if (!value.trim()) return 'Los dígitos de factura son requeridos.';
      if (!/^\d{4}$/.test(value)) return 'Deben ser exactamente 4 dígitos.';
      return null;
    case 'numero_personas':
      if (!value || parseInt(value) < 1) return 'Mínimo 1 persona.';
      return null;
    case 'total':
      if (!value || parseFloat(value) <= 0) return 'El total debe ser mayor a 0.';
      return null;
    default:
      return null;
  }
};

// ─── Componente Principal ─────────────────────────────────────────────────────
export default function CaptureForm() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => loadDraft() || INITIAL_FORM);
  const [nacionalidades, setNacionalidades] = useState(['Honduras']);
  const [habitaciones, setHabitaciones] = useState([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [errors, setErrors] = useState({});
  const [fieldSuccess, setFieldSuccess] = useState({});
  const [loadingCatalogos, setLoadingCatalogos] = useState(true);

  const formRef = useRef(form);
  formRef.current = form;
  const errorsRef = useRef(errors);
  errorsRef.current = errors;
  const stepRef = useRef(step);
  stepRef.current = step;
  const nextStepRef = useRef(null);
  const prevStepRef = useRef(null);

  // ── Cargar catálogos ──
  useEffect(() => {
    let cancelled = false;
    setLoadingCatalogos(true);

    Promise.all([
      getNacionalidades().catch(() => ({ nacionalidades: [] })),
      getHabitaciones().catch(() => ({ habitaciones: [] })),
    ]).then(([nData, hData]) => {
      if (cancelled) return;
      const nList = nData?.nacionalidades || nData || [];
      setNacionalidades(['Honduras', ...nList.filter((n) => n !== 'Honduras')]);

      const hList = hData?.habitaciones || hData || [];
      setHabitaciones(hList);
      setLoadingCatalogos(false);
    });

    return () => { cancelled = true; };
  }, []);

  // ── Guardar draft en sessionStorage ──
  useEffect(() => {
    saveDraft(form);
  }, [form]);

  // ── Atajos de teclado ──
  useEffect(() => {
    const handler = (e) => {
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (stepRef.current === 3) {
          const formEl = document.querySelector('form');
          formEl?.requestSubmit();
        } else if (nextStepRef.current) {
          nextStepRef.current();
        }
      } else if (e.key === 'Escape') {
        const tag = document.activeElement?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
        e.preventDefault();
        prevStepRef.current?.();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // ── Derivados ──
  const noches = calcularNoches(form.fecha_checkin, form.fecha_checkout);

  // ── updateField ──
  const updateField = useCallback((field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'tipo_identidad' && value !== prev.tipo_identidad) {
        next.numero_identidad = '';
      }
      return next;
    });

    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });

    setFeedback(null);
  }, []);

  // ── Validación on-blur ──
  const handleBlur = useCallback((field) => {
    const frm = formRef.current;
    const err = validarCampo(field, frm[field], frm);
    setErrors((prev) => {
      if (err) return { ...prev, [field]: err };
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  }, []);

  // ── Selector de habitaciones tipo pill (máx 4) sin radius ──
  const toggleHabitacion = useCallback((habId) => {
    setForm((prev) => {
      const selected = prev.habitaciones_ids;
      const exists = selected.includes(habId);
      if (exists) {
        return { ...prev, habitaciones_ids: selected.filter((id) => id !== habId) };
      }
      if (selected.length >= 4) return prev;
      return { ...prev, habitaciones_ids: [...selected, habId] };
    });
    setFeedback(null);
  }, []);

  // ── Validar paso actual ──
  const validarPaso = useCallback(() => {
    const frm = formRef.current;
    const newErrors = {};
    let fieldsPaso = [];

    if (step === 1) {
      fieldsPaso = ['fecha_checkin', 'fecha_checkout', 'numero_personas', 'total'];
      if (frm.habitaciones_ids.length === 0) {
        newErrors.habitaciones = 'Seleccione al menos una habitación.';
      }
    } else if (step === 2) {
      fieldsPaso = ['nombre_cliente', 'nacionalidad', 'procedencia'];
      if (frm.tipo_identidad) fieldsPaso.push('numero_identidad');
    } else if (step === 3) {
      fieldsPaso = ['factura_digits'];
    }

    fieldsPaso.forEach((f) => {
      const err = validarCampo(f, frm[f], frm);
      if (err) newErrors[f] = err;
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [step]);

  // ── Navegación entre pasos ──
  const nextStep = useCallback(() => {
    if (!validarPaso()) return;
    setStep((s) => Math.min(s + 1, 3));
  }, [validarPaso]);
  nextStepRef.current = nextStep;

  const prevStep = useCallback(() => {
    setStep((s) => Math.max(s - 1, 1));
    setFeedback(null);
  }, []);
  prevStepRef.current = prevStep;

  // ── Submit ──
  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    if (!validarPaso()) return;

    const frm = formRef.current;
    setLoading(true);
    setFeedback(null);

    try {
      const factura = `000-001-01-0001${frm.factura_digits}`;
      const payload = {
        numero_factura: factura,
        fecha_checkin: frm.fecha_checkin,
        fecha_checkout: frm.fecha_checkout,
        noches,
        nombre_cliente: frm.nombre_cliente,
        tipo_identidad: frm.tipo_identidad,
        numero_identidad: frm.numero_identidad,
        nacionalidad: frm.nacionalidad,
        procedencia: frm.procedencia,
        habitaciones_ids: frm.habitaciones_ids,
        numero_personas: parseInt(frm.numero_personas, 10),
        total: parseFloat(frm.total),
        metodo_pago: frm.metodo_pago,
      };

      await createRegistro(payload);

      setForm(INITIAL_FORM);
      sessionStorage.removeItem(DRAFT_KEY);
      setStep(1);
      setFeedback({ type: 'exito', msg: 'Registro creado exitosamente!' });

      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message || 'Error al crear el registro.' });
    } finally {
      setLoading(false);
    }
  }, [validarPaso, noches]);

  // ── Helpers de render ──
  const isSuccess = (field) => {
    const ts = fieldSuccess[field];
    return ts && (Date.now() - ts) < 1500;
  };

  const inputBorder = (field) => {
    if (isSuccess(field)) return 'border-green-500';
    return errors[field] ? 'border-red-500' : 'border-gray-300';
  };

  const errorMsg = (field) => errors[field] || null;

  // ── Input class nuevo: bg #FBFAF7, focus borde dorado grueso, sin radius ──
  const inputClass = (field) =>
    `w-full px-2.5 py-2 text-sm bg-[#FBFAF7] border border-b-2 ${inputBorder(field)} text-dark placeholder:text-dark/30 focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors`;

  // ── Select class igual pero para <select> ──
  const selectClass = (field) =>
    `w-full px-2.5 py-2 text-sm bg-[#FBFAF7] border border-b-2 ${inputBorder(field)} text-dark focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 12 12%27><path fill=%27%239B7B3A%27 d=%27M6 8L1 3h10z%27/></svg>')] bg-no-repeat bg-[right_8px_center] bg-[length:10px] pr-7`;

  // ── Spinner ──
  const Spinner = () => (
    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );

  // ── Habitación label ──
  const habLabel = (hab) => hab.nombre || hab.numero || `Hab. ${hab.id}`;

  // ─── RENDER ──────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden max-w-lg mx-auto">
      {/* ─── Wizard header: steps + título ─── */}
      <div className="flex-shrink-0 px-3 pt-3 pb-1">
        {/* Step pills */}
        <div className="flex items-center justify-center gap-0 mb-2">
          {STEPS.map((s, i) => (
            <div key={s.num} className="flex items-center">
              <div
                className={`step-pill ${
                  step >= s.num
                    ? 'bg-gold text-white'
                    : 'bg-gray-200 text-gray-500'
                }`}
              >
                {step > s.num ? '✓' : s.num}
              </div>
              <span className={`text-[10px] ml-1.5 font-semibold uppercase tracking-wider ${
                step >= s.num ? 'text-gold' : 'text-gray-400'
              }`}>
                {s.label}
              </span>
              {i < STEPS.length - 1 && (
                <div
                  className={`step-connector mx-2 w-10 ${
                    step > s.num ? 'bg-gold' : 'bg-gray-200'
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ─── Feedback global ─── */}
      {feedback && (
        <div className={`flex-shrink-0 mx-3 mb-1 px-3 py-1.5 text-xs font-medium animate-fadeIn ${
          feedback.type === 'exito'
            ? 'bg-green-100 text-green-800 border border-green-300'
            : 'bg-red-100 text-red-800 border border-red-300'
        }`}>
          {feedback.msg}
        </div>
      )}

      {/* ─── Loading catálogos ─── */}
      {loadingCatalogos && (
        <div className="flex items-center justify-center gap-2 py-8 text-dark/60">
          <svg className="animate-spin h-5 w-5 text-gold" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm">Cargando catálogos...</span>
        </div>
      )}

      {/* ─── Área de contenido scrollable (flex-1) ─── */}
      <form
        onSubmit={handleSubmit}
        className={`flex-1 flex flex-col overflow-hidden px-3 ${
          loadingCatalogos ? 'opacity-50 pointer-events-none' : ''
        }`}
        noValidate
      >
        {/* Contenido del paso — centrado verticalmente, con overflow scroll si excede */}
        <div className="flex-1 flex items-center justify-center min-h-0">
          <div className="w-full max-w-lg overflow-y-auto overflow-x-hidden pb-2 max-h-full">

          {/* ═══════════ PASO 1: Estancia ═══════════ */}
          {step === 1 && (
            <div className="animate-fadeIn space-y-3">
              {/* Fechas */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label-capture">Entrada *</label>
                  <input
                    type="date"
                    className={inputClass('fecha_checkin')}
                    value={form.fecha_checkin}
                    onChange={(e) => updateField('fecha_checkin', e.target.value)}
                    onBlur={() => handleBlur('fecha_checkin')}
                  />
                  {errorMsg('fecha_checkin') && (
                    <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('fecha_checkin')}</p>
                  )}
                </div>
                <div>
                  <label className="label-capture">Salida *</label>
                  <input
                    type="date"
                    className={inputClass('fecha_checkout')}
                    value={form.fecha_checkout}
                    min={form.fecha_checkin || undefined}
                    onChange={(e) => updateField('fecha_checkout', e.target.value)}
                    onBlur={() => handleBlur('fecha_checkout')}
                  />
                  {errorMsg('fecha_checkout') && (
                    <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('fecha_checkout')}</p>
                  )}
                </div>
              </div>

              {/* Noches calculadas */}
              {form.fecha_checkin && form.fecha_checkout && (
                <div className="bg-dark/5 px-3 py-1.5 text-center animate-fadeIn">
                  <span className="text-[11px] text-dark/50 uppercase tracking-wider">Noches: </span>
                  <span className="text-base font-bold text-gold">{noches}</span>
                </div>
              )}

              {/* Habitaciones */}
              <div>
                <label className="label-capture">
                  Habitaciones * <span className="text-[10px] text-dark/40 normal-case tracking-normal">(máx. 4)</span>
                </label>
                {errorMsg('habitaciones') && (
                  <p className="text-red-500 text-[10px] mb-1">{errorMsg('habitaciones')}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {habitaciones.length === 0 && !loadingCatalogos && (
                    <p className="text-dark/40 text-xs italic">No hay habitaciones disponibles.</p>
                  )}
                  {habitaciones.map((h) => {
                    const sel = form.habitaciones_ids.includes(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleHabitacion(h.id)}
                        className={`px-3 py-1.5 text-xs font-semibold border transition-all duration-150 ${
                          sel
                            ? 'bg-gold text-white border-gold'
                            : 'bg-[#FBFAF7] text-dark/60 border-gray-300 hover:border-gold hover:text-gold'
                        }`}
                      >
                        {habLabel(h)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Personas y Total */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label-capture">Personas *</label>
                  <input
                    type="number"
                    min="1"
                    className={inputClass('numero_personas')}
                    value={form.numero_personas}
                    onChange={(e) => updateField('numero_personas', e.target.value)}
                    onBlur={() => handleBlur('numero_personas')}
                  />
                  {errorMsg('numero_personas') && (
                    <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('numero_personas')}</p>
                  )}
                </div>
                <div>
                  <label className="label-capture">Total (L) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className={inputClass('total')}
                    value={form.total}
                    onChange={(e) => updateField('total', e.target.value)}
                    onBlur={() => handleBlur('total')}
                  />
                  {errorMsg('total') && (
                    <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('total')}</p>
                  )}
                </div>
              </div>

              {/* Warning personas */}
              {parseInt(form.numero_personas) > form.habitaciones_ids.length * 4 && form.habitaciones_ids.length > 0 && (
                <p className="text-orange-500 text-[10px]">
                  {form.numero_personas} personas para {form.habitaciones_ids.length} hab. (máx rec: {form.habitaciones_ids.length * 4})
                </p>
              )}
            </div>
          )}

          {/* ═══════════ PASO 2: Huésped ═══════════ */}
          {step === 2 && (
            <div className="animate-fadeIn space-y-3">
              {/* Nombre */}
              <div>
                <label className="label-capture">Nombre Completo *</label>
                <input
                  type="text"
                  placeholder="Ej. Juan Pérez"
                  className={inputClass('nombre_cliente')}
                  value={form.nombre_cliente}
                  onChange={(e) => updateField('nombre_cliente', capitalizeWords(e.target.value))}
                  onBlur={() => handleBlur('nombre_cliente')}
                />
                {errorMsg('nombre_cliente') && (
                  <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('nombre_cliente')}</p>
                )}
              </div>

              {/* Tipo identidad */}
              <div>
                <label className="label-capture">Tipo de Identidad</label>
                <select
                  className={selectClass('tipo_identidad')}
                  value={form.tipo_identidad}
                  onChange={(e) => updateField('tipo_identidad', e.target.value)}
                >
                  {TIPOS_IDENTIDAD.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              {/* Número identidad */}
              {form.tipo_identidad && (
                <div className="animate-fadeIn">
                  <label className="label-capture">Número de Identidad *</label>
                  <input
                    type="text"
                    inputMode={form.tipo_identidad === 'ID HN' || form.tipo_identidad === 'RTN HN' ? 'numeric' : 'text'}
                    placeholder={idPlaceholder(form.tipo_identidad)}
                    maxLength={idMaxLength(form.tipo_identidad)}
                    className={inputClass('numero_identidad')}
                    value={form.numero_identidad}
                    onChange={(e) =>
                      updateField('numero_identidad', sanitizeIdentidad(form.tipo_identidad, e.target.value))
                    }
                    onBlur={() => handleBlur('numero_identidad')}
                  />
                  {errorMsg('numero_identidad') && (
                    <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('numero_identidad')}</p>
                  )}
                </div>
              )}

              {/* Nacionalidad */}
              <div>
                <label className="label-capture">Nacionalidad *</label>
                <NacionalidadComboBox
                  options={nacionalidades}
                  value={form.nacionalidad}
                  onChange={(val) => updateField('nacionalidad', val)}
                  onBlur={() => handleBlur('nacionalidad')}
                  hasError={!!errors.nacionalidad}
                />
                {errorMsg('nacionalidad') && (
                  <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('nacionalidad')}</p>
                )}
              </div>

              {/* Procedencia */}
              <div>
                <label className="label-capture">Procedencia *</label>
                <select
                  className={selectClass('procedencia')}
                  value={form.procedencia}
                  onChange={(e) => updateField('procedencia', e.target.value)}
                  onBlur={() => handleBlur('procedencia')}
                >
                  <option value="">Seleccionar departamento...</option>
                  {DEPARTAMENTOS_HN.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                {errorMsg('procedencia') && (
                  <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('procedencia')}</p>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ PASO 3: Facturación y Resumen ═══════════ */}
          {step === 3 && (
            <div className="animate-fadeIn space-y-3">
              {/* Número factura */}
              <div>
                <label className="label-capture">Número de Factura *</label>
                <div className="flex">
                  <span className="bg-dark/5 text-dark/50 px-2.5 py-2 text-xs border border-r-0 border-gray-300 font-mono">
                    000-001-01-0001
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="1234"
                    className={`w-24 px-2.5 py-2 text-sm bg-[#FBFAF7] border border-b-2 border-l-0 ${inputBorder('factura_digits')} text-dark focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors font-mono text-center`}
                    value={form.factura_digits}
                    onChange={(e) => updateField('factura_digits', e.target.value.replace(/\D/g, '').slice(0, 4))}
                    onBlur={() => handleBlur('factura_digits')}
                  />
                </div>
                {errorMsg('factura_digits') && (
                  <p className="text-red-500 text-[10px] mt-0.5">{errorMsg('factura_digits')}</p>
                )}
              </div>

              {/* Método de pago */}
              <div>
                <label className="label-capture">Método de Pago *</label>
                <div className="flex gap-1.5">
                  {METODOS_PAGO.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateField('metodo_pago', m)}
                      className={`flex-1 px-2 py-1.5 text-xs font-semibold border transition-all duration-150 ${
                        form.metodo_pago === m
                          ? 'bg-gold text-white border-gold'
                          : 'bg-[#FBFAF7] text-dark/60 border-gray-300 hover:border-gold hover:text-gold'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* ─── Resumen compacto 2 columnas ─── */}
              <div className="bg-white border border-gold/20 p-3 space-y-2">
                <h3 className="label-capture !mb-1 border-b border-gold/10 pb-1">Resumen del Registro</h3>

                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                  <span className="text-dark/50">Entrada:</span>
                  <span className="text-dark font-medium">{form.fecha_checkin || '—'}</span>

                  <span className="text-dark/50">Salida:</span>
                  <span className="text-dark font-medium">{form.fecha_checkout || '—'}</span>

                  <span className="text-dark/50">Noches:</span>
                  <span className="text-dark font-medium">{noches}</span>

                  <span className="text-dark/50">Personas:</span>
                  <span className="text-dark font-medium">{form.numero_personas}</span>

                  <span className="text-dark/50">Huésped:</span>
                  <span className="text-dark font-medium truncate">{form.nombre_cliente || '—'}</span>

                  <span className="text-dark/50">Identidad:</span>
                  <span className="text-dark font-medium text-[11px] truncate">
                    {form.tipo_identidad ? `${form.tipo_identidad}: ${form.numero_identidad}` : '—'}
                  </span>

                  <span className="text-dark/50">Nacionalidad:</span>
                  <span className="text-dark font-medium">{form.nacionalidad}</span>

                  <span className="text-dark/50">Procedencia:</span>
                  <span className="text-dark font-medium">{form.procedencia || '—'}</span>

                  <span className="text-dark/50">Factura:</span>
                  <span className="text-dark font-medium font-mono text-[11px]">
                    000-001-01-0001{form.factura_digits || '????'}
                  </span>

                  <span className="text-dark/50">Pago:</span>
                  <span className="text-dark font-medium">{form.metodo_pago}</span>

                  <span className="text-dark/50">Habitaciones:</span>
                  <span className="text-dark font-medium text-[11px]">
                    {form.habitaciones_ids.length > 0
                      ? form.habitaciones_ids.map((id) => {
                          const h = habitaciones.find((hb) => hb.id === id);
                          return h ? habLabel(h) : `#${id}`;
                        }).join(', ')
                      : '—'}
                  </span>

                  <span className="text-dark/50">Total:</span>
                  <span className="text-gold font-bold">
                    L {parseFloat(form.total || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}

          </div>

        </div>

        {/* ─── Nav sticky inferior ─── */}
        <div className="flex-shrink-0 py-2 flex justify-between gap-2 border-t border-gold/20 mt-1">
          <button
            type="button"
            onClick={prevStep}
            disabled={step === 1}
            className={`btn-capture btn-secondary ${step === 1 ? 'invisible' : ''}`}
          >
            ← Anterior
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={nextStep}
              className="btn-capture btn-primary"
            >
              Siguiente →
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="btn-capture btn-primary flex items-center gap-2"
            >
              {loading ? (
                <>
                  <Spinner />
                  <span>Guardando...</span>
                </>
              ) : (
                'Confirmar'
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
