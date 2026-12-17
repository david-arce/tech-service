import { CalendarClock, Search, LogIn } from 'lucide-react';
import Logo from '../components/common/Logo.jsx';

// Página de bienvenida del dominio principal (www.tekiosoluciones.com).
//
// Es un MARCADOR DE POSICIÓN temporal: el dominio principal queda reservado
// para el futuro sitio institucional de la empresa. Mientras tanto, en vez
// de dejarlo vacío o servir el panel interno, se muestra esta portada que
// encamina a cada visitante a donde le corresponde:
//   - clientes  → portal.tekiosoluciones.com
//   - personal  → panel.tekiosoluciones.com
//
// Cuando exista el sitio institucional, este componente se reemplaza por él
// (o el dominio se apunta a otro servicio) sin tocar nada más de la app.
export default function WelcomePage({ portalHost, panelHost }) {
  const portalUrl = `https://${portalHost}`;
  const panelUrl = `https://${panelHost}`;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-900 px-4 py-10">
      {/* Texturas de circuito de la marca */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.06] tex-dots-light" />
      <img
        src="/textures/tex-9-c4.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-10 w-[480px] opacity-20"
      />
      <img
        src="/textures/tex-4-c3.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 bottom-8 w-[520px] opacity-25"
      />

      <div className="relative w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <Logo variant="login" size="login" />
        </div>

        {/* Franja de líneas del manual de marca, como acento sobre el título */}
        <div aria-hidden="true" className="brand-divider mx-auto mb-5 max-w-[180px] opacity-40" />

        <h1 className="mb-2 font-display text-2xl font-semibold text-white">Servicio técnico especializado</h1>
        <p className="mb-8 text-sm text-brand-100/70">
          Mantenimiento de computadores, impresoras y sistemas de videovigilancia.
        </p>

        <div className="space-y-3">
          <a
            href={`${portalUrl}/agendar-cita`}
            className="flex items-center justify-center gap-2 rounded-xl bg-accent-500 px-5 py-3.5 font-medium text-white shadow-sm transition-colors hover:bg-accent-600"
          >
            <CalendarClock size={18} />
            Agendar una cita
          </a>

          <a
            href={`${portalUrl}/seguimiento`}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 font-medium text-white transition-colors hover:bg-white/10"
          >
            <Search size={18} />
            Consultar mi servicio
          </a>
        </div>

        {/* Acceso del personal, deliberadamente discreto: no es la acción
            principal de esta página, que está pensada para clientes. */}
        <a
          href={`${panelUrl}/login`}
          className="mt-8 inline-flex items-center gap-1.5 text-xs text-brand-100/50 transition-colors hover:text-brand-100"
        >
          <LogIn size={13} />
          Acceso para personal
        </a>
      </div>
    </div>
  );
}
