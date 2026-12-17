import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { Link } from 'react-router-dom';
import { ordersApi } from '../api/orders.js';
import { appointmentsApi } from '../api/appointments.js';
import { Card, Input, Select, StatusBadge } from '../components/common/UI.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';
import { useAuth } from '../context/AuthContext.jsx';

const STATUSES = ['RECIBIDO', 'DIAGNOSTICO', 'EN_PROCESO', 'ESPERANDO_REPUESTO', 'LISTO', 'ENTREGADO', 'CANCELADO'];

export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  // Requerimiento: las citas asignadas al técnico aparecen aquí también,
  // para que sepa de un vistazo qué trabajo tiene pendiente — sin tener que
  // revisar el módulo de Citas por separado. Una cita NO es una orden (aún
  // no existe el servicio), así que se muestra en su propia sección en vez
  // de mezclarla en la tabla de órdenes, donde no tendría número ni estado.
  const [myAppointments, setMyAppointments] = useState([]);
  // Los filtros se conservan al cambiar de pestaña y volver
  const [filters, setFilters] = useFormDraft('orders:filters', { status: '', search: '' });

  const loadOrders = async (activeFilters) => {
    setLoading(true);
    try {
      const data = await ordersApi.list({
        status: activeFilters.status || undefined,
        search: activeFilters.search || undefined,
      });
      setOrders(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Se recarga con los filtros guardados del borrador, si los había
    loadOrders(filters);

    // Solo las citas aún por atender (PROGRAMADA/CONFIRMADA); las
    // completadas, canceladas o con inasistencia no aportan aquí. Solo se
    // consultan si el usuario es técnico: para admin/recepción, el módulo
    // de Citas ya ofrece la vista completa.
    if (user?.role === 'TECNICO' || user?.role === 'ADMIN') {
      appointmentsApi
        .mine()
        .then((list) => setMyAppointments(list.filter((a) => ['PROGRAMADA', 'CONFIRMADA'].includes(a.status))))
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    loadOrders(filters);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Órdenes de servicio</h1>
        <p className="text-sm text-gray-500">Gestiona el estado de cada orden y genera su ticket</p>
      </div>

      {/* Citas asignadas a este técnico que aún no se han convertido en
          orden: es trabajo que ya tiene comprometido, así que aparece aquí
          y no solo en el módulo de Citas. */}
      {myAppointments.length > 0 && (
        <Card className="border-l-4 border-l-accent-500">
          <h2 className="mb-1 font-semibold text-gray-900">
            Citas asignadas a ti ({myAppointments.length})
          </h2>
          <p className="mb-3 text-sm text-gray-500">
            Aún no tienen una orden creada. Al recibir el equipo, créala desde el módulo de Citas.
          </p>
          <ul className="divide-y divide-gray-100 text-sm">
            {myAppointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                <span className="font-medium text-gray-900">
                  {new Date(a.scheduledAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
                <span className="text-gray-700">{a.contactName}</span>
                {a.contactPhone && <span className="text-xs text-gray-500">{a.contactPhone}</span>}
                {a.problemDescription && (
                  <span className="w-full text-xs text-gray-500 sm:w-auto sm:flex-1 sm:truncate">
                    {a.problemDescription}
                  </span>
                )}
                <Link to="/citas" className="ml-auto text-xs font-medium text-brand-700 hover:underline">
                  Ver cita
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <form onKeyDown={preventEnterSubmit} onSubmit={handleFilterSubmit} className="grid gap-3 sm:grid-cols-[1fr,200px,auto] sm:items-end">
          <Input
            label="Buscar"
            placeholder="Número de orden, cliente o teléfono"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
          <Select
            label="Estado"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">Todos</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>
            ))}
          </Select>
          <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
            Filtrar
          </button>
        </form>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Orden</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Servicio</th>
              <th className="px-4 py-3">Técnico asignado</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Fecha</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">Cargando...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">No se encontraron órdenes</td></tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link to={`/ordenes/${order.id}`} className="flex items-center gap-2 font-medium text-brand-700 hover:underline">
                      <span className="data-value">{order.orderNumber}</span>
                      {/* La prioridad solo importa mientras la orden espera
                          técnico: una vez asignada, ya no compite por turno,
                          así que la etiqueta deja de mostrarse. Se comprueba
                          aquí (además de en el backend) para que las órdenes
                          ya guardadas con isPriority=true y técnico asignado
                          tampoco la muestren, sin tener que corregir datos. */}
                      {order.isPriority && !order.assignedTo && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Prioritaria</span>
                      )}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{order.client?.nombre} {order.client?.apellidos}</td>
                  <td className="px-4 py-3 text-gray-600">{order.serviceType?.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {order.assignedTo?.fullName || <span className="text-gray-400">Sin asignar</span>}
                  </td>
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
