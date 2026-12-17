import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search } from 'lucide-react';
import { ordersApi } from '../api/orders.js';
import { Card, Input, Button } from '../components/common/UI.jsx';
import OrderStatusBar from '../components/common/OrderStatusBar.jsx';
import Logo from '../components/common/Logo.jsx';

// Requerimiento 1: barra de estado del servicio/equipo para que el cliente
// pueda consultar el avance, sin necesidad de login.
export default function OrderTrackingPublicPage() {
  // Si se llega desde el QR del ticket, la orden y el teléfono ya vienen en
  // la URL (?orderNumber=...&phone=...): se autocompleta y se consulta de
  // una vez, sin que el cliente tenga que escribir nada.
  const [searchParams] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(searchParams.get('orderNumber') || '');
  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const buscar = async (num, tel) => {
    setLoading(true);
    setSearched(true);
    try {
      const data = await ordersApi.track(num.trim(), tel.trim());
      setOrder(data);
    } catch (err) {
      setOrder(null);
      toast.error(err.response?.data?.message || 'No encontramos esa orden');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const num = searchParams.get('orderNumber');
    const tel = searchParams.get('phone');
    if (num && tel) buscar(num, tel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    buscar(orderNumber, phone);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-900 px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.06] tex-dots-light" />
      <img
        src="/textures/tex-9-c4.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-10 w-[480px] opacity-20"
      />

      <Card className="relative w-full max-w-lg border-0 shadow-card-hover">
        <div className="mb-5 flex justify-center">
          <Logo variant="login" size="login" />
        </div>
        <h1 className="mb-1 text-lg font-bold text-gray-900">Consulta el estado de tu equipo</h1>
        <p className="mb-6 text-sm text-gray-500">Ingresa tu número de orden y el teléfono con el que lo registraste.</p>

        <form onKeyDown={preventEnterSubmit} onSubmit={handleSearch} className="space-y-4">
          <Input label="Número de orden" required placeholder="Ej: OS-2026-0001" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
          <Input label="Teléfono registrado" required placeholder="Ej: 3001234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Button type="submit" className="w-full" disabled={loading}>
            <Search size={16} />
            {loading ? 'Buscando...' : 'Consultar estado'}
          </Button>
        </form>

        {order && (
          <div className="mt-8 space-y-5 border-t border-gray-100 pt-6">
            <div>
              <p className="text-sm text-gray-500">Orden</p>
              <p className="font-semibold text-gray-900">{order.orderNumber}</p>
            </div>
            {order.equipment && (
              <div>
                <p className="text-sm text-gray-500">Equipo</p>
                <p className="text-gray-800">{order.equipment.brand} {order.equipment.model}</p>
              </div>
            )}
            <OrderStatusBar status={order.status} />
            <p className="text-xs text-gray-400">
              Última actualización: {new Date(order.statusHistory[order.statusHistory.length - 1]?.changedAt).toLocaleString('es-CO')}
            </p>
          </div>
        )}

        {searched && !order && !loading && (
          <p className="mt-6 text-center text-sm text-gray-400">No encontramos una orden con esos datos.</p>
        )}
      </Card>
    </div>
  );
}
