import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, X } from 'lucide-react';
import { ordersApi } from '../../api/orders.js';
import { StatusBadge } from '../common/UI.jsx';

// Recuerda al técnico que hay servicios estancados: órdenes que llevan más
// horas de las permitidas EN SU ESTADO ACTUAL (cada estado tiene su propio
// umbral, configurable por el admin en Ajustes).
export default function OverdueAlert() {
  const [data, setData] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = () =>
      ordersApi
        .overdue()
        .then((res) => {
          if (!cancelled) setData(res);
        })
        .catch(() => undefined); // si falla, la alerta simplemente no se muestra

    load();
    // Se revisa cada 5 minutos para que la alerta aparezca sin recargar
    const interval = setInterval(load, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (dismissed || !data || data.count === 0) return null;

  const visibles = expanded ? data.orders : data.orders.slice(0, 3);

  return (
    <div className="no-print mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
      <div className="flex items-start gap-3">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />

        <div className="flex-1 text-sm">
          <p className="font-medium text-amber-900">
            {data.count === 1
              ? '1 servicio lleva demasiado tiempo en su estado actual'
              : `${data.count} servicios llevan demasiado tiempo en su estado actual`}
          </p>

          <ul className="mt-2 space-y-1.5">
            {visibles.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 text-amber-800">
                <Link
                  to={`/ordenes/${o.id}`}
                  className="font-medium underline underline-offset-2 hover:text-amber-950"
                >
                  {o.orderNumber}
                </Link>
                <StatusBadge status={o.status} />
                <span className="text-xs">
                  {o.hoursInStatus}h en este estado (límite {o.thresholdHours}h)
                </span>
                <span className="text-xs text-amber-700/70">
                  · {o.client?.nombre} {o.client?.apellidos}
                </span>
              </li>
            ))}
          </ul>

          {data.orders.length > 3 && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="mt-1.5 text-xs font-medium text-amber-900 underline underline-offset-2"
            >
              {expanded ? 'Ver menos' : `Ver los ${data.orders.length - 3} restantes`}
            </button>
          )}
        </div>

        <button
          onClick={() => setDismissed(true)}
          className="shrink-0 text-amber-600 hover:text-amber-900"
          aria-label="Ocultar alerta"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
