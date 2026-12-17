import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockCities, mockBrands, mockSdCapacities, mockStatusAlertRules, mockModels, mockServiceTypes, mockModalities, mockFieldGroups, mockEquipmentTypes, mockGoals, mockOrders, mockUsers, mockAppSettings } from './mockData';

export const citiesApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockCities]) : api.get('/settings/cities').then((r) => r.data)),
  create: (name) => {
    if (USE_MOCKS) {
      const city = { id: mockId('city'), name, isActive: true };
      mockCities.push(city);
      return mockDelay(city);
    }
    return api.post('/settings/cities', { name }).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const idx = mockCities.findIndex((c) => c.id === id);
      if (idx >= 0) mockCities.splice(idx, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/cities/${id}`).then((r) => r.data);
  },
};

// Capacidades de memoria SD (2GB, 4GB...), creables al vuelo
export const sdCapacitiesApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockSdCapacities]) : api.get('/settings/sd-capacities').then((r) => r.data)),
  create: (name) => {
    if (USE_MOCKS) {
      const existing = mockSdCapacities.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (existing) return mockDelay(existing);
      const cap = { id: mockId('sd'), name, isActive: true };
      mockSdCapacities.push(cap);
      return mockDelay(cap);
    }
    return api.post('/settings/sd-capacities', { name }).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const i = mockSdCapacities.findIndex((c) => c.id === id);
      if (i >= 0) mockSdCapacities.splice(i, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/sd-capacities/${id}`).then((r) => r.data);
  },
};

export const brandsApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockBrands]) : api.get('/settings/brands').then((r) => r.data)),
  create: (name) => {
    if (USE_MOCKS) {
      // Idempotente igual que el backend: permite crear al vuelo desde el formulario
      const existing = mockBrands.find((b) => b.name.toLowerCase() === name.toLowerCase());
      if (existing) return mockDelay(existing);
      const brand = { id: mockId('brand'), name, isActive: true };
      mockBrands.push(brand);
      return mockDelay(brand);
    }
    return api.post('/settings/brands', { name }).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const idx = mockBrands.findIndex((b) => b.id === id);
      if (idx >= 0) mockBrands.splice(idx, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/brands/${id}`).then((r) => r.data);
  },
};

// Modelos de equipo, asociados a una marca. Se pueden crear al vuelo desde
// el desplegable del formulario de ingreso.
export const modelsApi = {
  listByBrand: (brandId) => {
    if (USE_MOCKS) return mockDelay(mockModels.filter((m) => m.brandId === brandId));
    return api.get('/settings/models', { params: { brandId } }).then((r) => r.data);
  },
  create: (name, brandId) => {
    if (USE_MOCKS) {
      const existing = mockModels.find((m) => m.brandId === brandId && m.name.toLowerCase() === name.toLowerCase());
      if (existing) return mockDelay(existing);
      const model = { id: mockId('model'), name, brandId, isActive: true };
      mockModels.push(model);
      return mockDelay(model);
    }
    return api.post('/settings/models', { name, brandId }).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const i = mockModels.findIndex((m) => m.id === id);
      if (i >= 0) mockModels.splice(i, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/models/${id}`).then((r) => r.data);
  },
};

// Tipos de servicio como lista de valores dinámica (antes enum fijo)
export const serviceTypesApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockServiceTypes]) : api.get('/settings/service-types').then((r) => r.data)),
  create: (name, formKey, allowsRemote = false) => {
    if (USE_MOCKS) {
      const st = { id: mockId('st'), name, formKey: formKey || 'GENERICO', allowsRemote, isActive: true };
      mockServiceTypes.push(st);
      return mockDelay(st);
    }
    return api.post('/settings/service-types', { name, formKey, allowsRemote }).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const i = mockServiceTypes.findIndex((s) => s.id === id);
      if (i >= 0) mockServiceTypes.splice(i, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/service-types/${id}`).then((r) => r.data);
  },
};

// Modalidades del servicio: Domicilio, Presencial, etc.
export const modalitiesApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockModalities]) : api.get('/settings/modalities').then((r) => r.data)),
  create: (payload) => {
    if (USE_MOCKS) {
      const m = { id: mockId('mod'), isActive: true, requiresAddress: false, ...payload };
      mockModalities.push(m);
      return mockDelay(m);
    }
    return api.post('/settings/modalities', payload).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const i = mockModalities.findIndex((m) => m.id === id);
      if (i >= 0) mockModalities.splice(i, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/modalities/${id}`).then((r) => r.data);
  },
};

// Grupos de campos: definen qué campos pide el formulario de ingreso.
// Varios tipos de equipo pueden compartir el mismo grupo.
export const fieldGroupsApi = {
  list: () => {
    if (USE_MOCKS) {
      return mockDelay(
        mockFieldGroups.map((g) => ({
          ...g,
          equipmentTypes: mockEquipmentTypes.filter((t) => t.fieldGroupId === g.id),
        })),
      );
    }
    return api.get('/settings/field-groups').then((r) => r.data);
  },
  create: (payload) => {
    if (USE_MOCKS) {
      const group = { id: mockId('fg'), showPrinterFields: false, ...payload };
      mockFieldGroups.push(group);
      return mockDelay(group);
    }
    return api.post('/settings/field-groups', payload).then((r) => r.data);
  },
  update: (id, payload) => {
    if (USE_MOCKS) {
      const group = mockFieldGroups.find((g) => g.id === id);
      Object.assign(group, payload);
      return mockDelay(group);
    }
    return api.patch(`/settings/field-groups/${id}`, payload).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const i = mockFieldGroups.findIndex((g) => g.id === id);
      if (i >= 0) mockFieldGroups.splice(i, 1);
      // Los tipos que estaban en ese grupo quedan sin grupo, no se borran
      mockEquipmentTypes.forEach((t) => {
        if (t.fieldGroupId === id) t.fieldGroupId = null;
      });
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/field-groups/${id}`).then((r) => r.data);
  },
};

// Tipos de equipo como lista dinámica; creables al vuelo desde el formulario
export const equipmentTypesApi = {
  list: () => {
    if (USE_MOCKS) {
      return mockDelay(
        mockEquipmentTypes.map((t) => ({
          ...t,
          fieldGroup: mockFieldGroups.find((g) => g.id === t.fieldGroupId) || null,
        })),
      );
    }
    return api.get('/settings/equipment-types').then((r) => r.data);
  },
  create: (name, fieldGroupId) => {
    if (USE_MOCKS) {
      const existing = mockEquipmentTypes.find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (existing) return mockDelay(existing);
      const type = { id: mockId('et'), name, fieldGroupId: fieldGroupId || null, isActive: true };
      mockEquipmentTypes.push(type);
      return mockDelay(type);
    }
    return api.post('/settings/equipment-types', { name, fieldGroupId }).then((r) => r.data);
  },
  assignGroup: (typeId, fieldGroupId) => {
    if (USE_MOCKS) {
      const type = mockEquipmentTypes.find((t) => t.id === typeId);
      type.fieldGroupId = fieldGroupId || null;
      return mockDelay(type);
    }
    return api.patch(`/settings/equipment-types/${typeId}/field-group`, { fieldGroupId }).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const i = mockEquipmentTypes.findIndex((t) => t.id === id);
      if (i >= 0) mockEquipmentTypes.splice(i, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/equipment-types/${id}`).then((r) => r.data);
  },
};

// Configuración operativa: horario, días cerrados, cupo diario y alertas
export const appSettingsApi = {
  get: () => (USE_MOCKS ? mockDelay({ ...mockAppSettings }) : api.get('/settings/app').then((r) => r.data)),
  update: (payload) => {
    if (USE_MOCKS) {
      Object.assign(mockAppSettings, payload);
      return mockDelay({ ...mockAppSettings });
    }
    return api.patch('/settings/app', payload).then((r) => r.data);
  },
};

// Umbrales de alerta por estado de la orden (en horas)
export const statusAlertsApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockStatusAlertRules]) : api.get('/settings/status-alerts').then((r) => r.data)),
  upsert: (payload) => {
    if (USE_MOCKS) {
      const found = mockStatusAlertRules.find((r) => r.status === payload.status);
      if (found) Object.assign(found, payload);
      else mockStatusAlertRules.push({ id: mockId('sar'), isActive: true, ...payload });
      return mockDelay(payload);
    }
    return api.put('/settings/status-alerts', payload).then((r) => r.data);
  },
};

export const goalsApi = {
  list: (userId) => {
    if (USE_MOCKS) return mockDelay(userId ? mockGoals.filter((g) => g.userId === userId) : [...mockGoals]);
    return api.get('/settings/goals', { params: { userId } }).then((r) => r.data);
  },
  // Pasando userId se obtiene el avance de las metas de UN técnico (su perfil)
  progress: (userId) => {
    if (USE_MOCKS) {
      const source = userId ? mockGoals.filter((g) => g.userId === userId) : mockGoals;
      const withProgress = source.map((goal) => {
        const [year, month] = goal.period.split('-').map(Number);
        // La meta se mide en DINERO facturado, no en cantidad de servicios
        const matching = mockOrders.filter((o) => {
          const created = new Date(o.createdAt);
          const matchesPeriod = created.getFullYear() === year && created.getMonth() === month - 1;
          const matchesType = !goal.serviceType || o.serviceType === goal.serviceType;
          const matchesUser = !goal.userId || o.performedBy?.id === goal.userId || o.assignedTo?.id === goal.userId;
          const facturable = ['LISTO', 'ENTREGADO'].includes(o.status);
          return matchesPeriod && matchesType && matchesUser && facturable;
        });
        const actualAmount = matching.reduce((acc, o) => acc + Number(o.totalCost || 0), 0);
        const user = goal.userId ? mockUsers.find((u) => u.id === goal.userId) : null;
        return {
          ...goal,
          user: user ? { id: user.id, fullName: user.fullName } : null,
          actualAmount,
          ordersCount: matching.length,
          percentage: goal.targetAmount > 0 ? Math.min(100, Math.round((actualAmount / goal.targetAmount) * 100)) : 0,
        };
      });
      return mockDelay(withProgress);
    }
    return api.get('/settings/goals/progress', { params: { userId } }).then((r) => r.data);
  },
  create: (payload) => {
    if (USE_MOCKS) {
      const goal = { id: mockId('goal'), ...payload };
      mockGoals.push(goal);
      return mockDelay(goal);
    }
    return api.post('/settings/goals', payload).then((r) => r.data);
  },
  update: (id, payload) => {
    if (USE_MOCKS) {
      const goal = mockGoals.find((g) => g.id === id);
      Object.assign(goal, payload);
      return mockDelay(goal);
    }
    return api.patch(`/settings/goals/${id}`, payload).then((r) => r.data);
  },
  remove: (id) => {
    if (USE_MOCKS) {
      const idx = mockGoals.findIndex((g) => g.id === id);
      if (idx >= 0) mockGoals.splice(idx, 1);
      return mockDelay({ ok: true });
    }
    return api.delete(`/settings/goals/${id}`).then((r) => r.data);
  },
};
