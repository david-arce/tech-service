import { useState, useRef, useEffect } from 'react';
import clsx from 'clsx';
import { ChevronDown, Search, Plus, Eye, EyeOff } from 'lucide-react';

// Combobox con buscador: como un <select>, pero con un input de filtro arriba.
// Se usa para listas largas (tipo de equipo, marca) donde escribir para
// filtrar es mucho más rápido que desplazarse por decenas de opciones.
//
// options: [{ value, label }]
//
// `onCreate` (opcional): si se pasa, el desplegable permite CREAR un valor
// nuevo al vuelo cuando lo que se escribe en el buscador no existe en la
// lista. Se usa para marcas y modelos, que el técnico puede dar de alta sin
// salir del formulario de ingreso. Debe ser una función async que reciba el
// texto escrito y devuelva la opción creada ({ value, label }).
export function SearchableSelect({ label, options, value, onChange, placeholder = 'Selecciona una opción', error, onCreate, disabled }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const containerRef = useRef(null);

  const selected = options.find((o) => o.value === value);

  const filtered = query
    ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : options;

  // Solo se ofrece crear si hay handler, hay texto escrito, y ese texto no
  // coincide exactamente con una opción ya existente.
  const canCreate =
    Boolean(onCreate) &&
    query.trim().length > 0 &&
    !options.some((o) => o.label.toLowerCase() === query.trim().toLowerCase());

  const handleCreate = async () => {
    setCreating(true);
    try {
      const created = await onCreate(query.trim());
      if (created?.value) onChange(created.value);
      setOpen(false);
      setQuery('');
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      {label && <span className="mb-1 block font-heading text-sm font-medium text-gray-700">{label}</span>}

      <button
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className={clsx(
          'flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500',
          error && 'border-red-400',
          disabled && 'cursor-not-allowed bg-gray-50 text-gray-400',
        )}
      >
        <span className={selected ? 'text-gray-900' : 'text-gray-400'}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={16} className="text-gray-400" />
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
            <Search size={14} className="text-gray-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar..."
              className="w-full text-sm outline-none"
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-1 text-sm">
            {canCreate && (
              <li>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={creating}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-brand-700 hover:bg-brand-50"
                >
                  <Plus size={14} />
                  {creating ? 'Creando...' : `Crear "${query.trim()}"`}
                </button>
              </li>
            )}
            {filtered.length === 0 && !canCreate ? (
              <li className="px-3 py-2 text-gray-400">Sin resultados</li>
            ) : (
              filtered.map((o) => (
                <li key={o.value}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={clsx(
                      'block w-full px-3 py-2 text-left hover:bg-brand-50',
                      o.value === value && 'bg-brand-50 font-medium text-brand-700',
                    )}
                  >
                    {o.label}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </div>
  );
}

export function Card({ children, className }) {
  return (
    <div className={clsx('rounded-xl border border-gray-200/80 bg-white p-4 shadow-card', className)}>
      {children}
    </div>
  );
}

export function Button({ children, variant = 'primary', className, ...props }) {
  const variants = {
    primary: 'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900',
    accent: 'bg-accent-500 text-white shadow-sm hover:bg-accent-600',
    secondary: 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-brand-700 hover:bg-brand-50',
  };

  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({ label, error, className, ...props }) {
  // Los campos de contraseña llevan un ojo para mostrar/ocultar el texto.
  // Se detecta por el type, así funciona en todos los formularios sin tener
  // que cambiarlos uno por uno.
  const isPassword = props.type === 'password';
  const [visible, setVisible] = useState(false);

  return (
    <label className="block">
      {label && <span className="mb-1 block font-heading text-sm font-medium text-gray-700">{label}</span>}
      <div className="relative">
        <input
          className={clsx(
            'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500',
            error && 'border-red-400',
            // Espacio a la derecha para que el texto no quede bajo el ojo
            isPassword && 'pr-10',
            className,
          )}
          {...props}
          type={isPassword && visible ? 'text' : props.type}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            // tabIndex -1 para que al tabular se salte el botón y se pase
            // directo al siguiente campo del formulario
            tabIndex={-1}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-400 transition-colors hover:text-gray-600"
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Select({ label, error, children, className, ...props }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block font-heading text-sm font-medium text-gray-700">{label}</span>}
      <select
        className={clsx(
          'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500',
          error && 'border-red-400',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function TextArea({ label, error, className, ...props }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block font-heading text-sm font-medium text-gray-700">{label}</span>}
      <textarea
        className={clsx(
          'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500',
          error && 'border-red-400',
          className,
        )}
        {...props}
      />
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

// Colores de las etiquetas de estado de una orden (Requerimiento 3 y 6)
const statusStyles = {
  RECIBIDO: 'bg-blue-100 text-blue-700',
  DIAGNOSTICO: 'bg-purple-100 text-purple-700',
  EN_PROCESO: 'bg-amber-100 text-amber-700',
  ESPERANDO_REPUESTO: 'bg-orange-100 text-orange-700',
  LISTO: 'bg-emerald-100 text-emerald-700',
  ENTREGADO: 'bg-gray-200 text-gray-700',
  CANCELADO: 'bg-red-100 text-red-700',
};

export function StatusBadge({ status }) {
  return (
    <span
      className={clsx(
        'inline-block rounded-full px-2.5 py-1 text-xs font-medium',
        statusStyles[status] || 'bg-gray-100 text-gray-700',
      )}
    >
      {status.replaceAll('_', ' ')}
    </span>
  );
}

export function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
