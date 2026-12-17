import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockUsers, mockRoles } from './mockData';

export const usersApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockUsers]) : api.get('/users').then((r) => r.data)),

  get: (id) =>
    USE_MOCKS
      ? mockDelay(mockUsers.find((u) => u.id === id))
      : api.get(`/users/${id}`).then((r) => r.data),

  create: (payload) => {
    if (USE_MOCKS) {
      const role = mockRoles.find((r) => r.id === payload.roleId) || mockRoles[1];
      const newUser = {
        id: mockId('user'),
        fullName: payload.fullName,
        email: payload.email,
        phone: payload.phone || '',
        isActive: true,
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
        role,
      };
      mockUsers.push(newUser);
      return mockDelay(newUser);
    }
    return api.post('/users', payload).then((r) => r.data);
  },

  update: (id, payload) => {
    if (USE_MOCKS) {
      const user = mockUsers.find((u) => u.id === id);
      // roleId se traduce al objeto `role` completo, igual que hace el
      // backend real; no se copia tal cual para no dejar un campo suelto
      // que la interfaz no espera.
      const { roleId, ...resto } = payload;
      if (roleId) user.role = mockRoles.find((r) => r.id === roleId) || user.role;
      Object.assign(user, resto);
      return mockDelay(user);
    }
    return api.patch(`/users/${id}`, payload).then((r) => r.data);
  },

  deactivate: (id) => {
    if (USE_MOCKS) {
      const user = mockUsers.find((u) => u.id === id);
      if (user) user.isActive = false;
      return mockDelay(user);
    }
    return api.delete(`/users/${id}`).then((r) => r.data);
  },

  // Borrado DEFINITIVO (distinto de desactivar). El backend lo rechaza si el
  // usuario tiene actividad registrada, explicando el motivo.
  remove: (id) => {
    if (USE_MOCKS) {
      const index = mockUsers.findIndex((u) => u.id === id);
      if (index >= 0) mockUsers.splice(index, 1);
      return mockDelay({ message: 'Usuario eliminado' });
    }
    return api.delete(`/users/${id}/permanent`).then((r) => r.data);
  },

  // Restablecimiento por parte de un ADMIN: no pide la contraseña anterior
  // (el admin no la conoce). Invalida las sesiones activas de ese usuario.
  resetPassword: (id, newPassword) => {
    if (USE_MOCKS) return mockDelay({ message: 'Contraseña restablecida (simulado)' });
    return api.patch(`/users/${id}/password`, { newPassword }).then((r) => r.data);
  },

  changeMyPassword: (payload) =>
    USE_MOCKS ? mockDelay({ message: 'Contraseña actualizada (simulado)' }) : api.patch('/users/me/password', payload).then((r) => r.data),
};

export const rolesApi = {
  list: () => (USE_MOCKS ? mockDelay([...mockRoles]) : api.get('/roles').then((r) => r.data)),
};
