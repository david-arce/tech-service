import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Guard reutilizable: se aplica con @UseGuards(JwtAuthGuard) en cualquier controlador.
// Usa la estrategia 'jwt' registrada en JwtStrategy (auth/strategies/jwt.strategy.ts).
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
