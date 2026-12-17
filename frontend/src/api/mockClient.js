// Activa el modo mock poniendo VITE_USE_MOCKS=true en frontend/.env
// (reinicia `npm run dev` después de cambiarlo, Vite solo lee .env al arrancar).
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

// Simula la latencia de una petición real, para que los estados de "Cargando..."
// se vean igual que contra el backend de verdad.
export function mockDelay(data, ms = 400) {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms));
}

// Genera un id simple para registros creados en memoria durante las pruebas
export function mockId(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
