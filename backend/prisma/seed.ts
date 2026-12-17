// Crea los roles base, un usuario administrador inicial, y las listas de
// valores (ciudades, marcas) y configuración por defecto que el sistema
// necesita para funcionar desde el primer arranque.
// Ejecutar con: npm run prisma:seed

import { PrismaClient, RoleName, OrderStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const CITIES = [
  'Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga',
  'Pereira', 'Manizales', 'Ibagué', 'Cúcuta', 'Santa Marta', 'Villavicencio',
];

const BRANDS = [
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
];

// Tipos de servicio como lista de valores dinámica (antes eran un enum fijo).
// formKey enlaza con el formulario dinámico correspondiente del frontend.
// allowsRemote marca los servicios que se pueden prestar SIN que el equipo
// entre al taller (asistencia remota). Solo estos aparecen cuando la orden
// se registra en modalidad REMOTO.
const SERVICE_TYPES = [
  { name: 'Mantenimiento de PC', formKey: 'MANTENIMIENTO_PC', allowsRemote: false },
  { name: 'Mantenimiento de impresora', formKey: 'MANTENIMIENTO_IMPRESORA', allowsRemote: false },
  { name: 'Instalación de programas', formKey: 'INSTALACION_PROGRAMAS', allowsRemote: true },
  { name: 'Instalación de licencias', formKey: 'INSTALACION_LICENCIAS', allowsRemote: true },
  { name: 'Instalación de impresoras', formKey: 'INSTALACION_PROGRAMAS', allowsRemote: true },
  { name: 'Diagnóstico', formKey: 'DIAGNOSTICO', allowsRemote: true },
  { name: 'Otro servicio', formKey: 'OTRO', allowsRemote: true },
];

// Modalidades del servicio para el agendamiento público. Se arranca solo con
// "Domicilio"; el ADMIN puede agregar "Presencial" u otras desde Ajustes.
const SERVICE_MODALITIES = [
  { name: 'Domicilio', requiresAddress: true },
];

// Grupos de campos: muchos tipos de equipo comparten exactamente los mismos
// campos, así que se definen una vez aquí y los tipos se asignan al grupo.
// Nota: las fotografías se pueden adjuntar SIEMPRE, por eso no se listan.
const FIELD_GROUPS = [
  {
    name: 'Computadores',
    description: 'Equipos de cómputo que requieren clave de acceso',
    visibleFields: ['brand', 'model', 'serie', 'password'],
    showPrinterFields: false,
  },
  {
    name: 'Impresoras',
    description: 'Impresoras y multifuncionales, con niveles de tinta y mantenimiento',
    visibleFields: ['brand', 'model', 'serie'],
    showPrinterFields: true,
  },
  {
    name: 'Cámaras y videovigilancia',
    description: 'Cámaras, DVR y equipos de CCTV',
    visibleFields: ['brand', 'model', 'serie', 'tecnologia', 'memoriaSd', 'codigoVerificacion'],
    showPrinterFields: false,
  },
  {
    name: 'Periféricos y componentes',
    description: 'Accesorios y partes sin clave ni configuración especial',
    visibleFields: ['brand', 'model', 'serie'],
    showPrinterFields: false,
  },
];

// Tipos de equipo con el grupo al que pertenecen
const EQUIPMENT_TYPES: Array<{ name: string; group: string }> = [
  { name: 'Computadora de escritorio', group: 'Computadores' },
  { name: 'Portátil', group: 'Computadores' },
  { name: 'Todo en uno', group: 'Computadores' },
  { name: 'Celular', group: 'Computadores' },
  { name: 'NAS', group: 'Computadores' },
  { name: 'Impresora', group: 'Impresoras' },
  { name: 'CCTV', group: 'CCTV y videovigilancia' },
  { name: 'Cámara digital', group: 'CCTV y videovigilancia' },
  { name: 'Cámara web', group: 'CCTV y videovigilancia' },
  { name: 'Adaptador de portátil', group: 'Periféricos y componentes' },
  { name: 'Audífono', group: 'Periféricos y componentes' },
  { name: 'Base refrigerante', group: 'Periféricos y componentes' },
  { name: 'Board', group: 'Periféricos y componentes' },
  { name: 'Boofer', group: 'Periféricos y componentes' },
  { name: 'Diadema', group: 'Periféricos y componentes' },
  { name: 'Disco duro', group: 'Periféricos y componentes' },
  { name: 'Disco duro externo', group: 'Periféricos y componentes' },
  { name: 'Fuente de poder', group: 'Periféricos y componentes' },
  { name: 'Memoria RAM', group: 'Periféricos y componentes' },
  { name: 'Memoria USB', group: 'Periféricos y componentes' },
  { name: 'Monitor', group: 'Periféricos y componentes' },
  { name: 'Mouse', group: 'Periféricos y componentes' },
  { name: 'Otro', group: 'Periféricos y componentes' },
];

// Capacidades de memoria SD sugeridas. Se pueden agregar más desde Ajustes
// o al vuelo desde el propio formulario de ingreso.
const SD_CAPACITIES = ['2GB', '4GB', '8GB', '16GB', '32GB', '64GB', '128GB', 'Sin memoria'];

async function main() {
  // 1. Roles base
  const roles = [
    { name: RoleName.ADMIN, description: 'Acceso total: usuarios, roles, órdenes, reportes' },
    { name: RoleName.TECNICO, description: 'Toma y gestiona órdenes de servicio' },
    { name: RoleName.RECEPCION, description: 'Ingresa equipos, agenda citas, atiende clientes' },
  ];
  for (const role of roles) {
    await prisma.role.upsert({ where: { name: role.name }, update: {}, create: role });
  }
  console.log('✔ Roles creados');

  // 2. Usuario administrador inicial
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleName.ADMIN } });
  const passwordHash = await bcrypt.hash('Admin123!', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@tuempresa.com' },
    update: {},
    create: { fullName: 'Administrador Principal', email: 'admin@tuempresa.com', passwordHash, roleId: adminRole.id },
  });
  console.log('✔ Usuario admin creado:', admin.email, '(contraseña temporal: Admin123!)');

  // 3. Ciudades (Requerimiento 2 y 5: lista de valores en BD)
  for (const name of CITIES) {
    await prisma.city.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`✔ ${CITIES.length} ciudades cargadas`);

  // 4. Marcas (Requerimiento 5: lista de valores en BD)
  for (const name of BRANDS) {
    await prisma.brand.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`✔ ${BRANDS.length} marcas cargadas`);

  // 5. Tipos de servicio (lista de valores dinámica)
  for (const st of SERVICE_TYPES) {
    await prisma.serviceTypeValue.upsert({ where: { name: st.name }, update: {}, create: st });
  }
  console.log(`✔ ${SERVICE_TYPES.length} tipos de servicio cargados`);

  // 6. Modalidades de servicio (Domicilio; se puede agregar Presencial luego)
  for (const m of SERVICE_MODALITIES) {
    await prisma.serviceModality.upsert({ where: { name: m.name }, update: {}, create: m });
  }
  console.log(`✔ ${SERVICE_MODALITIES.length} modalidad(es) de servicio cargadas`);

  // 7. Grupos de campos y tipos de equipo
  const groupsByName: Record<string, string> = {};
  for (const g of FIELD_GROUPS) {
    const group = await prisma.fieldGroup.upsert({
      where: { name: g.name },
      update: {},
      create: g,
    });
    groupsByName[g.name] = group.id;
  }
  console.log(`✔ ${FIELD_GROUPS.length} grupos de campos creados`);

  for (const t of EQUIPMENT_TYPES) {
    await prisma.equipmentTypeValue.upsert({
      where: { name: t.name },
      update: {},
      create: { name: t.name, fieldGroupId: groupsByName[t.group] },
    });
  }
  console.log(`✔ ${EQUIPMENT_TYPES.length} tipos de equipo cargados y asignados a su grupo`);

  // 8. Capacidades de memoria SD
  for (const name of SD_CAPACITIES) {
    await prisma.sdCapacity.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`✔ ${SD_CAPACITIES.length} capacidades de memoria SD cargadas`);

  // 9. Umbrales de alerta por estado (en horas). Se pensaron así:
  //    - RECIBIDO: debe pasar rápido a diagnóstico
  //    - DIAGNOSTICO / EN_PROCESO: jornada laboral razonable
  //    - ESPERANDO_REPUESTO: holgado, depende del proveedor
  //    - LISTO: recordar avisar al cliente que venga a recoger
  const STATUS_ALERTS: Array<{ status: OrderStatus; hours: number }> = [
    { status: 'RECIBIDO', hours: 4 },
    { status: 'DIAGNOSTICO', hours: 12 },
    { status: 'EN_PROCESO', hours: 24 },
    { status: 'ESPERANDO_REPUESTO', hours: 72 },
    { status: 'LISTO', hours: 48 },
  ];
  for (const rule of STATUS_ALERTS) {
    await prisma.statusAlertRule.upsert({
      where: { status: rule.status },
      update: {},
      create: rule,
    });
  }
  console.log(`✔ ${STATUS_ALERTS.length} umbrales de alerta por estado cargados`);

  // 10. Configuración operativa por defecto (horario, cierres, alertas)
  await prisma.appSettings.upsert({
    where: { id: 'singleton' },
    update: {},
    create: { id: 'singleton' },
  });
  console.log('✔ Configuración operativa inicializada (horario 8-17, domingos cerrado, alerta a 48h)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
