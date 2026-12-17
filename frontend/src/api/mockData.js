// Datos estáticos para probar el frontend SIN necesidad de levantar el backend.
// Se activan poniendo VITE_USE_MOCKS=true en frontend/.env (ver mockClient.js).

export const mockRoles = [
  { id: 'role-admin', name: 'ADMIN', description: 'Acceso total' },
  { id: 'role-tecnico', name: 'TECNICO', description: 'Toma y gestiona órdenes' },
  { id: 'role-recepcion', name: 'RECEPCION', description: 'Ingresa equipos y agenda citas' },
];

export const mockUsers = [
  {
    id: 'user-admin',
    fullName: 'Administrador Principal',
    email: 'admin@tuempresa.com',
    phone: '3000000000',
    isActive: true,
    createdAt: '2026-01-10T10:00:00Z',
    lastLoginAt: '2026-07-01T09:00:00Z',
    role: { id: 'role-admin', name: 'ADMIN' },
  },
  {
    id: 'user-tecnico-1',
    fullName: 'Carlos Ramírez',
    email: 'carlos@tuempresa.com',
    phone: '3011111111',
    isActive: true,
    createdAt: '2026-02-01T10:00:00Z',
    lastLoginAt: '2026-07-05T08:30:00Z',
    role: { id: 'role-tecnico', name: 'TECNICO' },
  },
  {
    id: 'user-recepcion-1',
    fullName: 'Laura Gómez',
    email: 'laura@tuempresa.com',
    phone: '3022222222',
    isActive: true,
    createdAt: '2026-02-15T10:00:00Z',
    lastLoginAt: '2026-07-04T14:00:00Z',
    role: { id: 'role-recepcion', name: 'RECEPCION' },
  },
];

export const MOCK_PASSWORD = '123456';

// Cliente: documento único, nombre/apellidos separados, ciudad, teléfonos
// separados y dirección OBLIGATORIA.
export const mockClients = [
  {
    id: 'client-1',
    documento: '1020304050',
    nombre: 'María',
    apellidos: 'González Pérez',
    ciudad: 'Bogotá',
    telefonoFijo: '6011234567',
    telefonoCelular: '3001234567',
    email: 'maria@correo.com',
    address: 'Cra 10 #20-30',
    isCompany: false,
    companyName: '',
    contactPerson: '',
    notes: '',
  },
  {
    id: 'client-2',
    documento: '80111222',
    nombre: 'Pedro',
    apellidos: 'Sánchez Ruiz',
    ciudad: 'Medellín',
    telefonoFijo: '',
    telefonoCelular: '3007654321',
    email: 'compras@xyz.com',
    address: 'Calle 45 #12-08',
    isCompany: true,
    companyName: 'Comercializadora XYZ S.A.S.',
    contactPerson: 'Pedro Sánchez',
    notes: 'Cliente corporativo: mantenimiento periódico de 20 equipos.',
  },
  {
    id: 'client-3',
    documento: '43555666',
    nombre: 'Ana',
    apellidos: 'Torres Díaz',
    ciudad: 'Cali',
    telefonoFijo: '',
    telefonoCelular: '3009998877',
    email: 'ana@correo.com',
    address: 'Calle 5 #8-12',
    isCompany: false,
    companyName: '',
    contactPerson: '',
    notes: '',
  },
];

// Requerimiento: bandeja de entrada de WhatsApp. Simula una conversación con
// un cliente que respondió a la confirmación automática de su orden, para
// probar el flujo de "técnico responde manualmente" sin backend real.
const haceMinutos = (min) => new Date(Date.now() - min * 60 * 1000).toISOString();

export const mockWhatsappMessages = [
  {
    id: 'wam-1',
    phone: '573001234567',
    direction: 'OUTBOUND',
    body: '[Plantilla: orden_recibida] María · OS-2026-0001 · Mantenimiento de PC',
    messageType: 'text',
    sentBy: null,
    client: { id: 'client-1', nombre: 'María', apellidos: 'González', isCompany: false },
    createdAt: haceMinutos(90),
  },
  {
    id: 'wam-2',
    phone: '573001234567',
    direction: 'INBOUND',
    body: 'Hola, ¿como cuánto se demora el diagnóstico?',
    messageType: 'text',
    sentBy: null,
    client: { id: 'client-1', nombre: 'María', apellidos: 'González', isCompany: false },
    createdAt: haceMinutos(20),
  },
  {
    id: 'wam-3',
    phone: '573109998877',
    direction: 'OUTBOUND',
    body: '[Plantilla: orden_lista] OS-2026-0003 · $85.000',
    messageType: 'text',
    sentBy: null,
    client: { id: 'client-2', companyName: 'Comercializadora XYZ S.A.S.', isCompany: true },
    createdAt: haceMinutos(500),
  },
  {
    id: 'wam-4',
    phone: '573109998877',
    direction: 'INBOUND',
    body: 'Perfecto, mañana paso a recogerlo',
    messageType: 'text',
    sentBy: null,
    client: { id: 'client-2', companyName: 'Comercializadora XYZ S.A.S.', isCompany: true },
    createdAt: haceMinutos(480),
  },
];

// Equipos: serie, contraseña, prioridad, concepto inicial, estado actual,
// características, accesorios entregados (antes "notas adicionales"), y
// detalles específicos de impresora/cámara cuando aplica.
export const mockEquipment = [
  {
    id: 'eq-1',
    type: 'Portátil',
    customType: '',
    brand: 'HP',
    model: 'Pavilion 15',
    serie: 'HP123',
    password: '1234',
    priority: 'MEDIA',
    conceptoInicial: 'Cliente reporta que no enciende',
    estadoActual: 'Carcasa con golpes leves, pantalla sin fisuras',
    caracteristicas: '8GB RAM, 512GB SSD, Core i5',
    description: 'Cargador',
    tecnologia: null,
    memoriaSd: '',
    codigoVerificacion: '',
    photoUrls: [],
    clientId: 'client-1',
    client: null,
    printerDetails: null,
  },
  {
    id: 'eq-2',
    type: 'Impresora',
    customType: '',
    brand: 'Epson',
    model: 'L3250',
    serie: 'EP456',
    password: '',
    priority: 'BAJA',
    conceptoInicial: 'No imprime a color',
    estadoActual: 'Funcional, solo falla el color',
    caracteristicas: 'Multifuncional, sistema de tinta continua',
    description: '',
    tecnologia: null,
    memoriaSd: '',
    codigoVerificacion: '',
    photoUrls: [],
    clientId: 'client-2',
    client: null,
    printerDetails: {
      tintaNegro: 40,
      tintaCyan: 10,
      tintaMagenta: 15,
      tintaAmarillo: 10,
      mantenimientoFisico: true,
      limpiezaCabezales: true,
      correccionAtascos: false,
      cambioAlmohadillas: false,
      resetContadores: false,
    },
  },
  {
    id: 'eq-3',
    type: 'Computadora de escritorio',
    customType: '',
    brand: 'Dell',
    model: 'OptiPlex 3080',
    serie: 'DL789',
    password: '',
    priority: 'ALTA',
    conceptoInicial: 'Instalación de licencia de Windows',
    estadoActual: 'Equipo nuevo, sin sistema operativo',
    caracteristicas: '16GB RAM, 1TB HDD, Core i7',
    description: '',
    tecnologia: null,
    memoriaSd: '',
    codigoVerificacion: '',
    photoUrls: [],
    clientId: 'client-3',
    client: null,
    printerDetails: null,
  },
  {
    id: 'eq-4',
    type: 'CCTV',
    customType: '',
    brand: 'Hik Vision',
    model: 'DS-2CE16',
    serie: 'HK998',
    password: '',
    priority: 'MEDIA',
    conceptoInicial: 'Instalación de cámara con visión nocturna',
    estadoActual: 'Nueva, sin instalar',
    caracteristicas: '2MP, lente 3.6mm',
    description: '',
    tecnologia: 'IP',
    memoriaSd: 'Sin memoria',
    codigoVerificacion: 'ABC123',
    cctvSubtype: 'Cámara IP',
    username: 'admin',
    photoUrls: [],
    clientId: 'client-1',
    client: null,
    printerDetails: null,
  },
];

mockEquipment.forEach((eq) => {
  eq.client = mockClients.find((c) => c.id === eq.clientId);
});

// Órdenes de ejemplo, con seguimiento técnico, partes utilizadas y estado
// de envío del comprobante por correo.
export const mockOrders = [
  {
    id: 'order-1',
    orderNumber: 'OS-2026-0001',
    serviceType: 'MANTENIMIENTO_PC',
    serviceMode: 'PRESENCIAL',
    status: 'RECIBIDO',
    client: mockClients[0],
    equipment: mockEquipment[0],
    formData: { accesorios: 'Cargador' },
    createdBy: { id: 'user-recepcion-1', fullName: 'Laura Gómez' },
    assignedTo: null,
    receivedBy: { id: 'user-recepcion-1', fullName: 'Laura Gómez' },
    performedBy: null,
    createdAt: '2026-07-01T09:00:00Z',
    statusHistory: [{ id: 'h1', status: 'RECIBIDO', note: 'Orden creada', changedAt: '2026-07-01T09:00:00Z' }],
    serviceStartDate: null,
    partsUsedFlag: false,
    parts: [],
    followUps: [],
    laborCost: 0,
    partsCost: 0,
    totalCost: 0,
    originAppointmentId: null,
    isPriority: false,
    emailSentAt: '2026-07-01T09:01:00Z',
  },
  {
    id: 'order-2',
    orderNumber: 'OS-2026-0002',
    serviceType: 'MANTENIMIENTO_IMPRESORA',
    serviceMode: 'PRESENCIAL',
    status: 'EN_PROCESO',
    client: mockClients[1],
    equipment: mockEquipment[1],
    formData: { modeloImpresora: 'Epson L3250', sintomas: 'No imprime a color', tieneTinta: 'si' },
    createdBy: { id: 'user-recepcion-1', fullName: 'Laura Gómez' },
    assignedTo: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' },
    receivedBy: { id: 'user-recepcion-1', fullName: 'Laura Gómez' },
    performedBy: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' },
    createdAt: '2026-07-02T11:30:00Z',
    statusHistory: [
      { id: 'h2', status: 'RECIBIDO', note: 'Orden creada', changedAt: '2026-07-02T11:30:00Z' },
      { id: 'h3', status: 'EN_PROCESO', note: 'Asignado a Carlos', changedAt: '2026-07-03T08:00:00Z' },
    ],
    serviceStartDate: '2026-07-03T08:00:00Z',
    partsUsedFlag: true,
    parts: [{ id: 'part-1', codigo: 'CAB-EP-01', referencia: 'Cabezal de impresión Epson L3250', valor: 85000, createdAt: '2026-07-03T09:00:00Z' }],
    followUps: [
      { id: 'fu-1', status: 'EN_PROCESO', activity: 'Limpieza de cabezales', progressNote: 'Mejoró pero sigue fallando el color', createdBy: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' }, createdAt: '2026-07-03T09:30:00Z' },
      { id: 'fu-2', status: 'DIAGNOSTICO', activity: 'Revisión inicial de inyectores', progressNote: 'Se detecta obstrucción en el cabezal', createdBy: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' }, createdAt: '2026-07-02T15:00:00Z' },
    ],
    laborCost: 60000,
    partsCost: 85000,
    totalCost: 145000,
    originAppointmentId: null,
    isPriority: false,
    emailSentAt: null,
  },
  {
    id: 'order-3',
    orderNumber: 'OS-2026-0003',
    serviceType: 'INSTALACION_LICENCIAS',
    serviceMode: 'REMOTO',
    status: 'LISTO',
    client: mockClients[2],
    equipment: mockEquipment[2],
    formData: { producto: 'Windows 11 Pro', tipoLicencia: 'OEM', numeroLicencia: 'XXXXX-XXXXX' },
    createdBy: { id: 'user-admin', fullName: 'Administrador Principal' },
    assignedTo: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' },
    receivedBy: { id: 'user-admin', fullName: 'Administrador Principal' },
    performedBy: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' },
    createdAt: '2026-06-28T15:00:00Z',
    statusHistory: [
      { id: 'h4', status: 'RECIBIDO', note: 'Orden creada', changedAt: '2026-06-28T15:00:00Z' },
      { id: 'h5', status: 'LISTO', note: 'Licencia activada', changedAt: '2026-06-29T10:00:00Z' },
    ],
    serviceStartDate: '2026-06-28T16:00:00Z',
    partsUsedFlag: false,
    parts: [],
    followUps: [],
    laborCost: 120000,
    partsCost: 0,
    totalCost: 120000,
    originAppointmentId: null,
    isPriority: false,
    emailSentAt: '2026-06-28T15:02:00Z',
  },
];

// Fechas relativas al día de hoy, para que las citas de ejemplo siempre
// aparezcan como próximas sin importar cuándo se ejecute la demo.
const enDias = (dias, hora = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
};

// Citas: campos de contacto directo (sin requerir cliente/login previo),
// tipo de computador, dirección/ciudad para servicio a domicilio, y origen
// (PUBLICO = agendada por el cliente desde el portal, INTERNO = por el staff).
export const mockAppointments = [
  {
    id: 'appt-1',
    client: mockClients[0],
    documento: '1020304050',
    contactName: 'María',
    contactLastName: 'González',
    contactPhone: '3001234567',
    contactEmail: 'maria@correo.com',
    serviceTypeName: 'Mantenimiento de PC',
    problemDescription: 'Entrega de laptop reparada',
    address: 'Cra 10 #20-30',
    city: 'Bogotá',
    homeServiceFee: null,
    assignedTo: { id: 'user-tecnico-1', fullName: 'Carlos Ramírez' },
    scheduledAt: enDias(3, 14),
    durationMin: 30,
    status: 'PROGRAMADA',
    notes: '',
    source: 'INTERNO',
    priority: true,
  },
  {
    id: 'appt-2',
    client: null,
    documento: '80111222',
    contactName: 'Pedro',
    contactLastName: 'Sánchez',
    contactPhone: '3007654321',
    contactEmail: '',
    serviceTypeName: 'Diagnóstico',
    problemDescription: 'El computador no enciende, huele a quemado',
    address: 'Calle 45 #12-08',
    city: 'Medellín',
    homeServiceFee: 25000,
    assignedTo: null,
    scheduledAt: enDias(1, 10),
    durationMin: 45,
    status: 'CONFIRMADA',
    notes: '',
    serviceModality: 'Domicilio',
    source: 'PUBLICO',
    priority: true,
  },
  {
    id: 'appt-3',
    client: null,
    documento: '1098765432',
    contactName: 'Jorge',
    contactLastName: 'Medina',
    contactPhone: '3015558899',
    contactEmail: 'jorge@correo.com',
    serviceTypeName: 'Mantenimiento de PC',
    problemDescription: 'Pantalla azul al iniciar Windows',
    address: 'Av 6 #34-21',
    city: 'Cali',
    homeServiceFee: null,
    assignedTo: null,
    scheduledAt: enDias(2, 9),
    durationMin: 60,
    status: 'PROGRAMADA',
    notes: '',
    serviceModality: 'Domicilio',
    source: 'PUBLICO',
    priority: true,
  },
  {
    id: 'appt-4',
    client: null,
    documento: '1076543210',
    contactName: 'Sofía',
    contactLastName: 'Ríos',
    contactPhone: '3204447766',
    contactEmail: '',
    serviceTypeName: 'Mantenimiento de PC',
    problemDescription: 'Teclado no responde en algunas teclas',
    address: '',
    city: 'Bogotá',
    homeServiceFee: null,
    assignedTo: null,
    scheduledAt: enDias(5, 15),
    durationMin: 30,
    status: 'CONFIRMADA',
    notes: '',
    serviceModality: 'Domicilio',
    source: 'PUBLICO',
    priority: true,
  },
];

// Listas de valores (Requerimiento 5: viven en BD, aquí sus equivalentes mock)
export const mockCities = [
  'Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga',
  'Pereira', 'Manizales', 'Ibagué', 'Cúcuta', 'Santa Marta', 'Villavicencio',
].map((name, i) => ({ id: `city-${i}`, name, isActive: true }));

export const mockBrands = [
  'Sin marca', 'Acepc', 'Acer', 'Adata', 'AOC', 'APC', 'Apple', 'Argon', 'Asus', 'ATX',
  'Biotechnologie', 'Canon', 'CDP', 'Clon', 'Compaq', 'Compumax', 'Dahua', 'Dell',
  'Digital Pos', 'Eagle Eyes', 'Eaton', 'ECM', 'Epson', 'Forza', 'Gateway', 'Heritage',
  'Hik Vision', 'Hitachi', 'HP', 'Huawei', 'IBM', 'Intel', 'J&R Technology', 'Janus',
  'Kingstone', 'Kyosera', 'Lenovo', 'Lexmark', 'LG', 'Liebert', 'Logitech',
  'LS Computer Systeme', 'MacBook', 'Magom', 'Micronet', 'MSI', 'Nicomar', 'Packard Bell',
  'PC Smart', 'Power Edge', 'Power Group', 'Power Ware', 'Powercom', 'Powest', 'Qbex',
  'Salida', 'Samsung', 'Sanyo', 'SAT', 'Seagate', 'Siemens', 'Sony', 'Startec', 'Synalogy',
  'Thermaltake', 'Titan', 'Toshiba', 'Tripp Lite', 'Trust', 'Unitec', 'View Sonic', 'Wapa',
  'WD Western Digital', 'Zebra', 'ZTE',
].map((name, i) => ({ id: `brand-${i}`, name, isActive: true }));

// Modelos de equipo asociados a marcas (creables al vuelo desde el formulario)
export const mockModels = [
  { id: 'model-1', name: 'Pavilion 15', brandId: mockBrands.find((b) => b.name === 'HP').id, isActive: true },
  { id: 'model-2', name: 'ProBook 450', brandId: mockBrands.find((b) => b.name === 'HP').id, isActive: true },
  { id: 'model-3', name: 'L3250', brandId: mockBrands.find((b) => b.name === 'Epson').id, isActive: true },
  { id: 'model-4', name: 'OptiPlex 3080', brandId: mockBrands.find((b) => b.name === 'Dell').id, isActive: true },
];

// Tipos de servicio como lista de valores dinámica (antes enum fijo en código)
export const mockServiceTypes = [
  { id: 'st-1', name: 'Mantenimiento de PC', formKey: 'MANTENIMIENTO_PC', allowsRemote: false, isActive: true },
  { id: 'st-2', name: 'Mantenimiento de impresora', formKey: 'MANTENIMIENTO_IMPRESORA', allowsRemote: false, isActive: true },
  { id: 'st-3', name: 'Instalación de programas', formKey: 'INSTALACION_PROGRAMAS', allowsRemote: true, isActive: true },
  { id: 'st-4', name: 'Instalación de licencias', formKey: 'INSTALACION_LICENCIAS', allowsRemote: true, isActive: true },
  { id: 'st-5', name: 'Diagnóstico', formKey: 'DIAGNOSTICO', allowsRemote: true, isActive: true },
  { id: 'st-6', name: 'Otro servicio', formKey: 'OTRO', allowsRemote: true, isActive: true },
];

// Modalidades del servicio: arranca solo con Domicilio, ampliable desde Ajustes
export const mockModalities = [
  { id: 'mod-1', name: 'Domicilio', requiresAddress: true, fee: null, isActive: true },
];

// Umbrales de alerta por estado, en horas
export const mockStatusAlertRules = [
  { id: 'sar-1', status: 'RECIBIDO', hours: 4, isActive: true },
  { id: 'sar-2', status: 'DIAGNOSTICO', hours: 12, isActive: true },
  { id: 'sar-3', status: 'EN_PROCESO', hours: 24, isActive: true },
  { id: 'sar-4', status: 'ESPERANDO_REPUESTO', hours: 72, isActive: true },
  { id: 'sar-5', status: 'LISTO', hours: 48, isActive: true },
];

// Capacidades de memoria SD sugeridas; se pueden crear nuevas al vuelo
export const mockSdCapacities = ['2GB', '4GB', '8GB', '16GB', '32GB', '64GB', '128GB', 'Sin memoria'].map(
  (name, i) => ({ id: `sd-${i}`, name, isActive: true }),
);

// Requerimiento 5: qué campos mostrar según el tipo de equipo, editable
// desde Ajustes (solo ADMIN).
// Grupos de campos: varios tipos de equipo comparten los mismos campos, así
// que se definen una vez aquí. Las fotografías no se listan: salen siempre.
export const mockFieldGroups = [
  {
    id: 'fg-1',
    name: 'Computadores',
    description: 'Equipos de cómputo que requieren clave de acceso',
    visibleFields: ['brand', 'model', 'serie', 'password'],
    showPrinterFields: false,
  },
  {
    id: 'fg-2',
    name: 'Impresoras',
    description: 'Impresoras y multifuncionales, con niveles de tinta',
    visibleFields: ['brand', 'model', 'serie'],
    showPrinterFields: true,
  },
  {
    id: 'fg-3',
    name: 'CCTV y videovigilancia',
    description: 'Cámaras, DVR y equipos de CCTV',
    visibleFields: ['brand', 'model', 'serie', 'tecnologia', 'memoriaSd', 'codigoVerificacion', 'cctvSubtype', 'username', 'password'],
    showPrinterFields: false,
  },
  {
    id: 'fg-4',
    name: 'Periféricos y componentes',
    description: 'Accesorios y partes sin clave ni configuración especial',
    visibleFields: ['brand', 'model', 'serie'],
    showPrinterFields: false,
  },
];

// Tipos de equipo como lista dinámica, cada uno asignado a un grupo
export const mockEquipmentTypes = [
  { id: 'et-1', name: 'Computadora de escritorio', fieldGroupId: 'fg-1', isActive: true },
  { id: 'et-2', name: 'Portátil', fieldGroupId: 'fg-1', isActive: true },
  { id: 'et-3', name: 'Todo en uno', fieldGroupId: 'fg-1', isActive: true },
  { id: 'et-4', name: 'Celular', fieldGroupId: 'fg-1', isActive: true },
  { id: 'et-5', name: 'Impresora', fieldGroupId: 'fg-2', isActive: true },
  { id: 'et-6', name: 'CCTV', fieldGroupId: 'fg-3', isActive: true },
  { id: 'et-7', name: 'Cámara digital', fieldGroupId: 'fg-3', isActive: true },
  { id: 'et-8', name: 'Cámara web', fieldGroupId: 'fg-3', isActive: true },
  { id: 'et-9', name: 'DVR', fieldGroupId: 'fg-3', isActive: true },
  { id: 'et-10', name: 'Monitor', fieldGroupId: 'fg-4', isActive: true },
  { id: 'et-11', name: 'Mouse', fieldGroupId: 'fg-4', isActive: true },
  { id: 'et-12', name: 'Disco duro', fieldGroupId: 'fg-4', isActive: true },
  { id: 'et-13', name: 'Memoria RAM', fieldGroupId: 'fg-4', isActive: true },
  { id: 'et-14', name: 'Otro', fieldGroupId: 'fg-4', isActive: true },
];

// Configuración operativa que administra el ADMIN desde Ajustes
export const mockAppSettings = {
  id: 'singleton',
  workStartHour: 8,
  workEndHour: 17,
  closedWeekdays: [0], // domingo
  closedDates: [],
  maxAppointmentsPerDay: 0, // 0 = sin tope propio
  pendingAlertHours: 24,
};

// Requerimiento 5: metas por tipo de servicio, con seguimiento de cumplimiento
// Metas expresadas en DINERO facturado (no en cantidad de servicios)
export const mockGoals = [
  { id: 'goal-1', serviceType: 'MANTENIMIENTO_PC', userId: null, period: '2026-08', targetAmount: 5000000 },
  { id: 'goal-2', serviceType: 'MANTENIMIENTO_IMPRESORA', userId: null, period: '2026-08', targetAmount: 2000000 },
  // Meta de productividad individual del técnico, visible en su perfil
  { id: 'goal-3', serviceType: null, userId: 'user-tecnico-1', period: '2026-08', targetAmount: 8000000 },
];
