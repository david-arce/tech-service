import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

export const api = axios.create({ baseURL: API_URL });

// Cierra la sesión localmente y manda al login. Se usa cuando el token ya no
// sirve y no hay forma de renovarlo.
function forceLogout() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  // Evita redirigir en bucle si ya estamos en la pantalla de login
  if (!window.location.pathname.startsWith('/login')) {
    window.location.href = '/login';
  }
}

// Los tokens creados en modo mock no sirven contra el backend real. Si se
// quedaron guardados de una sesión de pruebas anterior y ahora la app apunta
// al backend de verdad, se limpian de una vez: así el usuario ve el login en
// vez de una cascada de errores 401.
(function clearStaleMockSession() {
  const token = localStorage.getItem('accessToken');
  if (!USE_MOCKS && token && token.startsWith('mock-')) {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
  }
})();

// Adjunta el access token a cada petición saliente
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Si el access token expiró (401), intenta renovarlo con el refresh token
// una sola vez antes de reintentar la petición original.
let isRefreshing = false;
let pendingQueue = [];

const processQueue = (error, token = null) => {
  pendingQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  pendingQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = localStorage.getItem('refreshToken');

      // Sin refresh token válido no hay nada que renovar: se cierra sesión
      // directamente en vez de hacer una llamada condenada a fallar.
      if (!refreshToken || refreshToken.startsWith('mock-')) {
        forceLogout();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // Otras peticiones que fallaron a la vez esperan al mismo refresh
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });

        localStorage.setItem('accessToken', data.accessToken);
        localStorage.setItem('refreshToken', data.refreshToken);
        processQueue(null, data.accessToken);

        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        forceLogout();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);
