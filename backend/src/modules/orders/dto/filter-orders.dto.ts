import { IsOptional, IsEnum, IsDateString, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import { OrderStatus, ServiceType } from '@prisma/client';

// Requerimiento 3: filtros de búsqueda para el módulo de historial
export class FilterOrdersDto {
  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  // Búsqueda libre: nombre del cliente, número de orden o teléfono
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;
}
