import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Laptop, ClipboardList, CalendarClock, Search, AlertCircle, CheckCircle2, Clock, Target } from 'lucide-react';
import { historyApi, ordersApi } from '../api/orders.js';
import { appointmentsApi } from '../api/appointments.js';
import { goalsApi } from '../api/settings.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Card, StatusBadge } from '../components/common/UI.jsx';

// Panel administrativo: estadísticas generales, lista de espera con los
// servicios agendados en cabeza (mantienen la prioridad hasta que se asignan
// a un técnico), y avance de las metas.
export default function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  // Requerimiento: los técnicos ven todas las citas (modo lectura), pero
  // solo el ADMIN puede asignarles un técnico.
  const canAssignAppointments = isAdmin;

  const [summary, setSummary] = useState([]);
  const [orders, setOrders] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      historyApi.summary(),
      ordersApi.list(),
      appointmentsApi.list(),
      goalsApi.progress(),
    ])
      .then(([s, o, a, g]) => {
        setSummary(s);
        setOrders(o);
        setAppointments(a);
        setGoals(g);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const countOf = (status) => summary.find((s) => s.status === status)?.count || 0;
  const totalOrders = summary.reduce((acc, s) => acc + s.count, 0);
  const inProgress = countOf('EN_PROCESO') + countOf('DIAGNOSTICO') + countOf('ESPERANDO_REPUESTO');

  // Lista de espera: órdenes aún sin técnico asignado. Las que vienen de una
  // cita agendada (isPriority) van de primeras y mantienen esa posición
  // hasta que se les asigna un técnico.
  const waitingList = orders
    .filter((o) => !o.assignedTo && !['ENTREGADO', 'CANCELADO'].includes(o.status))
    .sort((a, b) => {
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });

  // Citas pendientes de asignar técnico. NO se filtran por fecha a propósito:
  // una cita vencida sin asignar sigue siendo un pendiente que el admin debe
  // resolver (reagendar o cancelar), así que no debe desaparecer del panel.
  const unassignedAppointments = appointments
    .filter((a) => ['PROGRAMADA', 'CONFIRMADA'].includes(a.status) && !a.assignedTo)
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Panel general</h1>
        <p className="text-sm text-gray-500">Estado actual de la operación y servicios pendientes de asignar</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ClipboardList} label="Órdenes totales" value={totalOrders} tone="brand" />
        <StatCard icon={Clock} label="En proceso" value={inProgress} tone="amber" />
        <StatCard icon={AlertCircle} label="En lista de espera" value={waitingList.length} tone="red" />
        <StatCard icon={CheckCircle2} label="Listas para entregar" value={countOf('LISTO')} tone="emerald" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickLink to="/equipos" icon={Laptop} title="Ingresar equipo" subtitle="Nuevo formulario de servicio" />
        <QuickLink to="/ordenes" icon={ClipboardList} title="Órdenes activas" subtitle="Ver y gestionar tickets" />
        <QuickLink to="/buscar-equipo" icon={Search} title="Buscar equipo" subtitle="Por cédula o número de serie" />
        <QuickLink
          to="/citas"
          icon={CalendarClock}
          title={canAssignAppointments ? 'Agendar cita' : 'Ver citas'}
          subtitle={canAssignAppointments ? 'Programar visita o entrega' : 'Consulta las citas agendadas'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Lista de espera con prioridad de los servicios agendados */}
        <Card className="p-0">
          <h2 className="border-b px-4 py-3 font-semibold text-gray-900">
            Lista de espera <span className="text-sm font-normal text-gray-500">(sin técnico asignado)</span>
          </h2>
          {loading ? (
            <p className="px-4 py-6 text-sm text-gray-400">Cargando...</p>
          ) : waitingList.length === 0 ? (
            <p className="px-4 py-6 text-sm text-gray-400">No hay servicios pendientes de asignar.</p>
          ) : (
            <ul className="divide-y">
              {waitingList.slice(0, 8).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <Link to={`/ordenes/${o.id}`} className="flex items-center gap-2 font-medium text-brand-700 hover:underline">
                    {o.orderNumber}
                    {o.isPriority && !o.assignedTo && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Prioritaria</span>
                    )}
                  </Link>
                  <span className="flex-1 truncate text-gray-600">{o.client?.nombre} {o.client?.apellidos}</span>
                  <StatusBadge status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="font-semibold text-gray-900">Citas por asignar</h2>
              {unassignedAppointments.length > 0 && (
                <Link
                  to="/citas"
                  className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-200"
                >
                  {unassignedAppointments.length} pendiente{unassignedAppointments.length === 1 ? '' : 's'}
                </Link>
              )}
            </div>
            {loading ? (
              <p className="px-4 py-6 text-sm text-gray-400">Cargando...</p>
            ) : unassignedAppointments.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400">
                Todas las citas ya tienen técnico asignado.
              </p>
            ) : (
              <ul className="divide-y">
                {unassignedAppointments.slice(0, 6).map((a) => {
                  const vencida = new Date(a.scheduledAt) < new Date();
                  return (
                    <li key={a.id} className="px-4 py-2.5 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 font-medium text-gray-800">
                          {a.contactName}
                          {vencida && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                              Vencida
                            </span>
                          )}
                        </span>
                        {canAssignAppointments && (
                          <Link
                            to="/citas"
                            className="shrink-0 text-xs font-medium text-brand-700 hover:underline"
                          >
                            Asignar
                          </Link>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                        <span>{new Date(a.scheduledAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        {a.city && <span>· {a.city}</span>}
                        {a.serviceModality && <span>· {a.serviceModality}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {isAdmin && (
            <Card>
              <h2 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
                <Target size={16} /> Avance de metas
              </h2>
              {goals.length === 0 ? (
                <p className="text-sm text-gray-400">
                  Aún no hay metas configuradas. <Link to="/ajustes" className="text-brand-700 hover:underline">Crear metas</Link>
                </p>
              ) : (
                <div className="space-y-3">
                  {goals.slice(0, 4).map((g) => (
                    <div key={g.id}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-gray-700">
                          {g.user?.fullName || (g.serviceType ? g.serviceType.replaceAll('_', ' ') : 'General')}
                        </span>
                        <span className="text-gray-500">
                          ${Number(g.actualAmount || 0).toLocaleString('es-CO')} / ${Number(g.targetAmount).toLocaleString('es-CO')}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                        <div
                          className={`h-full rounded-full ${g.percentage >= 100 ? 'bg-emerald-500' : 'bg-brand-600'}`}
                          style={{ width: `${g.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      <Card>
        <h2 className="mb-4 font-semibold text-gray-900">Órdenes por estado</h2>
        {loading ? (
          <p className="text-sm text-gray-500">Cargando...</p>
        ) : summary.length === 0 ? (
          <p className="text-sm text-gray-500">Aún no hay órdenes registradas.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {summary.map((s) => (
              <div key={s.status} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2">
                <StatusBadge status={s.status} />
                <span className="text-sm font-semibold text-gray-700">{s.count}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

const TONES = {
  brand: 'bg-brand-50 text-brand-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  emerald: 'bg-emerald-50 text-emerald-700',
};

function StatCard({ icon: Icon, label, value, tone = 'brand' }) {
  return (
    <Card className="flex items-center gap-4">
      <div className={`rounded-lg p-3 ${TONES[tone]}`}>
        <Icon size={20} />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </Card>
  );
}

function QuickLink({ to, icon: Icon, title, subtitle }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="rounded-lg bg-brand-50 p-3 text-brand-700">
        <Icon size={22} />
      </div>
      <div>
        <p className="font-medium text-gray-900">{title}</p>
        <p className="text-sm text-gray-500">{subtitle}</p>
      </div>
    </Link>
  );
}


// Vista consolidada para el técnico: sus órdenes activas y sus próximas
// citas, para que tenga todo lo suyo a la vista sin cambiar de pestaña.
function TechnicianPanel({ orders, appointments, loading }) {
  const activeOrders = orders
    .filter((o) => !['ENTREGADO', 'CANCELADO'].includes(o.status))
    .sort((a, b) => {
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });

  const upcoming = appointments
    .filter((a) => ['PROGRAMADA', 'CONFIRMADA'].includes(a.status))
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-0">
        <h2 className="border-b px-4 py-3 font-semibold text-gray-900">
          Mis órdenes activas <span className="text-sm font-normal text-gray-500">({activeOrders.length})</span>
        </h2>
        {loading ? (
          <p className="px-4 py-6 text-sm text-gray-400">Cargando...</p>
        ) : activeOrders.length === 0 ? (
          <p className="px-4 py-6 text-sm text-gray-400">No tienes órdenes activas asignadas.</p>
        ) : (
          <ul className="divide-y">
            {activeOrders.slice(0, 6).map((o) => (
              <li key={o.id} className="px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <Link to={`/ordenes/${o.id}`} className="flex items-center gap-2 font-medium text-brand-700 hover:underline">
                    {o.orderNumber}
                    {o.isPriority && !o.assignedTo && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Prioritaria</span>
                    )}
                  </Link>
                  <StatusBadge status={o.status} />
                </div>
                <div className="mt-0.5 text-xs text-gray-500">
                  {o.client?.nombre} {o.client?.apellidos}
                  {o.equipment && ` · ${o.equipment.brand} ${o.equipment.model}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-0">
        <h2 className="border-b px-4 py-3 font-semibold text-gray-900">
          Mis citas asignadas <span className="text-sm font-normal text-gray-500">({upcoming.length})</span>
        </h2>
        {loading ? (
          <p className="px-4 py-6 text-sm text-gray-400">Cargando...</p>
        ) : upcoming.length === 0 ? (
          <p className="px-4 py-6 text-sm text-gray-400">No tienes citas asignadas.</p>
        ) : (
          <ul className="divide-y">
            {upcoming.slice(0, 6).map((a) => (
              <li key={a.id} className="px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-gray-800">{a.contactName} {a.contactLastName}</span>
                  <span className="text-xs text-gray-500">
                    {new Date(a.scheduledAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-gray-500">
                  {a.serviceTypeName || a.problemDescription}
                  {a.city && ` · ${a.city}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
