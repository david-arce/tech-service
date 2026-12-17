import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, Input, Card } from '../components/common/UI.jsx';
import Logo from '../components/common/Logo.jsx';

// Requerimiento 1: módulo de inicio de sesión seguro con autenticación
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-900 px-4">
      {/* Texturas de circuito de la marca como decoración del fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07] tex-dots-light"
      />
      <img
        src="/textures/tex-9-c4.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-16 w-[520px] opacity-20"
      />
      <img
        src="/textures/tex-4-c3.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 bottom-12 w-[560px] opacity-25"
      />

      <Card className="relative w-full max-w-sm border-0 shadow-card-hover">
        <div className="mb-6 flex flex-col items-center gap-4">
          {/* Solo el logo: el nombre de la empresa ya viene en la imagen */}
          <Logo variant="login" size="login" />
          <p className="text-center text-sm text-gray-500">Ingresa con tu cuenta de empresa</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Correo electrónico"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tucorreo@empresa.com"
          />
          <Input
            label="Contraseña"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Ingresando...' : 'Iniciar sesión'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
