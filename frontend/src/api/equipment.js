import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockClients, mockEquipment, mockOrders, mockAppointments } from './mockData';

export const clientsApi = {
  // NOTA: para el CRUD completo de clientes usa clientsCrudApi (api/clients.js).
  // Aquí solo queda el alta rápida que usa el formulario de ingreso.
  list: (search) => {
    if (USE_MOCKS) {
      const filtered = search
        ? mockClients.filter(
            (c) =>
              c.nombre.toLowerCase().includes(search.toLowerCase()) ||
              c.apellidos.toLowerCase().includes(search.toLowerCase()) ||
              c.documento.includes(search) ||
              c.telefonoCelular.includes(search),
          )
        : mockClients;
      return mockDelay([...filtered]);
    }
    return api.get('/clients', { params: { search } }).then((r) => r.data);
  },

  create: (payload) => {
    if (USE_MOCKS) {
      // Igual que el backend real: si ya existe un cliente con ese documento, se reutiliza
      const existing = mockClients.find((c) => c.documento === payload.documento);
      if (existing) return mockDelay(existing);

      const newClient = { id: mockId('client'), ...payload };
      mockClients.push(newClient);
      return mockDelay(newClient);
    }
    return api.post('/clients', payload).then((r) => r.data);
  },

  // Requerimiento: historial anclado del cliente (órdenes + citas agendadas)
  getHistory: (clientId) => {
    if (USE_MOCKS) {
      const orders = mockOrders.filter((o) => o.client?.id === clientId);
      const appointments = mockAppointments.filter((a) => a.client?.id === clientId);
      return mockDelay({ orders, appointments });
    }
    return api.get(`/clients/${clientId}/history`).then((r) => r.data);
  },
};

export const equipmentApi = {
  list: (params = {}) => {
    const { clientId, search } = params;
    if (USE_MOCKS) {
      const term = (search || '').toLowerCase();
      const filtered = mockEquipment.filter((e) => {
        if (clientId && e.clientId !== clientId) return false;
        if (!term) return true;
        const c = e.client || {};
        return (
          (e.brand || '').toLowerCase().includes(term) ||
          (e.model || '').toLowerCase().includes(term) ||
          (e.serie || '').toLowerCase().includes(term) ||
          (e.type || '').toLowerCase().includes(term) ||
          (e.area || '').toLowerCase().includes(term) ||
          (c.documento || '').includes(term) ||
          (c.nombre || '').toLowerCase().includes(term) ||
          (c.apellidos || '').toLowerCase().includes(term) ||
          (c.companyName || '').toLowerCase().includes(term)
        );
      });
      return mockDelay(
        filtered.map((e) => ({
          ...e,
          _count: { orders: mockOrders.filter((o) => o.equipment?.id === e.id).length },
        })),
      );
    }
    return api.get('/equipment', { params: { clientId, search } }).then((r) => r.data);
  },

  update: (id, payload) => {
    if (USE_MOCKS) {
      const equipment = mockEquipment.find((e) => e.id === id);
      Object.assign(equipment, payload);
      return mockDelay(equipment);
    }
    return api.patch(`/equipment/${id}`, payload).then((r) => r.data);
  },

  // Elimina un equipo. El backend lo rechaza si ya tiene órdenes asociadas.
  remove: (id) => {
    if (USE_MOCKS) {
      const index = mockEquipment.findIndex((e) => e.id === id);
      if (index >= 0) mockEquipment.splice(index, 1);
      return mockDelay({ message: 'Equipo eliminado' });
    }
    return api.delete(`/equipment/${id}`).then((r) => r.data);
  },

  // Ficha completa: datos del equipo, su dueño y todo su historial de servicios
  detail: (id) => {
    if (USE_MOCKS) {
      const equipment = mockEquipment.find((e) => e.id === id);
      const orders = mockOrders.filter((o) => o.equipment?.id === id);
      const facturadas = orders.filter((o) => ['LISTO', 'ENTREGADO'].includes(o.status));
      return mockDelay({
        ...equipment,
        orders,
        summary: {
          totalOrdenes: orders.length,
          ordenesAbiertas: orders.filter((o) => !['ENTREGADO', 'CANCELADO'].includes(o.status)).length,
          totalFacturado: facturadas.reduce((acc, o) => acc + Number(o.totalCost || 0), 0),
          ultimoServicio: orders[0]?.createdAt ?? null,
        },
      });
    }
    return api.get(`/equipment/${id}/detail`).then((r) => r.data);
  },

  get: (id) =>
    USE_MOCKS
      ? mockDelay(mockEquipment.find((e) => e.id === id))
      : api.get(`/equipment/${id}`).then((r) => r.data),

  create: (payload) => {
    if (USE_MOCKS) {
      const client = mockClients.find((c) => c.id === payload.clientId);
      const newEquipment = { id: mockId('eq'), ...payload, client };
      mockEquipment.push(newEquipment);
      return mockDelay(newEquipment);
    }
    return api.post('/equipment', payload).then((r) => r.data);
  },

  // Requerimiento: buscar equipos por cédula del cliente o número de serie,
  // devolviendo el historial técnico completo del equipo.
  search: ({ documento, serie }) => {
    if (USE_MOCKS) {
      if (!documento && !serie) return mockDelay([]);
      const found = mockEquipment.filter((e) => {
        const matchSerie = serie ? (e.serie || '').toLowerCase().includes(serie.toLowerCase()) : true;
        const matchDoc = documento ? (e.client?.documento || '').includes(documento) : true;
        return matchSerie && matchDoc;
      });
      // Se adjunta el historial de órdenes de cada equipo encontrado
      return mockDelay(
        found.map((e) => ({ ...e, orders: mockOrders.filter((o) => o.equipment?.id === e.id) })),
      );
    }
    return api.get('/equipment/search', { params: { documento, serie } }).then((r) => r.data);
  },
};
