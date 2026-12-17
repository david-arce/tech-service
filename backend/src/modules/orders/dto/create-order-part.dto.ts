import { IsString, IsNumber, IsInt, IsOptional, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

// Requerimiento 4: cuando se indica que se usaron partes, se registran en
// esta tabla: código, referencia y valor.
export class CreateOrderPartDto {
  @ApiProperty({ example: 'RAM-8GB-001' })
  @IsString()
  codigo: string;

  @ApiProperty({ example: 'Memoria RAM DDR4 8GB Kingston' })
  @IsString()
  referencia: string;

  // Precio UNITARIO de la parte
  @ApiProperty({ example: 120000 })
  @IsNumber()
  @Min(0)
  valor: number;

  // Requerimiento: cantidad de unidades (por defecto 1)
  @ApiProperty({ example: 1, required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  cantidad?: number;
}
