import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Navbar from './Navbar.jsx';
import OverdueAlert from './OverdueAlert.jsx';

// Requerimiento 7: estructura responsive -> sidebar colapsable en móvil,
// contenido en columna única en pantallas pequeñas y en grid en escritorio
// (cada página decide su propio grid interno).
export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex flex-1 flex-col overflow-hidden">
        <Navbar onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {/* Alerta de servicios pendientes que superaron el tiempo límite */}
          <OverdueAlert />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
