import { useState, useEffect, useCallback, useRef } from 'react';

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', '⌫'],
  ['✓'],
];

export default function Numpad({ onInput, onClose, allowDecimal }) {
  const [pressed, setPressed] = useState(null);
  const padRef = useRef(null);

  const handleKey = useCallback(
    (key) => {
      if (key === '⌫') {
        onInput('backspace');
      } else if (key === '✓') {
        onClose();
      } else if (key === '.' && !allowDecimal) {
        return;
      } else {
        onInput(key);
      }
      setPressed(key);
      setTimeout(() => setPressed(null), 120);
    },
    [onInput, onClose, allowDecimal]
  );

  useEffect(() => {
    const handler = (e) => {
      if (e.key >= '0' && e.key <= '9') handleKey(e.key);
      else if (e.key === '.') handleKey('.');
      else if (e.key === 'Backspace') handleKey('⌫');
      else if (e.key === 'Enter') handleKey('✓');
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleKey, onClose]);

  return (
    <div
      ref={padRef}
      className="mt-2 bg-white/80 backdrop-blur-sm border border-gray-200 rounded-2xl p-3 shadow-lg select-none animate-fade-in"
      style={{ animation: 'fadeIn 0.2s ease-out' }}
    >
      <div className="grid grid-cols-3 gap-2">
        {KEYS.flatMap((row, ri) =>
          row.map((key) => {
            if (key === '✓') {
              return (
                <button
                  key="confirm"
                  onClick={() => handleKey('✓')}
                  className="col-span-2 bg-gold hover:bg-gold-light active:bg-gold-dark text-white font-bold rounded-xl text-lg h-14 transition-all duration-150 active:scale-95"
                >
                  ✓ Confirmar
                </button>
              );
            }

            const isDisabled = key === '.' && !allowDecimal;
            const isPressed = pressed === key;

            return (
              <button
                key={key}
                onClick={() => handleKey(key)}
                disabled={isDisabled}
                className={`
                  rounded-xl text-xl font-semibold h-14 transition-all duration-120
                  active:scale-95 select-none
                  ${isDisabled ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer'}
                  ${isPressed ? 'scale-90 bg-gold/20' : ''}
                  ${key === '⌫'
                    ? 'bg-red-50 hover:bg-red-100 active:bg-red-200 text-red-600'
                    : 'bg-gray-50 hover:bg-gray-100 active:bg-gray-200 text-dark'
                  }
                  ${key === '0' ? '' : ''}
                `}
              >
                {key === '⌫' ? (
                  <svg className="w-6 h-6 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l3-9h12l3 9-3 9H6l-3-9z" />
                  </svg>
                ) : (
                  key
                )}
              </button>
            );
          })
        )}
        {/* Close button next to confirm */}
        <button
          onClick={onClose}
          className="bg-gray-200 hover:bg-gray-300 active:bg-gray-400 text-gray-700 font-semibold rounded-xl text-sm h-14 transition-all duration-150 active:scale-95"
        >
          ✕ Cerrar
        </button>
      </div>
    </div>
  );
}
