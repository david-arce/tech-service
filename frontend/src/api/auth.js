import { api } from './client';
import { USE_MOCKS, mockDelay } from './mockClient';
import { mockUsers, MOCK_PASSWORD } from './mockData';

async function mockLogin(email, password) {
  const user = mockUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());

  if (!user || password !== MOCK_PASSWORD) {
    // Simula el mismo error 401 que lanzaría el backend real,
    // para que LoginPage.jsx muestre el toast de error igual que en producción.
    const error = new Error('Credenciales inválidas');
    error.response = { data: { message: 'Credenciales inválidas (modo mock: usa la contraseña 123456)' } };
    throw error;
  }

  return mockDelay({
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role.name },
  });
}

export const authApi = {
  login: (email, password) =>
    USE_MOCKS ? mockLogin(email, password) : api.post('/auth/login', { email, password }).then((r) => r.data),

  logout: (refreshToken) =>
    USE_MOCKS ? mockDelay({ message: 'Sesión cerrada' }) : api.post('/auth/logout', { refreshToken }).then((r) => r.data),
};
