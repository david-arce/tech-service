// Requerimiento: además de los técnicos, los administradores también pueden
// recibir órdenes y citas (incluso asignárselas a sí mismos). Esta función
// arma la lista del selector de "Técnico asignado" en un solo lugar para que
// todas las pantallas muestren lo mismo.
export const ASSIGNABLE_ROLES = ['TECNICO', 'ADMIN'];

export function assignableUsers(allUsers = [], currentUserId) {
  return allUsers
    .filter((u) => u.isActive && ASSIGNABLE_ROLES.includes(u.role?.name))
    .sort((a, b) => {
      // Técnicos primero, luego administradores; dentro de cada grupo, por nombre
      if (a.role.name !== b.role.name) return a.role.name === 'TECNICO' ? -1 : 1;
      return a.fullName.localeCompare(b.fullName, 'es');
    })
    .map((u) => ({
      ...u,
      assignLabel:
        u.id === currentUserId
          ? `${u.fullName} (yo)`
          : u.role.name === 'ADMIN'
            ? `${u.fullName} (Admin)`
            : u.fullName,
    }));
}
