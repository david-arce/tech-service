import { useState, useEffect } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import toast from 'react-hot-toast';
import { Trash2 } from 'lucide-react';
import { statusAlertsApi, citiesApi, brandsApi, modelsApi, serviceTypesApi, modalitiesApi, fieldGroupsApi, equipmentTypesApi, goalsApi, appSettingsApi } from '../api/settings.js';
import { usersApi } from '../api/users.js';
import { Card, Input, Button, Select, StatusBadge } from '../components/common/UI.jsx';
import { CONFIGURABLE_EQUIPMENT_FIELDS, DEFAULT_VISIBLE_FIELDS, ORDER_STATUSES } from '../constants/equipmentOptions.js';

const TABS = [
  { id: 'cities', label: 'Ciudades' },
  { id: 'brands', label: 'Marcas y modelos' },
  { id: 'serviceTypes', label: 'Tipos de servicio' },
  { id: 'modalities', label: 'Modalidades' },
  { id: 'fields', label: 'Tipos de equipo y campos' },
  { id: 'operation', label: 'Operación y alertas' },
  { id: 'goals', label: 'Metas' },
];

// Requerimiento 5: panel de ajustes donde el ADMIN gestiona las listas de
// valores (guardadas en BD), qué campos se muestran según el tipo de
// equipo, y las metas de servicio con su seguimiento de cumplimiento.
export default function SettingsPage() {
  const [tab, setTab] = useState('cities');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Ajustes</h1>
        <p className="text-sm text-gray-500">Listas de valores, campos por tipo de equipo y metas de servicio</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${
              tab === t.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'cities' && <ValueListManager title="Ciudades" api={citiesApi} placeholder="Ej: Bogotá" />}
      {tab === 'brands' && <BrandsAndModelsManager />}
      {tab === 'serviceTypes' && <ServiceTypesManager />}
      {tab === 'modalities' && <ModalitiesManager />}
      {tab === 'fields' && <EquipmentFieldsConfig />}
      {tab === 'operation' && <OperationSettings />}
      {tab === 'goals' && <GoalsManager />}
    </div>
  );
}

// Reutilizable para ciudades y marcas: ambas son listas simples { id, name }
function ValueListManager({ title, api, placeholder }) {
  const [items, setItems] = useState([]);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = () => api.list().then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    try {
      await api.create(newName.trim());
      setNewName('');
      await load();
      toast.success(`${title.slice(0, -1)} agregada`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo agregar');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (id) => {
    await api.remove(id);
    await load();
  };

  return (
    <Card>
      <h2 className="mb-4 font-semibold text-gray-900">{title}</h2>
      <form onKeyDown={preventEnterSubmit} onSubmit={handleAdd} className="mb-4 flex gap-2">
        <Input placeholder={placeholder} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <Button type="submit" disabled={saving}>Agregar</Button>
      </form>

      {loading ? (
        <p className="text-sm text-gray-400">Cargando...</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-sm">
              {item.name}
              <button onClick={() => handleRemove(item.id)} className="text-gray-400 hover:text-red-600">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Gestión de tipos de equipo y de los GRUPOS de campos que comparten.
// Muchos tipos piden exactamente los mismos campos (todas las cámaras, por
// ejemplo), así que los campos se configuran una vez por grupo y cada tipo
// simplemente se asigna a un grupo.
function EquipmentFieldsConfig() {
  const [groups, setGroups] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newType, setNewType] = useState({ name: '', fieldGroupId: '' });
  const [newGroup, setNewGroup] = useState({ name: '', description: '' });
  const [busy, setBusy] = useState(null);

  const load = () =>
    Promise.all([fieldGroupsApi.list(), equipmentTypesApi.list()])
      .then(([g, t]) => { setGroups(g); setTypes(t); })
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleGroupField = async (group, fieldKey, checked) => {
    setBusy(group.id);
    const current = group.visibleFields?.length ? group.visibleFields : DEFAULT_VISIBLE_FIELDS;
    const visibleFields = checked ? [...current, fieldKey] : current.filter((f) => f !== fieldKey);
    try {
      await fieldGroupsApi.update(group.id, { visibleFields });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo actualizar el grupo');
    } finally {
      setBusy(null);
    }
  };

  const togglePrinter = async (group, checked) => {
    setBusy(group.id);
    try {
      await fieldGroupsApi.update(group.id, { showPrinterFields: checked });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo actualizar el grupo');
    } finally {
      setBusy(null);
    }
  };

  const handleAddGroup = async (e) => {
    e.preventDefault();
    if (!newGroup.name.trim()) return;
    try {
      await fieldGroupsApi.create({
        name: newGroup.name.trim(),
        description: newGroup.description.trim() || undefined,
        visibleFields: DEFAULT_VISIBLE_FIELDS,
      });
      setNewGroup({ name: '', description: '' });
      await load();
      toast.success('Grupo creado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo crear el grupo');
    }
  };

  const handleAddType = async (e) => {
    e.preventDefault();
    if (!newType.name.trim()) return;
    try {
      await equipmentTypesApi.create(newType.name.trim(), newType.fieldGroupId || undefined);
      setNewType({ name: '', fieldGroupId: '' });
      await load();
      toast.success('Tipo de equipo agregado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo agregar el tipo');
    }
  };

  if (loading) return <Card><p className="text-sm text-gray-400">Cargando...</p></Card>;

  return (
    <div className="space-y-4">
      {/* --- Tipos de equipo --- */}
      <Card>
        <h2 className="mb-1 font-semibold text-gray-900">Tipos de equipo</h2>
        <p className="mb-4 text-sm text-gray-500">
          Cada tipo hereda los campos del grupo al que pertenece. También se pueden crear al vuelo desde el formulario de ingreso.
        </p>

        <form onKeyDown={preventEnterSubmit} onSubmit={handleAddType} className="mb-4 grid gap-2 sm:grid-cols-[1fr,240px,auto] sm:items-end">
          <Input label="Nombre del tipo" placeholder="Ej: Videobeam" value={newType.name} onChange={(e) => setNewType({ ...newType, name: e.target.value })} />
          <Select label="Grupo de campos" value={newType.fieldGroupId} onChange={(e) => setNewType({ ...newType, fieldGroupId: e.target.value })}>
            <option value="">Sin grupo</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
          <Button type="submit">Agregar tipo</Button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2.5">Tipo de equipo</th>
                <th className="px-3 py-2.5">Grupo de campos</th>
                <th className="px-3 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {types.map((t) => (
                <tr key={t.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-3 py-2">{t.name}</td>
                  <td className="px-3 py-2">
                    <Select
                      className="w-56"
                      value={t.fieldGroupId || ''}
                      onChange={async (e) => {
                        await equipmentTypesApi.assignGroup(t.id, e.target.value || null);
                        await load();
                      }}
                    >
                      <option value="">Sin grupo</option>
                      {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </Select>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={async () => { await equipmentTypesApi.remove(t.id); load(); }}
                      className="text-gray-400 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* --- Grupos de campos --- */}
      <Card>
        <h2 className="mb-1 font-semibold text-gray-900">Grupos de campos</h2>
        <p className="mb-4 text-sm text-gray-500">
          Marca qué campos se piden para los tipos de equipo de cada grupo. Las fotografías se pueden adjuntar siempre.
        </p>

        <form onKeyDown={preventEnterSubmit} onSubmit={handleAddGroup} className="mb-4 grid gap-2 sm:grid-cols-[1fr,1fr,auto] sm:items-end">
          <Input label="Nombre del grupo" placeholder="Ej: Redes" value={newGroup.name} onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })} />
          <Input label="Descripción (opcional)" value={newGroup.description} onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })} />
          <Button type="submit">Crear grupo</Button>
        </form>

        <div className="space-y-4">
          {groups.map((g) => {
            const fields = g.visibleFields?.length ? g.visibleFields : DEFAULT_VISIBLE_FIELDS;
            return (
              <div key={g.id} className="rounded-lg border border-gray-200 p-4">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-medium text-gray-900">{g.name}</h3>
                    {g.description && <p className="text-xs text-gray-500">{g.description}</p>}
                    <p className="mt-1 text-xs text-gray-400">
                      {g.equipmentTypes?.length
                        ? `Aplica a: ${g.equipmentTypes.map((t) => t.name).join(', ')}`
                        : 'Aún no hay tipos asignados a este grupo'}
                    </p>
                  </div>
                  <button onClick={async () => { await fieldGroupsApi.remove(g.id); load(); }} className="text-gray-400 hover:text-red-600">
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {CONFIGURABLE_EQUIPMENT_FIELDS.map((f) => (
                    <label key={f.key} className="flex items-center gap-1.5 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                        checked={fields.includes(f.key)}
                        disabled={busy === g.id}
                        onChange={(e) => toggleGroupField(g, f.key, e.target.checked)}
                      />
                      {f.label}
                    </label>
                  ))}
                  <label className="flex items-center gap-1.5 border-l border-gray-200 pl-5 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                      checked={g.showPrinterFields}
                      disabled={busy === g.id}
                      onChange={(e) => togglePrinter(g, e.target.checked)}
                    />
                    Bloque de impresora
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

const SERVICE_TYPES = ['MANTENIMIENTO_PC', 'MANTENIMIENTO_IMPRESORA', 'INSTALACION_PROGRAMAS', 'INSTALACION_LICENCIAS', 'DIAGNOSTICO', 'OTRO'];

// Requerimiento 5: metas por servicio y seguimiento de cumplimiento
function GoalsManager() {
  const [goals, setGoals] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  // scope: 'service' = meta general por tipo de servicio;
  //        'technician' = meta de productividad de un técnico (se ve en su perfil)
  const [form, setForm] = useState({
    scope: 'service',
    serviceType: 'MANTENIMIENTO_PC',
    userId: '',
    period: new Date().toISOString().slice(0, 7),
    targetAmount: 1000000,
  });
  const [saving, setSaving] = useState(false);

  const load = () => goalsApi.progress().then(setGoals).finally(() => setLoading(false));
  useEffect(() => {
    load();
    usersApi.list().then((all) => setTechnicians(all.filter((u) => u.role.name === 'TECNICO' && u.isActive)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        period: form.period,
        targetAmount: Number(form.targetAmount),
        ...(form.scope === 'service'
          ? { serviceType: form.serviceType }
          : { userId: form.userId }),
      };
      await goalsApi.create(payload);
      await load();
      toast.success('Meta creada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo crear la meta');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (id) => {
    await goalsApi.remove(id);
    await load();
  };

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-4 font-semibold text-gray-900">Nueva meta</h2>
        <form onKeyDown={preventEnterSubmit} onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <Select label="Tipo de meta" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
            <option value="service">General por servicio</option>
            <option value="technician">Productividad de un técnico</option>
          </Select>

          {form.scope === 'service' ? (
            <Select label="Tipo de servicio" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
              {SERVICE_TYPES.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
            </Select>
          ) : (
            <Select label="Técnico" required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
              <option value="">Selecciona un técnico</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </Select>
          )}
          <Input label="Periodo (mes)" type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
          {/* Sin step: con step="1000" el navegador rechazaba valores que no
              fueran múltiplos exactos, mostrando "introduce un valor válido" */}
          <Input
            label="Meta (valor facturado)"
            type="number"
            min="0"
            step="any"
            value={form.targetAmount}
            onChange={(e) => setForm({ ...form, targetAmount: e.target.value })}
          />
          <Button type="submit" disabled={saving}>{saving ? 'Creando...' : 'Crear meta'}</Button>
        </form>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold text-gray-900">Cumplimiento</h2>
        {loading ? (
          <p className="text-sm text-gray-400">Cargando...</p>
        ) : goals.length === 0 ? (
          <p className="text-sm text-gray-400">Aún no hay metas configuradas.</p>
        ) : (
          <div className="space-y-4">
            {goals.map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-800">
                    {g.user?.fullName
                      ? `${g.user.fullName} (productividad)`
                      : g.serviceType
                        ? g.serviceType.replaceAll('_', ' ')
                        : 'General'} · {g.period}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-gray-500">
                      ${Number(g.actualAmount || 0).toLocaleString('es-CO')} / ${Number(g.targetAmount).toLocaleString('es-CO')}
                      {g.ordersCount > 0 && <span className="ml-1 text-xs text-gray-400">({g.ordersCount} órdenes)</span>}
                    </span>
                    <button onClick={() => handleRemove(g.id)} className="text-gray-400 hover:text-red-600">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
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
    </div>
  );
}


// Marcas con sus modelos anidados. Ambos también se pueden crear al vuelo
// desde el propio formulario de ingreso de equipos.
function BrandsAndModelsManager() {
  const [brands, setBrands] = useState([]);
  const [newBrand, setNewBrand] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [models, setModels] = useState([]);
  const [newModel, setNewModel] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => brandsApi.list().then(setBrands).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openBrand = async (brandId) => {
    if (expandedId === brandId) { setExpandedId(null); return; }
    setExpandedId(brandId);
    setModels(await modelsApi.listByBrand(brandId));
  };

  const handleAddBrand = async (e) => {
    e.preventDefault();
    if (!newBrand.trim()) return;
    await brandsApi.create(newBrand.trim());
    setNewBrand('');
    await load();
    toast.success('Marca agregada');
  };

  const handleAddModel = async (e) => {
    e.preventDefault();
    if (!newModel.trim() || !expandedId) return;
    await modelsApi.create(newModel.trim(), expandedId);
    setNewModel('');
    setModels(await modelsApi.listByBrand(expandedId));
    toast.success('Modelo agregado');
  };

  return (
    <Card>
      <h2 className="mb-4 font-semibold text-gray-900">Marcas y modelos</h2>
      <form onKeyDown={preventEnterSubmit} onSubmit={handleAddBrand} className="mb-4 flex gap-2">
        <Input placeholder="Nueva marca (ej: HP)" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} />
        <Button type="submit">Agregar marca</Button>
      </form>

      {loading ? (
        <p className="text-sm text-gray-400">Cargando...</p>
      ) : (
        <ul className="divide-y">
          {brands.map((b) => (
            <li key={b.id} className="py-2">
              <div className="flex items-center justify-between">
                <button onClick={() => openBrand(b.id)} className="text-sm font-medium text-brand-700 hover:underline">
                  {b.name} {expandedId === b.id ? '▾' : '▸'}
                </button>
                <button onClick={async () => { await brandsApi.remove(b.id); load(); }} className="text-gray-400 hover:text-red-600">
                  <Trash2 size={14} />
                </button>
              </div>

              {expandedId === b.id && (
                <div className="mt-2 pl-4">
                  <form onKeyDown={preventEnterSubmit} onSubmit={handleAddModel} className="mb-2 flex gap-2">
                    <Input placeholder="Nuevo modelo" value={newModel} onChange={(e) => setNewModel(e.target.value)} />
                    <Button type="submit" variant="secondary">Agregar</Button>
                  </form>
                  {models.length === 0 ? (
                    <p className="text-xs text-gray-400">Esta marca aún no tiene modelos.</p>
                  ) : (
                    <ul className="grid gap-1 sm:grid-cols-2">
                      {models.map((m) => (
                        <li key={m.id} className="flex items-center justify-between rounded border border-gray-100 px-2 py-1 text-xs">
                          {m.name}
                          <button
                            onClick={async () => { await modelsApi.remove(m.id); setModels(await modelsApi.listByBrand(b.id)); }}
                            className="text-gray-400 hover:text-red-600"
                          >
                            <Trash2 size={12} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Los tipos de servicio ahora son una lista de valores en BD. `formKey`
// define qué formulario dinámico se muestra en el ingreso de equipos.
const FORM_KEYS = ['MANTENIMIENTO_PC', 'MANTENIMIENTO_IMPRESORA', 'INSTALACION_PROGRAMAS', 'INSTALACION_LICENCIAS', 'DIAGNOSTICO', 'OTRO'];

function ServiceTypesManager() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ name: '', formKey: 'OTRO', allowsRemote: false });
  const [loading, setLoading] = useState(true);

  const load = () => serviceTypesApi.list().then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      await serviceTypesApi.create(form.name.trim(), form.formKey, form.allowsRemote);
      setForm({ name: '', formKey: 'OTRO', allowsRemote: false });
      await load();
      toast.success('Tipo de servicio agregado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo agregar');
    }
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold text-gray-900">Tipos de servicio</h2>
      <p className="mb-4 text-sm text-gray-500">
        El formulario asociado define qué campos extra se piden al crear la orden.
      </p>

      <form onKeyDown={preventEnterSubmit} onSubmit={handleAdd} className="mb-4 grid gap-2 sm:grid-cols-[1fr,220px,auto] sm:items-end">
        <Input label="Nombre" placeholder="Ej: Recuperación de datos" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Select label="Formulario asociado" value={form.formKey} onChange={(e) => setForm({ ...form, formKey: e.target.value })}>
          {FORM_KEYS.map((k) => <option key={k} value={k}>{k.replaceAll('_', ' ')}</option>)}
        </Select>
        <Button type="submit">Agregar</Button>
        <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-3">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
            checked={form.allowsRemote}
            onChange={(e) => setForm({ ...form, allowsRemote: e.target.checked })}
          />
          Este servicio se puede prestar de forma remota
        </label>
      </form>

      {loading ? (
        <p className="text-sm text-gray-400">Cargando...</p>
      ) : (
        <ul className="divide-y">
          {items.map((st) => (
            <li key={st.id} className="flex items-center justify-between py-2 text-sm">
              <span>
                {st.name} <span className="text-xs text-gray-400">({st.formKey.replaceAll('_', ' ')})</span>
                {st.allowsRemote && (
                  <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">Remoto</span>
                )}
              </span>
              <button onClick={async () => { await serviceTypesApi.remove(st.id); load(); }} className="text-gray-400 hover:text-red-600">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Modalidades del formulario público de citas: Domicilio, Presencial, etc.
function ModalitiesManager() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ name: '', requiresAddress: false, fee: '' });
  const [loading, setLoading] = useState(true);

  const load = () => modalitiesApi.list().then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      await modalitiesApi.create({
        name: form.name.trim(),
        requiresAddress: form.requiresAddress,
        fee: form.fee ? Number(form.fee) : undefined,
      });
      setForm({ name: '', requiresAddress: false, fee: '' });
      await load();
      toast.success('Modalidad agregada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo agregar');
    }
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold text-gray-900">Modalidades de servicio</h2>
      <p className="mb-4 text-sm text-gray-500">
        Aparecen como lista desplegable en el formulario público de agendamiento.
      </p>

      <form onKeyDown={preventEnterSubmit} onSubmit={handleAdd} className="mb-4 grid gap-2 sm:grid-cols-[1fr,140px,auto] sm:items-end">
        <Input label="Nombre" placeholder="Ej: Presencial" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Valor (opcional)" type="number" min="0" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} />
        <Button type="submit">Agregar</Button>
        <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-3">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
            checked={form.requiresAddress}
            onChange={(e) => setForm({ ...form, requiresAddress: e.target.checked })}
          />
          Esta modalidad requiere la dirección del cliente
        </label>
      </form>

      {loading ? (
        <p className="text-sm text-gray-400">Cargando...</p>
      ) : (
        <ul className="divide-y">
          {items.map((m) => (
            <li key={m.id} className="flex items-center justify-between py-2 text-sm">
              <span>
                {m.name}
                {m.requiresAddress && <span className="ml-2 text-xs text-gray-400">requiere dirección</span>}
                {m.fee && <span className="ml-2 text-xs text-gray-400">${Number(m.fee).toLocaleString('es-CO')}</span>}
              </span>
              <button onClick={async () => { await modalitiesApi.remove(m.id); load(); }} className="text-gray-400 hover:text-red-600">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}


const WEEKDAYS = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 0, label: 'Domingo' },
];

// Requerimientos 3 y 4: horario de atención, días que no se trabaja, tope de
// citas por día y a partir de cuántas horas una orden se considera atrasada.
function OperationSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newClosedDate, setNewClosedDate] = useState('');

  useEffect(() => {
    appSettingsApi.get().then(setSettings).finally(() => setLoading(false));
  }, []);

  const save = async (changes) => {
    setSaving(true);
    try {
      const updated = await appSettingsApi.update(changes);
      setSettings(updated);
      toast.success('Configuración guardada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const toggleWeekday = (day, closed) => {
    const closedWeekdays = closed
      ? [...settings.closedWeekdays, day]
      : settings.closedWeekdays.filter((d) => d !== day);
    save({ closedWeekdays });
  };

  const addClosedDate = () => {
    if (!newClosedDate || settings.closedDates.includes(newClosedDate)) return;
    save({ closedDates: [...settings.closedDates, newClosedDate] });
    setNewClosedDate('');
  };

  if (loading || !settings) return <Card><p className="text-sm text-gray-400">Cargando...</p></Card>;

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-1 font-semibold text-gray-900">Horario de atención</h2>
        <p className="mb-4 text-sm text-gray-500">
          Define las franjas que se ofrecen en el calendario público de agendamiento.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label="Hora de apertura"
            type="number"
            min="0"
            max="23"
            className="w-32"
            value={settings.workStartHour}
            onChange={(e) => setSettings({ ...settings, workStartHour: Number(e.target.value) })}
          />
          <Input
            label="Hora de cierre"
            type="number"
            min="1"
            max="24"
            className="w-32"
            value={settings.workEndHour}
            onChange={(e) => setSettings({ ...settings, workEndHour: Number(e.target.value) })}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => save({ workStartHour: settings.workStartHour, workEndHour: settings.workEndHour })}
          >
            Guardar horario
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold text-gray-900">Días que no se trabaja</h2>
        <p className="mb-3 text-sm text-gray-500">Estos días aparecen bloqueados en el calendario del cliente.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {WEEKDAYS.map((d) => (
            <label key={d.value} className="flex items-center gap-1.5 text-sm text-gray-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                checked={settings.closedWeekdays.includes(d.value)}
                disabled={saving}
                onChange={(e) => toggleWeekday(d.value, e.target.checked)}
              />
              {d.label}
            </label>
          ))}
        </div>

        <div className="mt-5 border-t border-gray-100 pt-4">
          <p className="mb-2 text-sm font-medium text-gray-700">Fechas puntuales cerradas (festivos, vacaciones)</p>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Input type="date" className="w-44" value={newClosedDate} onChange={(e) => setNewClosedDate(e.target.value)} />
            <Button type="button" variant="secondary" onClick={addClosedDate} disabled={saving}>Agregar</Button>
          </div>
          {settings.closedDates.length === 0 ? (
            <p className="text-xs text-gray-400">No hay fechas cerradas registradas.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {settings.closedDates.map((d) => (
                <li key={d} className="flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
                  {d}
                  <button
                    onClick={() => save({ closedDates: settings.closedDates.filter((x) => x !== d) })}
                    className="text-gray-400 hover:text-red-600"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold text-gray-900">Cupo y alertas</h2>
        <p className="mb-4 text-sm text-gray-500">
          El cupo por franja horaria se calcula solo según los técnicos activos; aquí puedes fijar además un tope diario.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-end gap-3">
            <Input
              label="Máximo de citas por día"
              type="number"
              min="0"
              className="w-40"
              value={settings.maxAppointmentsPerDay}
              onChange={(e) => setSettings({ ...settings, maxAppointmentsPerDay: Number(e.target.value) })}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => save({ maxAppointmentsPerDay: settings.maxAppointmentsPerDay })}
            >
              Guardar
            </Button>
          </div>
          <div className="flex items-end gap-3">
            <Input
              label="Alerta por defecto (horas en un estado)"
              type="number"
              min="1"
              className="w-56"
              value={settings.pendingAlertHours}
              onChange={(e) => setSettings({ ...settings, pendingAlertHours: Number(e.target.value) })}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => save({ pendingAlertHours: settings.pendingAlertHours })}
            >
              Guardar
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-400">
          Con 0 en el máximo diario no se aplica tope propio: manda la capacidad por franja.
        </p>
      </Card>

      <StatusAlertRules />
    </div>
  );
}


// Umbral de alerta por cada estado del servicio. Se mide desde el ÚLTIMO
// cambio de estado, no desde el ingreso: lo que interesa es detectar una
// etapa estancada, no una orden larga que va avanzando normalmente.
function StatusAlertRules() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingStatus, setSavingStatus] = useState(null);

  const load = () => statusAlertsApi.list().then(setRules).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const getRule = (status) => rules.find((r) => r.status === status);

  const saveRule = async (status, changes) => {
    setSavingStatus(status);
    const actual = getRule(status);
    try {
      await statusAlertsApi.upsert({
        status,
        hours: changes.hours ?? actual?.hours ?? 24,
        isActive: changes.isActive ?? actual?.isActive ?? true,
      });
      await load();
      toast.success('Alerta actualizada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSavingStatus(null);
    }
  };

  // CANCELADO y ENTREGADO son estados finales: no tiene sentido alertarlos
  const estadosAlertables = ORDER_STATUSES.filter((s) => !['ENTREGADO', 'CANCELADO'].includes(s.value));

  if (loading) return <Card><p className="text-sm text-gray-400">Cargando...</p></Card>;

  return (
    <Card>
      <h2 className="mb-1 font-semibold text-gray-900">Alertas por estado</h2>
      <p className="mb-4 text-sm text-gray-500">
        Cuántas horas puede permanecer una orden en cada estado antes de avisar al técnico.
        Se cuenta desde el último cambio de estado.
      </p>

      <div className="space-y-2">
        {estadosAlertables.map((st) => {
          const rule = getRule(st.value);
          const activa = rule?.isActive ?? true;
          return (
            <div key={st.value} className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-100 px-3 py-2">
              <span className="w-44 shrink-0">
                <StatusBadge status={st.value} />
              </span>

              <label className="flex items-center gap-1.5 text-sm text-gray-600">
                <input
                  type="number"
                  min="1"
                  className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  defaultValue={rule?.hours ?? 24}
                  disabled={savingStatus === st.value || !activa}
                  onBlur={(e) => {
                    const hours = Number(e.target.value);
                    if (hours > 0 && hours !== rule?.hours) saveRule(st.value, { hours });
                  }}
                />
                horas
              </label>

              <label className="ml-auto flex items-center gap-1.5 text-sm text-gray-600">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                  checked={activa}
                  disabled={savingStatus === st.value}
                  onChange={(e) => saveRule(st.value, { isActive: e.target.checked })}
                />
                Alertar
              </label>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
