import { IsString, IsInt, Min, Max, IsEnum, IsBoolean, IsOptional, Matches, IsUUID, IsNumber, IsArray, IsIn } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ServiceType, OrderStatus } from '@prisma/client';

export class CreateValueDto {
  @ApiProperty({ example: 'Bogotá' })
  @IsString()
  name: string;
}

// Modelos de equipo: siempre asociados a una marca
export class CreateModelDto {
  @ApiProperty({ example: 'Pavilion 15' })
  @IsString()
  name: string;

  @ApiProperty()
  @IsUUID()
  brandId: string;
}

// Tipo de servicio como lista de valores dinámica
export class CreateServiceTypeValueDto {
  @ApiProperty({ example: 'Mantenimiento de PC' })
  @IsString()
  name: string;

  @ApiProperty({
    required: false,
    default: 'GENERICO',
    description: 'Qué formulario dinámico mostrar en el frontend (ver SERVICE_FORM_MAP)',
  })
  @IsOptional()
  @IsString()
  formKey?: string;

  // Si este servicio se puede prestar de forma remota
  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowsRemote?: boolean;
}

// Modalidad del servicio para el agendamiento público
export class CreateServiceModalityDto {
  @ApiProperty({ example: 'Domicilio' })
  @IsString()
  name: string;

  @ApiProperty({ required: false, default: false, description: 'Si la modalidad exige dirección del cliente' })
  @IsOptional()
  @IsBoolean()
  requiresAddress?: boolean;

  @ApiProperty({ required: false, description: 'Valor del servicio para esta modalidad, si aplica' })
  @IsOptional()
  @IsNumber()
  fee?: number;
}

// Claves de los campos del formulario de ingreso cuya visibilidad se puede
// configurar. Las fotografías NO están aquí porque se pueden adjuntar
// siempre, sin importar el tipo de equipo.
// IMPORTANTE: esta lista debe mantenerse sincronizada con
// CONFIGURABLE_EQUIPMENT_FIELDS de frontend/src/constants/equipmentOptions.js
export const CONFIGURABLE_EQUIPMENT_FIELDS = [
  'brand',
  'model',
  'serie',
  'username',
  'password',
  'tecnologia',
  'memoriaSd',
  'codigoVerificacion',
  'cctvSubtype',
] as const;

// Grupo de campos reutilizable: varios tipos de equipo comparten los mismos
// campos, así que se configuran una sola vez aquí y se asignan al grupo.
export class CreateFieldGroupDto {
  @ApiProperty({ example: 'Cámaras y videovigilancia' })
  @IsString()
  name: string;

  @ApiProperty({ required: false, example: 'Equipos de CCTV: cámaras, DVR, NVR' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    type: [String],
    description: `Campos visibles. Valores válidos: ${CONFIGURABLE_EQUIPMENT_FIELDS.join(', ')}`,
    example: ['brand', 'model', 'serie', 'tecnologia'],
  })
  @IsArray()
  @IsIn(CONFIGURABLE_EQUIPMENT_FIELDS as unknown as string[], { each: true })
  visibleFields: string[];

  @ApiProperty({ required: false, default: false, description: 'Bloque específico de impresoras' })
  @IsOptional()
  @IsBoolean()
  showPrinterFields?: boolean;
}

export class UpdateFieldGroupDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsIn(CONFIGURABLE_EQUIPMENT_FIELDS as unknown as string[], { each: true })
  visibleFields?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  showPrinterFields?: boolean;
}

// Tipos de equipo como lista de valores dinámica
export class CreateEquipmentTypeDto {
  @ApiProperty({ example: 'Cámara de seguridad' })
  @IsString()
  name: string;

  @ApiProperty({ required: false, description: 'Grupo de campos al que pertenece este tipo' })
  @IsOptional()
  @IsUUID()
  fieldGroupId?: string;
}

export class AssignFieldGroupDto {
  @ApiProperty({ required: false, description: 'null para quitarle el grupo al tipo' })
  @IsOptional()
  @IsUUID()
  fieldGroupId?: string | null;
}

// Configuración operativa del negocio (horario, días cerrados, cupos, alertas)
export class UpdateAppSettingsDto {
  @ApiProperty({ required: false, minimum: 0, maximum: 23, example: 8 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  workStartHour?: number;

  @ApiProperty({ required: false, minimum: 1, maximum: 24, example: 17 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  workEndHour?: number;

  @ApiProperty({ required: false, type: [Number], description: '0=domingo ... 6=sábado', example: [0] })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  closedWeekdays?: number[];

  @ApiProperty({ required: false, type: [String], description: 'Festivos o cierres puntuales (YYYY-MM-DD)' })
  @IsOptional()
  @IsArray()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true, message: 'Las fechas deben tener formato YYYY-MM-DD' })
  closedDates?: string[];

  @ApiProperty({ required: false, description: 'Tope de citas por día. 0 = sin tope propio' })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxAppointmentsPerDay?: number;

  @ApiProperty({ required: false, description: 'Horas por defecto en un estado antes de alertar' })
  @IsOptional()
  @IsInt()
  @Min(1)
  pendingAlertHours?: number;
}

// Umbral de alerta para un estado concreto de la orden
export class UpsertStatusAlertRuleDto {
  @ApiProperty({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @ApiProperty({ example: 24, description: 'Horas permitidas en este estado antes de alertar' })
  @IsInt()
  @Min(1)
  hours: number;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateServiceGoalDto {
  // Una meta es POR TIPO DE SERVICIO (general) o POR TÉCNICO (productividad).
  // Se puede enviar uno, el otro, o ambos.
  @ApiProperty({ enum: ServiceType, required: false })
  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @ApiProperty({ required: false, description: 'ID del técnico, para metas de productividad individuales' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiProperty({ example: '2026-07', description: 'Formato YYYY-MM' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'El periodo debe tener formato YYYY-MM' })
  period: string;

  @ApiProperty({ example: 5000000, description: 'Meta en dinero facturado' })
  @IsNumber()
  @Min(0)
  targetAmount: number;
}

export class UpdateServiceGoalDto {
  @ApiProperty({ required: false, description: 'Meta en dinero facturado' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  targetAmount?: number;
}
