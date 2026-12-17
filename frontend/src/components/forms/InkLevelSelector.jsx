import { INK_COLORS } from '../../constants/equipmentOptions.js';

// Mini-gráfico de niveles de tinta: en vez de escribir "Negro 20%, Color 60%"
// a mano, el técnico ve un cartucho por color y hace clic (o arrastra) para
// fijar el nivel. Cada barra representa 0-100%.
//
// values: { tintaNegro, tintaCyan, tintaMagenta, tintaAmarillo }
export default function InkLevelSelector({ values, onChange }) {
  const setLevel = (key, level) => {
    // Se acota entre 0 y 100 y se redondea a múltiplos de 5 para que sea
    // cómodo de fijar con el mouse sin exigir precisión de un píxel.
    const clamped = Math.max(0, Math.min(100, Math.round(level / 5) * 5));
    onChange({ ...values, [key]: clamped });
  };

  const handleBarClick = (e, key) => {
    const rect = e.currentTarget.getBoundingClientRect();
    // El cartucho se llena de abajo hacia arriba
    const fromBottom = rect.bottom - e.clientY;
    setLevel(key, (fromBottom / rect.height) * 100);
  };

  return (
    <div>
      <span className="mb-2 block text-sm font-medium text-gray-700">Niveles de tinta</span>
      <div className="flex flex-wrap gap-5 rounded-lg border border-gray-200 bg-gray-50 p-4">
        {INK_COLORS.map(({ key, label, color }) => {
          const level = values[key] ?? 0;
          return (
            <div key={key} className="flex flex-col items-center gap-1.5">
              {/* Cartucho: clic para fijar el nivel */}
              <button
                type="button"
                onClick={(e) => handleBarClick(e, key)}
                title={`${label}: ${level}% — haz clic para ajustar`}
                className="relative h-24 w-10 overflow-hidden rounded-md border-2 border-gray-300 bg-white transition-colors hover:border-gray-400"
              >
                {/* Marcas de referencia cada 25% */}
                {[25, 50, 75].map((mark) => (
                  <span
                    key={mark}
                    className="pointer-events-none absolute left-0 w-full border-t border-dashed border-gray-200"
                    style={{ bottom: `${mark}%` }}
                  />
                ))}
                <span
                  className="absolute bottom-0 left-0 w-full transition-[height] duration-150"
                  style={{ height: `${level}%`, backgroundColor: color }}
                />
                <span
                  className={`absolute inset-x-0 bottom-1 text-center text-[10px] font-bold ${
                    level > 25 ? 'text-white' : 'text-gray-600'
                  }`}
                >
                  {level}%
                </span>
              </button>

              <span className="text-xs text-gray-600">{label}</span>

              {/* Control fino para ajustar sin depender del clic exacto */}
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={level}
                onChange={(e) => setLevel(key, Number(e.target.value))}
                className="w-14 accent-brand-600"
                aria-label={`Nivel de tinta ${label}`}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-gray-400">
        Haz clic en el cartucho a la altura del nivel, o usa la barra para ajustarlo.
      </p>
    </div>
  );
}
