import { useEffect, useState } from 'react';
import { preventEnterSubmit } from '../utils/forms.js';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { usersApi, rolesApi } from '../api/users.js';
import { ordersApi } from '../api/orders.js';
import { Card, Input, Select, Button, Modal } from '../components/common/UI.jsx';

// Requerimiento 9: creación y gestión de usuarios por un administrador,
// incluyendo gestión de roles y visibilidad de qué órdenes toma cada usuario.
export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [ordersModalUser, setOrdersModalUser] = useState(null);
  // Requerimiento: editar nombre/correo/rol y restablecer contraseña
  const [editUser, setEditUser] = useState(null);

  const loadData = () => Promise.all([usersApi.list(), rolesApi.list()]).then(([u, r]) => {
    setUsers(u);
    setRoles(r);
  });

  useEffect(() => {
    loadData().finally(() => setLoading(false));
  }, []);

  const handleDeactivate = async (id) => {
    if (!confirm('¿Desactivar este usuario? No podrá iniciar sesión.')) return;
    await usersApi.deactivate(id);
    toast.success('Usuario desactivado');
    loadData();
  };

  // Borrado DEFINITIVO, distinto de desactivar. El backend lo rechaza si el
  // usuario tiene actividad registrada (órdenes, citas, seguimientos) y
  // explica por qué — ese mensaje se muestra tal cual al usuario.
  const handleDelete = async (u) => {
    const confirmado = window.confirm(
      `¿Eliminar definitivamente a ${u.fullName}?\n\n` +
        'Esta acción NO se puede deshacer.\n\n' +
        'Si este usuario ya trabajó en órdenes o citas, no podrá eliminarse: ' +
        'en ese caso desactívalo, que conserva el historial y le impide entrar.',
    );
    if (!confirmado) return;

    try {
      await usersApi.remove(u.id);
      toast.success('Usuario eliminado');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo eliminar el usuario');
    }
  };

  const handleRoleChange = async (userId, roleId) => {
    await usersApi.update(userId, { roleId });
    toast.success('Rol actualizado');
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Usuarios y roles</h1>
          <p className="text-sm text-gray-500">Crea usuarios, asigna roles y revisa qué órdenes gestiona cada uno</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>+ Nuevo usuario</Button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Correo</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">Cargando...</td></tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{u.fullName}</td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <Select
                      className="w-40"
                      defaultValue={u.role.id}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-4 py-3">
                    <span className={u.isActive ? 'text-emerald-600' : 'text-gray-400'}>
                      {u.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3 space-x-3 whitespace-nowrap">
                    <button onClick={() => setOrdersModalUser(u)} className="text-sm text-brand-700 hover:underline">
                      Ver órdenes
                    </button>
                    <button onClick={() => setEditUser(u)} className="text-sm text-brand-700 hover:underline">
                      Editar
                    </button>
                    {u.isActive && (
                      <button onClick={() => handleDeactivate(u.id)} className="text-sm text-amber-600 hover:underline">
                        Desactivar
                      </button>
                    )}
                    <button onClick={() => handleDelete(u)} className="text-sm text-red-600 hover:underline">
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <NewUserModal
        open={modalOpen}
        roles={roles}
        onClose={() => setModalOpen(false)}
        onCreated={() => { setModalOpen(false); loadData(); }}
      />

      <UserOrdersModal user={ordersModalUser} onClose={() => setOrdersModalUser(null)} />

      <EditUserModal
        user={editUser}
        roles={roles}
        onClose={() => setEditUser(null)}
        onSaved={() => { setEditUser(null); loadData(); }}
      />
    </div>
  );
}

function NewUserModal({ open, roles, onClose, onCreated }) {
  const [form, setForm] = useState({ fullName: '', email: '', password: '', roleId: '', phone: '' });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await usersApi.create(form);
      toast.success('Usuario creado correctamente');
      onCreated();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo crear el usuario');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Nuevo usuario">
      <form onKeyDown={preventEnterSubmit} onSubmit={handleSubmit} className="space-y-4">
        <Input label="Nombre completo" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        <Input
          label="Correo electrónico"
          type="email"
          required
          autoComplete="off"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <Input
          label="Contraseña"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <Select label="Rol" required value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
          <option value="">Selecciona un rol</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
        <Input label="Teléfono (opcional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Creando...' : 'Crear usuario'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Requerimiento 9: "el admin pueda ver qué pedidos toma el usuario y los pueda gestionar"
function UserOrdersModal({ user, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      setLoading(true);
      ordersApi.byUser(user.id).then(setOrders).finally(() => setLoading(false));
    }
  }, [user]);

  return (
    <Modal open={!!user} onClose={onClose} title={`Órdenes de ${user?.fullName || ''}`}>
      {loading ? (
        <p className="text-sm text-gray-500">Cargando...</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-gray-500">Este usuario no tiene órdenes registradas.</p>
      ) : (
        <ul className="space-y-2">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center justify-between border-b pb-2 text-sm last:border-0">
              <Link to={`/ordenes/${o.id}`} className="font-medium text-brand-700 hover:underline">
                {o.orderNumber}
              </Link>
              <span className="text-gray-500">{o.client?.nombre} {o.client?.apellidos}</span>
              <span className="text-gray-400">{o.status}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

// Requerimiento: editar los datos de un usuario y, por separado,
// restablecer su contraseña.
//
// El restablecimiento va en su propia sección (no como un campo más del
// formulario) porque es una acción distinta: no requiere la contraseña
// anterior, invalida las sesiones activas de esa persona, y no debería
// dispararse por accidente al corregir un nombre mal escrito.
function EditUserModal({ user, roles, onClose, onSaved }) {
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', roleId: '' });
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({
      fullName: user.fullName || '',
      email: user.email || '',
      phone: user.phone || '',
      roleId: user.role?.id || '',
    });
    setNewPassword('');
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await usersApi.update(user.id, form);
      toast.success('Usuario actualizado');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo actualizar el usuario');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 8) {
      toast.error('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    const confirmado = window.confirm(
      `¿Restablecer la contraseña de ${user.fullName}?\n\n` +
        'Sus sesiones activas se cerrarán y deberá entrar con la contraseña nueva.',
    );
    if (!confirmado) return;

    setResetting(true);
    try {
      await usersApi.resetPassword(user.id, newPassword);
      toast.success('Contraseña restablecida');
      setNewPassword('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo restablecer la contraseña');
    } finally {
      setResetting(false);
    }
  };

  return (
    <Modal open={Boolean(user)} onClose={onClose} title={`Editar: ${user?.fullName || ''}`}>
      <form onKeyDown={preventEnterSubmit} onSubmit={handleSave} className="space-y-4">
        <Input
          label="Nombre completo"
          required
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
        />
        <Input
          label="Correo electrónico"
          type="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <Input
          label="Teléfono"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <Select
          label="Rol"
          value={form.roleId}
          onChange={(e) => setForm({ ...form, roleId: e.target.value })}
        >
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </Select>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar cambios'}</Button>
        </div>
      </form>

      <div className="mt-6 border-t border-gray-100 pt-5">
        <h3 className="mb-1 font-heading text-sm font-semibold text-gray-900">Restablecer contraseña</h3>
        <p className="mb-3 text-xs text-gray-500">
          Se asigna una contraseña nueva sin necesidad de conocer la anterior. Las sesiones
          activas de este usuario se cerrarán.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label="Contraseña nueva"
            type="password"
            minLength={8}
            autoComplete="new-password"
            className="min-w-[220px] flex-1"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={resetting || !newPassword}
            onClick={handleResetPassword}
          >
            {resetting ? 'Restableciendo...' : 'Restablecer'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
