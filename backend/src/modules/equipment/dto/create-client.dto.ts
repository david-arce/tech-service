import { IsString, IsOptional, IsEmail, IsBoolean, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class CreateClientDto {
  @ApiProperty({ example: '1020304050' })
  @IsString()
  documento: string;

  @ApiProperty({ example: 'María' })
  @IsString()
  nombre: string;

  @ApiProperty({ example: 'González Pérez' })
  @IsString()
  apellidos: string;

  @ApiProperty({ required: false, example: 'Bogotá' })
  @IsOptional()
  @IsString()
  ciudad?: string;

  @ApiProperty({ required: false, example: '6011234567' })
  @IsOptional()
  @IsString()
  telefonoFijo?: string;

  @ApiProperty({ example: '3001234567', description: 'Usado también para WhatsApp' })
  @IsString()
  telefonoCelular: string;

  @ApiProperty({ required: false })
  // Los inputs vacíos del formulario mandan '' (no undefined): sin este
  // Transform, @IsOptional() no lo detecta como "ausente" y @IsEmail()
  // termina validando una cadena vacía, rechazándola con 400.
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEmail()
  email?: string;

  // Requerimiento: la dirección es obligatoria al ingresar un equipo
  @ApiProperty({ example: 'Cra 10 #20-30' })
  @IsString()
  address: string;

  // Campos de empresa. Deben existir también aquí (no solo en el DTO del
  // módulo clients) porque AMBOS módulos exponen la ruta POST /clients y
  // NestJS resuelve una sola de las dos: sin estos campos, crear una
  // empresa fallaba con "property isCompany should not exist", ya que el
  // ValidationPipe global rechaza cualquier propiedad no declarada.
  @ApiProperty({ required: false, description: 'Si el cliente es una empresa' })
  @IsOptional()
  @IsBoolean()
  isCompany?: boolean;

  @ApiProperty({ required: false, example: 'Comercializadora XYZ S.A.S.' })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiProperty({ required: false, example: 'Juan Pérez', description: 'Persona de contacto en la empresa' })
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  // Área de la empresa (texto libre, solo clientes empresa)
  @ApiProperty({ required: false, example: 'Contabilidad' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;
}
