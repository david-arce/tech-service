import { PartialType, OmitType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsEnum } from 'class-validator';
import { AppointmentStatus } from '@prisma/client';
import { CreateAppointmentDto } from './create-appointment.dto';

export class UpdateAppointmentDto extends PartialType(CreateAppointmentDto) {
  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;
}
