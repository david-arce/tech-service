import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { assignableUsers } from '../utils/users.js';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Trash2, PlusCircle, Camera, X, Mail, Pencil } from 'lucide-react';
import { ordersApi } from '../api/orders.js';
import { usersApi } from '../api/users.js';
import { uploadsApi } from '../api/uploads.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Card, Button, StatusBadge, Input, TextArea, SearchableSelect } from '../components/common/UI.jsx';
import OrderStatusBar from '../components/common/OrderStatusBar.jsx';
import PrintableTicket from '../components/forms/PrintableTicket.jsx';
import IntakeDetailModal from '../components/forms/IntakeDetailModal.jsx';
import { useFormDraft } from '../hooks/useFormDraft.js';

import { ORDER_STATUSES, SERVICE_MODE_OPTIONS } from '../constants/equipmentOptions.js';

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [intakeModalOpen, setIntakeModalOpen] = useState(false);

  const loadOrder = () => ordersApi.get(id).then(setOrder);

  useEffect(() => {
    loadOrder().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const isTechnician = user?.role === 'TECNICO';

  // Requerimiento: al entrar a una orden recién recibida, pasa sola a
  // Diagnóstico — evita el paso manual de "marcar que ya empecé a
  // revisarla".
  //
  // Aplica al ADMIN (en cualquier orden) y al TÉCNICO solo en las suyas:
  // los técnicos ven todas las órdenes pero solo editan las asignadas a
  // ellos, así que sin esa distinción, con solo abrir la orden de OTRO
  // técnico se dispararía un cambio de estado que el backend rechaza (403),
  // justo por mirarla.
  //
  // La misma condición decide quién puede cambiar la fecha de la orden (ver
  // OrderDateField): el admin en cualquiera, el técnico solo en las suyas.
  const puedeTrabajarOrden = isAdmin || (isTechnician && order?.assignedTo?.id === user?.id);

  useEffect(() => {
    if (order?.status === 'RECIBIDO' && puedeTrabajarOrden) {
      handleStatusChange('DIAGNOSTICO');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.status, puedeTrabajarOrden]);

  const handleStatusChange = async (newStatus) => {
    setUpdating(true);
    try {
      await ordersApi.updateStatus(id, newStatus);
      await loadOrder();
      toast.success(
        newStatus === 'LISTO'
          ? 'Estado actualizado. Se notificó al cliente por WhatsApp.'
          : 'Estado actualizado correctamente',
      );
    } catch (err) {
      // El backend rechaza saltarse etapas obligatorias del flujo
      toast.error(err.response?.data?.message || 'No se pudo actualizar el estado');
    } finally {
      setUpdating(false);
    }
  };

  // Requerimiento: cancelar una orden, con confirmación explícita para no
  // perderla por un clic accidental — a diferencia de eliminar (que borra el
  // registro por completo), cancelar conserva el historial completo, solo
  // marca que el servicio no se completó.
  const handleCancelOrder = async () => {
    const confirmado = window.confirm(
      `¿Cancelar la orden ${order.orderNumber}?\n\n` +
        'La orden quedará marcada como Cancelada, pero conserva todo su historial ' +
        '(a diferencia de eliminarla). Esta acción no se puede deshacer desde aquí.',
    );
    if (!confirmado) return;
    await handleStatusChange('CANCELADO');
  };

  const handlePrint = () => window.print();

  // Los PDF se piden con axios (no window.open) para que viajen con el token
  // JWT; una pestaña nueva no envía el header Authorization y el backend
  // respondería 401, expulsando al usuario al login.
  const [pdfLoading, setPdfLoading] = useState(null);
  const [sendingReceipt, setSendingReceipt] = useState(false);
  // Requerimiento: las fotos tomadas al crear la orden pueden ir en la hoja
  // A4, pero es opcional porque no siempre se necesitan. Desmarcado por defecto.
  const [incluirFotosIngreso, setIncluirFotosIngreso] = useState(false);
  // Borrado definitivo de la orden. Solo ADMIN (el backend también lo
  // valida). Se pide confirmación explícita por ser irreversible.
  const [deleting, setDeleting] = useState(false);
  const handleDelete = async () => {
    const confirmado = window.confirm(
      `¿Eliminar la orden ${order.orderNumber}?\n\n` +
        'Se borrarán también su historial de estados, partes y seguimientos. ' +
        'Esta acción NO se puede deshacer.\n\n' +
        'Si el servicio sí ocurrió pero no se completó, considera cambiar su ' +
        'estado a CANCELADO en vez de eliminarla, para conservar el historial.',
    );
    if (!confirmado) return;

    setDeleting(true);
    try {
      await ordersApi.remove(order.id);
      toast.success(`Orden ${order.orderNumber} eliminada`);
      navigate('/ordenes');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo eliminar la orden');
      setDeleting(false);
    }
  };

  // Requerimiento: enviar el comprobante (orden en A4) al cliente por
  // correo y por WhatsApp
  const handleSendReceipt = async () => {
    if (!order.client?.email && !order.client?.telefonoCelular) {
      toast.error('El cliente no tiene correo ni celular registrado');
      return;
    }
    setSendingReceipt(true);
    try {
      const res = await ordersApi.sendReceipt(order.id);
      toast.success(res?.message || 'Comprobante enviado', { duration: 6000 });
      loadOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo enviar el comprobante');
    } finally {
      setSendingReceipt(false);
    }
  };

  const handleOpenPdf = async (tipo) => {
    setPdfLoading(tipo);
    try {
      await ordersApi.openPdf(order.id, tipo, { fotosIngreso: incluirFotosIngreso });
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo generar el PDF');
    } finally {
      setPdfLoading(null);
    }
  };

  if (loading) return <p className="text-sm text-gray-500">Cargando orden...</p>;
  if (!order) return <p className="text-sm text-gray-500">Orden no encontrada.</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr,320px]">
      <div className="no-print space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
              {order.orderNumber}
              {order.isPriority && !order.assignedTo && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">Prioritaria</span>
              )}
            </h1>
            <p className="text-sm text-gray-500">
              {order.client?.nombre} {order.client?.apellidos} · {order.client?.telefonoCelular}
              {order.serviceMode && (
                <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                  {SERVICE_MODE_OPTIONS.find((m) => m.value === order.serviceMode)?.label || order.serviceMode}
                </span>
              )}
            </p>
            <OrderDateField order={order} canEdit={puedeTrabajarOrden} onChange={loadOrder} />
          </div>
          <div className="flex items-center gap-3">
            {/* Requerimiento: ver el detalle completo tal como se registró
                al momento del ingreso del equipo (cliente, equipo y servicio) */}
            <button
              type="button"
              onClick={() => setIntakeModalOpen(true)}
              className="text-sm font-medium text-brand-700 hover:underline"
            >
              Ver detalle del ingreso
            </button>
            <StatusBadge status={order.status} />
          </div>
        </div>

        <IntakeDetailModal order={order} open={intakeModalOpen} onClose={() => setIntakeModalOpen(false)} />

        {/* Requerimiento 1: barra de estado también en el formulario de modificación de la orden */}
        <Card>
          <h2 className="mb-4 font-semibold text-gray-900">Estado del servicio</h2>
          <OrderStatusBar status={order.status} />
        </Card>

        <AssignmentSection order={order} onChange={loadOrder} />

        <Card>
          <h2 className="mb-3 font-semibold text-gray-900">Estado del servicio</h2>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={order.status} />
            {/* Requerimiento: sin selector manual de estado — el flujo avanza
                solo (al entrar un técnico, y al registrar cada actividad de
                seguimiento). Los únicos controles manuales que quedan son
                marcar la entrega (solo con LISTO) y cancelar la orden.
                Un técnico que solo está VIENDO una orden ajena (los técnicos
                ahora ven todas) no puede usarlos: el backend lo rechazaría
                igual, así que se deshabilitan antes de que lo intente. */}
            {(() => {
              const esOrdenAjena = isTechnician && order.assignedTo?.id !== user?.id;
              const yaCerrada = ['ENTREGADO', 'CANCELADO'].includes(order.status);
              return (
                <>
                  <Button
                    onClick={() => handleStatusChange('ENTREGADO')}
                    disabled={order.status !== 'LISTO' || updating || esOrdenAjena}
                  >
                    {updating ? 'Actualizando...' : 'Marcar como entregado'}
                  </Button>

                  {/* Acción destructiva desde el punto de vista del flujo
                      normal (saca la orden del proceso): separada a la
                      derecha y en rojo, con confirmación explícita para
                      evitar un clic accidental. */}
                  {!yaCerrada && (
                    <button
                      type="button"
                      onClick={handleCancelOrder}
                      disabled={updating || esOrdenAjena}
                      className="ml-auto text-sm text-red-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:no-underline"
                    >
                      Cancelar orden
                    </button>
                  )}
                </>
              );
            })()}
            {order.status !== 'LISTO' && order.status !== 'ENTREGADO' && (
              <span className="text-xs text-gray-400">
                Se habilita cuando el servicio esté en estado Listo
              </span>
            )}
          </div>
        </Card>

        <TechnicalFollowUpSection order={order} onChange={loadOrder} />

        <OrderPhotosSection order={order} onChange={loadOrder} />

        <Card>
          <h2 className="mb-3 font-semibold text-gray-900">Historial de estados</h2>
          <ul className="space-y-2 text-sm">
            {order.statusHistory?.map((h) => (
              <li key={h.id} className="flex items-center justify-between border-b pb-2 last:border-0">
                <StatusBadge status={h.status} />
                <span className="text-gray-500">{new Date(h.changedAt).toLocaleString('es-CO')}</span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-wrap items-start gap-3">
          {/* Impresión directa del ticket de 80 mm que se ve al lado */}
          <Button onClick={handlePrint}>Imprimir ticket (80 mm)</Button>
          <div className="flex flex-col gap-1">
            <Button variant="secondary" onClick={() => handleOpenPdf('a4')} disabled={pdfLoading}>
              {pdfLoading === 'a4' ? 'Generando...' : 'Orden en hoja A4'}
            </Button>
            {order.equipment?.photoUrls?.length > 0 && (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-600">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 rounded border-gray-300"
                  checked={incluirFotosIngreso}
                  onChange={(e) => setIncluirFotosIngreso(e.target.checked)}
                />
                Incluir fotos de ingreso ({order.equipment.photoUrls.length})
              </label>
            )}
          </div>
          <Button variant="secondary" onClick={() => handleOpenPdf('qr')} disabled={pdfLoading}>
            {pdfLoading === 'qr' ? 'Generando...' : 'Imprimir etiqueta QR'}
          </Button>
          <div className="flex flex-col gap-1">
            <Button
              variant="secondary"
              onClick={handleSendReceipt}
              disabled={sendingReceipt || (!order.client?.email && !order.client?.telefonoCelular)}
              title="Envía la orden en hoja A4 al correo y al WhatsApp del cliente"
            >
              <span className="flex items-center gap-1.5">
                <Mail size={16} />
                {sendingReceipt ? 'Enviando...' : 'Enviar comprobante'}
              </span>
            </Button>
            <span className="text-xs text-gray-500">
              {order.emailSentAt
                ? `Último envío por correo: ${new Date(order.emailSentAt).toLocaleString('es-CO')}`
                : 'Por correo y WhatsApp'}
            </span>
          </div>

          {/* Acción destructiva: separada a la derecha y en rojo, para que
              no se confunda con los botones de impresión de al lado. */}
          {isAdmin && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="ml-auto flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 transition-colors hover:border-red-400 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 size={15} />
              {deleting ? 'Eliminando...' : 'Eliminar orden'}
            </button>
          )}
        </div>
      </div>

      <div>
        <PrintableTicket order={order} />
      </div>
    </div>
  );
}

// Requerimiento 4: formulario asociado a la orden para que el técnico
// registre actividades realizadas, seguimiento de la reparación, fecha de
// inicio del servicio y partes utilizadas (código, referencia, valor).
function TechnicalFollowUpSection({ order, onChange }) {
  const { user } = useAuth();

  // El texto en curso se conserva al cambiar de pestaña. La clave incluye el
  // id de la orden para no mezclar el borrador de una orden con el de otra.
  const [activity, setActivity, clearActivityDraft] = useFormDraft(`order:${order.id}:activity`, '');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const [laborCost, setLaborCost] = useState(order.laborCost ?? '');
  const [savingLabor, setSavingLabor] = useState(false);

  // Requerimiento: sin botón "Guardar" — se guarda solo al salir del campo
  // (blur), no en cada tecla (eso saturaría el backend con una petición por
  // carácter). Si el valor no cambió realmente, no hace ninguna petición.
  const handleSaveLabor = async () => {
    const nuevoValor = Number(laborCost) || 0;
    if (nuevoValor === Number(order.laborCost ?? 0)) return;

    setSavingLabor(true);
    try {
      await ordersApi.update(order.id, { laborCost: nuevoValor });
      await onChange();
      toast.success('Costo actualizado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el costo');
      setLaborCost(order.laborCost ?? ''); // revertir si falla
    } finally {
      setSavingLabor(false);
    }
  };

  const [partsUsed, setPartsUsed] = useState(order.partsUsedFlag);

  // Persiste la respuesta Sí/No aunque todavía no se haya cargado ninguna
  // parte, para que el bloque quede habilitado al volver a abrir la orden.
  const handlePartsUsedChange = async (value) => {
    setPartsUsed(value);
    try {
      await ordersApi.setPartsUsed(order.id, value);
      await onChange();
    } catch {
      toast.error('No se pudo guardar la respuesta');
    }
  };
  const [newPart, setNewPart, clearPartDraft] = useFormDraft(`order:${order.id}:part`, { codigo: '', referencia: '', valor: '', cantidad: 1 });
  const [savingPart, setSavingPart] = useState(false);



  // DESMARCADO por defecto: el caso normal es que el trabajo quede LISTO al
  // registrar la actividad. Marcarlo es la excepción, cuando de verdad falta
  // un repuesto — así el técnico decide activamente, en vez de tener que
  // acordarse de desmarcar algo en cada orden. Solo aplica en EN_PROCESO.
  const [needsPart, setNeedsPart] = useState(false);

  // Requerimiento: el botón muestra a qué estado va a pasar la orden al
  // guardar la actividad, para que quede claro sin adivinar. Refleja la
  // misma lógica que OrdersService.siguienteEstadoAutomatico en el backend
  // — si esa lógica cambia allá, hay que actualizarla también aquí.
  const proximoEstado = (() => {
    if (order.status === 'DIAGNOSTICO') return 'EN_PROCESO';
    if (order.status === 'EN_PROCESO') return needsPart ? 'ESPERANDO_REPUESTO' : 'LISTO';
    if (order.status === 'ESPERANDO_REPUESTO') return 'LISTO';
    return null;
  })();
  const proximoEstadoLabel = ORDER_STATUSES.find((s) => s.value === proximoEstado)?.label;

  const handleAddFollowUp = async (e) => {
    e.preventDefault();
    if (!activity.trim()) return;
    setSavingFollowUp(true);
    try {
      await ordersApi.addFollowUp(order.id, {
        activity,
        needsPart: order.status === 'EN_PROCESO' ? needsPart : undefined,
      });
      clearActivityDraft();
      setNeedsPart(false); // vuelve al valor por defecto tras registrar
      await onChange();
      toast.success('Actividad registrada');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const handleAddPart = async (e) => {
    e.preventDefault();
    if (!newPart.codigo || !newPart.referencia || !newPart.valor) return;
    setSavingPart(true);
    try {
      // Cantidad: 1 por defecto (también si quedó vacía o en un borrador antiguo)
      const cantidad = Math.max(1, parseInt(newPart.cantidad, 10) || 1);
      await ordersApi.addPart(order.id, { ...newPart, valor: Number(newPart.valor), cantidad });
      clearPartDraft();
      await onChange();
    } finally {
      setSavingPart(false);
    }
  };

  const handleRemovePart = async (partId) => {
    await ordersApi.removePart(order.id, partId);
    await onChange();
  };

  // No aplica en RECIBIDO (aún no hay nada que reportar, recién entró) ni en
  // ENTREGADO (el servicio ya cerró): agregar actividades ahí no tiene
  // sentido operativo. Solo afecta esta sección — costos y partes siguen
  // editables sin importar el estado.
  // Solo el FORMULARIO de registrar actividad se oculta en RECIBIDO (aún no
  // hay nada que reportar) y ENTREGADO (el servicio ya cerró). El HISTORIAL
  // de actividades ya registradas se muestra SIEMPRE: en ENTREGADO es justo
  // cuando más interesa consultar qué se le hizo al equipo.
  // Solo el FORMULARIO de registrar actividad se oculta en RECIBIDO (aún no
  // hay nada que reportar), LISTO (el trabajo ya terminó, solo falta
  // entregar) y ENTREGADO (el servicio ya cerró). El HISTORIAL de
  // actividades ya registradas se muestra SIEMPRE, en cualquier estado.
  //
  // Además del estado, se verifica el ROL: un ADMIN puede registrar
  // actividades en cualquier orden, pero un técnico solo en las suyas —
  // antes el formulario aparecía igual en órdenes ajenas y el error solo
  // saltaba al intentar guardar.
  const esOrdenAjena = user?.role === 'TECNICO' && order.assignedTo?.id !== user?.id;
  const puedeRegistrarActividad =
    !['RECIBIDO', 'LISTO', 'ENTREGADO'].includes(order.status) && !esOrdenAjena;

  // Requerimiento: "Editar diagnóstico" en EN_PROCESO y "Editar proceso" en
  // LISTO. Corrigen el texto de las actividades de la etapa anterior sin
  // cambiar el estado. Misma regla que OrdersService.ETAPAS_EDITABLES en el
  // backend — si cambia allá, hay que actualizarla aquí también.
  const EDICION_POR_ESTADO = {
    EN_PROCESO: { etapas: ['DIAGNOSTICO'], boton: 'Editar diagnóstico' },
    LISTO: { etapas: ['EN_PROCESO', 'ESPERANDO_REPUESTO'], boton: 'Editar proceso' },
  };
  const edicion = EDICION_POR_ESTADO[order.status];
  const actividadesEditables = edicion
    ? (order.followUps || []).filter((fu) => edicion.etapas.includes(fu.status))
    : [];
  const puedeEditarEtapa = Boolean(edicion) && !esOrdenAjena && actividadesEditables.length > 0;

  const [editando, setEditando] = useState(false);
  const [borradores, setBorradores] = useState({});
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);

  const abrirEdicion = () => {
    setBorradores(Object.fromEntries(actividadesEditables.map((fu) => [fu.id, fu.activity])));
    setEditando(true);
  };

  const handleGuardarEdicion = async () => {
    const cambios = actividadesEditables.filter((fu) => (borradores[fu.id] ?? '').trim() !== fu.activity);
    if (cambios.some((fu) => !(borradores[fu.id] ?? '').trim())) {
      toast.error('La actividad no puede quedar vacía');
      return;
    }
    if (cambios.length === 0) {
      setEditando(false);
      return;
    }
    setGuardandoEdicion(true);
    try {
      for (const fu of cambios) {
        await ordersApi.updateFollowUp(order.id, fu.id, { activity: borradores[fu.id].trim() });
      }
      await onChange();
      setEditando(false);
      toast.success(order.status === 'EN_PROCESO' ? 'Diagnóstico actualizado' : 'Proceso actualizado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron guardar los cambios');
    } finally {
      setGuardandoEdicion(false);
    }
  };

  // Si la orden cambia de estado mientras el editor está abierto, se cierra
  useEffect(() => {
    setEditando(false);
  }, [order.status]);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-gray-900">Seguimiento técnico</h2>
        {puedeEditarEtapa && !editando && (
          <Button type="button" variant="secondary" onClick={abrirEdicion}>
            <Pencil size={15} />
            {edicion.boton}
          </Button>
        )}
      </div>

      {editando && (
        <div className="mb-5 space-y-3 rounded-lg border border-brand-200 bg-brand-50/40 p-4">
          <p className="text-sm font-medium text-gray-700">
            {edicion.boton}{' '}
            <span className="font-normal text-gray-500">— el estado de la orden no cambia.</span>
          </p>
          {actividadesEditables.map((fu) => (
            <div key={fu.id} className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <StatusBadge status={fu.status} />
                <span>
                  {fu.createdBy?.fullName || 'Técnico'} · {new Date(fu.createdAt).toLocaleString('es-CO')}
                </span>
              </div>
              <TextArea
                rows={14}
                className="min-h-[18rem] resize-y text-[15px] leading-relaxed"
                value={borradores[fu.id] ?? ''}
                onChange={(e) => setBorradores({ ...borradores, [fu.id]: e.target.value })}
              />
            </div>
          ))}
          <div className="flex gap-2">
            <Button type="button" onClick={handleGuardarEdicion} disabled={guardandoEdicion}>
              {guardandoEdicion ? 'Guardando...' : 'Guardar cambios'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditando(false)} disabled={guardandoEdicion}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {puedeRegistrarActividad && (
        <>
          <form onKeyDown={preventEnterSubmit} onSubmit={handleAddFollowUp} className="mb-5 space-y-3 border-t border-gray-100 pt-4">
            <p className="text-sm font-medium text-gray-700">
              Registrar actividad en el estado actual: <StatusBadge status={order.status} />
            </p>
            <TextArea
              placeholder="Actividades realizadas (puedes usar Enter para separar en párrafos o puntos)"
              rows={6}
              className="resize-y text-[15px] leading-relaxed"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              required
            />

            {/* Solo tiene sentido en EN_PROCESO: es el único punto donde el
                avance automático se bifurca entre LISTO (caso normal) y
                ESPERANDO_REPUESTO (excepción, marcada a mano). */}
            {order.status === 'EN_PROCESO' && (
              <label className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={needsPart}
                  onChange={(e) => setNeedsPart(e.target.checked)}
                />
                <span>
                  Esta actividad requiere esperar un repuesto — al guardar, la orden pasará a{' '}
                  <strong>Esperando repuesto</strong> en lugar de <strong>Listo</strong>. Márcala
                  solo si falta un repuesto para continuar.
                </span>
              </label>
            )}

            {/* Requerimiento: no se puede registrar una actividad vacía —
                sin descripción, el avance de estado no tendría sustento en
                la bitácora. El botón queda deshabilitado hasta escribir algo. */}
            <Button
              type="submit"
              variant="accent"
              disabled={savingFollowUp || !activity.trim()}
              className="w-full py-2.5 text-base font-semibold shadow-md sm:w-auto"
            >
              <PlusCircle size={18} />
              {savingFollowUp
                ? 'Guardando...'
                : proximoEstadoLabel
                  ? `Agregar y cambiar a "${proximoEstadoLabel}"`
                  : 'Agregar actividad'}
            </Button>
          </form>
        </>
      )}

      {/* Requerimiento 6: el seguimiento se agrupa por estado, para llevar
          una bitácora separada de cada etapa del servicio.
          Se muestra en TODOS los estados, incluido ENTREGADO. */}
      {order.followUps?.length > 0 && (
        <div className="mb-5 space-y-4 border-t border-gray-100 pt-4">
          {ORDER_STATUSES.filter((st) => order.followUps.some((fu) => fu.status === st.value)).map((st) => (
            <div key={st.value}>
              <div className="mb-1.5 flex items-center gap-2">
                <StatusBadge status={st.value} />
                <span className="text-xs text-gray-400">
                  {order.followUps.filter((fu) => fu.status === st.value).length} registro(s)
                </span>
              </div>
              <ul className="space-y-4 border-l-2 border-gray-100 pl-3 text-sm">
                {order.followUps
                  .filter((fu) => fu.status === st.value)
                  .map((fu) => (
                    <li key={fu.id}>
                      {/* Requerimiento: respeta saltos de línea y espacios del
                          texto, con letra algo más grande para leer cómodo
                          descripciones largas. */}
                      <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-gray-800">{fu.activity?.trim()}</p>
                      {fu.progressNote && (
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-gray-500">{fu.progressNote}</p>
                      )}
                      <p className="mt-1 text-xs text-gray-400">
                        {fu.createdBy?.fullName || 'Técnico'} · {new Date(fu.createdAt).toLocaleString('es-CO')}
                      </p>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {/* Entradas antiguas sin estado asignado */}
          {order.followUps.some((fu) => !fu.status) && (
            <ul className="space-y-4 border-l-2 border-gray-100 pl-3 text-sm">
              {order.followUps.filter((fu) => !fu.status).map((fu) => (
                <li key={fu.id}>
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-gray-800">{fu.activity?.trim()}</p>
                  {fu.progressNote && <p className="mt-0.5 whitespace-pre-wrap break-words text-gray-500">{fu.progressNote}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Requerimiento 8: el costo total se calcula solo (mano de obra + partes) */}
      <div className="mb-5 border-t border-gray-100 pt-4">
        <p className="mb-2 text-sm font-medium text-gray-700">Costos del servicio</p>
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label="Mano de obra"
            type="number"
            min="0"
            className="w-40"
            value={laborCost}
            onChange={(e) => setLaborCost(e.target.value)}
            onBlur={handleSaveLabor}
            onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
            disabled={savingLabor}
          />
          {savingLabor && <span className="text-sm text-gray-400">Guardando...</span>}
          <div className="ml-auto text-right text-sm">
            <div className="text-gray-500">
              Partes: ${Number(order.partsCost || 0).toLocaleString('es-CO')}
            </div>
            <div className="text-base font-bold text-gray-900">
              Total: ${Number(order.totalCost || 0).toLocaleString('es-CO')}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-100 pt-4">
        <p className="mb-2 text-sm font-medium text-gray-700">¿Se usaron partes?</p>
        <div className="mb-3 flex gap-4 text-sm">
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={partsUsed} onChange={() => handlePartsUsedChange(true)} /> Sí
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={!partsUsed} onChange={() => handlePartsUsedChange(false)} /> No
          </label>
        </div>

        {partsUsed && (
          <>
            {order.parts?.length > 0 && (
              <table className="mb-3 w-full text-left text-sm">
                <thead className="text-xs uppercase text-gray-500">
                  <tr>
                    <th className="pb-2">Código</th>
                    <th className="pb-2">Referencia</th>
                    <th className="pb-2 text-center">Cant.</th>
                    <th className="pb-2">Valor unit.</th>
                    <th className="pb-2">Subtotal</th>
                    <th className="pb-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {order.parts.map((p) => (
                    <tr key={p.id} className="border-t border-gray-100">
                      <td className="py-1.5">{p.codigo}</td>
                      <td className="py-1.5">{p.referencia}</td>
                      <td className="py-1.5 text-center">{p.cantidad ?? 1}</td>
                      <td className="py-1.5">${Number(p.valor).toLocaleString('es-CO')}</td>
                      <td className="py-1.5 font-medium">${(Number(p.valor) * (p.cantidad ?? 1)).toLocaleString('es-CO')}</td>
                      <td className="py-1.5 text-right">
                        <button type="button" onClick={() => handleRemovePart(p.id)} className="text-red-500 hover:text-red-700">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <form onKeyDown={preventEnterSubmit} onSubmit={handleAddPart} className="grid gap-2 sm:grid-cols-[1fr,1fr,80px,120px,auto]">
              <Input placeholder="Código" value={newPart.codigo} onChange={(e) => setNewPart({ ...newPart, codigo: e.target.value })} />
              <Input placeholder="Referencia" value={newPart.referencia} onChange={(e) => setNewPart({ ...newPart, referencia: e.target.value })} />
              <Input
                placeholder="Cant."
                title="Cantidad de unidades"
                type="number"
                min="1"
                step="1"
                value={newPart.cantidad ?? 1}
                onChange={(e) => setNewPart({ ...newPart, cantidad: e.target.value })}
              />
              <Input placeholder="Valor unitario" type="number" min="0" value={newPart.valor} onChange={(e) => setNewPart({ ...newPart, valor: e.target.value })} />
              <Button type="submit" variant="secondary" disabled={savingPart}>Agregar</Button>
            </form>
          </>
        )}
      </div>
    </Card>
  );
}


// Requerimiento: registrar qué técnico RECIBIÓ y cuál REALIZÓ el servicio.
// Al asignar un técnico, la orden sale de la cola prioritaria de la lista
// de espera (esa es la regla de negocio pedida por el cliente).
function AssignmentSection({ order, onChange }) {
  const { user } = useAuth();
  // Requerimiento: solo el ADMIN puede asignar/reasignar técnicos. Los demás
  // roles (incluido el propio técnico) ven quién está asignado, sin poder cambiarlo.
  const canAssign = user?.role === 'ADMIN';

  const [technicians, setTechnicians] = useState([]);
  const [assignedToId, setAssignedToId] = useState(order.assignedTo?.id || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // GET /users es exclusivo de ADMIN en el backend: solo se pide la lista
    // de técnicos si este usuario realmente puede asignar.
    if (canAssign) {
      usersApi.list().then((all) => setTechnicians(assignableUsers(all, user?.id)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAssign]);

  // Requerimiento: sin botón "Asignar" — al elegir el técnico se guarda
  // de inmediato. `value` viene del propio SearchableSelect al seleccionar.
  const handleSelectTechnician = async (value) => {
    setAssignedToId(value);
    if (!value || value === order.assignedTo?.id) return;

    setSaving(true);
    try {
      await ordersApi.update(order.id, { assignedToId: value });
      await onChange();
      toast.success('Técnico asignado. La orden sale de la lista de espera prioritaria.');
    } catch {
      toast.error('No se pudo asignar el técnico');
      setAssignedToId(order.assignedTo?.id || ''); // revertir en el selector si falla
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-4 font-semibold text-gray-900">Asignación y responsables</h2>

      <div className="mb-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        <div>
          <span className="text-gray-500">Recibido por: </span>
          <span className="text-gray-800">{order.receivedBy?.fullName || order.createdBy?.fullName || '—'}</span>
        </div>
        <div>
          <span className="text-gray-500">Realizado por: </span>
          <span className="text-gray-800">{order.performedBy?.fullName || '— (aún sin actividades registradas)'}</span>
        </div>
      </div>

      {canAssign ? (
        <div className="flex flex-wrap items-end gap-3 border-t border-gray-100 pt-4">
          <div className="w-56">
            <SearchableSelect
              label="Técnico asignado"
              options={technicians.map((t) => ({ value: t.id, label: t.assignLabel }))}
              value={assignedToId}
              onChange={handleSelectTechnician}
              disabled={saving}
              placeholder="Selecciona un técnico"
            />
          </div>
          {saving && <span className="text-sm text-gray-400">Guardando...</span>}
        </div>
      ) : (
        <div className="border-t border-gray-100 pt-4 text-sm">
          <span className="text-gray-500">Técnico asignado: </span>
          <span className="font-medium text-gray-800">{order.assignedTo?.fullName || 'Sin asignar'}</span>
        </div>
      )}
    </Card>
  );
}

// Requerimiento: subir fotos mientras se trabaja la orden (avance,
// antes/después, instalación terminada). Se guardan en la ORDEN, no en el
// equipo: así funcionan también en servicios en sitio (que no tienen
// equipo) y no se mezclan entre visitas distintas del mismo equipo.
//
// Las fotos que se adjuntaron al RECIBIR el equipo (Equipment.photoUrls) se
// muestran aparte, solo de consulta, para no confundir "cómo llegó" con
// "qué se le hizo".
const MAX_FOTOS_ORDEN = 20;

function OrderPhotosSection({ order, onChange }) {
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [removingUrl, setRemovingUrl] = useState(null);

  const fotosOrden = order.photoUrls || [];
  const fotosIngreso = order.equipment?.photoUrls || [];

  // Misma regla que el resto de la orden: el técnico solo modifica las
  // suyas; admin y recepción cualquiera. El backend lo valida igual.
  const puedeEditar = !(user?.role === 'TECNICO' && order.assignedTo?.id !== user?.id);
  const cuposLibres = MAX_FOTOS_ORDEN - fotosOrden.length;

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    // Se limpia el input para que volver a elegir el MISMO archivo dispare
    // onChange de nuevo (si no, el navegador lo ignora).
    e.target.value = '';
    if (!files.length) return;

    if (files.length > cuposLibres) {
      toast.error(`Solo puedes agregar ${cuposLibres} foto(s) más (máximo ${MAX_FOTOS_ORDEN} por orden)`);
      return;
    }

    setUploading(true);
    try {
      // El endpoint de subida acepta hasta 6 archivos por petición, así que
      // una selección más grande se sube en tandas.
      const nuevas = [];
      for (let i = 0; i < files.length; i += 6) {
        const { urls } = await uploadsApi.uploadCameraPhotos(files.slice(i, i + 6));
        nuevas.push(...urls);
      }
      await ordersApi.update(order.id, { photoUrls: [...fotosOrden, ...nuevas] });
      await onChange();
      toast.success(nuevas.length === 1 ? 'Foto agregada' : `${nuevas.length} fotos agregadas`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron subir las fotos');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async (url) => {
    if (!window.confirm('¿Quitar esta foto de la orden?')) return;
    setRemovingUrl(url);
    try {
      await ordersApi.update(order.id, { photoUrls: fotosOrden.filter((u) => u !== url) });
      await onChange();
      toast.success('Foto quitada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo quitar la foto');
    } finally {
      setRemovingUrl(null);
    }
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-900">Fotos del servicio</h2>
          <p className="text-xs text-gray-500">
            Avance, antes y después, o el trabajo terminado ({fotosOrden.length}/{MAX_FOTOS_ORDEN})
          </p>
        </div>

        {puedeEditar && (
          <label
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 ${
              uploading || cuposLibres <= 0 ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <Camera size={16} />
            {uploading ? 'Subiendo...' : 'Agregar fotos'}
            {/* Sin el atributo capture: en el celular el sistema ofrece
                elegir entre tomar una foto o subirla desde la galería
                (igual que en Ingreso de servicio). */}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={handleUpload}
              disabled={uploading || cuposLibres <= 0}
            />
          </label>
        )}
      </div>

      {fotosOrden.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {fotosOrden.map((url) => (
            <div key={url} className="group relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <img src={url} alt="Foto del servicio" className="h-full w-full object-cover" loading="lazy" />
              </a>
              {puedeEditar && (
                <button
                  type="button"
                  onClick={() => handleRemove(url)}
                  disabled={removingUrl === url}
                  title="Quitar foto"
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-gray-200 py-6 text-center text-sm text-gray-400">
          Aún no hay fotos de este servicio
        </p>
      )}

      {fotosIngreso.length > 0 && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
            Fotos del equipo al ingresar
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {fotosIngreso.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="aspect-square overflow-hidden rounded-md border border-gray-200 bg-gray-50"
              >
                <img src={url} alt="Foto de ingreso" className="h-full w-full object-cover" loading="lazy" />
              </a>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

// Requerimiento: editar la fecha de una orden ya creada (por ejemplo, si se
// registró en el sistema días después de recibir el equipo).
//
// Pueden hacerlo el ADMIN (cualquier orden) y el TÉCNICO (solo las suyas).
// Recepción no, porque es la fecha que usan los informes y las metas:
// moverla cambia el período de facturación en que cuenta la orden. El
// backend valida lo mismo, y además rechaza fechas futuras.
//
// Se guarda al salir del campo (o con Enter), igual que la mano de obra —
// sin botón aparte, y sin petición si el valor no cambió.
function OrderDateField({ order, canEdit, onChange }) {
  // <input type="datetime-local"> trabaja con hora LOCAL en formato
  // "YYYY-MM-DDTHH:mm", sin zona horaria. toISOString() daría hora UTC y
  // desplazaría la fecha 5 horas en Colombia, así que se arma a mano.
  const aValorLocal = (fecha) => {
    const d = new Date(fecha);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [valor, setValor] = useState(aValorLocal(order.createdAt));
  const [saving, setSaving] = useState(false);

  // Si la orden se recarga (tras otro cambio), el campo refleja el valor real
  useEffect(() => {
    setValor(aValorLocal(order.createdAt));
  }, [order.createdAt]);

  if (!canEdit) {
    return (
      <p className="mt-1 text-xs text-gray-500">
        Fecha de la orden: {new Date(order.createdAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
      </p>
    );
  }

  const handleSave = async () => {
    if (!valor || valor === aValorLocal(order.createdAt)) return;

    // new Date("YYYY-MM-DDTHH:mm") se interpreta como hora local, que es
    // justo lo que el admin escribió; toISOString() la convierte a UTC
    // para el backend sin cambiar el instante.
    const nueva = new Date(valor);
    if (nueva.getTime() > Date.now()) {
      toast.error('La fecha de la orden no puede estar en el futuro');
      setValor(aValorLocal(order.createdAt));
      return;
    }

    setSaving(true);
    try {
      await ordersApi.update(order.id, { createdAt: nueva.toISOString() });
      await onChange();
      toast.success('Fecha de la orden actualizada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo cambiar la fecha');
      setValor(aValorLocal(order.createdAt));
    } finally {
      setSaving(false);
    }
  };

  return (
    <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
      Fecha de la orden:
      <input
        type="datetime-local"
        value={valor}
        max={aValorLocal(new Date())}
        disabled={saving}
        onChange={(e) => setValor(e.target.value)}
        onBlur={handleSave}
        onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
        className="rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-700 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
      />
      {saving && <span className="text-gray-400">Guardando...</span>}
    </label>
  );
}
