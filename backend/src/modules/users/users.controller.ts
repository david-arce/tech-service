import { Body, Controller, Get, Post, Patch, Delete, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard) // toda la ruta requiere estar autenticado
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  // Solo el ADMIN puede crear usuarios (Requerimiento 9)
  @Post()
  @Roles(RoleName.ADMIN)
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  // Solo el ADMIN puede ver el listado completo de usuarios
  @Get()
  @Roles(RoleName.ADMIN)
  findAll() {
    return this.usersService.findAll();
  }

  @Get(':id')
  @Roles(RoleName.ADMIN)
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  // Actualizar datos y/o rol de un usuario (Requerimiento 9: gestión de roles)
  @Patch(':id')
  @Roles(RoleName.ADMIN)
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleName.ADMIN)
  deactivate(@Param('id') id: string) {
    return this.usersService.deactivate(id);
  }

  // Borrado DEFINITIVO, distinto de desactivar. Solo procede si el usuario
  // no tiene actividad registrada; si la tiene, el servicio responde
  // explicando por qué y sugiriendo desactivarlo.
  @Delete(':id/permanent')
  @Roles(RoleName.ADMIN)
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }

  // Cualquier usuario autenticado puede cambiar SU PROPIA contraseña
  @Patch('me/password')
  changeMyPassword(@CurrentUser() user: JwtPayload, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(user.sub, dto);
  }

  // Un ADMIN restablece la contraseña de OTRO usuario, sin conocer la
  // anterior (caso típico: alguien la olvidó). Invalida sus sesiones activas.
  @Patch(':id/password')
  @Roles(RoleName.ADMIN)
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.usersService.resetPassword(id, dto.newPassword);
  }
}
