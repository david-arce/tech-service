import { IsUUID, IsDateString, IsString, IsOptional, IsInt, Min, IsEmail, IsNumber } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

// Usado tanto por el formulario interno (personal de la empresa) como por
// el endpoint público (ver PublicCreateAppointmentDto, que reutiliza estos
// mismos campos de contacto sin exigir autenticación).
export class CreateAppointmentDto {
  @ApiProperty({ required: false, description: 'Si ya existe el cliente en el sistema, se puede enlazar directamente' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiProperty({ example: '1020304050', description: 'Cédula/documento de identidad de quien agenda' })
  @IsString()
  documento: string;

  @ApiProperty({ example: 'María' })
  @IsString()
  contactName: string;

  @ApiProperty({ required: false, example: 'González Pérez' })
  @IsOptional()
  @IsString()
  contactLastName?: string;

  @ApiProperty({ example: '3001234567' })
  @IsString()
  contactPhone: string;

  @ApiProperty({ required: false })
  // Los inputs vacíos del formulario mandan '' (no undefined): sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEmail()
  // termina validando una cadena vacía, rechazándola con 400.
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  // Tipo de SERVICIO solicitado (antes era tipo de computador).
  // Es texto libre porque los tipos son una lista dinámica en BD.
  @ApiProperty({ required: false, example: 'Mantenimiento de PC' })
  @IsOptional()
  @IsString()
  serviceTypeName?: string;

  @ApiProperty({ example: 'El computador no enciende desde ayer' })
  @IsString()
  problemDescription: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({ required: false, description: 'Nombre de la ciudad (ver GET /settings/cities)' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty({ required: false, description: 'Valor del servicio a domicilio, cuando aplique' })
  @IsOptional()
  @IsNumber()
  homeServiceFee?: number;

  // Modalidad elegida en el formulario público: "Domicilio", "Presencial", etc.
  // Es una lista de valores dinámica en BD (ver GET /settings/modalities).
  @ApiProperty({ required: false, example: 'Domicilio' })
  @IsOptional()
  @IsString()
  serviceModality?: string;

  @ApiProperty()
  @IsDateString()
  scheduledAt: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(10)
  durationMin?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
