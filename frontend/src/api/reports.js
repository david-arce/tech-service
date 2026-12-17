import { api } from './client';
import { USE_MOCKS, mockDelay } from './mockClient';
import { mockOrders, mockUsers } from './mockData';

const FACTURABLES = ['LISTO', 'ENTREGADO'];

// Réplica en memoria de la misma lógica del backend, para que los informes
// funcionen igual en modo mock.
function filtrarPorFecha(orders, fromDate, toDate) {
  return orders.filter((o) => {
    const fecha = new Date(o.createdAt);
    if (fromDate && fecha < new Date(fromDate)) return false;
    if (toDate && fecha > new Date(new Date(toDate).setHours(23, 59, 59, 999))) return false;
    return true;
  });
}

function agrupar(orders, campo) {
  const mapa = {};
  orders.forEach((o) => {
    const clave = o[campo] || 'SIN_DATO';
    if (!mapa[clave]) mapa[clave] = { cantidad: 0, valor: 0 };
    mapa[clave].cantidad += 1;
    mapa[clave].valor += Number(o.totalCost || 0);
  });
  return Object.entries(mapa).map(([clave, v]) => ({ [campo]: clave, ...v }));
}

export const reportsApi = {
  summary: (fromDate, toDate) => {
    if (USE_MOCKS) {
      const orders = filtrarPorFecha(mockOrders, fromDate, toDate);
      const facturables = orders.filter((o) => FACTURABLES.includes(o.status));

      return mockDelay({
        periodo: { fromDate: fromDate ?? null, toDate: toDate ?? null },
        totalOrdenes: orders.length,
        ordenesFacturables: facturables.length,
        valorTotal: facturables.reduce((a, o) => a + Number(o.totalCost || 0), 0),
        valorManoObra: facturables.reduce((a, o) => a + Number(o.laborCost || 0), 0),
        valorPartes: facturables.reduce((a, o) => a + Number(o.partsCost || 0), 0),
        porEstado: Object.entries(
          orders.reduce((acc, o) => ({ ...acc, [o.status]: (acc[o.status] || 0) + 1 }), {}),
        ).map(([status, cantidad]) => ({ status, cantidad })),
        porTipoServicio: agrupar(orders, 'serviceType'),
        porModalidad: agrupar(orders, 'serviceMode'),
      });
    }
    return api.get('/reports/summary', { params: { fromDate, toDate } }).then((r) => r.data);
  },

  byTechnician: (fromDate, toDate) => {
    if (USE_MOCKS) {
      const orders = filtrarPorFecha(mockOrders, fromDate, toDate);
      const tecnicos = mockUsers.filter((u) => u.role.name === 'TECNICO');

      const rows = tecnicos.map((tech) => {
        const suyas = orders.filter(
          (o) => o.performedBy?.id === tech.id || (!o.performedBy && o.assignedTo?.id === tech.id),
        );
        const facturables = suyas.filter((o) => FACTURABLES.includes(o.status));
        return {
          technician: { id: tech.id, fullName: tech.fullName, isActive: tech.isActive },
          totalOrdenes: suyas.length,
          ordenesFacturables: facturables.length,
          valorTotal: facturables.reduce((a, o) => a + Number(o.totalCost || 0), 0),
          porTipoServicio: agrupar(suyas, 'serviceType').sort((a, b) => b.cantidad - a.cantidad),
        };
      });

      return mockDelay(rows.sort((a, b) => b.totalOrdenes - a.totalOrdenes));
    }
    return api.get('/reports/by-technician', { params: { fromDate, toDate } }).then((r) => r.data);
  },
};
