import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './jwt-payload.interface';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  // Requerimiento 1: módulo de inicio de sesión seguro con autenticación
  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { role: true },
    });

    // Mensaje genérico a propósito: no revelar si fue el email o la contraseña
    // lo que falló, para no facilitar ataques de enumeración de usuarios.
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.generateTokens({
      sub: user.id,
      email: user.email,
      role: user.role.name,
      fullName: user.fullName,
    });
  }

  // Genera un par de tokens: access token (corta duración) y refresh token (larga duración)
  private async generateTokens(payload: JwtPayload) {
    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get('JWT_SECRET'),
      expiresIn: this.configService.get('JWT_EXPIRES_IN', '15m'),
    });

    const refreshTokenValue = uuidv4();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 días de validez

    await this.prisma.refreshToken.create({
      data: {
        token: refreshTokenValue,
        userId: payload.sub,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken: refreshTokenValue,
      user: {
        id: payload.sub,
        email: payload.email,
        fullName: payload.fullName,
        role: payload.role,
      },
    };
  }

  // Permite obtener un nuevo access token sin pedir contraseña de nuevo
  async refresh(refreshTokenValue: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshTokenValue },
      include: { user: { include: { role: true } } },
    });

    if (!stored || stored.revoked || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }

    // Rotación: se revoca el token usado y se emite uno nuevo
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revoked: true },
    });

    return this.generateTokens({
      sub: stored.user.id,
      email: stored.user.email,
      role: stored.user.role.name,
      fullName: stored.user.fullName,
    });
  }

  async logout(refreshTokenValue: string) {
    await this.prisma.refreshToken.updateMany({
      where: { token: refreshTokenValue },
      data: { revoked: true },
    });
    return { message: 'Sesión cerrada correctamente' };
  }
}
