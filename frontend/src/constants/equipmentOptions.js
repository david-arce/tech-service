// Campos del formulario de ingreso cuya visibilidad se configura por tipo de
// equipo desde Ajustes. Las FOTOGRAFÍAS no están aquí: se pueden adjuntar
// siempre, sin importar el tipo de equipo.
export const CONFIGURABLE_EQUIPMENT_FIELDS = [
  { key: 'brand', label: 'Marca' },
  { key: 'model', label: 'Modelo' },
  { key: 'serie', label: 'Serie' },
  { key: 'username', label: 'Usuario del equipo' },
  { key: 'password', label: 'Contraseña del equipo' },
  { key: 'tecnologia', label: 'Tecnología' },
  { key: 'memoriaSd', label: 'Memoria SD' },
  { key: 'codigoVerificacion', label: 'Código de verificación' },
  { key: 'cctvSubtype', label: 'Subtipo CCTV' },
];

// Modalidad en que se presta el servicio. En REMOTO el equipo no entra al
// taller, por eso no se piden datos del equipo.
export const SERVICE_MODE_OPTIONS = [
  { value: 'PRESENCIAL', label: 'Presencial (en el laboratorio)', requiresEquipment: true },
  { value: 'DOMICILIO', label: 'A domicilio', requiresEquipment: true },
  { value: 'REMOTO', label: 'Remoto (asistencia en línea)', requiresEquipment: false },
];

// Requerimiento 10: al elegir CCTV se despliega esta segunda lista
export const CCTV_SUBTYPE_OPTIONS = [
  { value: 'Cámara wifi', label: 'Cámara wifi' },
  { value: 'Cámara análoga', label: 'Cámara análoga' },
  { value: 'DVR o NVR', label: 'DVR o NVR' },
  { value: 'Cámara IP', label: 'Cámara IP' },
];

// Estados de una orden, con etiqueta legible. Se usa para el seguimiento
// técnico separado por estado (Requerimiento 6).
export const ORDER_STATUSES = [
  { value: 'RECIBIDO', label: 'Recibido', optional: false },
  { value: 'DIAGNOSTICO', label: 'Diagnóstico', optional: false },
  { value: 'EN_PROCESO', label: 'En proceso', optional: false },
  // Requerimiento 7: este estado es OPCIONAL, puede no requerirse repuesto
  { value: 'ESPERANDO_REPUESTO', label: 'Esperando repuesto', optional: true },
  { value: 'LISTO', label: 'Listo', optional: false },
  { value: 'ENTREGADO', label: 'Entregado', optional: false },
  { value: 'CANCELADO', label: 'Cancelado', optional: true },
];

// Respaldo cuando un tipo de equipo aún no tiene grupo de campos asignado
export const DEFAULT_VISIBLE_FIELDS = ['brand', 'model', 'serie', 'password'];

// Colores de tinta que se muestran en el mini-gráfico de niveles de la
// impresora. `key` coincide con los campos de PrinterDetails en el backend.
export const INK_COLORS = [
  { key: 'tintaNegro', label: 'Negro', color: '#1f2937' },
  { key: 'tintaCyan', label: 'Cyan', color: '#06b6d4' },
  { key: 'tintaMagenta', label: 'Magenta', color: '#db2777' },
  { key: 'tintaAmarillo', label: 'Amarillo', color: '#eab308' },
];

// Nota: la lista de TIPOS DE EQUIPO ya no vive aquí. Ahora se guarda en la
// base de datos (modelo EquipmentTypeValue) y se consulta con
// equipmentTypesApi, para que el ADMIN pueda crear tipos nuevos sin tocar código.

export const PRIORITY_OPTIONS = [
  { value: 'BAJA', label: 'Baja' },
  { value: 'MEDIA', label: 'Media' },
  { value: 'ALTA', label: 'Alta' },
];

export const CAMERA_TECHNOLOGY_OPTIONS = [
  { value: 'ANALOGA', label: 'Análoga' },
  { value: 'IP', label: 'IP' },
  { value: 'WIFI', label: 'Wi-Fi' },
];

// Nota: las capacidades de memoria SD ya no viven aquí. Se guardan en la
// base de datos (modelo SdCapacity) y se consultan con sdCapacitiesApi, para
// poder agregar capacidades nuevas sin tocar código.

// Nota: la lista de MARCAS y CIUDADES ya NO vive aquí como arreglo fijo.
// Ahora se guardan en la base de datos (modelos Brand y City) y se
// consultan vía src/api/settings.js, para que el admin pueda gestionarlas
// desde el panel de Ajustes sin tocar código (Requerimiento 5).
