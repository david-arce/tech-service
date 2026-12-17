import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockAppointments, mockClients, mockUsers, mockAppSettings } from './mockData';

function getLoggedUser() {
  return JSON.parse(localStorage.getItem('user') || 'null');
}

// Requerimiento: los técnicos pueden VER las citas, pero no gestionarlas
function assertCanManage() {
  const loggedUser = getLoggedUser();
  if (loggedUser?.role === 'TECNICO') {
    const error = new Error('Sin permiso');
    error.response = { data: { message: 'Los técnicos no pueden gestionar citas, solo consultarlas' } };
    throw error;
  }
}

function mockCreate(payload, source) {
  const client = payload.clientId ? mockClients.find((c) => c.id === payload.clientId) : null;
  const newAppointment = {
    id: mockId('appt'),
    client,
    documento: payload.documento,
    contactName: payload.contactName,
    contactLastName: payload.contactLastName || '',
    contactPhone: payload.contactPhone,
    contactEmail: payload.contactEmail || '',
    serviceTypeName: payload.serviceTypeName || null,
    problemDescription: payload.problemDescription,
    address: payload.address || '',
    city: payload.city || '',
    homeServiceFee: payload.homeServiceFee ?? null,
    assignedTo: null,
    scheduledAt: payload.scheduledAt,
    durationMin: payload.durationMin || 30,
    status: 'PROGRAMADA',
    notes: payload.notes || '',
    source,
    // Requerimiento 2: los servicios agendados se identifican como prioritarios
    priority: true,
  };
  mockAppointments.push(newAppointment);
  return mockDelay(newAppointment, 500);
}

// Réplica en memoria de las mismas reglas del backend, para que el
// calendario funcione igual en modo mock (ver getAvailability en el servicio).
function mockAvailability(year, month) {
  // Misma configuración que administra el ADMIN desde Ajustes
  const HORA_INICIO = mockAppSettings.workStartHour;
  const HORA_FIN = mockAppSettings.workEndHour;
  const DIAS_CERRADOS = mockAppSettings.closedWeekdays;
  const FECHAS_CERRADAS = mockAppSettings.closedDates;
  const MAX_POR_DIA = mockAppSettings.maxAppointmentsPerDay;

  // Misma regla que el backend: la capacidad por franja es el número de
  // técnicos activos, así la agenda se ajusta sola al cambiar la plantilla.
  const capacidadPorFranja = mockUsers.filter((u) => u.isActive && u.role.name === 'TECNICO').length;

  const counts = {};
  const dayCounts = {};
  mockAppointments.forEach((a) => {
    if (['CANCELADA', 'NO_ASISTIO'].includes(a.status)) return;
    const d = new Date(a.scheduledAt);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1) return;
    counts[`${d.getDate()}-${d.getHours()}`] = (counts[`${d.getDate()}-${d.getHours()}`] || 0) + 1;
    dayCounts[d.getDate()] = (dayCounts[d.getDate()] || 0) + 1;
  });

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const diasDelMes = new Date(year, month, 0).getDate();
  const days = [];

  for (let dia = 1; dia <= diasDelMes; dia++) {
    const fecha = new Date(year, month - 1, dia);
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

    if (fecha < hoy) {
      days.push({ date: iso, available: false, reason: 'PASADO', slots: [] });
      continue;
    }
    if (DIAS_CERRADOS.includes(fecha.getDay()) || FECHAS_CERRADAS.includes(iso)) {
      days.push({ date: iso, available: false, reason: 'CERRADO', slots: [] });
      continue;
    }
    if (MAX_POR_DIA > 0 && (dayCounts[dia] || 0) >= MAX_POR_DIA) {
      days.push({ date: iso, available: false, reason: 'COMPLETO', slots: [] });
      continue;
    }
    if (capacidadPorFranja === 0) {
      days.push({ date: iso, available: false, reason: 'SIN_TECNICOS', slots: [] });
      continue;
    }

    const slots = [];
    for (let hora = HORA_INICIO; hora < HORA_FIN; hora++) {
      if ((counts[`${dia}-${hora}`] || 0) < capacidadPorFranja) {
        slots.push(`${String(hora).padStart(2, '0')}:00`);
      }
    }
    days.push({
      date: iso,
      available: slots.length > 0,
      reason: slots.length === 0 ? 'COMPLETO' : undefined,
      slots,
    });
  }

  return { year, month, capacityPerSlot: capacidadPorFranja, workStartHour: HORA_INICIO, workEndHour: HORA_FIN, maxPerDay: MAX_POR_DIA, days };
}

export const appointmentsApi = {
  // Días y franjas disponibles del mes, para el calendario del portal público
  availability: (year, month) => {
    if (USE_MOCKS) return mockDelay(mockAvailability(year, month), 250);
    return api.get('/appointments/availability', { params: { year, month } }).then((r) => r.data);
  },

  list: (filters = {}) => {
    if (USE_MOCKS) {
      let result = [...mockAppointments];
      if (filters.assignedToId) result = result.filter((a) => a.assignedTo?.id === filters.assignedToId);
      if (filters.fromDate) result = result.filter((a) => new Date(a.scheduledAt) >= new Date(filters.fromDate));
      if (filters.toDate) result = result.filter((a) => new Date(a.scheduledAt) <= new Date(filters.toDate));
      // Las citas prioritarias aparecen primero en las listas de trabajo
      return mockDelay(
        result.sort((a, b) => {
          if (a.priority !== b.priority) return a.priority ? -1 : 1;
          return new Date(a.scheduledAt) - new Date(b.scheduledAt);
        }),
      );
    }
    return api.get('/appointments', { params: filters }).then((r) => r.data);
  },

  // Citas asignadas al técnico logueado, para su panel principal
  mine: () => {
    if (USE_MOCKS) {
      const loggedUser = getLoggedUser();
      return mockDelay(mockAppointments.filter((a) => a.assignedTo?.id === loggedUser?.id));
    }
    return api.get('/appointments/mine').then((r) => r.data);
  },

  get: (id) =>
    USE_MOCKS
      ? mockDelay(mockAppointments.find((a) => a.id === id))
      : api.get(`/appointments/${id}`).then((r) => r.data),

  // Requerimiento 2: el cliente agenda directamente su cita, sin login
  createPublic: (payload) => {
    if (USE_MOCKS) return mockCreate(payload, 'PUBLICO');
    return api.post('/appointments/public', payload).then((r) => r.data);
  },

  // Agendamiento hecho por el personal desde el panel interno
  create: (payload) => {
    if (USE_MOCKS) {
      assertCanManage();
      return mockCreate(payload, 'INTERNO');
    }
    return api.post('/appointments', payload).then((r) => r.data);
  },

  update: (id, payload) => {
    if (USE_MOCKS) {
      assertCanManage();
      const appointment = mockAppointments.find((a) => a.id === id);
      Object.assign(appointment, payload);
      return mockDelay(appointment);
    }
    return api.patch(`/appointments/${id}`, payload).then((r) => r.data);
  },

  // Asignar/reasignar el técnico que atenderá la cita (solo ADMIN)
  assignTechnician: (id, assignedToId) => {
    if (USE_MOCKS) {
      const loggedUser = getLoggedUser();
      if (loggedUser?.role !== 'ADMIN') {
        const error = new Error('Sin permiso');
        error.response = { data: { message: 'Solo un administrador puede asignar técnicos a una cita' } };
        return Promise.reject(error);
      }
      const appointment = mockAppointments.find((a) => a.id === id);
      const tech = assignedToId ? mockUsers.find((u) => u.id === assignedToId) : null;
      appointment.assignedTo = tech ? { id: tech.id, fullName: tech.fullName } : null;
      return mockDelay(appointment);
    }
    return api.patch(`/appointments/${id}/assign`, { assignedToId }).then((r) => r.data);
  },

  // Requerimiento 1: datos de la cita listos para prellenar la orden
  orderPrefill: (id) => {
    if (USE_MOCKS) {
      const a = mockAppointments.find((x) => x.id === id);
      const existing = mockClients.find((c) => c.documento === a.documento);
      const partes = (a.contactName || '').trim().split(/\s+/);
      return mockDelay({
        appointmentId: a.id,
        serviceTypeName: a.serviceTypeName,
        problemDescription: a.problemDescription,
        assignedToId: a.assignedTo?.id || null,
        existingClientId: existing?.id || null,
        client: existing
          ? {
              documento: existing.documento,
              nombre: existing.nombre,
              apellidos: existing.apellidos,
              ciudad: existing.ciudad || a.city || '',
              telefonoFijo: existing.telefonoFijo || '',
              telefonoCelular: existing.telefonoCelular,
              email: existing.email || a.contactEmail || '',
              address: existing.address || a.address || '',
            }
          : {
              documento: a.documento,
              nombre: partes[0] || '',
              apellidos: partes.slice(1).join(' '),
              ciudad: a.city || '',
              telefonoFijo: '',
              telefonoCelular: a.contactPhone,
              email: a.contactEmail || '',
              address: a.address || '',
            },
      });
    }
    return api.get(`/appointments/${id}/order-prefill`).then((r) => r.data);
  },

  cancel: (id) => {
    if (USE_MOCKS) {
      assertCanManage();
      const appointment = mockAppointments.find((a) => a.id === id);
      if (appointment) appointment.status = 'CANCELADA';
      return mockDelay(appointment);
    }
    return api.delete(`/appointments/${id}`).then((r) => r.data);
  },
};
