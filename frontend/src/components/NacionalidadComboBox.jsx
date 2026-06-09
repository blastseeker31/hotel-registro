import { useState, useEffect, useRef } from 'react';

// Autocomplete/combobox with search, no external libraries
export default function NacionalidadComboBox({ options, value, onChange, onBlur, hasError }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Sync search with external value when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setSearch(value || '');
    }
  }, [isOpen, value]);

  // Click outside handler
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
    ? options.filter((opt) =>
        opt.toLowerCase().includes(search.toLowerCase())
      )
    : options;

  const select = (opt) => {
    onChange(opt);
    setIsOpen(false);
    setTimeout(() => onBlur?.(), 0);
  };

  const inputClass = `w-full px-2.5 py-2 text-sm bg-[#FBFAF7] border border-b-2 ${hasError ? 'border-red-500' : 'border-gray-300'} text-dark placeholder:text-dark/30 focus:outline-none focus:border-b-[3px] focus:border-b-gold transition-colors`;

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        className={inputClass}
        placeholder="Buscar nacionalidad..."
        value={isOpen ? search : (value || '')}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          setSearch(e.target.value);
          if (!isOpen) setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setIsOpen(false);
          } else if (e.key === 'Enter' && filtered.length > 0 && isOpen) {
            select(filtered[0]);
          }
        }}
        onBlur={(e) => {
          // Small delay to allow click on dropdown items
          setTimeout(() => {
            if (!containerRef.current?.contains(document.activeElement)) {
              setIsOpen(false);
            }
          }, 150);
        }}
      />
      {isOpen && filtered.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
          {filtered.map((opt) => (
            <button
              key={opt}
              type="button"
              className={`w-full text-left px-3 py-2 text-sm hover:bg-amber-50 transition-colors ${
                opt === value ? 'bg-gold/10 text-gold font-semibold' : 'text-dark'
              }`}
              onMouseDown={(e) => {
                e.preventDefault(); // prevent blur on input
                select(opt);
              }}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
      {isOpen && filtered.length === 0 && search && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-sm text-dark/50">
          Sin resultados
        </div>
      )}
    </div>
  );
}
