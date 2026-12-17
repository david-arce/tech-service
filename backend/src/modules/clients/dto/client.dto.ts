import { IsString, IsOptional, IsEmail, IsBoolean, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, PartialType } from '@nestjs/swagger';

export class CreateClientDto {
  @ApiProperty({ example: '1020304050', description: 'Cédula o NIT' })
  @IsString()
  documento: string;

  @ApiProperty({ example: 'María' })
  @IsString()
  nombre: string;

  @ApiProperty({ example: 'González Pérez' })
  @IsString()
  apellidos: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  ciudad?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  telefonoFijo?: string;

  @ApiProperty({ example: '3001234567' })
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

  @ApiProperty({ example: 'Cra 10 #20-30' })
  @IsString()
  address: string;

  // Los clientes empresa suelen traer muchos equipos a la vez y necesitan
  // trazabilidad agrupada de todos sus servicios.
  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  isCompany?: boolean;

  @ApiProperty({ required: false, example: 'Comercializadora XYZ S.A.S.' })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiProperty({ required: false, description: 'Persona de contacto en la empresa' })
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

export class UpdateClientDto extends PartialType(CreateClientDto) {}
