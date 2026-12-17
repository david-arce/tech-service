import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import EquipmentIntakePage from './pages/EquipmentIntakePage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import OrderDetailPage from './pages/OrderDetailPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import AppointmentsPage from './pages/AppointmentsPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import MyProfilePage from './pages/MyProfilePage.jsx';
import EquipmentSearchPage from './pages/EquipmentSearchPage.jsx';
import ClientsPage from './pages/ClientsPage.jsx';
import EquipmentPage from './pages/EquipmentPage.jsx';
// Bandeja de WhatsApp desactivada por ahora; el import se reactiva junto
// con sus rutas más abajo.
// import WhatsappInboxPage from './pages/WhatsappInboxPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import AppointmentBookingPublicPage from './pages/AppointmentBookingPublicPage.jsx';
import OrderTrackingPublicPage from './pages/OrderTrackingPublicPage.jsx';
import WelcomePage from './pages/WelcomePage.jsx';

// Un solo despliegue de Railway responde en varios dominios, y cada uno
// muestra una parte distinta de la aplicación:
//
//   portal.tekiosoluciones.com  → cara pública para el CLIENTE:
//                                 agendar cita y consultar su servicio
//   panel.tekiosoluciones.com   → panel interno para el PERSONAL:
//                                 login, dashboard y toda la operación
//   www.tekiosoluciones.com     → portada temporal. El dominio principal
//                                 queda RESERVADO para el futuro sitio
//                                 institucional; ya no sirve el panel.
//
// Ambos dominios son configurables por variable de entorno para no depender
// del dominio final escrito a mano en el código.
// Normaliza un dominio para que la comparación no falle por diferencias
// triviales de configuración: espacios sobrantes, mayúsculas, comillas
// literales pegadas al pegar el valor, un https:// de más, o una barra final.
// Sin esto, cualquiera de esos detalles hacía que el subdominio no se
// reconociera y la app cayera silenciosamente al árbol equivocado.
const normalizeHost = (value) =>
  (value || '')
    .trim()
    .toLowerCase()
    .replace(/^["']|["']$/g, '')
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');

const CLIENT_PORTAL_HOST = normalizeHost(import.meta.env.VITE_CLIENT_PORTAL_DOMAIN) || 'portal.tekiosoluciones.com';
const STAFF_PANEL_HOST = normalizeHost(import.meta.env.VITE_STAFF_PANEL_DOMAIN) || 'panel.tekiosoluciones.com';

const currentHost = () => normalizeHost(typeof window !== 'undefined' ? window.location.hostname : '');

// DESARROLLO LOCAL: en localhost no hay subdominios, así que la separación
// por dominio se desactiva y se sirve la aplicación COMPLETA (portal del
// cliente + panel del personal) desde un mismo origen. Así se pueden probar
// todas las pantallas sin montar dominios falsos ni tocar el archivo hosts.
//
// Se puede forzar un modo concreto durante el desarrollo con la variable
// VITE_FORCE_APP_MODE ("portal", "panel" o "main"), útil para revisar cómo
// se ve cada dominio por separado sin desplegar.
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'];
const isLocalhost = () => LOCAL_HOSTS.includes(currentHost()) || currentHost().endsWith('.local');

// Modo forzado para previsualizar un dominio concreto durante el desarrollo
// ("portal", "panel", "main" o "full"). Ver el selector en App(), al final.
const forcedMode = import.meta.env.VITE_FORCE_APP_MODE;

const isClientPortal = () => currentHost() === CLIENT_PORTAL_HOST;
const isStaffPanel = () => currentHost() === STAFF_PANEL_HOST;
const isFullApp = () => forcedMode === 'full' || isLocalhost();

// En portal.tekiosoluciones.com SOLO existen estas dos rutas públicas:
// agendar cita y consultar el estado del servicio. Cualquier otra dirección
// (incluido /login o /ordenes) redirige de vuelta al formulario: ese
// subdominio es exclusivamente la puerta de entrada del cliente, no una
// forma alterna de llegar al panel interno.
//
// Aviso importante: esto es una restricción de NAVEGACIÓN en el frontend,
// pensada para que el subdominio se vea y se comporte como un sitio
// dedicado. No reemplaza el control de acceso real, que sigue viviendo en
// el backend (JwtAuthGuard/RolesGuard) — alguien que conozca las rutas
// internas y tenga sesión iniciada seguiría sin poder hacer nada sin pasar
// esos guardias del servidor.
function ClientPortalRoutes() {
  return (
    <Routes>
      <Route path="/agendar-cita" element={<AppointmentBookingPublicPage />} />
      <Route path="/seguimiento" element={<OrderTrackingPublicPage />} />

      {/* Un empleado que llegue aquí por costumbre va al panel, su dominio */}
      <Route
        path="/login"
        element={<ExternalRedirect to={`https://${STAFF_PANEL_HOST}/login`} />}
      />
      {/* La raíz del portal lleva directo a agendar cita, que es la acción
          más común; el cliente que quiere consultar estado ve el enlace a
          "seguimiento" dentro del propio formulario. */}
      <Route path="/" element={<Navigate to="/agendar-cita" replace />} />
      <Route path="*" element={<Navigate to="/agendar-cita" replace />} />
    </Routes>
  );
}

// En panel.tekiosoluciones.com vive el panel interno completo. Las páginas
// públicas de cliente (agendar cita, seguimiento) NO se exponen aquí: si
// alguien las pide, se le redirige al portal del cliente, que es su lugar.
// Así cada dominio tiene un propósito claro y sin solapamiento.
function StaffPanelRoutes() {
  const portalUrl = `https://${CLIENT_PORTAL_HOST}`;

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      {/* Las rutas de cliente no pertenecen a este dominio: se envía al
          portal, usando redirección del navegador porque es otro host. */}
      <Route
        path="/agendar-cita"
        element={<ExternalRedirect to={`${portalUrl}/agendar-cita`} />}
      />
      <Route
        path="/seguimiento"
        element={<ExternalRedirect to={`${portalUrl}/seguimiento`} />}
      />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/equipos" element={<EquipmentIntakePage />} />
        <Route path="/ordenes" element={<OrdersPage />} />
        <Route path="/ordenes/:id" element={<OrderDetailPage />} />
        <Route path="/historial" element={<HistoryPage />} />
        <Route path="/citas" element={<AppointmentsPage />} />
        <Route path="/buscar-equipo" element={<EquipmentSearchPage />} />
        <Route path="/clientes" element={<ClientsPage />} />
        <Route path="/equipos-registrados" element={<EquipmentPage />} />
        {/* Bandeja de WhatsApp: desactivada por ahora (ver Sidebar.jsx) */}
        {/* <Route path="/mensajes" element={<WhatsappInboxPage />} /> */}
        <Route path="/mi-perfil" element={<MyProfilePage />} />

        {/* Solo el rol ADMIN accede a gestión de usuarios, informes y ajustes */}
        <Route
          path="/usuarios"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/informes"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ajustes"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Cualquier ruta desconocida vuelve al dashboard */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// Redirección a OTRO dominio. No se puede usar <Navigate> porque React
// Router solo navega dentro de la misma aplicación/host.
function ExternalRedirect({ to }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);
  return null;
}

// Dominio principal (www.tekiosoluciones.com): RESERVADO para el futuro
// sitio institucional. Por ahora muestra solo una portada que encamina a
// clientes y personal a sus respectivos subdominios; el panel interno YA NO
// se sirve desde aquí.
function MainDomainRoutes() {
  return (
    <Routes>
      <Route path="/" element={<WelcomePage portalHost={CLIENT_PORTAL_HOST} panelHost={STAFF_PANEL_HOST} />} />

      {/* Las páginas de cliente y el login viven en sus propios subdominios.
          Si alguien llega aquí con una de esas rutas (un enlace viejo, un
          marcador guardado), se le redirige en vez de mostrarle un 404. */}
      <Route path="/agendar-cita" element={<ExternalRedirect to={`https://${CLIENT_PORTAL_HOST}/agendar-cita`} />} />
      <Route path="/seguimiento" element={<ExternalRedirect to={`https://${CLIENT_PORTAL_HOST}/seguimiento`} />} />
      <Route path="/login" element={<ExternalRedirect to={`https://${STAFF_PANEL_HOST}/login`} />} />

      {/* Cualquier ruta del panel interno (marcadores antiguos incluidos)
          se envía al subdominio del panel, conservando la ruta pedida. */}
      <Route path="*" element={<PanelPathRedirect panelHost={STAFF_PANEL_HOST} />} />
    </Routes>
  );
}

// Manda al panel conservando la ruta que el usuario pidió. Sirve para que
// un marcador viejo como www.../ordenes/123 termine en panel.../ordenes/123
// en vez de perderse en la portada.
function PanelPathRedirect({ panelHost }) {
  const { pathname, search } = useLocation();
  return <ExternalRedirect to={`https://${panelHost}${pathname}${search}`} />;
}

// Aplicación COMPLETA en un solo origen: portal del cliente y panel del
// personal conviviendo, sin la separación por dominio. Es lo que se usa en
// desarrollo local (ver isFullApp), donde no hay subdominios disponibles.
function FullAppRoutes() {
  return (
    <Routes>
      {/* Rutas públicas: NO requieren login */}
      <Route path="/agendar-cita" element={<AppointmentBookingPublicPage />} />
      <Route path="/seguimiento" element={<OrderTrackingPublicPage />} />

      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/equipos" element={<EquipmentIntakePage />} />
        <Route path="/ordenes" element={<OrdersPage />} />
        <Route path="/ordenes/:id" element={<OrderDetailPage />} />
        <Route path="/historial" element={<HistoryPage />} />
        <Route path="/citas" element={<AppointmentsPage />} />
        <Route path="/buscar-equipo" element={<EquipmentSearchPage />} />
        <Route path="/clientes" element={<ClientsPage />} />
        <Route path="/equipos-registrados" element={<EquipmentPage />} />
        {/* Bandeja de WhatsApp: desactivada por ahora (ver Sidebar.jsx) */}
        {/* <Route path="/mensajes" element={<WhatsappInboxPage />} /> */}
        <Route path="/mi-perfil" element={<MyProfilePage />} />

        {/* Solo el rol ADMIN accede a gestión de usuarios, informes y ajustes */}
        <Route
          path="/usuarios"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/informes"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ajustes"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Vista previa de la portada del dominio principal, para poder
          revisarla en local sin desplegar */}
      <Route
        path="/bienvenida"
        element={<WelcomePage portalHost={CLIENT_PORTAL_HOST} panelHost={STAFF_PANEL_HOST} />}
      />
    </Routes>
  );
}

export default function App() {
  // Modo forzado por variable de entorno, para previsualizar en local cómo
  // se comporta cada dominio sin necesidad de desplegar.
  if (forcedMode === 'portal') return <ClientPortalRoutes />;
  if (forcedMode === 'panel') return <StaffPanelRoutes />;
  if (forcedMode === 'main') return <MainDomainRoutes />;

  // En local (sin modo forzado) se sirve todo junto, para poder probar
  // cualquier pantalla sin montar subdominios.
  if (isFullApp()) return <FullAppRoutes />;

  // En producción, cada dominio muestra su parte de la aplicación
  if (isClientPortal()) return <ClientPortalRoutes />;
  if (isStaffPanel()) return <StaffPanelRoutes />;
  return <MainDomainRoutes />;
}
