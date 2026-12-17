import { useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { equipmentApi } from '../api/equipment.js';
import { Card, Input, Button, StatusBadge } from '../components/common/UI.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';

// Requerimiento: búsqueda de equipos por cédula del cliente o por número de
// serie, para mantener un historial técnico del EQUIPO independiente del
// cliente (un mismo equipo puede haber pasado por varios dueños o haber
// entrado varias veces al taller).
export default function EquipmentSearchPage() {
  // Los criterios se conservan al cambiar de pestaña y volver
  const [documento, setDocumento] = useFormDraft('equipSearch:documento', '');
  const [serie, setSerie] = useFormDraft('equipSearch:serie', '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!documento.trim() && !serie.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const data = await equipmentApi.search({
        documento: documento.trim() || undefined,
        serie: serie.trim() || undefined,
      });
      setResults(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Buscar equipo</h1>
        <p className="text-sm text-gray-500">Consulta el historial técnico de un equipo por cédula del cliente o número de serie</p>
      </div>

      <Card>
        <form onKeyDown={preventEnterSubmit} onSubmit={handleSearch} className="grid gap-3 sm:grid-cols-[1fr,1fr,auto] sm:items-end">
          <Input
            label="Cédula del cliente"
            placeholder="Ej: 1020304050"
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
          />
          <Input
            label="Número de serie"
            placeholder="Ej: HP123"
            value={serie}
            onChange={(e) => setSerie(e.target.value)}
          />
          <Button type="submit" disabled={loading}>
            <Search size={16} />
            {loading ? 'Buscando...' : 'Buscar'}
          </Button>
        </form>
      </Card>

      {searched && !loading && results.length === 0 && (
        <Card><p className="text-center text-sm text-gray-400">No se encontraron equipos con esos criterios.</p></Card>
      )}

      {results.map((eq) => (
        <Card key={eq.id}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-3">
            <div>
              <h2 className="font-semibold text-gray-900">{eq.brand} {eq.model}</h2>
              <p className="text-sm text-gray-500">
                {eq.type}
                {eq.serie && ` · Serie: ${eq.serie}`}
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="font-medium text-gray-800">{eq.client?.nombre} {eq.client?.apellidos}</p>
              <p className="text-gray-500">CC {eq.client?.documento} · {eq.client?.telefonoCelular}</p>
            </div>
          </div>

          <div className="mb-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {eq.caracteristicas && <Detail label="Características" value={eq.caracteristicas} />}
            {eq.conceptoInicial && <Detail label="Concepto inicial" value={eq.conceptoInicial} />}
            {eq.estadoActual && <Detail label="Estado actual" value={eq.estadoActual} />}
            {eq.description && <Detail label="Accesorios entregados" value={eq.description} />}
          </div>

          <h3 className="mb-2 text-sm font-semibold text-gray-700">
            Historial técnico ({eq.orders?.length || 0} {eq.orders?.length === 1 ? 'servicio' : 'servicios'})
          </h3>
          {!eq.orders || eq.orders.length === 0 ? (
            <p className="text-sm text-gray-400">Este equipo aún no tiene órdenes registradas.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {eq.orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2 last:border-0">
                  <Link to={`/ordenes/${o.id}`} className="font-medium text-brand-700 hover:underline">
                    {o.orderNumber}
                  </Link>
                  <span className="text-gray-600">{o.serviceType?.replaceAll('_', ' ')}</span>
                  <span className="text-gray-500">{o.performedBy?.fullName || o.assignedTo?.fullName || 'Sin técnico'}</span>
                  <StatusBadge status={o.status} />
                  <span className="text-xs text-gray-400">{new Date(o.createdAt).toLocaleDateString('es-CO')}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <span className="text-gray-500">{label}: </span>
      <span className="text-gray-800">{value}</span>
    </div>
  );
}
