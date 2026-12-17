import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, Building2, User, Plus, Wrench } from 'lucide-react';
import { equipmentApi } from '../api/equipment.js';
import { clientsCrudApi } from '../api/clients.js';
import AreaInput from '../components/forms/AreaInput.jsx';
import { brandsApi, modelsApi, equipmentTypesApi, sdCapacitiesApi } from '../api/settings.js';
import { Card, Input, Button, Modal, Select, SearchableSelect, TextArea, StatusBadge } from '../components/common/UI.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';
import {
  PRIORITY_OPTIONS,
  CAMERA_TECHNOLOGY_OPTIONS,
  CCTV_SUBTYPE_OPTIONS,
  DEFAULT_VISIBLE_FIELDS,
} from '../constants/equipmentOptions.js';

const money = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;

// Nombre a mostrar del cliente: la razón social si es empresa
const nombreCliente = (c) =>
  c ? (c.isCompany && c.companyName ? c.companyName : `${c.nombre} ${c.apellidos}`) : '—';

// Requerimiento: apartado de equipos por cliente (particular o empresa), para
// poder crear una orden sobre un equipo ya registrado sin volver a digitar
// los datos del cliente ni del equipo.
export default function EquipmentPage() {
  const [equipment, setEquipment] = useState([]);
  const [search, setSearch] = useFormDraft('equipment:search', '');
  const [loading, setLoading] = useState(true);
  const [formModal, setFormModal] = useState({ open: false, equipment: null });
  const [detailId, setDetailId] = useState(null);

  // Requerimiento: eliminar un equipo registrado por error. El backend lo
  // rechaza si ya tiene servicios asociados y explica el motivo — ese
  // mensaje se muestra tal cual al usuario.
  const handleDelete = async (equipment) => {
    const confirmado = window.confirm(
      `¿Eliminar el equipo ${equipment.brand} ${equipment.model}` +
        `${equipment.serie ? ` (serie ${equipment.serie})` : ''}?\n\n` +
        'Esta acción no se puede deshacer.\n\n' +
        'Si el equipo ya tiene servicios registrados, no podrá eliminarse.',
    );
    if (!confirmado) return;

    try {
      await equipmentApi.remove(equipment.id);
      toast.success('Equipo eliminado');
      load(search);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo eliminar el equipo');
    }
  };

  const load = (term) => {
    setLoading(true);
    equipmentApi
      .list({ search: term || undefined })
      .then(setEquipment)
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
          <h1 className="section-title">Equipos</h1>
          <p className="mt-1 text-sm text-gray-500">
            Equipos registrados por cliente. Desde aquí puedes crear una orden sin volver a digitar los datos.
          </p>
        </div>
        <Button onClick={() => setFormModal({ open: true, equipment: null })}>
          <Plus size={16} /> Nuevo equipo
        </Button>
      </div>

      <Card>
        <form onKeyDown={preventEnterSubmit}
          onSubmit={(e) => { e.preventDefault(); load(search); }}
          className="flex flex-wrap items-end gap-3"
        >
          <Input
            label="Buscar"
            placeholder="Marca, modelo, serie, tipo, área, cliente o documento"
            className="min-w-[260px] flex-1"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button type="submit"><Search size={16} /> Buscar</Button>
        </form>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Equipo</th>
              <th className="px-4 py-3">Serie</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3 text-center">Servicios</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">Cargando...</td></tr>
            ) : equipment.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No se encontraron equipos</td></tr>
            ) : (
              equipment.map((e) => (
                <tr key={e.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{e.brand} {e.model}</div>
                    <div className="text-xs text-gray-500">
                      {e.type === 'Otro' && e.customType ? e.customType : e.type}
                      {e.area && (
                        <span className="ml-1.5 rounded bg-accent-50 px-1.5 py-0.5 font-medium text-accent-700">{e.area}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{e.serie || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {e.client?.isCompany ? (
                        <Building2 size={14} className="shrink-0 text-accent-600" />
                      ) : (
                        <User size={14} className="shrink-0 text-gray-400" />
                      )}
                      <div>
                        <div className="text-gray-800">{nombreCliente(e.client)}</div>
                        <div className="text-xs text-gray-400">CC {e.client?.documento}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center font-medium">{e._count?.orders ?? 0}</td>
                  <td className="px-4 py-3 space-x-3 whitespace-nowrap text-right">
                    <button onClick={() => setDetailId(e.id)} className="text-sm font-medium text-brand-700 hover:underline">
                      Ver historial
                    </button>
                    <button
                      onClick={() => setFormModal({ open: true, equipment: e })}
                      className="text-sm text-gray-500 hover:text-gray-800 hover:underline"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleDelete(e)}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <EquipmentFormModal
        open={formModal.open}
        equipment={formModal.equipment}
        onClose={() => setFormModal({ open: false, equipment: null })}
        onSaved={() => { setFormModal({ open: false, equipment: null }); load(search); }}
      />

      <EquipmentDetailModal equipmentId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

const initialForm = {
  type: '',
  customType: '',
  brand: '',
  model: '',
  serie: '',
  username: '',
  password: '',
  tecnologia: '',
  memoriaSd: '',
  codigoVerificacion: '',
  cctvSubtype: '',
  // Área de la empresa a la que pertenece el equipo (solo clientes empresa)
  area: '',
  priority: 'MEDIA',
  conceptoInicial: '',
  estadoActual: '',
  caracteristicas: '',
  description: '',
  clientId: '',
};

function EquipmentFormModal({ open, equipment, onClose, onSaved }) {
  const esEdicion = Boolean(equipment);
  const [form, setForm] = useState(initialForm);
  const [clients, setClients] = useState([]);
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [types, setTypes] = useState([]);
  const [sdCapacities, setSdCapacities] = useState([]);
  const [brandId, setBrandId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    clientsCrudApi.list().then(setClients);
    brandsApi.list().then(setBrands);
    equipmentTypesApi.list().then(setTypes);
    sdCapacitiesApi.list().then(setSdCapacities);
    // Se fusiona con initialForm y se reemplaza null por '': Prisma devuelve
    // null en los campos opcionales sin llenar, y React marca de "no
    // controlado" un input/select con value=null.
    if (equipment) {
      const merged = { ...initialForm, ...equipment };
      Object.keys(merged).forEach((key) => {
        if (merged[key] === null) merged[key] = '';
      });
      setForm(merged);
    } else {
      setForm(initialForm);
    }
  }, [open, equipment]);

  // Al elegir marca se cargan sus modelos
  useEffect(() => {
    if (!brandId) { setModels([]); return; }
    modelsApi.listByBrand(brandId).then(setModels);
  }, [brandId]);

  // Requerimiento: la misma opción de "crear al vuelo" que ya existe en
  // Nuevo servicio, para no obligar a pasar por Ajustes solo para registrar
  // una marca o modelo nuevo mientras se edita un equipo.
  const handleCreateBrand = async (name) => {
    const created = await brandsApi.create(name);
    const refreshed = await brandsApi.list();
    setBrands(refreshed);
    setBrandId(created.id);
    setForm((prev) => ({ ...prev, brand: created.name, model: '' }));
    return { value: created.name, label: created.name };
  };

  const handleCreateModel = async (name) => {
    if (!brandId) {
      toast.error('Selecciona primero una marca');
      return null;
    }
    const created = await modelsApi.create(name, brandId);
    setModels(await modelsApi.listByBrand(brandId));
    return { value: created.name, label: created.name };
  };

  // Qué campos pedir según el grupo del tipo de equipo elegido
  const currentType = types.find((t) => t.name === form.type);
  const visibleFields = currentType?.fieldGroup?.visibleFields?.length
    ? currentType.fieldGroup.visibleFields
    : DEFAULT_VISIBLE_FIELDS;
  const showField = (key) => visibleFields.includes(key);

  // El campo Área solo aparece si el dueño del equipo es una empresa
  const duenoEquipo = esEdicion ? equipment?.client : clients.find((c) => c.id === form.clientId);
  const duenoEsEmpresa = Boolean(duenoEquipo?.isCompany);
  const duenoId = esEdicion ? equipment?.clientId || equipment?.client?.id : form.clientId;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // El backend rechaza cualquier campo fuera del DTO (id, createdAt,
      // updatedAt, client, _count, orders, printerDetails llegan pegados al
      // fusionar el equipo arriba). Se reconstruye el payload solo con las
      // claves de initialForm, que es la lista blanca real de campos editables.
      const { clientId, ...camposEditables } = initialForm;
      const payload = Object.fromEntries(
        Object.keys(camposEditables).map((key) => [key, form[key]]),
      );

      if (esEdicion) {
        // clientId no se envía: un equipo no cambia de dueño desde la edición
        await equipmentApi.update(equipment.id, payload);
        toast.success('Equipo actualizado');
      } else {
        await equipmentApi.create(form);
        toast.success('Equipo registrado');
      }
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el equipo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={esEdicion ? 'Editar equipo' : 'Nuevo equipo'}>
      <form onKeyDown={preventEnterSubmit} onSubmit={handleSubmit} className="space-y-4">
        {!esEdicion && (
          <Select
            label="Cliente propietario"
            required
            value={form.clientId}
            onChange={(e) => setForm({ ...form, clientId: e.target.value })}
          >
            <option value="">Selecciona un cliente</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {nombreCliente(c)} · {c.documento}
              </option>
            ))}
          </Select>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {duenoEsEmpresa && (
            <div className="sm:col-span-2">
              <AreaInput
                clientId={duenoId}
                extraAreas={duenoEquipo?.area ? [duenoEquipo.area] : []}
                value={form.area}
                onChange={(area) => setForm({ ...form, area })}
              />
            </div>
          )}
          <SearchableSelect
            label="Tipo de equipo"
            options={types.map((t) => ({ value: t.name, label: t.name }))}
            value={form.type}
            onChange={(value) => setForm({ ...form, type: value })}
          />
          {form.type === 'Otro' && (
            <Input label="Especifica el tipo" value={form.customType} onChange={(e) => setForm({ ...form, customType: e.target.value })} />
          )}

          {showField('brand') && (
            <SearchableSelect
              label="Marca"
              options={brands.map((b) => ({ value: b.name, label: b.name }))}
              value={form.brand}
              onCreate={handleCreateBrand}
              onChange={(value) => {
                const sel = brands.find((b) => b.name === value);
                setBrandId(sel?.id || '');
                setForm({ ...form, brand: value, model: '' });
              }}
            />
          )}
          {showField('model') && (
            <SearchableSelect
              label="Modelo"
              options={models.map((m) => ({ value: m.name, label: m.name }))}
              value={form.model}
              disabled={!brandId && !esEdicion}
              placeholder={brandId || esEdicion ? 'Selecciona o crea un modelo' : 'Elige una marca primero'}
              onCreate={handleCreateModel}
              onChange={(value) => setForm({ ...form, model: value })}
            />
          )}
          {showField('serie') && (
            <Input
              label="Serie"
              value={form.serie}
              onChange={(e) => setForm({ ...form, serie: e.target.value.toUpperCase() })}
            />
          )}
          {showField('cctvSubtype') && (
            <Select label="Subtipo CCTV" value={form.cctvSubtype} onChange={(e) => setForm({ ...form, cctvSubtype: e.target.value })}>
              <option value="">Selecciona...</option>
              {CCTV_SUBTYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          )}
          {showField('username') && (
            <Input label="Usuario del equipo" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          )}
          {showField('password') && (
            <Input label="Contraseña del equipo" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          )}
          {showField('tecnologia') && (
            <Select label="Tecnología" value={form.tecnologia} onChange={(e) => setForm({ ...form, tecnologia: e.target.value })}>
              <option value="">Selecciona...</option>
              {CAMERA_TECHNOLOGY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          )}
          {showField('memoriaSd') && (
            <SearchableSelect
              label="Memoria SD"
              options={sdCapacities.map((c) => ({ value: c.name, label: c.name }))}
              value={form.memoriaSd}
              onChange={(value) => setForm({ ...form, memoriaSd: value })}
            />
          )}
          {showField('codigoVerificacion') && (
            <Input label="Código de verificación" value={form.codigoVerificacion} onChange={(e) => setForm({ ...form, codigoVerificacion: e.target.value })} />
          )}

          <Select label="Prioridad" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            {PRIORITY_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>

          <TextArea label="Características" className="sm:col-span-2" value={form.caracteristicas} onChange={(e) => setForm({ ...form, caracteristicas: e.target.value })} />
          <TextArea label="Accesorios entregados" className="sm:col-span-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Historial del equipo + acceso directo para crear una orden nueva sobre él
function EquipmentDetailModal({ equipmentId, onClose }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!equipmentId) return;
    setLoading(true);
    equipmentApi.detail(equipmentId).then(setData).finally(() => setLoading(false));
  }, [equipmentId]);

  return (
    <Modal open={!!equipmentId} onClose={onClose} title={data ? `${data.brand} ${data.model}` : 'Equipo'}>
      {loading || !data ? (
        <p className="text-sm text-gray-400">Cargando...</p>
      ) : (
        <div className="space-y-5 text-sm">
          <div className="rounded-lg bg-gray-50 p-3">
            <div className="font-medium text-gray-900">{nombreCliente(data.client)}</div>
            <div className="text-xs text-gray-500">
              CC {data.client?.documento} · {data.client?.telefonoCelular}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Servicios" value={data.summary.totalOrdenes} />
            <Stat label="Abiertos" value={data.summary.ordenesAbiertas} />
            <Stat label="Facturado" value={money(data.summary.totalFacturado)} />
            <Stat
              label="Último servicio"
              value={data.summary.ultimoServicio ? new Date(data.summary.ultimoServicio).toLocaleDateString('es-CO') : '—'}
            />
          </div>

          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {data.area && <Detail label="Área" value={data.area} />}
            {data.serie && <Detail label="Serie" value={data.serie} />}
            {data.username && <Detail label="Usuario" value={data.username} />}
            {data.password && <Detail label="Contraseña" value={data.password} />}
            {data.caracteristicas && <Detail label="Características" value={data.caracteristicas} className="sm:col-span-2" />}
          </div>

          {/* Requerimiento: crear una orden para este equipo sin volver a
              digitar los datos del cliente ni del equipo */}
          <Button
            className="w-full"
            onClick={() => navigate(`/equipos?equipmentId=${data.id}`)}
          >
            <Wrench size={16} /> Crear orden para este equipo
          </Button>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Historial de servicios</h3>
            {data.orders.length === 0 ? (
              <p className="text-gray-400">Este equipo aún no tiene servicios registrados.</p>
            ) : (
              <ul className="space-y-2">
                {data.orders.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2 last:border-0">
                    <Link to={`/ordenes/${o.id}`} className="font-medium text-brand-700 hover:underline">
                      {o.orderNumber}
                    </Link>
                    <span className="text-gray-600">{o.serviceType?.replaceAll('_', ' ')}</span>
                    <span className="text-xs text-gray-500">{o.performedBy?.fullName || o.assignedTo?.fullName || 'Sin técnico'}</span>
                    <StatusBadge status={o.status} />
                    <span className="text-xs text-gray-500">{o.totalCost ? money(o.totalCost) : '—'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-gray-50 px-3 py-2 text-center">
      <div className="text-base font-bold text-brand-800">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  );
}

function Detail({ label, value, className = '' }) {
  return (
    <div className={className}>
      <span className="text-gray-500">{label}: </span>
      <span className="text-gray-800">{value}</span>
    </div>
  );
}
