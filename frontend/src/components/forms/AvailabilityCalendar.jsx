import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { appointmentsApi } from '../../api/appointments.js';

const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

// Calendario para el formulario público de agendamiento: muestra qué días
// tienen cupo y cuáles no (pasados, cerrados o completos), y al elegir un
// día ofrece solo las franjas horarias que siguen libres.
//
// value/onChange manejan un string ISO "YYYY-MM-DDTHH:mm", el mismo formato
// que espera el backend en scheduledAt.
export default function AvailabilityCalendar({ value, onChange }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [days, setDays] = useState([]);
  const [capacity, setCapacity] = useState(null);
  const [loading, setLoading] = useState(true);
  // Hora escrita manualmente por el cliente y su mensaje de validación
  const [manualTime, setManualTime] = useState('');
  const [timeError, setTimeError] = useState('');
  const [workHours, setWorkHours] = useState({ start: 8, end: 17 });

  // Día seleccionado (YYYY-MM-DD) y hora (HH:mm), derivados del valor actual
  const selectedDate = value ? value.split('T')[0] : '';
  const selectedTime = value ? value.split('T')[1]?.slice(0, 5) : '';

  useEffect(() => {
    setLoading(true);
    appointmentsApi
      .availability(year, month)
      .then((data) => {
        setDays(data.days);
        setCapacity(data.capacityPerSlot ?? null);
        if (data.workStartHour !== undefined) {
          setWorkHours({ start: data.workStartHour, end: data.workEndHour });
        }
      })
      .finally(() => setLoading(false));
  }, [year, month]);

  const goPrev = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else setMonth((m) => m - 1);
  };

  const goNext = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else setMonth((m) => m + 1);
  };

  // No tiene sentido navegar hacia meses ya pasados
  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth() + 1;

  // Cuántas casillas vacías van antes del día 1 (semana inicia en lunes)
  const firstDayOfWeek = (new Date(year, month - 1, 1).getDay() + 6) % 7;

  const selectedDay = days.find((d) => d.date === selectedDate);

  // Valida la hora escrita a mano contra el horario de atención del negocio
  const handleManualTime = (value) => {
    setManualTime(value);
    if (!value) {
      setTimeError('');
      return;
    }

    const [h, m] = value.split(':').map(Number);

    if (h < workHours.start || h >= workHours.end) {
      setTimeError(
        `Fuera del horario de atención (${String(workHours.start).padStart(2, '0')}:00 a ${String(workHours.end).padStart(2, '0')}:00).`,
      );
      return;
    }

    // No tiene sentido pedir una hora que ya pasó en el día de hoy
    const elegida = new Date(`${selectedDate}T${value}`);
    if (elegida < new Date()) {
      setTimeError('Esa hora ya pasó. Elige una hora futura.');
      return;
    }

    setTimeError('');
    onChange(`${selectedDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  };

  const handleSelectDay = (day) => {
    if (!day.available) return;
    // Al cambiar de día se preselecciona la primera franja libre
    setManualTime('');
    setTimeError('');
    onChange(`${day.date}T${day.slots[0]}`);
  };

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">Elige el día de tu cita</span>

      <div className="rounded-lg border border-gray-200 p-3">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={goPrev}
            disabled={isCurrentMonth}
            className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Mes anterior"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm font-semibold text-gray-800">{MESES[month - 1]} {year}</span>
          <button
            type="button"
            onClick={goNext}
            className="rounded p-1 text-gray-500 hover:bg-gray-100"
            aria-label="Mes siguiente"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="mb-1 grid grid-cols-7 gap-1">
          {DIAS_SEMANA.map((d) => (
            <span key={d} className="text-center text-[11px] font-medium text-gray-400">{d}</span>
          ))}
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-gray-400">Cargando disponibilidad...</p>
        ) : capacity === 0 ? (
          <p className="rounded-lg bg-amber-50 px-3 py-6 text-center text-sm text-amber-800">
            En este momento no tenemos técnicos disponibles para agendar en línea.
            Por favor comunícate con nosotros directamente y con gusto te ayudamos.
          </p>
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayOfWeek }).map((_, i) => <span key={`empty-${i}`} />)}

            {days.map((day) => {
              const dayNumber = Number(day.date.split('-')[2]);
              const isSelected = day.date === selectedDate;
              return (
                <button
                  key={day.date}
                  type="button"
                  disabled={!day.available}
                  onClick={() => handleSelectDay(day)}
                  title={
                    day.available
                      ? `${day.slots.length} horario(s) disponible(s)`
                      : day.reason === 'COMPLETO'
                        ? 'Sin cupo disponible'
                        : day.reason === 'CERRADO'
                          ? 'No atendemos este día'
                          : day.reason === 'SIN_TECNICOS'
                            ? 'No hay técnicos disponibles'
                            : 'Fecha pasada'
                  }
                  className={clsx(
                    'flex h-9 items-center justify-center rounded-md text-sm transition-colors',
                    isSelected && 'bg-brand-600 font-semibold text-white',
                    !isSelected && day.available && 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
                    !day.available && day.reason === 'COMPLETO' && 'cursor-not-allowed bg-red-50 text-red-300 line-through',
                    !day.available && day.reason !== 'COMPLETO' && 'cursor-not-allowed text-gray-300',
                  )}
                >
                  {dayNumber}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-100 pt-2 text-[11px] text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded bg-emerald-100" /> Disponible
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded bg-red-100" /> Sin cupo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded bg-gray-100" /> No disponible
          </span>
          {capacity > 0 && (
            <span className="ml-auto text-gray-400">
              {capacity} cita{capacity === 1 ? '' : 's'} por franja
            </span>
          )}
        </div>
      </div>

      {/* Franjas horarias del día elegido */}
      {selectedDay?.available && (
        <div className="mt-3">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Elige la hora</span>
          <div className="mb-3 flex flex-wrap gap-2">
            {selectedDay.slots.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => {
                  onChange(`${selectedDate}T${slot}`);
                  setManualTime('');
                  setTimeError('');
                }}
                className={clsx(
                  'rounded-lg border px-3 py-1.5 text-sm transition-colors',
                  selectedTime === slot
                    ? 'border-brand-600 bg-brand-600 font-medium text-white'
                    : 'border-gray-300 text-gray-700 hover:border-brand-400 hover:bg-brand-50',
                )}
              >
                {slot}
              </button>
            ))}
          </div>

          {/* Requerimiento: el cliente también puede escribir la hora a mano.
              Se valida contra el horario de atención configurado en Ajustes. */}
          <details className="rounded-lg border border-gray-200 p-3">
            <summary className="cursor-pointer text-sm text-gray-600">
              ¿Prefieres otra hora? Escríbela aquí
            </summary>
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <div>
                <input
                  type="time"
                  step="900"
                  value={manualTime}
                  onChange={(e) => handleManualTime(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
                {timeError && <p className="mt-1 max-w-xs text-xs text-red-600">{timeError}</p>}
              </div>
              <p className="max-w-[220px] text-xs text-gray-400">
                Atendemos de {String(workHours.start).padStart(2, '0')}:00 a {String(workHours.end).padStart(2, '0')}:00.
              </p>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
