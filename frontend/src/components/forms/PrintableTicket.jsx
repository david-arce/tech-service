import { QRCodeSVG } from 'qrcode.react';

// Logo del ticket. Se usa el mismo del login (suele ser la versión completa
// y horizontal de la marca, más adecuada para un documento impreso que la
// del sidebar, pensada para un espacio reducido). Si no hay uno configurado,
// el ticket sale sin logo, sin dejar un hueco roto.
const LOGO_URL =
  import.meta.env.VITE_LOGO_LOGIN_URL || import.meta.env.VITE_COMPANY_LOGO_URL || '';
const COMPANY_NAME = import.meta.env.VITE_COMPANY_NAME || 'TechService';

// Mismo dominio del portal que usa la app para la separación por
// subdominios (ver App.jsx, misma variable y mismo respaldo). Aquí solo se
// arma la URL completa con https://, ya que este componente no necesita
// comparar hostnames, solo construir el enlace de destino del QR.
const CLIENT_PORTAL_HOST = import.meta.env.VITE_CLIENT_PORTAL_DOMAIN || 'portal.tuempresa.com';

// Ticket dimensionado para impresora térmica de 3 pulgadas (rollo de 80 mm).
// El área imprimible real de esas impresoras es ~72 mm, así que el contenido
// se limita a ese ancho; el resto del margen lo consume el propio rollo.
//
// Se envuelve en "printable-area": ver src/index.css, que oculta todo lo
// demás de la interfaz al usar window.print().
export default function PrintableTicket({ order }) {
  if (!order) return null;

  const money = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;
  const linea = <div className="my-1.5 border-t border-dashed border-gray-400" />;

  return (
    <div className="printable-area ticket-80mm mx-auto bg-white text-black">
      {/* Encabezado */}
      <div className="text-center">
        {/* Mismo logo que usan los correos y el PDF, para que la marca sea
            consistente en todo lo que recibe el cliente. Se deja A COLOR:
            en una impresora térmica saldrá en monocromo de todos modos (es
            una limitación física del papel), pero así se ve correctamente
            en pantalla y al imprimir desde una láser o de inyección. */}
        {LOGO_URL && (
          <img
            src={LOGO_URL}
            alt={COMPANY_NAME}
            className="mx-auto mb-1.5 max-h-12 object-contain"
          />
        )}
        <h2 className="text-[13px] font-bold uppercase leading-tight">Orden de Servicio</h2>
        <p className="text-[15px] font-bold">{order.orderNumber}</p>
        <p className="text-[9px]">{new Date(order.createdAt).toLocaleString('es-CO')}</p>
      </div>

      {linea}

      {/* Cliente */}
      <Row label="Cliente" value={`${order.client?.nombre || ''} ${order.client?.apellidos || ''}`} />
      <Row label="Documento" value={order.client?.documento} />
      <Row label="Teléfono" value={order.client?.telefonoCelular} />

      {linea}

      {/* Trabajo a realizar: servicios sin equipo (instalaciones, montajes) */}
      {order.workDescription && (
        <>
          {linea}
          <p className="text-[9px] font-bold uppercase">Trabajo a realizar</p>
          <p className="text-[9px] leading-snug">{order.workDescription}</p>
          {(order.serviceAddress || order.client?.address) && (
            <Row label="Dirección" value={order.serviceAddress || order.client?.address} />
          )}
        </>
      )}

      {/* Servicio y equipo */}
      <Row label="Servicio" value={order.serviceType?.replaceAll('_', ' ')} />
      <Row label="Estado" value={order.status?.replaceAll('_', ' ')} />
      {order.equipment && (
        <>
          <Row label="Equipo" value={`${order.equipment.brand} ${order.equipment.model}`} />
          {order.equipment.serie && <Row label="Serie" value={order.equipment.serie} />}
          {order.equipment.area && <Row label="Área" value={order.equipment.area} />}
          {order.equipment.description && <Row label="Accesorios" value={order.equipment.description} />}
        </>
      )}
      {order.equipment?.conceptoInicial && (
        <div className="mt-1 text-[9px] leading-snug">
          <span className="font-semibold">Concepto: </span>
          {order.equipment.conceptoInicial}
        </div>
      )}

      {/* Campos propios del tipo de servicio */}
      {order.formData && Object.keys(order.formData).length > 0 && (
        <>
          {linea}
          {Object.entries(order.formData).map(([key, value]) => (
            <Row key={key} label={key} value={Array.isArray(value) ? value.join(', ') : String(value)} />
          ))}
        </>
      )}

      {/* Requerimiento: historial de estados junto con las actividades
          realizadas en cada uno. Se muestra siempre (incluido ENTREGADO),
          para que el cliente vea el trabajo hecho en su equipo. */}
      {order.statusHistory?.length > 0 && (
        <>
          {linea}
          <p className="text-[9px] font-bold uppercase">Seguimiento del servicio</p>
          {(() => {
            // Se calcula una sola vez a qué tramo pertenece cada actividad,
            // para poder detectar al final las que no encajaron en ninguno.
            const asignadas = new Set();

            const tramos = order.statusHistory.map((h, i) => {
              // Una orden puede pasar VARIAS VECES por el mismo estado (ej.
              // EN PROCESO → LISTO → EN PROCESO). Por eso cada actividad se
              // asigna al TRAMO en que realmente ocurrió — comparando su
              // fecha contra la ventana de ese tramo — y no a todas las
              // apariciones de ese estado, que la duplicaría.
              const desde = new Date(h.changedAt).getTime();
              const siguiente = order.statusHistory[i + 1];
              const hasta = siguiente ? new Date(siguiente.changedAt).getTime() : Infinity;

              const actividades = (order.followUps || []).filter((f) => {
                if (f.status !== h.status) return false;
                const cuando = new Date(f.createdAt).getTime();
                const encaja = cuando >= desde && cuando < hasta;
                if (encaja) asignadas.add(f.id);
                return encaja;
              });

              return { h, actividades };
            });

            // Red de seguridad: actividades que no encajaron en ningún tramo
            // (ej. órdenes antiguas cuyo estado ya no figura en el historial,
            // o registradas segundos antes del cambio de estado). Sin esto
            // desaparecerían del ticket sin dejar rastro.
            const sinTramo = (order.followUps || []).filter((f) => !asignadas.has(f.id));

            return (
              <>
                {tramos
                  // Requerimiento: si el mismo estado se repite (ej. la orden
                  // volvió de LISTO a EN_PROCESO y luego a LISTO otra vez),
                  // solo tiene sentido mostrar la aparición que SÍ tiene
                  // descripción — mostrar una fila vacía repetida no aporta
                  // nada y confunde al cliente. RECIBIDO y ENTREGADO son la
                  // excepción: siempre se muestran, aunque no tengan
                  // actividad asociada (son el inicio y el cierre del
                  // servicio, información relevante por sí sola).
                  .filter(
                    ({ h, actividades }) =>
                      actividades.length > 0 || h.status === 'RECIBIDO' || h.status === 'ENTREGADO',
                  )
                  .map(({ h, actividades }) => (
                    <div key={h.id} className="mt-1 leading-snug">
                      <div className="flex justify-between gap-2 text-[9px] font-semibold">
                        <span>{String(h.status).replaceAll('_', ' ')}</span>
                        {/* Requerimiento: sin fecha en RECIBIDO — el ticket ya
                            lleva la fecha de creación en el encabezado, así
                            que repetirla aquí es redundante. */}
                        {h.status !== 'RECIBIDO' && (
                          <span className="shrink-0 font-normal">
                            {new Date(h.changedAt).toLocaleDateString('es-CO')}
                          </span>
                        )}
                      </div>
                      {actividades.map((f) => (
                        <div key={f.id} className="pl-1.5 text-[8.5px]">
                          <p className="whitespace-pre-wrap break-words">· {f.activity?.trim()}</p>
                          {/* Órdenes antiguas pueden tener una nota adicional
                              del campo "seguimiento de la reparación", que ya
                              no se captura pero sí debe seguir apareciendo. */}
                          {f.progressNote && <p className="whitespace-pre-wrap break-words pl-1.5">{f.progressNote}</p>}
                        </div>
                      ))}
                    </div>
                  ))}

                {sinTramo.length > 0 && (
                  <div className="mt-1 leading-snug">
                    <p className="text-[9px] font-semibold">OTRAS ACTIVIDADES</p>
                    {sinTramo.map((f) => (
                      <div key={f.id} className="pl-1.5 text-[8.5px]">
                        <p className="whitespace-pre-wrap break-words">· {f.activity?.trim()}</p>
                        {f.progressNote && <p className="whitespace-pre-wrap break-words pl-1.5">{f.progressNote}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </>
      )}

      {/* Requerimiento: el desglose de partes muestra cada referencia con su
          precio, no solo el total. */}
      {order.parts?.length > 0 && (
        <>
          {linea}
          <p className="text-[9px] font-bold uppercase">Partes utilizadas</p>
          {order.parts.map((p) => (
            <div key={p.id} className="flex justify-between gap-2 text-[9px] leading-snug">
              <span className="min-w-0 flex-1 break-words">
                {(p.cantidad ?? 1) > 1 && `${p.cantidad} × `}{p.referencia}
              </span>
              <span className="data-value shrink-0">{money(Number(p.valor) * (p.cantidad ?? 1))}</span>
            </div>
          ))}
        </>
      )}

      {/* Costos */}
      {(order.totalCost > 0 || order.laborCost > 0) && (
        <>
          {linea}
          <Row label="Mano de obra" value={money(order.laborCost)} />
          {order.partsCost > 0 && <Row label="Total partes" value={money(order.partsCost)} />}
          <div className="mt-1 flex justify-between border-t border-black pt-1 text-[12px] font-bold">
            <span>TOTAL</span>
            <span className="data-value">{money(order.totalCost)}</span>
          </div>
        </>
      )}

      {linea}

      {/* QR de seguimiento */}
      <div className="flex flex-col items-center gap-1 py-1">
        {/* El QR lleva directo al seguimiento del portal, con la orden y el
            teléfono precargados: al escanearlo, el cliente ve el estado de
            una vez, sin tener que escribir nada. */}
        <QRCodeSVG
          value={`https://${CLIENT_PORTAL_HOST}/seguimiento?${new URLSearchParams({
            orderNumber: order.orderNumber,
            phone: order.client?.telefonoCelular || '',
          }).toString()}`}
          size={92}
        />
        <p className="text-center text-[8px] leading-tight">
          Consulta el estado de tu equipo escaneando este código
        </p>
      </div>

      {/* Firma */}
      <div className="mt-4 text-center text-[8px]">
        <div className="mx-auto mb-1 w-[85%] border-t border-black" />
        Firma de conformidad del cliente
      </div>

      {/* Espacio final para el corte del rollo */}
      <div className="h-6" />
    </div>
  );
}

// Fila etiqueta/valor optimizada para 72 mm: la etiqueta no se parte y el
// valor se ajusta al espacio restante.
function Row({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex gap-2 text-[9px] leading-snug">
      <span className="shrink-0 font-semibold">{label}:</span>
      <span className="min-w-0 flex-1 break-words text-right">{value}</span>
    </div>
  );
}
