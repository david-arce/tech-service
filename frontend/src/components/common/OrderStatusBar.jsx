import { Check, X } from 'lucide-react';
import clsx from 'clsx';

// Requerimiento 1: barra de estado del servicio/equipo para que el cliente
// (portal público) y el técnico (formulario de modificación de la orden)
// puedan ver de un vistazo en qué punto va la orden.
const STEPS = [
  { value: 'RECIBIDO', label: 'Recibido' },
  { value: 'DIAGNOSTICO', label: 'Diagnóstico' },
  { value: 'EN_PROCESO', label: 'En proceso' },
  { value: 'ESPERANDO_REPUESTO', label: 'Esperando repuesto' },
  { value: 'LISTO', label: 'Listo' },
  { value: 'ENTREGADO', label: 'Entregado' },
];

export default function OrderStatusBar({ status }) {
  if (status === 'CANCELADO') {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
        <X size={18} />
        <span className="text-sm font-medium">Esta orden fue cancelada</span>
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((s) => s.value === status);

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex min-w-[560px] items-center">
        {STEPS.map((step, i) => {
          const isDone = i < currentIndex;
          const isCurrent = i === currentIndex;
          const isLast = i === STEPS.length - 1;

          return (
            <div key={step.value} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={clsx(
                    'flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors',
                    isDone && 'border-brand-600 bg-brand-600 text-white',
                    isCurrent && 'border-brand-600 bg-white text-brand-700',
                    !isDone && !isCurrent && 'border-gray-300 bg-white text-gray-400',
                  )}
                >
                  {isDone ? <Check size={16} /> : i + 1}
                </div>
                <span
                  className={clsx(
                    'w-20 text-center text-[11px] leading-tight',
                    isCurrent ? 'font-semibold text-brand-700' : isDone ? 'text-gray-600' : 'text-gray-400',
                  )}
                >
                  {step.label}
                </span>
              </div>

              {!isLast && (
                <div className={clsx('mx-1 h-0.5 flex-1', isDone ? 'bg-brand-600' : 'bg-gray-200')} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
