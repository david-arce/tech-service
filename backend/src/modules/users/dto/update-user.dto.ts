import { PartialType, OmitType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

// Omitimos password: el cambio de contraseña se maneja en un endpoint aparte
// por seguridad (evita que se sobreescriba accidentalmente en un PATCH genérico).
export class UpdateUserDto extends PartialType(OmitType(CreateUserDto, ['password'] as const)) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
