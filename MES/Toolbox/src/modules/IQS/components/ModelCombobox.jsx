import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronDown, X } from 'lucide-react';

/**
 * Searchable Model # combobox allowing selection from MES ITEMS FG master or custom text input.
 */
export default function ModelCombobox({
  models = [],
  value = '',
  onChange,
  placeholder = 'Model #',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    if (!q) return models.slice(0, 60);
    return models
      .filter((m) =>
        (m.part_no || '').toLowerCase().includes(q) ||
        (m.sku || '').toLowerCase().includes(q) ||
        (m.part_description || '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [models, value]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange?.(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder={placeholder}
          className="w-full h-11 pl-3 pr-14 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange?.('');
                setOpen(true);
              }}
              className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center"
              aria-label="Clear model"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center"
            aria-label="Toggle model list"
          >
            <ChevronDown size={15} />
          </button>
        </div>
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute z-40 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((m) => (
            <button
              key={m.part_no}
              type="button"
              onClick={() => {
                onChange?.(m.part_no);
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-2 text-xs hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors ${
                value === m.part_no ? 'bg-blue-50 dark:bg-slate-800 font-semibold' : ''
              }`}
            >
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{m.part_no}</div>
              {(m.sku || m.part_description) && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {[m.sku, m.part_description].filter(Boolean).join(' · ')}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
