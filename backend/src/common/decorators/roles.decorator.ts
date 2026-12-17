import { SetMetadata } from '@nestjs/common';
import { RoleName } from '@prisma/client';

export const ROLES_KEY = 'roles';

// Uso: @Roles(RoleName.ADMIN) sobre un método de controlador
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);
