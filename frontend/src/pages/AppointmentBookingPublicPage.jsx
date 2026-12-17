import { useState, useEffect } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import toast from 'react-hot-toast';
import { CheckCircle2, Search } from 'lucide-react';
import { appointmentsApi } from '../api/appointments.js';
import { ordersApi } from '../api/orders.js';
import { citiesApi, modalitiesApi, serviceTypesApi } from '../api/settings.js';
import { Card, Input, Select, TextArea, Button, SearchableSelect } from '../components/common/UI.jsx';

import AvailabilityCalendar from '../components/forms/AvailabilityCalendar.jsx';
import OrderStatusBar from '../components/common/OrderStatusBar.jsx';
import Logo from '../components/common/Logo.jsx';
import WhatsAppIcon from '../components/common/WhatsAppIcon.jsx';

// Requerimiento: botón para hablar con un asesor humano por WhatsApp en vez
// de llenar el formulario. El número y el mensaje son configurables por
// variable de entorno, sin tocar código si cambian.
//
// wa.me es el enlace universal de WhatsApp: en computador abre WhatsApp Web
// (o la app de escritorio si está instalada), y en celular abre la app
// directamente — no hace falta detectar el dispositivo a mano.
const ADVISOR_WHATSAPP_NUMBER = import.meta.env.VITE_ADVISOR_WHATSAPP_NUMBER || '';
const ADVISOR_WHATSAPP_MESSAGE =
  import.meta.env.VITE_ADVISOR_WHATSAPP_MESSAGE || 'Hola, quiero información para agendar una cita.';
const ADVISOR_WHATSAPP_URL = `https://wa.me/${ADVISOR_WHATSAPP_NUMBER}?text=${encodeURIComponent(ADVISOR_WHATSAPP_MESSAGE)}`;

const initialForm = {
  documento: '',
  contactName: '',
  contactLastName: '',
  contactPhone: '',
  contactEmail: '',
  serviceTypeName: '',
  problemDescription: '',
  scheduledAt: '',
  serviceModality: '',
  address: '',
  city: '',
};

// Requerimiento 2: el cliente agenda directamente su cita, SIN necesidad de
// registro ni inicio de sesión. Esta página vive fuera del layout protegido
// (ver App.jsx) y solo llama al endpoint público POST /appointments/public.
export default function AppointmentBookingPublicPage() {
  // Requerimiento 5: la misma página permite agendar y consultar el estado
  // del servicio con la cédula, sin necesidad de login.
  const [tab, setTab] = useState('agendar');
  const [form, setForm] = useState(initialForm);
  const [cities, setCities] = useState([]);
  const [modalities, setModalities] = useState([]);
  const [serviceTypes, setServiceTypes] = useState([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    citiesApi.list().then(setCities);
    serviceTypesApi.list().then((types) => {
      setServiceTypes(types);
      if (types.length > 0) setForm((f) => ({ ...f, serviceTypeName: f.serviceTypeName || types[0].name }));
    });
    // Lista de valores dinámica: arranca con "Domicilio" y el ADMIN puede
    // agregar "Presencial" u otras modalidades desde Ajustes.
    modalitiesApi.list().then((list) => {
      setModalities(list);
      if (list.length > 0) setForm((f) => ({ ...f, serviceModality: list[0].name }));
    });
  }, []);

  // La modalidad seleccionada define si se pide dirección y si hay un valor asociado
  const selectedModality = modalities.find((m) => m.name === form.serviceModality);
  const requiresAddress = selectedModality?.requiresAddress ?? false;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await appointmentsApi.createPublic({
        documento: form.documento,
        contactName: form.contactName,
        contactLastName: form.contactLastName,
        contactPhone: form.contactPhone,
        contactEmail: form.contactEmail || undefined,
        serviceTypeName: form.serviceTypeName,
        problemDescription: form.problemDescription,
        scheduledAt: form.scheduledAt,
        serviceModality: form.serviceModality || undefined,
        address: requiresAddress ? form.address : undefined,
        city: form.city || undefined,
        homeServiceFee: selectedModality?.fee ? Number(selectedModality.fee) : undefined,
      });
      setDone(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo agendar la cita. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <PublicShell>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <CheckCircle2 size={48} className="text-emerald-500" />
          <h1 className="text-lg font-bold text-gray-900">¡Cita agendada!</h1>
          <p className="text-sm text-gray-500">
            Te contactaremos al número que dejaste para confirmar los detalles.
            Ya te enviamos la confirmación por WhatsApp{form.contactEmail ? ' y por correo' : ''}.
          </p>
          <Button onClick={() => { setDone(false); setForm(initialForm); }} variant="secondary">
            Agendar otra cita
          </Button>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="mb-5 flex gap-1 rounded-lg bg-gray-100 p-1">
        <TabButton active={tab === 'agendar'} onClick={() => setTab('agendar')}>Agendar cita</TabButton>
        <TabButton active={tab === 'consultar'} onClick={() => setTab('consultar')}>Consultar mi servicio</TabButton>
      </div>

      {tab === 'consultar' ? (
        <TrackByDocument />
      ) : (
      <>
      <h1 className="mb-1 text-lg font-bold text-gray-900">Agenda tu cita</h1>
      <p className="mb-4 text-sm text-gray-500">Cuéntanos qué necesitas y te contactaremos para confirmar.</p>

      {/* Requerimiento: acceso directo a un asesor humano, para quien
          prefiere resolver dudas por chat en vez de llenar el formulario.
          Se oculta si no se configuró el número, para no dejar un enlace
          roto (wa.me sin número) visible en producción. */}
      {ADVISOR_WHATSAPP_NUMBER && (
        <a
          href={ADVISOR_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mb-6 flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-600"
        >
          <WhatsAppIcon size={18} />
          Comunícate con un asesor
        </a>
      )}

      <form onKeyDown={preventEnterSubmit} onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Documento de identidad"
          required
          placeholder="Ej: 1020304050"
          value={form.documento}
          onChange={(e) => setForm({ ...form, documento: e.target.value })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Nombre" required value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
          <Input label="Apellidos" required value={form.contactLastName} onChange={(e) => setForm({ ...form, contactLastName: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Teléfono (WhatsApp)" required value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
          <Input
            label="Correo electrónico (opcional)"
            type="email"
            placeholder="Para enviarte la confirmación"
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
          />
        </div>

        <Select
          label="Tipo de servicio que necesitas"
          required
          value={form.serviceTypeName}
          onChange={(e) => setForm({ ...form, serviceTypeName: e.target.value })}
        >
          {serviceTypes.map((st) => (
            <option key={st.id} value={st.name}>{st.name}</option>
          ))}
        </Select>

        <TextArea
          label="Cuéntanos qué necesitas"
          required
          placeholder="Ej: no enciende, se apaga solo, muy lento..."
          value={form.problemDescription}
          onChange={(e) => setForm({ ...form, problemDescription: e.target.value })}
        />

        {/* Calendario con los días disponibles: el cliente solo puede elegir
            fechas y horas con cupo real (ver GET /appointments/availability) */}
        <AvailabilityCalendar
          value={form.scheduledAt}
          onChange={(value) => setForm({ ...form, scheduledAt: value })}
        />

        <SearchableSelect
          label="Ciudad"
          options={cities.map((c) => ({ value: c.name, label: c.name }))}
          value={form.city}
          onChange={(value) => setForm({ ...form, city: value })}
        />

        <Select
          label="Tipo de servicio"
          required
          value={form.serviceModality}
          onChange={(e) => setForm({ ...form, serviceModality: e.target.value })}
        >
          {modalities.map((m) => (
            <option key={m.id} value={m.name}>{m.name}</option>
          ))}
        </Select>

        {requiresAddress && (
          <div className="grid gap-4 rounded-lg bg-gray-50 p-4">
            <Input
              label="Dirección"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">Valor del servicio</span>
              <p className="text-sm text-gray-500">
                {selectedModality?.fee
                  ? `$${Number(selectedModality.fee).toLocaleString('es-CO')}`
                  : 'Te confirmaremos el valor al llamarte, según tu zona.'}
              </p>
            </div>
          </div>
        )}

        <Button type="submit" className="w-full" disabled={saving || !form.scheduledAt}>
          {saving ? 'Agendando...' : !form.scheduledAt ? 'Elige una fecha y hora' : 'Agendar cita'}
        </Button>
      </form>
      </>
      )}
    </PublicShell>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        active ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
      }`}
    >
      {children}
    </button>
  );
}

// Requerimiento 5: el cliente consulta TODOS sus servicios con su cédula
function TrackByDocument() {
  const [documento, setDocumento] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSearched(true);
    try {
      const data = await ordersApi.trackByDocument(documento.trim());
      setResult(data);
    } catch (err) {
      setResult(null);
      toast.error(err.response?.data?.message || 'No encontramos servicios con ese documento');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="mb-1 text-lg font-bold text-gray-900">Consulta tu servicio</h1>
      <p className="mb-6 text-sm text-gray-500">Ingresa tu documento para ver el estado de tus equipos.</p>

      <form onKeyDown={preventEnterSubmit} onSubmit={handleSearch} className="mb-6 space-y-4">
        <Input
          label="Documento de identidad"
          required
          placeholder="Ej: 1020304050"
          value={documento}
          onChange={(e) => setDocumento(e.target.value)}
        />
        <Button type="submit" className="w-full" disabled={loading}>
          <Search size={16} />
          {loading ? 'Buscando...' : 'Consultar'}
        </Button>
      </form>

      {result && (
        <div className="space-y-6 border-t border-gray-100 pt-5">
          <p className="text-sm text-gray-600">
            Servicios de <strong>{result.clientName}</strong>
          </p>
          {result.orders.map((order) => (
            <div key={order.orderNumber} className="rounded-lg border border-gray-200 p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-gray-900">{order.orderNumber}</span>
                <span className="text-xs text-gray-500">
                  {order.equipment ? `${order.equipment.brand} ${order.equipment.model}` : order.serviceType?.replaceAll('_', ' ')}
                </span>
              </div>
              <OrderStatusBar status={order.status} />
            </div>
          ))}
        </div>
      )}

      {searched && !result && !loading && (
        <p className="text-center text-sm text-gray-400">No encontramos servicios con ese documento.</p>
      )}
    </div>
  );
}

function PublicShell({ children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-900 px-4 py-10">
      {/* Texturas de circuito de la marca */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.06] tex-dots-light" />
      <img
        src="/textures/tex-9-c4.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-10 w-[480px] opacity-20"
      />
      <img
        src="/textures/tex-4-c3.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 bottom-8 w-[520px] opacity-25"
      />

      <div className="relative w-full max-w-lg">
        {/* Requerimiento: el logo también aquí, no solo en el panel interno */}
        <div className="mb-5 flex justify-center">
          <Logo variant="login" size="login" />
        </div>
        <Card className="border-0 shadow-card-hover">{children}</Card>
      </div>
    </div>
  );
}
