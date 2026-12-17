import { IsBoolean, IsOptional, IsInt, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Requerimiento 6: campos específicos que se registran al seleccionar una impresora
export class PrinterDetailsDto {
  // Niveles de tinta por color, 0-100. En la UI el técnico los selecciona
  // en un mini-gráfico de barras, no escribiéndolos a mano.
  @ApiProperty({ required: false, minimum: 0, maximum: 100, example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  tintaNegro?: number;

  @ApiProperty({ required: false, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  tintaCyan?: number;

  @ApiProperty({ required: false, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  tintaMagenta?: number;

  @ApiProperty({ required: false, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  tintaAmarillo?: number;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  mantenimientoFisico?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  limpiezaCabezales?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  correccionAtascos?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  cambioAlmohadillas?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  resetContadores?: boolean;
}
