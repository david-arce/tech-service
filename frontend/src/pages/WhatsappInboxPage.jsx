import { useEffect, useRef, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import toast from 'react-hot-toast';
import { Send, Building2, User, MessageCircle } from 'lucide-react';
import { whatsappInboxApi } from '../api/whatsappInbox.js';
import { Card } from '../components/common/UI.jsx';

const nombreCliente = (c) =>
  c ? (c.isCompany && c.companyName ? c.companyName : `${c.nombre || ''} ${c.apellidos || ''}`.trim()) : null;

// Requerimiento: que un técnico pueda ver lo que un cliente respondió por
// WhatsApp (por ejemplo, a una confirmación automática) y contestarle desde
// la misma app, usando el mismo número conectado a la API de Meta.
//
// Nota importante que también se explica en la interfaz: por las reglas de
// WhatsApp, solo se puede responder con texto libre dentro de las 24h
// siguientes a que el cliente escribió. Fuera de esa ventana, hace falta
// una plantilla aprobada (las automáticas del sistema ya la usan).
export default function WhatsappInboxPage() {
  const [conversations, setConversations] = useState([]);
  const [selectedPhone, setSelectedPhone] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => whatsappInboxApi.conversations().then(setConversations).finally(() => setLoading(false));

  useEffect(() => {
    load();
    // Se refresca cada 20s para que los mensajes nuevos aparezcan sin
    // necesidad de recargar la página manualmente.
    const interval = setInterval(load, 20000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = conversations.find((c) => c.phone === selectedPhone);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="section-title">Mensajes de WhatsApp</h1>
        <p className="mt-1 text-sm text-gray-500">
          Respuestas de tus clientes a las confirmaciones automáticas del sistema.
        </p>
      </div>

      <Card className="grid gap-0 overflow-hidden p-0 md:grid-cols-[300px,1fr]" style={{ height: '65vh' }}>
        {/* Lista de conversaciones */}
        <div className="flex flex-col border-r border-gray-100">
          <div className="border-b px-4 py-3 text-xs font-semibold uppercase text-gray-400">
            Conversaciones {conversations.length > 0 && `(${conversations.length})`}
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <p className="px-4 py-6 text-sm text-gray-400">Cargando...</p>
            ) : conversations.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400">
                Aún no hay mensajes. Aparecerán aquí cuando un cliente responda por WhatsApp.
              </p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.phone}
                  onClick={() => setSelectedPhone(c.phone)}
                  className={`flex w-full flex-col gap-0.5 border-b border-gray-50 px-4 py-3 text-left transition-colors ${
                    selectedPhone === c.phone ? 'bg-brand-50' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate text-sm font-medium text-gray-800">
                      {c.client?.isCompany ? (
                        <Building2 size={13} className="shrink-0 text-accent-600" />
                      ) : (
                        <User size={13} className="shrink-0 text-gray-400" />
                      )}
                      {nombreCliente(c.client) || c.phone}
                    </span>
                    {c.windowOpen && (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">
                        Puede responder
                      </span>
                    )}
                  </div>
                  <span className="truncate text-xs text-gray-500">{c.lastMessage?.body}</span>
                  <span className="text-[10px] text-gray-400">
                    {new Date(c.lastMessage?.createdAt).toLocaleString('es-CO')}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Hilo de la conversación seleccionada */}
        <div className="flex flex-col">
          {selected ? (
            <ConversationThread conversation={selected} onReplied={load} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-gray-400">
              <MessageCircle size={32} />
              <p className="text-sm">Selecciona una conversación para ver los mensajes</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function ConversationThread({ conversation, onReplied }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    whatsappInboxApi.thread(conversation.phone).then((data) => {
      setMessages(data);
      setLoading(false);
    });
  }, [conversation.phone]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const sent = await whatsappInboxApi.reply(conversation.phone, text.trim());
      setMessages((prev) => [...prev, sent]);
      setText('');
      onReplied();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo enviar el mensaje');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="border-b px-4 py-3">
        <p className="font-medium text-gray-900">{nombreCliente(conversation.client) || conversation.phone}</p>
        <p className="text-xs text-gray-500">{conversation.phone}</p>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {loading ? (
          <p className="text-sm text-gray-400">Cargando mensajes...</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.direction === 'OUTBOUND' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                  m.direction === 'OUTBOUND' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-800'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className={`mt-1 text-[10px] ${m.direction === 'OUTBOUND' ? 'text-brand-100' : 'text-gray-400'}`}>
                  {m.sentBy ? `${m.sentBy.fullName} · ` : ''}
                  {new Date(m.createdAt).toLocaleString('es-CO')}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t px-4 py-3">
        {!conversation.windowOpen && (
          <p className="mb-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
            Han pasado más de 24h desde que el cliente escribió. Solo se le puede volver a contactar con una
            plantilla aprobada (las automáticas del sistema), no con texto libre.
          </p>
        )}
        <form onKeyDown={preventEnterSubmit} onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={conversation.windowOpen ? 'Escribe una respuesta...' : 'Fuera de la ventana de 24h'}
            disabled={!conversation.windowOpen || sending}
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-gray-50 disabled:text-gray-400"
          />
          <button
            type="submit"
            disabled={!conversation.windowOpen || sending || !text.trim()}
            className="flex items-center justify-center rounded-lg bg-brand-700 px-4 text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </>
  );
}
