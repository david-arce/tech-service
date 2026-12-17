import { IsEnum, IsString, IsOptional, IsUUID, IsArray, ValidateNested, MaxLength } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { Priority, CameraTechnology } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { PrinterDetailsDto } from './printer-details.dto';

export class CreateEquipmentDto {
  // Nombre del tipo de equipo (ver GET /settings/equipment-types).
  // Es texto libre a propósito: los tipos son una lista dinámica en BD.
  @ApiProperty({ example: 'Cámara de seguridad' })
  @IsString()
  type: string;

  @ApiProperty({ required: false, description: 'Requerido solo si type = OTRO' })
  @IsOptional()
  @IsString()
  customType?: string;

  @ApiProperty({ example: 'HP' })
  @IsString()
  brand: string;

  @ApiProperty({ example: 'Pavilion 15' })
  @IsString()
  model: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  serie?: string;

  @ApiProperty({ required: false, description: 'Clave de acceso del equipo (texto plano, no se hashea)' })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiProperty({ enum: Priority, required: false })
  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  conceptoInicial?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  estadoActual?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  caracteristicas?: string;

  // Requerimiento: "Notas adicionales" ahora es "Accesorios entregados" en la UI
  @ApiProperty({ required: false, description: 'Accesorios entregados junto con el equipo' })
  @IsOptional()
  @IsString()
  description?: string;

  // Campos adicionales del equipo. Su visibilidad en el formulario se
  // configura por tipo de equipo desde Ajustes (EquipmentTypeConfig).
  @ApiProperty({ enum: CameraTechnology, required: false })
  // Los desplegables no llenados mandan '' (no undefined). Sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEnum()
  // termina validando una cadena vacía, rechazándola con 400 — pasaba al
  // guardar un equipo cuyo tipo no muestra el campo "tecnología".
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(CameraTechnology)
  tecnologia?: CameraTechnology;

  // Capacidad de la memoria SD (ej. "8GB"). Texto libre para permitir
  // registrar capacidades que aún no estén en la lista sugerida.
  @ApiProperty({ required: false, example: '8GB' })
  @IsOptional()
  @IsString()
  memoriaSd?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  codigoVerificacion?: string;

  // Requerimiento 10: subtipo cuando el tipo de equipo es CCTV
  @ApiProperty({ required: false, example: 'Cámara IP' })
  @IsOptional()
  @IsString()
  cctvSubtype?: string;

  // Área de la empresa a la que pertenece el equipo (solo clientes empresa)
  @ApiProperty({ required: false, example: 'Contabilidad' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;

  // Usuario de acceso al equipo (complementa el campo password)
  @ApiProperty({ required: false, example: 'admin' })
  @IsOptional()
  @IsString()
  username?: string;

  // Las fotografías se pueden adjuntar siempre, sin importar el tipo de equipo
  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photoUrls?: string[];

  @ApiProperty()
  @IsUUID()
  clientId: string;

  // Requerimiento 6: se envía solo si el tipo de equipo es una impresora
  @ApiProperty({ required: false, type: PrinterDetailsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PrinterDetailsDto)
  printerDetails?: PrinterDetailsDto;

}
