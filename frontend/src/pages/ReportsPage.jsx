import { useEffect, useState } from 'react';
import { FileBarChart, Wrench, DollarSign, Package } from 'lucide-react';
import { reportsApi } from '../api/reports.js';
import { Card, Input, Button } from '../components/common/UI.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';

const money = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;
const legible = (s) => (s || '').replaceAll('_', ' ');

// Primer día del mes actual, como rango por defecto
const inicioDeMes = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

// Requerimiento: apartado de informes con cantidad de servicios, valor y
// tipos de servicio implementados, tanto general como por técnico.
export default function ReportsPage() {
  const [range, setRange] = useFormDraft('reports:range', { fromDate: inicioDeMes(), toDate: '' });
  const [summary, setSummary] = useState(null);
  const [byTech, setByTech] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = (r) => {
    setLoading(true);
    Promise.all([
      reportsApi.summary(r.fromDate || undefined, r.toDate || undefined),
      reportsApi.byTechnician(r.fromDate || undefined, r.toDate || undefined),
    ])
      .then(([s, t]) => { setSummary(s); setByTech(t); })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="section-title">Informes</h1>
        <p className="mt-1 text-sm text-gray-500">Cantidad de servicios, facturación y tipos de servicio realizados</p>
      </div>

      <Card>
        <form
          onSubmit={(e) => { e.preventDefault(); load(range); }}
          className="flex flex-wrap items-end gap-3"
        >
          <Input
            label="Desde"
            type="date"
            className="w-44"
            value={range.fromDate}
            onChange={(e) => setRange({ ...range, fromDate: e.target.value })}
          />
          <Input
            label="Hasta"
            type="date"
            className="w-44"
            value={range.toDate}
            onChange={(e) => setRange({ ...range, toDate: e.target.value })}
          />
          <Button type="submit" disabled={loading}>{loading ? 'Cargando...' : 'Generar informe'}</Button>
          <p className="ml-auto text-xs text-gray-400">
            Los valores solo suman órdenes en estado Listo o Entregado.
          </p>
        </form>
      </Card>

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric icon={FileBarChart} label="Servicios registrados" value={summary.totalOrdenes} />
            <Metric icon={Wrench} label="Servicios facturables" value={summary.ordenesFacturables} />
            <Metric icon={DollarSign} label="Valor total" value={money(summary.valorTotal)} tone="accent" />
            <Metric icon={Package} label="Valor en partes" value={money(summary.valorPartes)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-0">
              <h2 className="border-b px-4 py-3 font-semibold text-gray-900">Por tipo de servicio</h2>
              <BreakdownTable rows={summary.porTipoServicio} keyField="serviceType" />
            </Card>

            <Card className="p-0">
              <h2 className="border-b px-4 py-3 font-semibold text-gray-900">Por modalidad</h2>
              <BreakdownTable rows={summary.porModalidad} keyField="serviceMode" />
            </Card>
          </div>

          <Card className="p-0">
            <h2 className="border-b px-4 py-3 font-semibold text-gray-900">Desglose por técnico</h2>
            {byTech.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400">No hay técnicos registrados.</p>
            ) : (
              <div className="divide-y">
                {byTech.map((row) => (
                  <div key={row.technician.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-medium text-gray-900">{row.technician.fullName}</span>
                        {!row.technician.isActive && (
                          <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-500">Inactivo</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-sm">
                        <span className="text-gray-500">
                          {row.totalOrdenes} servicio{row.totalOrdenes === 1 ? '' : 's'}
                        </span>
                        <span className="data-value font-semibold text-brand-800">{money(row.valorTotal)}</span>
                      </div>
                    </div>

                    {row.porTipoServicio.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {row.porTipoServicio.map((t) => (
                          <span
                            key={t.serviceType}
                            className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600"
                          >
                            {legible(t.serviceType)}: <strong>{t.cantidad}</strong>
                            {t.valor > 0 && ` · ${money(t.valor)}`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function BreakdownTable({ rows, keyField }) {
  if (!rows || rows.length === 0) {
    return <p className="px-4 py-6 text-sm text-gray-400">Sin datos en este periodo.</p>;
  }

  const maxCantidad = Math.max(...rows.map((r) => r.cantidad));

  return (
    <div className="divide-y">
      {rows
        .slice()
        .sort((a, b) => b.cantidad - a.cantidad)
        .map((r) => (
          <div key={r[keyField]} className="px-4 py-2.5">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-gray-700">{legible(r[keyField])}</span>
              <span className="text-gray-500">
                <strong className="text-gray-800">{r.cantidad}</strong>
                {r.valor > 0 && <span className="ml-2">{money(r.valor)}</span>}
              </span>
            </div>
            {/* Barra proporcional para comparar de un vistazo */}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-brand-600"
                style={{ width: `${maxCantidad > 0 ? (r.cantidad / maxCantidad) * 100 : 0}%` }}
              />
            </div>
          </div>
        ))}
    </div>
  );
}

const TONES = {
  brand: 'bg-brand-50 text-brand-700',
  accent: 'bg-accent-50 text-accent-600',
};

function Metric({ icon: Icon, label, value, tone = 'brand' }) {
  return (
    <Card className="flex items-center gap-4">
      <div className={`rounded-lg p-3 ${TONES[tone]}`}>
        <Icon size={20} />
      </div>
      <div className="min-w-0">
        <p className="data-value truncate text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </Card>
  );
}
