import { useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { Link } from 'react-router-dom';
import { historyApi } from '../api/orders.js';
import { Card, Input, Select, StatusBadge, Button } from '../components/common/UI.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';

const STATUSES = ['RECIBIDO', 'DIAGNOSTICO', 'EN_PROCESO', 'ESPERANDO_REPUESTO', 'LISTO', 'ENTREGADO', 'CANCELADO'];
const SERVICE_TYPES = ['MANTENIMIENTO_PC', 'MANTENIMIENTO_IMPRESORA', 'INSTALACION_PROGRAMAS', 'INSTALACION_LICENCIAS', 'DIAGNOSTICO', 'OTRO'];

// Requerimiento 3: guardar histórico y módulo de revisión con filtros de búsqueda
export default function HistoryPage() {
  // Los filtros se conservan al cambiar de pestaña, para no tener que
  // volver a escribirlos al regresar al historial.
  const [filters, setFilters] = useFormDraft('history:filters', { search: '', status: '', serviceType: '', fromDate: '', toDate: '' });
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const cleanFilters = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v !== ''),
      );
      const data = await historyApi.search(cleanFilters);
      setResults(data);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Historial de servicios</h1>
        <p className="text-sm text-gray-500">Busca por número de orden, cliente, cédula/NIT, teléfono, serie, marca, modelo o técnico</p>
      </div>

      <Card>
        <form onKeyDown={preventEnterSubmit} onSubmit={handleSearch} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            label="Búsqueda general"
            placeholder="Orden, cliente, cédula/NIT, serie, marca, técnico..."
            className="lg:col-span-2"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
          <Select label="Estado" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Todos</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
          </Select>
          <Select label="Tipo de servicio" value={filters.serviceType} onChange={(e) => setFilters({ ...filters, serviceType: e.target.value })}>
            <option value="">Todos</option>
            {SERVICE_TYPES.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Desde" type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })} />
            <Input label="Hasta" type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value })} />
          </div>
          <div className="flex items-end lg:col-span-5">
            <Button type="submit" disabled={loading}>{loading ? 'Buscando...' : 'Buscar'}</Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Orden</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Equipo / servicio</th>
              <th className="px-4 py-3">Técnico asignado</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Fecha</th>
            </tr>
          </thead>
          <tbody>
            {!searched ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">Usa los filtros para consultar el historial</td></tr>
            ) : results.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">Sin resultados para estos filtros</td></tr>
            ) : (
              results.map((order) => (
                <tr key={order.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link to={`/ordenes/${order.id}`} className="font-medium text-brand-700 hover:underline">{order.orderNumber}</Link>
                  </td>
                  <td className="px-4 py-3">
                    <div>{order.client?.isCompany && order.client?.companyName ? order.client.companyName : `${order.client?.nombre || ''} ${order.client?.apellidos || ''}`}</div>
                    <div className="text-xs text-gray-400">{order.client?.documento}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {order.equipment ? (
                      <>
                        <div>{[order.equipment.type, order.equipment.brand, order.equipment.model].filter(Boolean).join(' · ')}</div>
                        {order.equipment.area && <div className="text-xs font-medium text-accent-700">Área: {order.equipment.area}</div>}
                        {order.equipment.serie && <div className="text-xs text-gray-400">Serie: {order.equipment.serie}</div>}
                      </>
                    ) : (
                      <div className="max-w-xs truncate">{order.workDescription || 'Servicio en sitio'}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{order.assignedTo?.fullName || '—'}</td>
                  <td className="px-4 py-3"><StatusBadge status={order.status} /></td>
                  <td className="px-4 py-3 text-gray-500">{new Date(order.createdAt).toLocaleDateString('es-CO')}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
