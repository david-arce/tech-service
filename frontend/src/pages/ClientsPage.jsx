import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, Building2, User, Plus } from 'lucide-react';
import { clientsCrudApi } from '../api/clients.js';
import { citiesApi } from '../api/settings.js';
import { Card, Input, Button, Modal, SearchableSelect, TextArea, StatusBadge } from '../components/common/UI.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';

const initialForm = {
  documento: '',
  nombre: '',
  apellidos: '',
  ciudad: '',
  telefonoFijo: '',
  telefonoCelular: '',
  email: '',
  address: '',
  isCompany: false,
  companyName: '',
  contactPerson: '',
  notes: '',
  // Área de la empresa (texto libre, solo clientes empresa)
  area: '',
};

// Requerimiento: apartado de clientes para llevar trazabilidad de todos los
// servicios que se le prestan (útil cuando una empresa trae 20 equipos).
export default function ClientsPage() {
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useFormDraft('clients:search', '');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [traceClient, setTraceClient] = useState(null);

  // Requerimiento: eliminar un cliente o empresa registrado por error. El
  // backend lo rechaza si ya tiene equipos, órdenes o citas, y explica el
  // motivo — ese mensaje se muestra tal cual al usuario.
  const handleDelete = async (client) => {
    const nombre = client.isCompany && client.companyName
      ? client.companyName
      : `${client.nombre} ${client.apellidos}`;

    const confirmado = window.confirm(
      `¿Eliminar a ${nombre}?\n\n` +
        'Esta acción no se puede deshacer.\n\n' +
        'Si ya tiene equipos, órdenes o citas registradas, no podrá eliminarse.',
    );
    if (!confirmado) return;

    try {
      await clientsCrudApi.remove(client.id);
      toast.success('Cliente eliminado');
      load(search);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo eliminar el cliente');
    }
  };

  const load = (term) => {
    setLoading(true);
    clientsCrudApi
      .list(term || undefined)
      .then(setClients)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="section-title">Clientes</h1>
          <p className="mt-1 text-sm text-gray-500">Consulta y administra los clientes y su historial de servicios</p>
        </div>
        <Button onClick={() => { setEditing(null); setModalOpen(true); }}>
          <Plus size={16} /> Nuevo cliente
        </Button>
      </div>

      <Card>
        <form onKeyDown={preventEnterSubmit}
          onSubmit={(e) => { e.preventDefault(); load(search); }}
          className="flex flex-wrap items-end gap-3"
        >
          <Input
            label="Buscar"
            placeholder="Documento, nombre, empresa o teléfono"
            className="min-w-[240px] flex-1"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button type="submit"><Search size={16} /> Buscar</Button>
        </form>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3 text-center">Equipos</th>
              <th className="px-4 py-3 text-center">Servicios</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">Cargando...</td></tr>
            ) : clients.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">No se encontraron clientes</td></tr>
            ) : (
              clients.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {c.isCompany ? (
                        <Building2 size={15} className="shrink-0 text-accent-600" />
                      ) : (
                        <User size={15} className="shrink-0 text-gray-400" />
                      )}
                      <div>
                        <div className="font-medium text-gray-900">
                          {c.isCompany && c.companyName ? c.companyName : `${c.nombre} ${c.apellidos}`}
                        </div>
                        {c.isCompany && (
                          <div className="text-xs text-gray-500">
                            Contacto: {c.contactPerson || `${c.nombre} ${c.apellidos}`}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{c.documento}</td>
                  <td className="px-4 py-3 text-gray-600">
                    <div>{c.telefonoCelular}</div>
                    {c.email && <div className="text-xs text-gray-400">{c.email}</div>}
                  </td>
                  <td className="px-4 py-3 text-center font-medium">{c._count?.equipment ?? 0}</td>
                  <td className="px-4 py-3 text-center font-medium">{c._count?.orders ?? 0}</td>
                  <td className="px-4 py-3 space-x-3 whitespace-nowrap text-right">
                    <button onClick={() => setTraceClient(c)} className="text-sm font-medium text-brand-700 hover:underline">
                      Ver historial
                    </button>
                    <button
                      onClick={() => { setEditing(c); setModalOpen(true); }}
                      className="text-sm text-gray-500 hover:text-gray-800 hover:underline"
                    >
                      Editar
                    </button>
                    <button onClick={() => handleDelete(c)} className="text-sm text-red-600 hover:underline">
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <ClientFormModal
        open={modalOpen}
        client={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => { setModalOpen(false); load(search); }}
      />

      <TraceabilityModal client={traceClient} onClose={() => setTraceClient(null)} />
    </div>
  );
}

function ClientFormModal({ open, client, onClose, onSaved }) {
  const [form, setForm] = useState(initialForm);
  const [cities, setCities] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    citiesApi.list().then(setCities);
    // Se fusiona con initialForm (no al revés) y luego se reemplaza null por
    // '' en cada campo: Prisma devuelve null en los opcionales sin llenar
    // (ej. notes), y React marca de "no controlado" un input con value=null.
    if (client) {
      const merged = { ...initialForm, ...client };
      Object.keys(merged).forEach((key) => {
        if (merged[key] === null) merged[key] = '';
      });
      setForm(merged);
    } else {
      setForm(initialForm);
    }
  }, [open, client]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // El backend rechaza cualquier campo fuera del DTO (id, createdAt,
      // updatedAt, _count llegan pegados al fusionar el cliente arriba, y
      // nunca deben reenviarse). Solo se manda lo que initialForm define.
      const payload = Object.fromEntries(
        Object.keys(initialForm).map((key) => [key, form[key]]),
      );

      // Requerimiento: una empresa no captura nombre ni apellidos, pero la
      // base de datos los exige. Se rellenan con la razón social para que
      // cualquier vista que los muestre (listados, tickets, correos) siga
      // funcionando sin casos especiales por todo el proyecto.
      if (payload.isCompany) {
        payload.nombre = payload.companyName || '';
        payload.apellidos = '';
      } else {
        // El área solo aplica a empresas
        delete payload.area;
      }

      if (client) {
        await clientsCrudApi.update(client.id, payload);
        toast.success('Cliente actualizado');
      } else {
        await clientsCrudApi.create(payload);
        toast.success('Cliente creado');
      }
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el cliente');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={client ? 'Editar cliente' : 'Nuevo cliente'}>
      <form onKeyDown={preventEnterSubmit} onSubmit={handleSubmit} className="space-y-4">
        <label className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
            checked={form.isCompany}
            onChange={(e) => setForm({ ...form, isCompany: e.target.checked })}
          />
          Es una empresa (varios equipos a nombre del mismo cliente)
        </label>

        {form.isCompany && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Razón social"
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            />
            <Input
              label="Persona de contacto"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
            />
            <Input
              label="Área (opcional)"
              placeholder="Ej: Contabilidad, Recepción, Bodega"
              maxLength={80}
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
            />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={form.isCompany ? 'NIT' : 'Documento de identidad'}
            required
            value={form.documento}
            onChange={(e) => setForm({ ...form, documento: e.target.value })}
          />
          <SearchableSelect
            label="Ciudad"
            options={cities.map((c) => ({ value: c.name, label: c.name }))}
            value={form.ciudad}
            onChange={(value) => setForm({ ...form, ciudad: value })}
          />
          {/* Requerimiento: una empresa no tiene nombre ni apellidos — su
              identidad es la razón social, que se captura arriba. Estos
              campos son obligatorios en la base de datos, así que al guardar
              se rellenan automáticamente con la razón social (ver handleSubmit). */}
          {!form.isCompany && (
            <>
              <Input label="Nombre" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              <Input label="Apellidos" required value={form.apellidos} onChange={(e) => setForm({ ...form, apellidos: e.target.value })} />
            </>
          )}
          <Input label="Teléfono fijo" value={form.telefonoFijo} onChange={(e) => setForm({ ...form, telefonoFijo: e.target.value })} />
          <Input label="Teléfono celular" required value={form.telefonoCelular} onChange={(e) => setForm({ ...form, telefonoCelular: e.target.value })} />
          <Input label="Correo" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Dirección" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>

        <TextArea label="Notas (opcional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Historial completo del cliente: equipos, servicios y totales facturados
function TraceabilityModal({ client, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!client) return;
    setLoading(true);
    clientsCrudApi.traceability(client.id).then(setData).finally(() => setLoading(false));
  }, [client]);

  const nombre = client?.isCompany && client?.companyName ? client.companyName : `${client?.nombre} ${client?.apellidos}`;

  return (
    <Modal open={!!client} onClose={onClose} title={`Historial · ${nombre}`}>
      {loading || !data ? (
        <p className="text-sm text-gray-400">Cargando...</p>
      ) : (
        <div className="space-y-5 text-sm">
          {client?.isCompany && client.area && (
            <p className="text-xs text-gray-500">
              Área: <span className="font-medium text-accent-700">{client.area}</span>
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Equipos" value={data.summary.totalEquipos} />
            <Stat label="Servicios" value={data.summary.totalOrdenes} />
            <Stat label="En proceso" value={data.summary.ordenesEnProceso} />
            <Stat label="Facturado" value={`$${Number(data.summary.totalFacturado).toLocaleString('es-CO')}`} />
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Servicios</h3>
            {data.orders.length === 0 ? (
              <p className="text-gray-400">Este cliente aún no tiene servicios registrados.</p>
            ) : (
              <ul className="space-y-2">
                {data.orders.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2 last:border-0">
                    <Link to={`/ordenes/${o.id}`} className="font-medium text-brand-700 hover:underline">
                      {o.orderNumber}
                    </Link>
                    <span className="text-gray-600">
                      {o.equipment ? `${o.equipment.brand} ${o.equipment.model}${o.equipment.area ? ` (${o.equipment.area})` : ''}` : o.serviceType?.replaceAll('_', ' ')}
                    </span>
                    <StatusBadge status={o.status} />
                    <span className="text-xs text-gray-500">
                      {o.totalCost ? `$${Number(o.totalCost).toLocaleString('es-CO')}` : '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {data.equipment.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Equipos registrados ({data.equipment.length})
                </h3>
                {/* Acceso directo para crear una orden sobre un equipo ya
                    registrado, sin volver a digitar datos */}
                <Link to="/equipos-registrados" className="text-xs font-medium text-brand-700 hover:underline">
                  Gestionar equipos
                </Link>
              </div>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {data.equipment.map((e) => (
                  <li key={e.id} className="rounded-lg border border-gray-100 px-3 py-2">
                    <div className="font-medium text-gray-800">{e.brand} {e.model}</div>
                    <div className="text-xs text-gray-500">
                      {e.area && <span className="mr-1 font-medium text-accent-700">{e.area} ·</span>}
                      {e.type}{e.serie && ` · Serie: ${e.serie}`} · {e.orders?.length || 0} servicio(s)
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-gray-50 px-3 py-2 text-center">
      <div className="text-lg font-bold text-brand-800">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  );
}
