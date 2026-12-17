import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Laptop,
  ClipboardList,
  History,
  CalendarClock,
  Users,
  Settings,
  Search,
  UserCircle,
  Contact,
  HardDrive,
  FileBarChart,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import Logo from '../common/Logo.jsx';

const links = [
  { to: '/', label: 'Panel', icon: LayoutDashboard, roles: null },
  { to: '/equipos', label: 'Nuevo servicio', icon: Laptop, roles: null },
  { to: '/ordenes', label: 'Órdenes / Tickets', icon: ClipboardList, roles: null },
  { to: '/historial', label: 'Historial', icon: History, roles: null },
  // Visible para todos: los técnicos entran en modo solo lectura
  { to: '/citas', label: 'Citas', icon: CalendarClock, roles: null },
  // Bandeja de WhatsApp: oculta por ahora, aún no se usa. Para reactivarla,
  // descomenta esta línea y las rutas /mensajes en App.jsx.
  // { to: '/mensajes', label: 'Mensajes', icon: MessageCircle, roles: null },
  { to: '/clientes', label: 'Clientes', icon: Contact, roles: null },
  { to: '/equipos-registrados', label: 'Equipos', icon: HardDrive, roles: null },
  { to: '/buscar-equipo', label: 'Buscar por serie', icon: Search, roles: null },
  { to: '/mi-perfil', label: 'Mi perfil', icon: UserCircle, roles: null },
  { to: '/informes', label: 'Informes', icon: FileBarChart, roles: ['ADMIN'] },
  { to: '/usuarios', label: 'Usuarios y roles', icon: Users, roles: ['ADMIN'] },
  { to: '/ajustes', label: 'Ajustes', icon: Settings, roles: ['ADMIN'] },
];

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth();

  const visibleLinks = links.filter((l) => !l.roles || l.roles.includes(user?.role));

  return (
    <>
      {/* Fondo oscuro al abrir el menú en móvil */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed z-40 h-full w-64 transform overflow-hidden bg-brand-900 text-white transition-transform duration-200 ease-in-out md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Textura de circuito de la marca, sutil, al pie del menú */}
        <img
          src="/textures/tex-9-c4.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -left-6 bottom-6 w-72 opacity-[0.12]"
        />
        <div className="relative px-5 py-5">
          {/* Requerimiento: el logo ocupa todo el ancho del panel lateral */}
          <Logo variant="sidebar" size="panel" />
          <button
            className="absolute right-4 top-4 text-brand-100 hover:text-white md:hidden"
            onClick={onClose}
            aria-label="Cerrar menú"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="relative mt-2 flex flex-col gap-1 px-3">
          {visibleLinks.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  isActive
                    ? 'bg-white/10 font-semibold text-white before:absolute before:left-0 before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-accent-500'
                    : 'text-brand-100/80 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  );
}
