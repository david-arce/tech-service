import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockClients, mockOrders, mockEquipment, mockAppointments } from './mockData';

export const clientsCrudApi = {
  list: (search) => {
    if (USE_MOCKS) {
      const term = (search || '').toLowerCase();
      const filtered = term
        ? mockClients.filter(
            (c) =>
              c.documento.includes(term) ||
              c.nombre.toLowerCase().includes(term) ||
              c.apellidos.toLowerCase().includes(term) ||
              (c.companyName || '').toLowerCase().includes(term) ||
              c.telefonoCelular.includes(term),
          )
        : mockClients;
      return mockDelay(
        filtered.map((c) => ({
          ...c,
          _count: {
            orders: mockOrders.filter((o) => o.client?.id === c.id).length,
            equipment: mockEquipment.filter((e) => e.clientId === c.id).length,
          },
        })),
      );
    }
    return api.get('/clients', { params: { search } }).then((r) => r.data);
  },

  get: (id) => {
    if (USE_MOCKS) return mockDelay(mockClients.find((c) => c.id === id));
    return api.get(`/clients/${id}`).then((r) => r.data);
  },

  // Usado por el autocompletado del formulario de ingreso de equipos
  byDocument: (documento) => {
    if (USE_MOCKS) {
      return mockDelay(mockClients.find((c) => c.documento === documento) || null);
    }
    return api.get(`/clients/by-document/${documento}`).then((r) => r.data);
  },

  create: (payload) => {
    if (USE_MOCKS) {
      const existing = mockClients.find((c) => c.documento === payload.documento);
      if (existing) {
        const error = new Error('Duplicado');
        error.response = { data: { message: `Ya existe un cliente con el documento ${payload.documento}` } };
        return Promise.reject(error);
      }
      const client = { id: mockId('client'), ...payload };
      mockClients.push(client);
      return mockDelay(client);
    }
    return api.post('/clients', payload).then((r) => r.data);
  },

  update: (id, payload) => {
    if (USE_MOCKS) {
      const client = mockClients.find((c) => c.id === id);
      Object.assign(client, payload);
      return mockDelay(client);
    }
    return api.patch(`/clients/${id}`, payload).then((r) => r.data);
  },

  // Trazabilidad: equipos, órdenes, citas y totales facturados
  // Elimina un cliente. El backend lo rechaza si ya tiene equipos, órdenes
  // o citas asociadas, y explica el motivo.
  remove: (id) => {
    if (USE_MOCKS) {
      const index = mockClients.findIndex((c) => c.id === id);
      if (index >= 0) mockClients.splice(index, 1);
      return mockDelay({ message: 'Cliente eliminado' });
    }
    return api.delete(`/clients/${id}`).then((r) => r.data);
  },

  traceability: (id) => {
    if (USE_MOCKS) {
      const client = mockClients.find((c) => c.id === id);
      const equipment = mockEquipment
        .filter((e) => e.clientId === id)
        .map((e) => ({ ...e, orders: mockOrders.filter((o) => o.equipment?.id === e.id) }));
      const orders = mockOrders.filter((o) => o.client?.id === id);
      const appointments = mockAppointments.filter((a) => a.client?.id === id);

      const facturables = orders.filter((o) => ['LISTO', 'ENTREGADO'].includes(o.status));
      return mockDelay({
        client,
        summary: {
          totalEquipos: equipment.length,
          totalOrdenes: orders.length,
          ordenesEnProceso: orders.filter((o) => !['ENTREGADO', 'CANCELADO'].includes(o.status)).length,
          totalFacturado: facturables.reduce((acc, o) => acc + Number(o.totalCost || 0), 0),
        },
        equipment,
        orders,
        appointments,
      });
    }
    return api.get(`/clients/${id}/traceability`).then((r) => r.data);
  },
};
