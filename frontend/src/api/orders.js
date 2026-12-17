import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockOrders, mockClients, mockEquipment, mockUsers, mockAppointments } from './mockData';

function getLoggedUser() {
  return JSON.parse(localStorage.getItem('user') || 'null');
}

// Requerimiento 8: total = mano de obra + suma de partes
function recalcTotal(order) {
  const parts = (order.parts || []).reduce((acc, p) => acc + Number(p.valor || 0) * Number(p.cantidad || 1), 0);
  order.partsCost = parts;
  order.totalCost = Number(order.laborCost || 0) + parts;
}

// Aplica los mismos filtros que el backend real (status, serviceType, search,
// fechas), pero en memoria sobre el array mockOrders. Se reutiliza tanto para
// /orders como para /history, igual que en el backend.
function applyFilters(orders, filters = {}) {
  return orders.filter((o) => {
    if (filters.status && o.status !== filters.status) return false;
    if (filters.serviceType && o.serviceType !== filters.serviceType) return false;
    if (filters.assignedToId && o.assignedTo?.id !== filters.assignedToId) return false;
    if (filters.fromDate && new Date(o.createdAt) < new Date(filters.fromDate)) return false;
    if (filters.toDate && new Date(o.createdAt) > new Date(filters.toDate)) return false;
    if (filters.search) {
      // Búsqueda general (igual que el backend del historial): cada palabra
      // debe aparecer en algún dato de la orden, el cliente, el equipo o el técnico.
      const haystack = [
        o.orderNumber, o.workDescription, o.diagnosis, o.solution,
        o.client?.nombre, o.client?.apellidos, o.client?.companyName, o.client?.contactPerson,
        o.client?.documento, o.client?.telefonoCelular, o.client?.email,
        o.equipment?.serie, o.equipment?.brand, o.equipment?.model, o.equipment?.type,
        o.assignedTo?.fullName,
      ].filter(Boolean).join(' ').toLowerCase();
      const terms = filters.search.toLowerCase().split(/\s+/).filter(Boolean);
      if (!terms.every((t) => haystack.includes(t))) return false;
    }
    return true;
  });
}

// Las órdenes prioritarias (nacidas de una cita agendada) van primero,
// igual que hace el backend real con `orderBy: [{ isPriority: 'desc' }, ...]`
function sortByPriorityThenDate(orders) {
  return [...orders].sort((a, b) => {
    if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

async function mockGenerateOrderNumber() {
  const year = new Date().getFullYear();
  const count = mockOrders.filter((o) => o.orderNumber.startsWith(`OS-${year}-`)).length;
  return `OS-${year}-${String(count + 1).padStart(4, '0')}`;
}

export const ordersApi = {
  list: (filters = {}) => {
    if (USE_MOCKS) {
      const loggedUser = getLoggedUser();
      // Requerimiento: un técnico solo ve las órdenes asignadas a él
      const effectiveFilters =
        loggedUser?.role === 'TECNICO' ? { ...filters, assignedToId: loggedUser.id } : filters;
      return mockDelay(sortByPriorityThenDate(applyFilters(mockOrders, effectiveFilters)));
    }
    return api.get('/orders', { params: filters }).then((r) => r.data);
  },

  get: (id) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === id);
      const loggedUser = getLoggedUser();
      if (loggedUser?.role === 'TECNICO' && order?.assignedTo?.id !== loggedUser.id) {
        const error = new Error('Sin acceso');
        error.response = { data: { message: 'No tienes acceso a esta orden' } };
        return Promise.reject(error);
      }
      return mockDelay(order);
    }
    return api.get(`/orders/${id}`).then((r) => r.data);
  },

  create: async (payload) => {
    if (USE_MOCKS) {
      const orderNumber = await mockGenerateOrderNumber();
      const client = mockClients.find((c) => c.id === payload.clientId);
      const equipment = mockEquipment.find((e) => e.id === payload.equipmentId);

      const loggedUser = JSON.parse(localStorage.getItem('user') || 'null');
      const createdBy = mockUsers.find((u) => u.id === loggedUser?.id) || {
        id: loggedUser?.id || 'user-mock',
        fullName: loggedUser?.fullName || 'Usuario de prueba',
      };

      const assignedTo = payload.assignedToId
        ? mockUsers.find((u) => u.id === payload.assignedToId) || null
        : null;

      // Requerimiento: si la orden nace de una cita agendada, hereda su
      // prioridad y queda anclada al historial del cliente.
      const originAppointment = payload.appointmentId
        ? mockAppointments.find((a) => a.id === payload.appointmentId)
        : null;

      const newOrder = {
        id: mockId('order'),
        orderNumber,
        serviceType: payload.serviceType,
        serviceMode: payload.serviceMode || 'PRESENCIAL',
        status: 'RECIBIDO',
        client,
        equipment: equipment || null,
        // Servicios sin equipo: la instrucción del trabajo y su ubicación
        workDescription: payload.workDescription || null,
        serviceAddress: payload.serviceAddress || null,
        formData: payload.formData,
        createdBy: { id: createdBy.id, fullName: createdBy.fullName },
        assignedTo: assignedTo ? { id: assignedTo.id, fullName: assignedTo.fullName } : null,
        createdAt: new Date().toISOString(),
        statusHistory: [{ id: mockId('h'), status: 'RECIBIDO', note: 'Orden creada', changedAt: new Date().toISOString() }],
        serviceStartDate: null,
        partsUsedFlag: false,
        parts: [],
        followUps: [],
        originAppointmentId: originAppointment?.id || null,
        isPriority: originAppointment ? originAppointment.priority : false,
        emailSentAt: client?.email ? new Date().toISOString() : null,
      };
      mockOrders.unshift(newOrder);
      return mockDelay(newOrder, 600);
    }
    return api.post('/orders', payload).then((r) => r.data);
  },

  update: (id, payload) => {
    if (USE_MOCKS) {
      const loggedUser = getLoggedUser();
      if (payload.assignedToId !== undefined && loggedUser?.role !== 'ADMIN') {
        const error = new Error('Sin permiso');
        error.response = { data: { message: 'Solo un administrador puede asignar técnicos a una orden' } };
        return Promise.reject(error);
      }
      const order = mockOrders.find((o) => o.id === id);
      Object.assign(order, payload);
      // Igual que el backend: al asignar un técnico, la orden sale de la
      // cola prioritaria de la lista de espera.
      if (payload.assignedToId) order.isPriority = false;
      recalcTotal(order);
      return mockDelay(order);
    }
    return api.patch(`/orders/${id}`, payload).then((r) => r.data);
  },

  updateStatus: (id, status, note) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === id);
      order.status = status;
      order.statusHistory.push({ id: mockId('h'), status, note, changedAt: new Date().toISOString() });
      return mockDelay(order, 300);
    }
    return api.patch(`/orders/${id}/status`, { status, note }).then((r) => r.data);
  },

  byUser: (userId) => {
    if (USE_MOCKS) {
      return mockDelay(mockOrders.filter((o) => o.createdBy.id === userId || o.assignedTo?.id === userId));
    }
    return api.get(`/orders/by-user/${userId}`).then((r) => r.data);
  },

  // Requerimiento: cada técnico ve los servicios asignados en su perfil
  mine: () => {
    if (USE_MOCKS) {
      const loggedUser = JSON.parse(localStorage.getItem('user') || 'null');
      return mockDelay(
        mockOrders.filter((o) => o.createdBy?.id === loggedUser?.id || o.assignedTo?.id === loggedUser?.id),
      );
    }
    return api.get('/orders/mine').then((r) => r.data);
  },

  // Persiste el Sí/No de "¿se usaron partes?" aunque no haya partes cargadas
  setPartsUsed: (orderId, partsUsedFlag) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === orderId);
      order.partsUsedFlag = partsUsedFlag;
      return mockDelay(order);
    }
    return api.patch(`/orders/${orderId}/parts-used`, { partsUsedFlag }).then((r) => r.data);
  },

  nextOrderNumber: () => {
    if (USE_MOCKS) {
      return mockGenerateOrderNumber().then((orderNumber) => ({ orderNumber }));
    }
    return api.get('/orders/next-number').then((r) => r.data);
  },

  // Órdenes que llevan demasiado tiempo en su estado actual.
  // Réplica de la lógica del backend: umbral por estado, en horas.
  overdue: () => {
    if (USE_MOCKS) {
      const loggedUser = getLoggedUser();
      const reglas = { RECIBIDO: 4, DIAGNOSTICO: 12, EN_PROCESO: 24, ESPERANDO_REPUESTO: 72, LISTO: 48 };
      const porDefecto = 24;
      const ahora = Date.now();

      const orders = mockOrders
        .filter((o) => {
          const pendiente = !['ENTREGADO', 'CANCELADO'].includes(o.status);
          const esMia = loggedUser?.role !== 'TECNICO' || o.assignedTo?.id === loggedUser.id;
          return pendiente && esMia;
        })
        .map((o) => {
          // Se mide desde el último cambio de estado, no desde el ingreso
          const ultimo = o.statusHistory?.[o.statusHistory.length - 1];
          const desde = new Date(ultimo?.changedAt || o.createdAt).getTime();
          return {
            ...o,
            hoursInStatus: Math.floor((ahora - desde) / (1000 * 60 * 60)),
            thresholdHours: reglas[o.status] ?? porDefecto,
          };
        })
        .filter((o) => o.hoursInStatus >= o.thresholdHours)
        .sort((a, b) => b.hoursInStatus - b.thresholdHours - (a.hoursInStatus - a.thresholdHours));

      return mockDelay({ defaultThresholdHours: porDefecto, count: orders.length, orders });
    }
    return api.get('/orders/overdue').then((r) => r.data);
  },

  // Requerimiento 5: consulta pública por CÉDULA (todos los servicios)
  trackByDocument: (documento) => {
    if (USE_MOCKS) {
      const orders = mockOrders.filter((o) => o.client?.documento === documento);
      if (orders.length === 0) {
        const error = new Error('No encontrada');
        error.response = { data: { message: 'No encontramos servicios registrados con ese documento.' } };
        return Promise.reject(error);
      }
      const client = orders[0].client;
      return mockDelay({
        clientName: `${client.nombre} ${client.apellidos}`,
        orders: orders.map((order) => ({
          orderNumber: order.orderNumber,
          serviceType: order.serviceType,
          status: order.status,
          statusHistory: order.statusHistory.map((h) => ({ status: h.status, changedAt: h.changedAt })),
          equipment: order.equipment
            ? { type: order.equipment.type, brand: order.equipment.brand, model: order.equipment.model }
            : null,
          createdAt: order.createdAt,
          estimatedAt: order.estimatedAt,
        })),
      });
    }
    return api.get('/orders/track-by-document', { params: { documento } }).then((r) => r.data);
  },

  // Requerimiento: consulta pública de estado, sin login (portal del cliente)
  track: (orderNumber, phone) => {
    if (USE_MOCKS) {
      const order = mockOrders.find(
        (o) => o.orderNumber.toLowerCase() === orderNumber.toLowerCase() && o.client?.telefonoCelular === phone,
      );
      if (!order) {
        const error = new Error('No encontrada');
        error.response = { data: { message: 'No encontramos una orden con esos datos. Verifica el número de orden y el teléfono.' } };
        return Promise.reject(error);
      }
      return mockDelay({
        orderNumber: order.orderNumber,
        serviceType: order.serviceType,
        status: order.status,
        statusHistory: order.statusHistory.map((h) => ({ status: h.status, changedAt: h.changedAt })),
        equipment: order.equipment ? { type: order.equipment.type, brand: order.equipment.brand, model: order.equipment.model } : null,
        createdAt: order.createdAt,
        estimatedAt: order.estimatedAt,
      });
    }
    return api.get('/orders/track', { params: { orderNumber, phone } }).then((r) => r.data);
  },

  // Requerimiento 4: partes utilizadas
  addPart: (orderId, dto) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === orderId);
      const cantidad = Number(dto.cantidad || 1);
      const existente = order.parts.find(
        (p) => p.codigo.toLowerCase() === dto.codigo.trim().toLowerCase() && Number(p.valor) === Number(dto.valor),
      );
      const part = existente
        ? Object.assign(existente, { cantidad: Number(existente.cantidad || 1) + cantidad })
        : { id: mockId('part'), ...dto, cantidad, createdAt: new Date().toISOString() };
      if (!existente) order.parts.push(part);
      order.partsUsedFlag = true;
      recalcTotal(order);
      return mockDelay(part);
    }
    return api.post(`/orders/${orderId}/parts`, dto).then((r) => r.data);
  },

  // Elimina la orden por completo. Solo ADMIN (validado en el backend).
  remove: (id) => {
    if (USE_MOCKS) {
      const index = mockOrders.findIndex((o) => o.id === id);
      if (index >= 0) mockOrders.splice(index, 1);
      return mockDelay({ message: 'Orden eliminada' });
    }
    return api.delete(`/orders/${id}`).then((r) => r.data);
  },

  removePart: (orderId, partId) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === orderId);
      order.parts = order.parts.filter((p) => p.id !== partId);
      if (order.parts.length === 0) order.partsUsedFlag = false;
      recalcTotal(order);
      return mockDelay({ message: 'Parte eliminada' });
    }
    return api.delete(`/orders/${orderId}/parts/${partId}`).then((r) => r.data);
  },

  // Requerimiento 4: bitácora de actividades / seguimiento de la reparación
  addFollowUp: (orderId, dto) => {
    if (USE_MOCKS) {
      const loggedUser = JSON.parse(localStorage.getItem('user') || 'null');
      const orderForStatus = mockOrders.find((o) => o.id === orderId);
      const followUp = {
        id: mockId('fu'),
        ...dto,
        // Requerimiento 6: la entrada queda ligada al estado actual
        status: orderForStatus?.status,
        createdBy: { id: loggedUser?.id, fullName: loggedUser?.fullName || 'Usuario de prueba' },
        createdAt: new Date().toISOString(),
      };
      const order = mockOrders.find((o) => o.id === orderId);
      order.followUps.unshift(followUp);
      return mockDelay(followUp);
    }
    return api.post(`/orders/${orderId}/follow-ups`, dto).then((r) => r.data);
  },

  // Requerimiento: "Editar diagnóstico" / "Editar proceso" — corrige el texto
  // de una actividad ya registrada, sin cambiar el estado de la orden.
  updateFollowUp: (orderId, followUpId, dto) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === orderId);
      const fu = order?.followUps.find((f) => f.id === followUpId);
      if (fu) fu.activity = dto.activity.trim();
      return mockDelay(fu);
    }
    return api.patch(`/orders/${orderId}/follow-ups/${followUpId}`, dto).then((r) => r.data);
  },

  // Requerimiento: botón "Enviar comprobante" — el backend envía la orden en
  // hoja A4 al correo registrado del cliente.
  sendReceipt: (id) => {
    if (USE_MOCKS) {
      const order = mockOrders.find((o) => o.id === id);
      const canales = [
        order?.client?.email ? `correo (${order.client.email})` : null,
        order?.client?.telefonoCelular ? `WhatsApp (${order.client.telefonoCelular})` : null,
      ].filter(Boolean);
      if (canales.length === 0) {
        const error = new Error('Sin contacto');
        error.response = { data: { message: 'El cliente no tiene correo ni celular registrado.' } };
        return Promise.reject(error);
      }
      return mockDelay({ message: `Comprobante enviado por ${canales.join(' y ')}` });
    }
    return api.post(`/orders/${id}/send-receipt`).then((r) => r.data);
  },

  // Los PDF se descargan con axios (no con window.open) porque esos
  // endpoints exigen el token JWT: una pestaña nueva del navegador no envía
  // el header Authorization y el backend respondería 401.
  // El PDF llega como blob y se abre en una pestaña con una URL temporal.
  openPdf: async (id, tipo = 'thermal', opciones = {}) => {
    if (USE_MOCKS) {
      const error = new Error('Sin backend');
      error.response = { data: { message: 'La generación de PDF requiere el backend real (no funciona en modo de pruebas).' } };
      throw error;
    }

    const rutas = {
      thermal: `/orders/${id}/ticket-pdf`,
      a4: `/orders/${id}/ticket-pdf-a4`,
      qr: `/orders/${id}/qr-label-pdf`,
    };

    const params = tipo === 'a4' && opciones.fotosIngreso ? { fotosIngreso: 1 } : undefined;
    const response = await api.get(rutas[tipo], { responseType: 'blob', params });
    const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    window.open(url, '_blank');
    // Se libera la URL temporal al rato; si se revoca de inmediato, algunos
    // navegadores alcanzan a cerrar la pestaña antes de renderizar el PDF.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
};

export const historyApi = {
  search: (filters = {}) => {
    if (USE_MOCKS) {
      return mockDelay(sortByPriorityThenDate(applyFilters(mockOrders, filters)));
    }
    return api.get('/history', { params: filters }).then((r) => r.data);
  },

  summary: () => {
    if (USE_MOCKS) {
      const counts = {};
      mockOrders.forEach((o) => {
        counts[o.status] = (counts[o.status] || 0) + 1;
      });
      return mockDelay(Object.entries(counts).map(([status, count]) => ({ status, count })));
    }
    return api.get('/history/summary').then((r) => r.data);
  },
};
