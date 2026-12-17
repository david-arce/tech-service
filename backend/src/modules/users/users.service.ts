import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

// Campos seguros a devolver siempre (nunca exponer passwordHash)
const SAFE_USER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  isActive: true,
  createdAt: true,
  lastLoginAt: true,
  role: { select: { id: true, name: true } },
};

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  // Requerimiento 9: creación de usuarios por un administrador
  async create(dto: CreateUserDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Ya existe un usuario con ese correo electrónico');
    }

    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
    if (!role) {
      throw new BadRequestException('El rol especificado no existe');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    return this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        email: dto.email,
        phone: dto.phone,
        roleId: dto.roleId,
        passwordHash,
      },
      select: SAFE_USER_SELECT,
    });
  }

  findAll() {
    return this.prisma.user.findMany({
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: SAFE_USER_SELECT });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }

  // Requerimiento 9: gestión de usuarios y roles por el administrador
  async update(id: string, dto: UpdateUserDto) {
    await this.findOne(id); // valida existencia

    if (dto.roleId) {
      const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
      if (!role) throw new BadRequestException('El rol especificado no existe');
    }

    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: SAFE_USER_SELECT,
    });
  }

  // Desactivar en vez de borrar, para preservar el histórico de órdenes/citas
  // que referencian a este usuario (createdBy, assignedTo, etc.)
  async deactivate(id: string) {
    await this.findOne(id);
    return this.prisma.user.update({
      where: { id },
      data: { isActive: false },
      select: SAFE_USER_SELECT,
    });
  }

  // Borrado DEFINITIVO del usuario. A diferencia de desactivar, esto lo
  // elimina de la base de datos por completo.
  //
  // Solo es posible si el usuario no tiene actividad registrada: las órdenes
  // guardan quién las creó como relación obligatoria, así que borrar un
  // usuario con historial dejaría órdenes huérfanas (y la propia base de
  // datos rechazaría la operación). En ese caso se explica el motivo y se
  // sugiere desactivarlo, que es lo correcto para alguien que ya trabajó.
  async remove(id: string) {
    const user = await this.findOne(id);

    const [ordenesCreadas, ordenesAsignadas, citasAsignadas, seguimientos] = await Promise.all([
      this.prisma.serviceOrder.count({ where: { createdById: id } }),
      this.prisma.serviceOrder.count({ where: { assignedToId: id } }),
      this.prisma.appointment.count({ where: { assignedToId: id } }),
      this.prisma.orderFollowUp.count({ where: { createdById: id } }),
    ]);

    const totalActividad = ordenesCreadas + ordenesAsignadas + citasAsignadas + seguimientos;
    if (totalActividad > 0) {
      throw new BadRequestException(
        `No se puede eliminar a ${user.fullName} porque tiene actividad registrada ` +
          `(${ordenesCreadas} órdenes creadas, ${ordenesAsignadas} asignadas, ` +
          `${citasAsignadas} citas, ${seguimientos} seguimientos). ` +
          'Desactívalo en su lugar: conserva el historial y le impide iniciar sesión.',
      );
    }

    // Sus tokens de sesión se borran en cascada (definido en el schema)
    await this.prisma.user.delete({ where: { id } });
    return { message: `Usuario ${user.fullName} eliminado` };
  }

  async changePassword(id: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) throw new BadRequestException('La contraseña actual no es correcta');

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    return { message: 'Contraseña actualizada correctamente' };
  }

  // Restablecimiento por parte de un ADMIN: a diferencia de changePassword,
  // NO pide la contraseña anterior, porque el administrador no la conoce
  // (ni debe conocerla). Se usa cuando alguien olvida su contraseña.
  //
  // Las sesiones activas de ese usuario se invalidan revocando sus refresh
  // tokens: si alguien más tenía la sesión abierta, queda fuera al cambiarla.
  async resetPassword(id: string, newPassword: string) {
    const user = await this.findOne(id);

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    await this.prisma.refreshToken.updateMany({
      where: { userId: id, revoked: false },
      data: { revoked: true },
    });

    return { message: `Contraseña de ${user.fullName} restablecida` };
  }
}
