import { api } from './client';
import { USE_MOCKS, mockDelay, mockId } from './mockClient';
import { mockWhatsappMessages, mockClients } from './mockData';

function getLoggedUser() {
  return JSON.parse(localStorage.getItem('user') || 'null');
}

function buildConversationsFromMock() {
  const porTelefono = {};
  mockWhatsappMessages.forEach((m) => {
    if (!porTelefono[m.phone]) porTelefono[m.phone] = [];
    porTelefono[m.phone].push(m);
  });

  return Object.entries(porTelefono)
    .map(([phone, mensajes]) => {
      const ordenados = [...mensajes].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      const ultimo = ordenados[ordenados.length - 1];
      const ultimoEntrante = [...ordenados].reverse().find((m) => m.direction === 'INBOUND');
      const windowOpen = ultimoEntrante
        ? Date.now() - new Date(ultimoEntrante.createdAt).getTime() < 24 * 60 * 60 * 1000
        : false;
      return {
        phone,
        lastMessage: ultimo,
        client: ultimo?.client || null,
        windowOpen,
        windowOpenUntil: ultimoEntrante
          ? new Date(new Date(ultimoEntrante.createdAt).getTime() + 24 * 60 * 60 * 1000).toISOString()
          : null,
      };
    })
    .sort((a, b) => new Date(b.lastMessage?.createdAt) - new Date(a.lastMessage?.createdAt));
}

export const whatsappInboxApi = {
  // Requerimiento: bandeja de conversaciones para que un técnico vea y
  // responda lo que el cliente escribió por WhatsApp.
  conversations: () => {
    if (USE_MOCKS) return mockDelay(buildConversationsFromMock());
    return api.get('/whatsapp/conversations').then((r) => r.data);
  },

  thread: (phone) => {
    if (USE_MOCKS) {
      return mockDelay(
        mockWhatsappMessages
          .filter((m) => m.phone === phone)
          .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
      );
    }
    return api.get(`/whatsapp/conversations/${phone}/messages`).then((r) => r.data);
  },

  reply: (phone, message) => {
    if (USE_MOCKS) {
      const loggedUser = getLoggedUser();
      const msg = {
        id: mockId('wam'),
        phone,
        direction: 'OUTBOUND',
        body: message,
        messageType: 'text',
        sentBy: loggedUser ? { id: loggedUser.id, fullName: loggedUser.fullName } : null,
        createdAt: new Date().toISOString(),
      };
      mockWhatsappMessages.push(msg);
      return mockDelay(msg);
    }
    return api.post(`/whatsapp/conversations/${phone}/reply`, { message }).then((r) => r.data);
  },
};
