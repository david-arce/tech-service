import { useState, useEffect } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import AreaInput from '../components/forms/AreaInput.jsx';
import { assignableUsers } from '../utils/users.js';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Upload, X as XIcon, Eraser } from 'lucide-react';
import { clientsApi, equipmentApi } from '../api/equipment.js';
import { ordersApi } from '../api/orders.js';
import { usersApi } from '../api/users.js';
import { citiesApi, brandsApi, modelsApi, serviceTypesApi, equipmentTypesApi, sdCapacitiesApi } from '../api/settings.js';
import { clientsCrudApi } from '../api/clients.js';
import { appointmentsApi } from '../api/appointments.js';
import { uploadsApi } from '../api/uploads.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';
import { Card, Input, Select, Button, SearchableSelect, TextArea } from '../components/common/UI.jsx';
import { SERVICE_FORM_MAP } from '../components/forms/ServiceForms.jsx';
import {
  PRIORITY_OPTIONS,
  CAMERA_TECHNOLOGY_OPTIONS,
  CCTV_SUBTYPE_OPTIONS,
  SERVICE_MODE_OPTIONS,
  DEFAULT_VISIBLE_FIELDS,
} from '../constants/equipmentOptions.js';
import InkLevelSelector from '../components/forms/InkLevelSelector.jsx';

const initialClient = { documento: '', nombre: '', apellidos: '', ciudad: '', telefonoFijo: '', telefonoCelular: '', email: '', address: '', isCompany: false, companyName: '', contactPerson: '' };

// Requerimiento: detectar automáticamente si el cliente registrado es una
// empresa, para mostrar Razón social / Persona de contacto en lugar de
// Nombre / Apellidos (que en una empresa no aplican).
const datosEmpresa = (c) => ({
  isCompany: !!c?.isCompany,
  companyName: c?.isCompany ? (c.companyName || c.nombre || '') : '',
  contactPerson: c?.isCompany ? (c.contactPerson || '') : '',
});
const initialEquipment = {
  type: '',
  customType: '',
  brand: 'Sin marca',
  model: '',
  serie: '',
  password: '',
  priority: 'MEDIA',
  conceptoInicial: '',
  estadoActual: '',
  caracteristicas: '',
  description: '', // Accesorios entregados
  // Campos cuya visibilidad se configura por tipo de equipo
  tecnologia: '',
  memoriaSd: '',
  codigoVerificacion: '',
  cctvSubtype: '',
  username: '',
  // Área de la empresa a la que pertenece el equipo (solo clientes empresa)
  area: '',
  // Las fotografías se pueden adjuntar siempre
  photoUrls: [],
};
const initialPrinterDetails = {
  tintaNegro: 0,
  tintaCyan: 0,
  tintaMagenta: 0,
  tintaAmarillo: 0,
  mantenimientoFisico: false,
  limpiezaCabezales: false,
  correccionAtascos: false,
  cambioAlmohadillas: false,
  resetContadores: false,
};
export default function EquipmentIntakePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  // Requerimiento 1: si se llega desde una cita (?appointmentId=...), los
  // datos del cliente y del servicio se cargan automáticamente.
  const appointmentId = searchParams.get('appointmentId');
  // Requerimiento: crear una orden sobre un equipo YA registrado, sin volver
  // a digitar los datos del cliente ni del equipo.
  const existingEquipmentId = searchParams.get('equipmentId');
  const [saving, setSaving] = useState(false);
  const [prefilledFrom, setPrefilledFrom] = useState(null);

  // El contenido del formulario se guarda como borrador, así no se pierde al
  // cambiar de pestaña en la barra lateral y volver (ver useFormDraft).
  const [client, setClient, clearClientDraft] = useFormDraft('intake:client', initialClient);
  const [equipment, setEquipment, clearEquipmentDraft] = useFormDraft('intake:equipment', initialEquipment);
  const [printerDetails, setPrinterDetails, clearPrinterDraft] = useFormDraft('intake:printer', initialPrinterDetails);
  const [serviceType, setServiceType, clearServiceTypeDraft] = useFormDraft('intake:serviceType', '');
  // Requerimiento: remoto / presencial / a domicilio. En REMOTO el equipo no
  // entra al taller, así que no se piden sus datos.
  const [serviceMode, setServiceMode, clearServiceModeDraft] = useFormDraft('intake:serviceMode', 'PRESENCIAL');
  // Requerimiento: 'EQUIPO' (ingresa un equipo al taller) o 'SERVICIO'
  // (trabajo en sitio sin equipo: instalar cámaras, montar un switch, etc.)
  const [workType, setWorkType, clearWorkTypeDraft] = useFormDraft('intake:workType', 'EQUIPO');
  // Qué hay que hacer y dónde, para los servicios sin equipo
  const [workDescription, setWorkDescription, clearWorkDescDraft] = useFormDraft('intake:workDescription', '');
  const [serviceAddress, setServiceAddress, clearServiceAddressDraft] = useFormDraft('intake:serviceAddress', '');
  const [formData, setFormData, clearFormDataDraft] = useFormDraft('intake:formData', {});
  const [assignedToId, setAssignedToId, clearAssignedDraft] = useFormDraft('intake:assignedTo', '');
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  // --- Listas de valores desde la BD (Requerimiento 5) ---
  const [cities, setCities] = useState([]);
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [serviceTypes, setServiceTypes] = useState([]);
  const [sdCapacities, setSdCapacities] = useState([]);
  const [equipmentTypes, setEquipmentTypes] = useState([]);
  // Se guarda el id de la marca (para poder pedir sus modelos), además del
  // nombre que finalmente se persiste en Equipment.brand.
  const [brandId, setBrandId] = useState('');

  useEffect(() => {
    citiesApi.list().then(setCities);
    brandsApi.list().then(setBrands);
    sdCapacitiesApi.list().then(setSdCapacities);
    equipmentTypesApi.list().then((types) => {
      setEquipmentTypes(types);
      if (types.length > 0) setEquipment((prev) => ({ ...prev, type: prev.type || types[0].name }));
    });
    serviceTypesApi.list().then((types) => {
      setServiceTypes(types);
      // Solo se preselecciona si el usuario no traía ya un borrador en curso
      if (types.length > 0) setServiceType((prev) => prev || types[0].formKey);
    });
  }, []);

  // Al cambiar de marca, se recargan los modelos de esa marca
  useEffect(() => {
    if (!brandId) {
      setModels([]);
      return;
    }
    modelsApi.listByBrand(brandId).then(setModels);
  }, [brandId]);

  // Precarga desde un equipo existente: trae sus datos y los del cliente.
  // La orden resultante se asocia a ESE equipo, sin crear uno duplicado.
  const [lockedEquipment, setLockedEquipment] = useState(null);
  useEffect(() => {
    if (!existingEquipmentId) return;
    equipmentApi
      .detail(existingEquipmentId)
      .then((eq) => {
        setLockedEquipment(eq);
        if (eq.client) {
          setClient((prev) => ({
            ...prev,
            documento: eq.client.documento,
            nombre: eq.client.nombre,
            apellidos: eq.client.apellidos,
            ciudad: eq.client.ciudad || '',
            telefonoFijo: eq.client.telefonoFijo || '',
            telefonoCelular: eq.client.telefonoCelular,
            email: eq.client.email || '',
            address: eq.client.address || '',
            ...datosEmpresa(eq.client),
          }));
        }
      })
      .catch((err) => toast.error(err.response?.data?.message || 'No se pudo cargar el equipo'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingEquipmentId]);

  // Carga los datos de la cita en el formulario, una sola vez al entrar
  useEffect(() => {
    if (!appointmentId) return;
    appointmentsApi
      .orderPrefill(appointmentId)
      .then((data) => {
        setClient((prev) => ({ ...prev, ...data.client }));
        if (data.serviceTypeName) {
          setPrefilledFrom({ appointmentId, problemDescription: data.problemDescription });
        }
        if (data.assignedToId) setAssignedToId(data.assignedToId);
      })
      .catch((err) => toast.error(err.response?.data?.message || 'No se pudo cargar la cita'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId]);

  // Crear ciudad al vuelo desde el propio desplegable (Requerimiento 9)
  const handleCreateCity = async (name) => {
    const created = await citiesApi.create(name);
    setCities(await citiesApi.list());
    return { value: created.name, label: created.name };
  };

  // Crear una capacidad de memoria SD que no esté en la lista
  const handleCreateSdCapacity = async (name) => {
    const created = await sdCapacitiesApi.create(name);
    setSdCapacities(await sdCapacitiesApi.list());
    return { value: created.name, label: created.name };
  };

  // Requerimiento: al escribir el documento, si el cliente ya existe se
  // autocompletan todos sus datos para no volver a digitarlos.
  const [clientFound, setClientFound] = useState(false);
  // Id del cliente ya registrado: se usa para sugerir las áreas que ya
  // tienen sus otros equipos
  const [foundClientId, setFoundClientId] = useState(null);
  const [foundClientArea, setFoundClientArea] = useState('');
  const handleDocumentBlur = async () => {
    const doc = client.documento?.trim();
    if (!doc) return;
    try {
      const found = await clientsCrudApi.byDocument(doc);
      if (found) {
        setClient((prev) => ({
          ...prev,
          nombre: found.nombre,
          apellidos: found.apellidos,
          ciudad: found.ciudad || '',
          telefonoFijo: found.telefonoFijo || '',
          telefonoCelular: found.telefonoCelular,
          email: found.email || '',
          address: found.address || '',
          ...datosEmpresa(found),
        }));
        setClientFound(true);
        setFoundClientId(found.id);
        setFoundClientArea(found.area || '');
        // El área registrada en el cliente empresa se propone para el equipo
        if (found.isCompany && found.area) {
          setEquipment((prev) => (prev.area ? prev : { ...prev, area: found.area }));
        }
        toast.success(
          found.isCompany && found.companyName
            ? `Cliente encontrado: ${found.companyName}`
            : `Cliente encontrado: ${found.nombre} ${found.apellidos}`,
        );
      } else {
        // Documento nuevo: si antes se había autocompletado una empresa, no
        // dejamos colgado ese estado sobre un cliente distinto.
        setClientFound(false);
        setFoundClientId(null);
        setFoundClientArea('');
        setClient((prev) => (prev.isCompany && prev.companyName && prev.nombre === prev.companyName
          ? { ...prev, isCompany: false, companyName: '', contactPerson: '', nombre: '' }
          : prev));
      }
    } catch {
      setClientFound(false);
    }
  };

  // Requerimiento: al escribir la serie, si el equipo ya está registrado se
  // autocompletan sus datos — mismo patrón que el autorrelleno del cliente
  // por documento. Evita retipear datos y, sobre todo, evita crear un
  // equipo casi-duplicado por una diferencia de mayúsculas/espacios al
  // volver a digitar la serie a mano.
  //
  // Solo rellena los campos del EQUIPO, no los del cliente: si ya se llenó
  // el cliente arriba, no queremos sobreescribirlo silenciosamente con el
  // dueño registrado del equipo, que podría no coincidir (ej. el equipo
  // cambió de dueño).
  const handleSerieBlur = async () => {
    const serie = equipment.serie?.trim();
    if (!serie) return;
    try {
      const found = await equipmentApi.search({ serie });
      const match = found?.[0];
      if (!match) return;

      setEquipment((prev) => ({
        ...prev,
        type: match.type || prev.type,
        customType: match.customType || '',
        brand: match.brand || '',
        model: match.model || '',
        username: match.username || '',
        password: match.password || '',
        area: match.area || prev.area,
        tecnologia: match.tecnologia || '',
        memoriaSd: match.memoriaSd || '',
        codigoVerificacion: match.codigoVerificacion || '',
        cctvSubtype: match.cctvSubtype || '',
        priority: match.priority || prev.priority,
        caracteristicas: match.caracteristicas || '',
        description: match.description || '',
      }));

      // La marca viene como texto (nombre), pero el desplegable de modelo
      // necesita el ID de la marca para cargar sus modelos en cascada.
      if (match.brand) {
        const selectedBrand = brands.find((b) => b.name === match.brand);
        if (selectedBrand) setBrandId(selectedBrand.id);
      }

      toast.success(`Equipo encontrado: ${match.brand} ${match.model}`);
    } catch {
      // Sin resultado o error de red: no pasa nada, el técnico sigue
      // llenando el formulario a mano con normalidad.
    }
  };

  // Crear marca al vuelo desde el propio desplegable
  const handleCreateBrand = async (name) => {
    const created = await brandsApi.create(name);
    const refreshed = await brandsApi.list();
    setBrands(refreshed);
    setBrandId(created.id);
    setEquipment((prev) => ({ ...prev, brand: created.name, model: '' }));
    return { value: created.name, label: created.name };
  };

  // Crear modelo al vuelo, asociado a la marca seleccionada
  const handleCreateModel = async (name) => {
    if (!brandId) {
      toast.error('Selecciona primero una marca');
      return null;
    }
    const created = await modelsApi.create(name, brandId);
    setModels(await modelsApi.listByBrand(brandId));
    return { value: created.name, label: created.name };
  };

  // Qué campos mostrar: se toman del GRUPO al que pertenece el tipo de equipo
  // elegido (configurable desde Ajustes). Si el tipo aún no tiene grupo
  // asignado, se usa un conjunto de respaldo razonable.
  const currentType = equipmentTypes.find((t) => t.name === equipment.type);
  const group = currentType?.fieldGroup;
  const visibleFields = group?.visibleFields?.length ? group.visibleFields : DEFAULT_VISIBLE_FIELDS;
  const showField = (key) => visibleFields.includes(key);
  const showPrinterFields = group?.showPrinterFields ?? false;

  // Crear un tipo de equipo al vuelo desde el propio desplegable
  const handleCreateEquipmentType = async (name) => {
    const created = await equipmentTypesApi.create(name);
    setEquipmentTypes(await equipmentTypesApi.list());
    return { value: created.name, label: created.name };
  };

  // --- Fecha y hora: se toma automáticamente del sistema y se actualiza en vivo ---
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // --- Número de orden: se previsualiza al abrir el formulario ---
  const [orderNumberPreview, setOrderNumberPreview] = useState(null);
  useEffect(() => {
    ordersApi.nextOrderNumber().then((data) => setOrderNumberPreview(data.orderNumber));
  }, []);

  // --- Técnico que realiza el ingreso ---
  const isAdmin = user?.role === 'ADMIN';
  const [technicians, setTechnicians] = useState([]);
  useEffect(() => {
    if (isAdmin) {
      usersApi.list().then((allUsers) => {
        setTechnicians(assignableUsers(allUsers, user?.id));
      });
    }
  }, [isAdmin]);

  // Requerimiento: no todo servicio implica recibir un equipo. Hay trabajos
  // que se hacen en sitio (instalar cámaras, montar un switch, tender red)
  // donde lo que se registra es QUÉ hay que hacer y DÓNDE, no un equipo.
  //   'EQUIPO'   → ingresa un equipo al taller (flujo original)
  //   'SERVICIO' → trabajo en sitio, sin equipo asociado
  const isServiceOnly = workType === 'SERVICIO';

  const isRemote = serviceMode === 'REMOTO';

  // El bloque de datos del equipo se oculta cuando: es remoto (el equipo
  // nunca entra), es un servicio sin equipo, o el equipo ya viene
  // preseleccionado desde el catálogo.
  const hideEquipmentBlock = isRemote || isServiceOnly || Boolean(lockedEquipment);

  // En modalidad remota solo se ofrecen los servicios marcados como
  // "permite remoto" en Ajustes (instalación de programas, licencias, etc.)
  const availableServiceTypes = isRemote ? serviceTypes.filter((st) => st.allowsRemote) : serviceTypes;

  // Si al cambiar a remoto el servicio elegido ya no aplica, se reemplaza
  useEffect(() => {
    if (availableServiceTypes.length === 0) return;
    if (!availableServiceTypes.some((st) => st.formKey === serviceType)) {
      setServiceType(availableServiceTypes[0].formKey);
      setFormData({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceMode, serviceTypes]);

  const ServiceFormComponent = SERVICE_FORM_MAP[serviceType]?.Component;

  const handlePhotoUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const { urls } = await uploadsApi.uploadCameraPhotos(files);
      setEquipment((prev) => ({ ...prev, photoUrls: [...prev.photoUrls, ...urls] }));
    } catch (err) {
      toast.error('No se pudieron subir las fotos');
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const removePhoto = (url) => {
    setEquipment((prev) => ({ ...prev, photoUrls: prev.photoUrls.filter((u) => u !== url) }));
  };

  // Descarta todo lo escrito y deja el formulario en blanco
  const discardDraft = () => {
    clearClientDraft();
    clearEquipmentDraft();
    clearPrinterDraft();
    clearServiceTypeDraft();
    clearServiceModeDraft();
    clearWorkTypeDraft();
    clearWorkDescDraft();
    clearServiceAddressDraft();
    clearFormDataDraft();
    clearAssignedDraft();
    setBrandId('');
    toast.success('Formulario limpiado');
  };

  // Hay borrador en curso si el usuario ya escribió algo identificable
  const hasDraft = Boolean(
    client.documento || client.nombre || client.apellidos || client.companyName || client.telefonoCelular ||
    equipment.model || equipment.serie || equipment.brand !== 'Sin marca',
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Empresa: igual que en Clientes, nombre = razón social y sin apellidos.
      const clientPayload = client.isCompany
        ? { ...client, nombre: client.companyName.trim(), apellidos: '' }
        : { ...client, isCompany: false, companyName: undefined, contactPerson: undefined };
      if (!clientPayload.companyName) delete clientPayload.companyName;
      if (!clientPayload.contactPerson) delete clientPayload.contactPerson;
      const savedClient = await clientsApi.create(clientPayload);

      // Si la orden viene de un equipo ya registrado, se reutiliza ese en
      // vez de crear uno nuevo (evita duplicados del mismo equipo físico).
      let savedEquipmentId = lockedEquipment?.id;

      if (!hideEquipmentBlock) {
      // Solo se envían los campos habilitados para ese tipo de equipo;
      // los ocultos se omiten para no guardar datos que el usuario no vio.
      const equipmentPayload = {
        ...equipment,
        tecnologia: showField('tecnologia') && equipment.tecnologia ? equipment.tecnologia : undefined,
        memoriaSd: showField('memoriaSd') && equipment.memoriaSd ? equipment.memoriaSd : undefined,
        codigoVerificacion: showField('codigoVerificacion') ? equipment.codigoVerificacion : undefined,
        cctvSubtype: showField('cctvSubtype') && equipment.cctvSubtype ? equipment.cctvSubtype : undefined,
        username: showField('username') ? equipment.username : undefined,
        password: showField('password') ? equipment.password : undefined,
        // El área solo aplica a clientes empresa
        area: client.isCompany && equipment.area?.trim() ? equipment.area.trim() : undefined,
        serie: showField('serie') ? equipment.serie : undefined,
        clientId: savedClient.id,
        printerDetails: showPrinterFields ? printerDetails : undefined,
      };
        const savedEquipment = await equipmentApi.create(equipmentPayload);
        savedEquipmentId = savedEquipment.id;
      }

      const order = await ordersApi.create({
        // Los servicios en sitio no eligen un tipo de servicio con
        // formulario propio (ese bloque solo aplica al ingreso de equipos),
        // así que se registran como OTRO: el detalle real del trabajo está
        // en workDescription.
        // El selector de tipo de servicio se retiró del formulario por ser
        // redundante con los datos del equipo. Todas las órdenes se
        // registran como OTRO; el detalle real está en el equipo (tipo,
        // marca, modelo, concepto inicial) o en workDescription.
        serviceType: 'OTRO',
        serviceMode,
        clientId: savedClient.id,
        equipmentId: savedEquipmentId,
        // Servicios sin equipo: la instrucción del trabajo y su ubicación
        workDescription: isServiceOnly ? workDescription : undefined,
        serviceAddress: isServiceOnly && serviceAddress ? serviceAddress : undefined,
        // formData corresponde al formulario del tipo de servicio elegido;
        // en un servicio en sitio no hay tal formulario, así que va vacío
        // en vez de arrastrar datos de un tipo que ya no aplica.
        formData: isServiceOnly ? {} : formData,
        // El técnico se envía si lo eligió un ADMIN en el formulario, o si
        // viene heredado de la cita de origen (que ya tenía técnico
        // asignado). Sin esta segunda condición, una orden creada desde una
        // cita por alguien que no es admin perdía el técnico ya asignado y
        // quedaba "Sin asignar", dejando al técnico sin acceso a su propia
        // orden.
        assignedToId: assignedToId || undefined,
        // Enlaza la orden con la cita de origen, si vino de una
        appointmentId: appointmentId || undefined,
      });

      // Orden creada: se descartan los borradores para que el formulario
      // aparezca limpio la próxima vez.
      clearClientDraft();
      clearEquipmentDraft();
      clearPrinterDraft();
      clearServiceTypeDraft();
      clearServiceModeDraft();
      clearWorkTypeDraft();
      clearWorkDescDraft();
      clearServiceAddressDraft();
      clearFormDataDraft();
      clearAssignedDraft();

      toast.success(`Orden ${order.orderNumber} creada. Se envió confirmación por WhatsApp y correo.`);
      navigate(`/ordenes/${order.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo registrar el equipo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Ingreso de servicio</h1>
          <p className="text-sm text-gray-500">Registra el cliente, el equipo y el tipo de servicio solicitado</p>
        </div>
        {hasDraft && (
          <Button type="button" variant="secondary" onClick={discardDraft}>
            <Eraser size={15} /> Limpiar formulario
          </Button>
        )}
      </div>

      {lockedEquipment && (
        <div className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-800">
          Orden para un equipo ya registrado: <strong>{lockedEquipment.brand} {lockedEquipment.model}</strong>
          {lockedEquipment.serie && <> (serie {lockedEquipment.serie})</>}
          {lockedEquipment.area && <> · Área: <strong>{lockedEquipment.area}</strong></>}.
          No hace falta volver a capturar sus datos ni los del cliente.
        </div>
      )}

      {prefilledFrom && (
        <p className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-800">
          Datos cargados desde una cita agendada.
          {prefilledFrom.problemDescription && <> Motivo reportado: <em>{prefilledFrom.problemDescription}</em></>}
        </p>
      )}

      {hasDraft && !prefilledFrom && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Tienes un ingreso en curso sin guardar. Se conserva aunque cambies de pestaña.
        </p>
      )}

      <form onKeyDown={preventEnterSubmit} onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <h2 className="mb-4 font-semibold text-gray-900">Datos de la orden</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Número de orden" readOnly value={orderNumberPreview || 'Generando...'} className="bg-gray-50 font-medium text-gray-700" />
            <Input
              label="Fecha y hora"
              readOnly
              value={now.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'medium' })}
              className="bg-gray-50 text-gray-700"
            />
            {isAdmin ? (
              <SearchableSelect
                label="Técnico que realiza el ingreso"
                options={technicians.map((t) => ({ value: t.id, label: t.assignLabel }))}
                value={assignedToId}
                onChange={setAssignedToId}
                placeholder="Selecciona un técnico"
              />
            ) : (
              <Input label="Técnico que realiza el ingreso" readOnly value={user?.fullName || ''} className="bg-gray-50 text-gray-700" />
            )}
          </div>

          {/* Requerimiento: no todo trabajo implica recibir un equipo. Este
              selector define si se registran datos de un equipo o solo la
              instrucción de un trabajo a realizar en sitio. */}
          <div className="mt-4 border-t border-gray-100 pt-4">
            <span className="mb-2 block text-sm font-medium text-gray-700">Tipo de trabajo</span>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'EQUIPO', label: 'Ingreso de equipo', hint: 'El equipo entra al taller' },
                { value: 'SERVICIO', label: 'Servicio en sitio', hint: 'Instalación, montaje, revisión' },
              ].map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => setWorkType(w.value)}
                  disabled={Boolean(lockedEquipment)}
                  title={w.hint}
                  className={`rounded-lg border px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    workType === w.value
                      ? 'border-brand-600 bg-brand-600 font-medium text-white'
                      : 'border-gray-300 text-gray-700 hover:border-brand-400 hover:bg-brand-50'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            {isServiceOnly && (
              <p className="mt-2 text-xs text-gray-500">
                No se registran datos de equipo: describe abajo qué debe hacer el técnico y dónde.
              </p>
            )}
          </div>

          {/* Requerimiento: modalidad del servicio. En remoto no se piden
              datos del equipo, porque no entra al taller. */}
          <div className="mt-4 border-t border-gray-100 pt-4">
            <span className="mb-2 block text-sm font-medium text-gray-700">Modalidad del servicio</span>
            <div className="flex flex-wrap gap-2">
              {SERVICE_MODE_OPTIONS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setServiceMode(m.value)}
                  className={`rounded-lg border px-3 py-2 text-sm transition-colors ${
                    serviceMode === m.value
                      ? 'border-brand-600 bg-brand-600 font-medium text-white'
                      : 'border-gray-300 text-gray-700 hover:border-brand-400 hover:bg-brand-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {isRemote && (
              <p className="mt-2 text-xs text-gray-500">
                En modalidad remota no se registran datos del equipo y solo se ofrecen los servicios que pueden atenderse en línea.
              </p>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="mb-4 font-semibold text-gray-900">
            Datos del cliente
            {lockedEquipment && <span className="ml-2 text-xs font-normal text-gray-400">(del equipo seleccionado)</span>}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Input
                label="Documento de identidad / NIT"
                required
                placeholder="Ej: 1020304050"
                value={client.documento}
                onChange={(e) => { setClient({ ...client, documento: e.target.value }); setClientFound(false); }}
                onBlur={handleDocumentBlur}
              />
              {clientFound && (
                <p className="mt-1 text-xs text-emerald-600">Cliente ya registrado: datos autocompletados.</p>
              )}
            </div>
            <SearchableSelect
              label="Ciudad"
              options={cities.map((c) => ({ value: c.name, label: c.name }))}
              value={client.ciudad}
              onCreate={handleCreateCity}
              onChange={(value) => setClient({ ...client, ciudad: value })}
            />
            <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-2">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300"
                checked={!!client.isCompany}
                onChange={(e) => setClient({ ...client, isCompany: e.target.checked })}
              />
              Es una empresa
            </label>
            {client.isCompany ? (
              <>
                <Input label="Razón social" required value={client.companyName} onChange={(e) => setClient({ ...client, companyName: e.target.value })} />
                <Input label="Persona de contacto (opcional)" value={client.contactPerson} onChange={(e) => setClient({ ...client, contactPerson: e.target.value })} />
              </>
            ) : (
              <>
                <Input label="Nombre" required value={client.nombre} onChange={(e) => setClient({ ...client, nombre: e.target.value })} />
                <Input label="Apellidos" required value={client.apellidos} onChange={(e) => setClient({ ...client, apellidos: e.target.value })} />
              </>
            )}
            <Input label="Teléfono fijo (opcional)" value={client.telefonoFijo} onChange={(e) => setClient({ ...client, telefonoFijo: e.target.value })} />
            <Input
              label="Teléfono celular (WhatsApp)"
              required
              placeholder="Ej: 3001234567"
              value={client.telefonoCelular}
              onChange={(e) => setClient({ ...client, telefonoCelular: e.target.value })}
            />
            <Input label="Correo (opcional)" type="email" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} />
            {/* Requerimiento: la dirección es obligatoria al ingresar un equipo */}
            <Input
              label="Dirección"
              required
              placeholder="Ej: Cra 10 #20-30"
              value={client.address}
              onChange={(e) => setClient({ ...client, address: e.target.value })}
            />
          </div>
        </Card>

        {/* Requerimiento: para trabajos sin equipo, lo que el técnico
            necesita saber es QUÉ hacer y DÓNDE. Reemplaza al bloque de
            datos del equipo, que no aplica en estos casos. */}
        {isServiceOnly && (
          <Card>
            <h2 className="mb-4 font-semibold text-gray-900">Trabajo a realizar</h2>
            <div className="space-y-4">
              <TextArea
                label="Descripción del trabajo"
                required
                rows={4}
                placeholder="Ej: Instalar 4 cámaras en el perímetro del local, incluyendo tendido de cable y configuración del DVR."
                value={workDescription}
                onChange={(e) => setWorkDescription(e.target.value)}
              />
              <Input
                label="Dirección del servicio"
                placeholder={client.address || 'Si se deja vacío, se usa la dirección del cliente'}
                value={serviceAddress}
                onChange={(e) => setServiceAddress(e.target.value)}
              />
            </div>
          </Card>
        )}

        {!hideEquipmentBlock && (
        <Card>
          <h2 className="mb-4 font-semibold text-gray-900">Datos del equipo</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Requerimiento: Serie va primero — al escribirla, si el equipo
                ya está registrado, se autocompletan sus datos (igual que
                pasa con el documento del cliente), sin tener que volver a
                digitarlos ni arriesgarse a crear un equipo duplicado. */}
            {showField('serie') && (
              <Input
                label="Serie"
                value={equipment.serie}
                onChange={(e) => setEquipment({ ...equipment, serie: e.target.value.toUpperCase() })}
                onBlur={handleSerieBlur}
              />
            )}

            {/* Requerimiento: en clientes empresa, el área a la que pertenece
                el equipo, para distinguirlo entre muchos equipos */}
            {client.isCompany && (
              <AreaInput
                clientId={foundClientId}
                extraAreas={foundClientArea ? [foundClientArea] : []}
                value={equipment.area}
                onChange={(area) => setEquipment({ ...equipment, area })}
              />
            )}

            <SearchableSelect
              label="Tipo de equipo"
              options={equipmentTypes.map((t) => ({ value: t.name, label: t.name }))}
              value={equipment.type}
              onCreate={handleCreateEquipmentType}
              onChange={(value) => setEquipment({ ...equipment, type: value })}
            />
            {equipment.type === 'Otro' && (
              <Input
                label="Especifica el tipo de equipo"
                required
                value={equipment.customType}
                onChange={(e) => setEquipment({ ...equipment, customType: e.target.value })}
              />
            )}

            {/* Los campos siguientes se muestran según lo configurado para
                este tipo de equipo en Ajustes → Campos por tipo de equipo */}
            {showField('brand') && (
              <SearchableSelect
                label="Marca"
                options={brands.map((b) => ({ value: b.name, label: b.name }))}
                value={equipment.brand}
                onCreate={handleCreateBrand}
                onChange={(value) => {
                  const selected = brands.find((b) => b.name === value);
                  setBrandId(selected?.id || '');
                  setEquipment({ ...equipment, brand: value, model: '' });
                }}
              />
            )}
            {showField('model') && (
              <SearchableSelect
                label="Modelo"
                options={models.map((m) => ({ value: m.name, label: m.name }))}
                value={equipment.model}
                disabled={!brandId}
                placeholder={brandId ? 'Selecciona o crea un modelo' : 'Selecciona una marca primero'}
                onCreate={handleCreateModel}
                onChange={(value) => setEquipment({ ...equipment, model: value })}
              />
            )}
            {showField('cctvSubtype') && (
              <Select label="Subtipo CCTV" value={equipment.cctvSubtype} onChange={(e) => setEquipment({ ...equipment, cctvSubtype: e.target.value })}>
                <option value="">Selecciona...</option>
                {CCTV_SUBTYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
            {showField('username') && (
              <Input
                label="Usuario del equipo"
                placeholder="Ej: admin"
                value={equipment.username}
                onChange={(e) => setEquipment({ ...equipment, username: e.target.value })}
              />
            )}
            {showField('password') && (
              <Input
                label="Contraseña del equipo (si aplica)"
                placeholder="Clave de Windows, BIOS, etc."
                value={equipment.password}
                onChange={(e) => setEquipment({ ...equipment, password: e.target.value })}
              />
            )}
            {showField('tecnologia') && (
              <Select label="Tecnología" value={equipment.tecnologia} onChange={(e) => setEquipment({ ...equipment, tecnologia: e.target.value })}>
                <option value="">Selecciona...</option>
                {CAMERA_TECHNOLOGY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
            {showField('memoriaSd') && (
              <SearchableSelect
                label="Memoria SD"
                options={sdCapacities.map((c) => ({ value: c.name, label: c.name }))}
                value={equipment.memoriaSd}
                onCreate={handleCreateSdCapacity}
                onChange={(value) => setEquipment({ ...equipment, memoriaSd: value })}
                placeholder="Selecciona o crea una capacidad"
              />
            )}
            {showField('codigoVerificacion') && (
              <Input
                label="Código de verificación"
                value={equipment.codigoVerificacion}
                onChange={(e) => setEquipment({ ...equipment, codigoVerificacion: e.target.value })}
              />
            )}
            <Select label="Prioridad" value={equipment.priority} onChange={(e) => setEquipment({ ...equipment, priority: e.target.value })}>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </Select>

            <TextArea
              label="Concepto inicial"
              placeholder="Observación del técnico al recibir el equipo"
              className="sm:col-span-2"
              value={equipment.conceptoInicial}
              onChange={(e) => setEquipment({ ...equipment, conceptoInicial: e.target.value })}
            />
            <TextArea
              label="Estado actual"
              placeholder="Estado físico/funcional en el que llega el equipo"
              className="sm:col-span-2"
              value={equipment.estadoActual}
              onChange={(e) => setEquipment({ ...equipment, estadoActual: e.target.value })}
            />
            <TextArea
              label="Características"
              placeholder="Especificaciones técnicas relevantes: RAM, disco, procesador..."
              className="sm:col-span-2"
              value={equipment.caracteristicas}
              onChange={(e) => setEquipment({ ...equipment, caracteristicas: e.target.value })}
            />
            {/* Antes "Notas adicionales" */}
            <TextArea
              label="Accesorios entregados"
              placeholder="Ej: cargador, mouse, maletín, control remoto..."
              className="sm:col-span-2"
              value={equipment.description}
              onChange={(e) => setEquipment({ ...equipment, description: e.target.value })}
            />

            {/* Las fotografías están disponibles SIEMPRE, para cualquier tipo de equipo */}
            <div className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">Fotografías</span>
              <div className="flex flex-wrap gap-3">
                {equipment.photoUrls.map((url) => (
                  <div key={url} className="relative h-20 w-20 overflow-hidden rounded-lg border border-gray-200">
                    <img src={url} alt="Foto del equipo" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(url)}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white"
                    >
                      <XIcon size={12} />
                    </button>
                  </div>
                ))}
                <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-gray-300 text-gray-400 hover:border-brand-400 hover:text-brand-600">
                  <Upload size={18} />
                  <span className="text-[10px]">{uploadingPhotos ? 'Subiendo...' : 'Adjuntar'}</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhotos} />
                </label>
              </div>
            </div>
          </div>
        </Card>
        )}

        {/* Requerimiento 6: campos específicos al seleccionar una impresora */}
        {!hideEquipmentBlock && showPrinterFields && (
          <Card>
            <h2 className="mb-4 font-semibold text-gray-900">Detalles de la impresora</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <InkLevelSelector values={printerDetails} onChange={setPrinterDetails} />
              </div>
              {[
                ['mantenimientoFisico', 'Mantenimiento físico'],
                ['limpiezaCabezales', 'Limpieza de cabezales'],
                ['correccionAtascos', 'Corrección de atascos'],
                ['cambioAlmohadillas', 'Cambio de almohadillas'],
                ['resetContadores', 'Reset de contadores'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                    checked={printerDetails[key]}
                    onChange={(e) => setPrinterDetails({ ...printerDetails, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
          </Card>
        )}

        <div className="flex justify-end gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando...' : 'Crear orden de servicio'}
          </Button>
        </div>
      </form>
    </div>
  );
}
