import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Restablecimiento hecho por un ADMIN. A diferencia de ChangePasswordDto,
// no incluye la contraseña actual: el administrador no la conoce, y ese es
// justamente el caso de uso (un usuario que la olvidó).
export class ResetPasswordDto {
  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  newPassword: string;
}
