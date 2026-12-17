import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { assignableUsers } from '../utils/users.js';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { appointmentsApi } from '../api/appointments.js';
import { clientsCrudApi } from '../api/clients.js';
import { citiesApi, serviceTypesApi } from '../api/settings.js';
import { usersApi } from '../api/users.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Card, Input, TextArea, Button, Modal, Select, SearchableSelect } from '../components/common/UI.jsx';


// Requerimiento 8 (original) y 2 (portal): módulo de agendamiento de citas.
// Aquí se listan tanto las citas agendadas internamente por el personal
// como las agendadas por clientes desde el portal público (/agendar-cita),
// estas últimas marcadas como prioritarias.
export default function AppointmentsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  // Requerimiento: los técnicos entran en modo solo lectura — ven todas las
  // citas agendadas, pero no pueden crear, editar, cancelar ni asignar.
  const canManage = user?.role !== 'TECNICO';

  const [appointments, setAppointments] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [assigningId, setAssigningId] = useState(null);

  const loadAppointments = () => appointmentsApi.list().then(setAppointments);

  useEffect(() => {
    loadAppointments().finally(() => setLoading(false));
    // El listado de técnicos solo se necesita si el usuario puede asignar
    if (isAdmin) {
      usersApi.list().then((all) => setTechnicians(assignableUsers(all, user?.id)));
    }
  }, [isAdmin]);

  // Requerimiento: el admin asigna un técnico a las citas agendadas por el cliente
  const handleAssign = async (appointmentId, technicianId) => {
    setAssigningId(appointmentId);
    try {
      await appointmentsApi.assignTechnician(appointmentId, technicianId || null);
      await loadAppointments();
      toast.success(technicianId ? 'Técnico asignado. Se notificó al cliente por WhatsApp.' : 'Se quitó la asignación');
    } catch (err) {
      // El backend rechaza la asignación si el técnico ya tiene otra cita
      // que se cruza con ese horario.
      toast.error(err.response?.data?.message || 'No se pudo asignar el técnico');
    } finally {
      setAssigningId(null);
    }
  };

  const handleCancel = async (id) => {
    if (!confirm('¿Cancelar esta cita?')) return;
    await appointmentsApi.cancel(id);
    toast.success('Cita cancelada');
    loadAppointments();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Citas agendadas</h1>
          <p className="text-sm text-gray-500">
            {canManage ? 'Programa visitas técnicas o entregas de equipos' : 'Consulta de todas las citas agendadas'}
          </p>
        </div>
        {canManage && <Button onClick={() => setModalOpen(true)}>+ Nueva cita</Button>}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Fecha y hora</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Técnico asignado</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-400">Cargando...</td></tr>
            ) : appointments.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-400">No hay citas agendadas</td></tr>
            ) : (
              appointments.map((a) => (
                <tr key={a.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {new Date(a.scheduledAt).toLocaleString('es-CO')}
                      {a.priority && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Prioritaria</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{a.contactName} {a.contactLastName}</div>
                    <div className="text-xs text-gray-400">{a.contactPhone} · CC {a.documento}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {a.serviceTypeName && <div className="font-medium text-gray-700">{a.serviceTypeName}</div>}
                    <div className="text-xs text-gray-500">{a.problemDescription}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin && a.status !== 'CANCELADA' ? (
                      <Select
                        className="w-44"
                        value={a.assignedTo?.id || ''}
                        disabled={assigningId === a.id}
                        onChange={(e) => handleAssign(a.id, e.target.value)}
                      >
                        <option value="">Sin asignar</option>
                        {technicians.map((t) => (
                          <option key={t.id} value={t.id}>{t.assignLabel}</option>
                        ))}
                      </Select>
                    ) : (
                      <span className={a.assignedTo ? 'text-gray-700' : 'text-amber-600'}>
                        {a.assignedTo?.fullName || 'Sin asignar'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{a.status}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {a.resultingOrder ? (
                      // La cita ya derivó en una orden: se enlaza a ella
                      <Link to={`/ordenes/${a.resultingOrder.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                        Ver orden {a.resultingOrder.orderNumber}
                      </Link>
                    ) : (
                      !['CANCELADA', 'COMPLETADA'].includes(a.status) && (
                        <>
                          {/* Requerimiento 1: la orden se crea desde la cita,
                              con los datos del cliente ya precargados.
                              Requerimiento: un técnico puede crear la orden
                              de SU cita asignada (es quien recibe al
                              cliente); las de otros técnicos no le aparecen.
                              El backend valida lo mismo. */}
                          {(canManage || a.assignedTo?.id === user?.id) && (
                            <button
                              onClick={() => navigate(`/equipos?appointmentId=${a.id}`)}
                              className="mr-3 text-sm font-medium text-brand-700 hover:underline"
                            >
                              Crear orden
                            </button>
                          )}
                          {/* Cancelar sigue siendo exclusivo de quien
                              coordina la agenda (admin/recepción). */}
                          {canManage && (
                            <button onClick={() => handleCancel(a.id)} className="text-sm text-red-600 hover:underline">
                              Cancelar
                            </button>
                          )}
                        </>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      {canManage && (
        <NewAppointmentModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onCreated={() => {
            setModalOpen(false);
            loadAppointments();
          }}
        />
      )}
    </div>
  );
}

function NewAppointmentModal({ open, onClose, onCreated }) {
  const [clients, setClients] = useState([]);
  const [cities, setCities] = useState([]);
  const [serviceTypes, setServiceTypes] = useState([]);
  const [form, setForm] = useState({
    clientId: '',
    documento: '',
    contactName: '',
    contactLastName: '',
    contactPhone: '',
    contactEmail: '',
    serviceTypeName: '',
    problemDescription: '',
    scheduledAt: '',
    durationMin: 30,
    address: '',
    city: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      clientsCrudApi.list().then(setClients);
      citiesApi.list().then(setCities);
      serviceTypesApi.list().then(setServiceTypes);
    }
  }, [open]);

  // Si el personal enlaza un cliente ya existente, se auto-completan sus datos de contacto
  const handleClientSelect = (clientId) => {
    const client = clients.find((c) => c.id === clientId);
    setForm({
      ...form,
      clientId,
      documento: client ? client.documento : form.documento,
      contactName: client ? client.nombre : form.contactName,
      contactLastName: client ? client.apellidos : form.contactLastName,
      contactPhone: client ? client.telefonoCelular : form.contactPhone,
      contactEmail: client?.email || form.contactEmail,
      city: client?.ciudad || form.city,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await appointmentsApi.create({ ...form, clientId: form.clientId || undefined });
      toast.success('Cita agendada correctamente');
      onCreated();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo agendar la cita');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Nueva cita">
      <form onKeyDown={preventEnterSubmit} onSubmit={handleSubmit} className="space-y-4">
        <Select label="Cliente ya registrado (opcional)" value={form.clientId} onChange={(e) => handleClientSelect(e.target.value)}>
          <option value="">Sin enlazar / cliente nuevo</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre} {c.apellidos} · {c.telefonoCelular}</option>
          ))}
        </Select>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Documento de identidad"
            required
            placeholder="Ej: 1020304050"
            value={form.documento}
            onChange={(e) => setForm({ ...form, documento: e.target.value })}
          />
          <Input label="Nombre" required value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Apellidos" required value={form.contactLastName} onChange={(e) => setForm({ ...form, contactLastName: e.target.value })} />
          <Input label="Teléfono" required value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
        </div>
        <Input label="Correo (opcional)" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />

        <Select label="Tipo de servicio" required value={form.serviceTypeName} onChange={(e) => setForm({ ...form, serviceTypeName: e.target.value })}>
          <option value="">Selecciona un servicio</option>
          {serviceTypes.map((st) => <option key={st.id} value={st.name}>{st.name}</option>)}
        </Select>

        <TextArea label="Motivo / descripción del problema" required value={form.problemDescription} onChange={(e) => setForm({ ...form, problemDescription: e.target.value })} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Fecha y hora" type="datetime-local" required value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
          <Input label="Duración (minutos)" type="number" min={10} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <SearchableSelect label="Ciudad" options={cities.map((c) => ({ value: c.name, label: c.name }))} value={form.city} onChange={(value) => setForm({ ...form, city: value })} />
          <Input label="Dirección (si aplica)" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>

        <TextArea label="Notas (opcional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Agendar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
