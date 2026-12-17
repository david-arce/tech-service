import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, Wrench } from 'lucide-react';
import { ordersApi } from '../api/orders.js';
import { goalsApi } from '../api/settings.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Card, StatusBadge } from '../components/common/UI.jsx';

// Requerimiento: cada técnico puede visualizar los servicios asignados en su
// perfil, junto con sus metas de productividad, para incentivar su desempeño.
export default function MyProfilePage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([ordersApi.mine(), goalsApi.progress(user?.id)])
      .then(([myOrders, myGoals]) => {
        setOrders(myOrders);
        setGoals(myGoals);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  const activeOrders = orders.filter((o) => !['ENTREGADO', 'CANCELADO'].includes(o.status));
  const completedThisPeriod = orders.filter((o) => o.status === 'ENTREGADO').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">{user?.fullName}</h1>
        <p className="text-sm text-gray-500">{user?.role} · {user?.email}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Wrench} label="Servicios activos" value={activeOrders.length} />
        <StatCard icon={Wrench} label="Servicios entregados" value={completedThisPeriod} />
        <StatCard icon={Target} label="Metas asignadas" value={goals.length} />
      </div>

      {/* Requerimiento: metas de productividad visibles en el perfil individual */}
      <Card>
        <h2 className="mb-4 font-semibold text-gray-900">Mis metas de productividad</h2>
        {loading ? (
          <p className="text-sm text-gray-400">Cargando...</p>
        ) : goals.length === 0 ? (
          <p className="text-sm text-gray-400">Aún no tienes metas asignadas para este periodo.</p>
        ) : (
          <div className="space-y-4">
            {goals.map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-800">
                    {g.serviceType ? g.serviceType.replaceAll('_', ' ') : 'Facturación total'} · {g.period}
                  </span>
                  <span className={g.percentage >= 100 ? 'font-semibold text-emerald-600' : 'text-gray-500'}>
                    ${Number(g.actualAmount || 0).toLocaleString('es-CO')} / ${Number(g.targetAmount).toLocaleString('es-CO')}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full transition-all ${g.percentage >= 100 ? 'bg-emerald-500' : 'bg-brand-600'}`}
                    style={{ width: `${g.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Requerimiento: servicios asignados visibles en el perfil del técnico */}
      <Card className="overflow-x-auto p-0">
        <h2 className="border-b px-4 py-3 font-semibold text-gray-900">Mis servicios asignados</h2>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Orden</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Equipo</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Ingreso</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">Cargando...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No tienes servicios asignados</td></tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link to={`/ordenes/${o.id}`} className="flex items-center gap-2 font-medium text-brand-700 hover:underline">
                      {o.orderNumber}
                      {o.isPriority && !o.assignedTo && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Prioritaria</span>
                      )}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{o.client?.nombre} {o.client?.apellidos}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {o.equipment ? `${o.equipment.brand} ${o.equipment.model}` : '—'}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  <td className="px-4 py-3 text-gray-500">{new Date(o.createdAt).toLocaleDateString('es-CO')}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <Card className="flex items-center gap-4">
      <div className="rounded-lg bg-brand-50 p-3 text-brand-700">
        <Icon size={20} />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </Card>
  );
}
