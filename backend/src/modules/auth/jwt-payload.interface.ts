import { RoleName } from '@prisma/client';

// Estructura de datos que viaja dentro del access token JWT.
// Se adjunta a request.user después de pasar por JwtAuthGuard.
export interface JwtPayload {
  sub: string; // id del usuario
  email: string;
  role: RoleName;
  fullName: string;
}
