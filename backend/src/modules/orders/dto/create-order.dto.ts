import { IsEnum, IsUUID, IsOptional, IsObject, IsDateString, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ServiceType, ServiceMode } from '@prisma/client';

// El campo `formData` es intencionalmente un objeto libre (Json en la BD),
// porque cada ServiceType tiene sus propios campos:
//
// MANTENIMIENTO_PC:          { accesorios }
// MANTENIMIENTO_IMPRESORA:   { modeloImpresora, sintomas, tieneTinta }
// INSTALACION_PROGRAMAS:     { programas: string[], requiereLicencia }
// INSTALACION_LICENCIAS:     { producto, tipoLicencia, numeroLicencia }
export class CreateOrderDto {
  @ApiProperty({ enum: ServiceType })
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  // Requerimiento: si es REMOTO no se registran datos del equipo, porque el
  // equipo nunca entra al taller.
  @ApiProperty({ enum: ServiceMode, required: false, default: 'PRESENCIAL' })
  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(ServiceMode)
  serviceMode?: ServiceMode;

  @ApiProperty()
  @IsUUID()
  clientId: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  // Requerimiento: hay servicios que no involucran un equipo que ingrese al
  // taller (instalación de cámaras, montaje de un switch, tendido de red).
  // En esos casos el trabajo se describe aquí, y es lo que lee el técnico.
  @ApiProperty({ required: false, description: 'Qué trabajo hay que realizar (servicios sin equipo)' })
  @IsOptional()
  @IsString()
  workDescription?: string;

  @ApiProperty({ required: false, description: 'Dónde se realiza el trabajo, si no es en el laboratorio' })
  @IsOptional()
  @IsString()
  serviceAddress?: string;

  @ApiProperty({
    description: 'Campos específicos del formulario según serviceType',
    example: { accesorios: 'Cargador' },
  })
  @IsObject()
  formData: Record<string, any>;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  estimatedAt?: string;

  @ApiProperty({
    required: false,
    description: 'Técnico que realiza el ingreso. Solo se envía cuando quien crea la orden es ADMIN y elige un técnico específico.',
  })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  // Si esta orden nace de una cita agendada desde el portal público, se
  // ancla aquí: la orden hereda la prioridad de la cita y queda enlazada
  // para que aparezca en el historial del cliente junto con la cita original.
  @ApiProperty({ required: false, description: 'ID de la cita de origen, si esta orden nace de un agendamiento' })
  @IsOptional()
  @IsUUID()
  appointmentId?: string;
}
