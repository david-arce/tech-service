import { Modal } from '../common/UI.jsx';

// Muestra, en solo lectura, exactamente lo que se capturó al ingresar el
// equipo: datos del cliente, datos del equipo (incluyendo los campos
// específicos de impresora/cámara si aplican) y el tipo de servicio con sus
// campos dinámicos. Es la "ficha de ingreso" completa de la orden.
export default function IntakeDetailModal({ order, open, onClose }) {
  if (!order) return null;
  const { client, equipment } = order;

  return (
    <Modal open={open} onClose={onClose} title={`Detalle de ingreso · ${order.orderNumber}`}>
      <div className="space-y-6 text-sm">
        <Section title="Datos del cliente">
          <Field label="Documento" value={client?.documento} />
          <Field label="Nombre completo" value={client ? `${client.nombre} ${client.apellidos}` : ''} />
          <Field label="Ciudad" value={client?.ciudad} />
          <Field label="Teléfono celular (WhatsApp)" value={client?.telefonoCelular} />
          <Field label="Teléfono fijo" value={client?.telefonoFijo} />
          <Field label="Correo" value={client?.email} />
          <Field label="Dirección" value={client?.address} className="sm:col-span-2" />
        </Section>

        {/* Servicios sin equipo (instalaciones, montajes en sitio): lo que
            importa es la instrucción del trabajo, no un equipo recibido. */}
        {order.workDescription && (
          <Section title="Trabajo a realizar">
            <Field label="Descripción" value={order.workDescription} className="sm:col-span-2" />
            <Field label="Dirección del servicio" value={order.serviceAddress || client?.address} className="sm:col-span-2" />
          </Section>
        )}

        {equipment && (
          <Section title="Datos del equipo">
            <Field label="Tipo de equipo" value={equipment.type === 'Otro' ? equipment.customType : equipment.type} />
            <Field label="Marca" value={equipment.brand} />
            <Field label="Modelo" value={equipment.model} />
            <Field label="Serie" value={equipment.serie} />
            <Field label="Área" value={equipment.area} />
            <Field label="Usuario del equipo" value={equipment.username} />
            <Field label="Contraseña del equipo" value={equipment.password} />
            <Field label="Subtipo CCTV" value={equipment.cctvSubtype} />
            <Field label="Prioridad" value={equipment.priority} />
            <Field label="Tecnología" value={equipment.tecnologia} />
            <Field label="Memoria SD" value={equipment.memoriaSd} />
            <Field label="Código de verificación" value={equipment.codigoVerificacion} />
            <Field label="Concepto inicial" value={equipment.conceptoInicial} className="sm:col-span-2" />
            <Field label="Estado actual" value={equipment.estadoActual} className="sm:col-span-2" />
            <Field label="Características" value={equipment.caracteristicas} className="sm:col-span-2" />
            <Field label="Accesorios entregados" value={equipment.description} className="sm:col-span-2" />

            {equipment.photoUrls?.length > 0 && (
              <div className="sm:col-span-2">
                <span className="text-gray-500">Fotografías</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {equipment.photoUrls.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer">
                      <img src={url} alt="Foto del equipo" className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </Section>
        )}

        {equipment?.printerDetails && (
          <Section title="Detalle de la impresora">
            <div className="sm:col-span-2 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
              <MiniStat label="Negro" value={equipment.printerDetails.tintaNegro} />
              <MiniStat label="Cyan" value={equipment.printerDetails.tintaCyan} />
              <MiniStat label="Magenta" value={equipment.printerDetails.tintaMagenta} />
              <MiniStat label="Amarillo" value={equipment.printerDetails.tintaAmarillo} />
            </div>
            <div className="sm:col-span-2 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
              {[
                ['mantenimientoFisico', 'Mantenimiento físico'],
                ['limpiezaCabezales', 'Limpieza de cabezales'],
                ['correccionAtascos', 'Corrección de atascos'],
                ['cambioAlmohadillas', 'Cambio de almohadillas'],
                ['resetContadores', 'Reset de contadores'],
              ].map(([key, label]) => (
                <span key={key} className={equipment.printerDetails[key] ? 'text-emerald-700' : 'text-gray-400 line-through'}>
                  {label}
                </span>
              ))}
            </div>
          </Section>
        )}

        <Section title="Tipo de servicio solicitado">
          <Field label="Servicio" value={order.serviceType?.replaceAll('_', ' ')} className="sm:col-span-2" />
          {order.formData &&
            Object.entries(order.formData).map(([key, value]) => (
              <Field key={key} label={key} value={Array.isArray(value) ? value.join(', ') : String(value)} />
            ))}
        </Section>

        <p className="border-t border-gray-100 pt-3 text-xs text-gray-400">
          Ingresado el {new Date(order.createdAt).toLocaleString('es-CO')} por {order.receivedBy?.fullName || order.createdBy?.fullName || '—'}
        </p>
      </div>
    </Modal>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">{title}</h3>
      <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function Field({ label, value, className = '' }) {
  if (!value) return null;
  return (
    <div className={className}>
      <span className="text-gray-500">{label}: </span>
      <span className="text-gray-800">{value}</span>
    </div>
  );
}

function MiniStat({ label, value }) {
  if (value === null || value === undefined) return null;
  return (
    <div>
      <span className="text-gray-500">{label}: </span>
      <span className="text-gray-800">{value}%</span>
    </div>
  );
}
