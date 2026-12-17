import { IsString, IsOptional, IsBoolean, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Requerimiento 4: bitácora de actividades realizadas y seguimiento de la reparación
export class CreateOrderFollowUpDto {
  // Requerimiento: la actividad no puede quedar vacía. Como registrar una
  // actividad avanza el estado de la orden automáticamente, permitir una
  // descripción en blanco dejaría cambios de estado sin sustento en la
  // bitácora. La interfaz también lo bloquea, pero se valida aquí porque
  // el frontend nunca es la última línea de defensa.
  @ApiProperty({ example: 'Se realizó limpieza interna y cambio de pasta térmica' })
  @IsString()
  @IsNotEmpty({ message: 'Debes describir la actividad realizada' })
  activity: string;

  @ApiProperty({ required: false, example: 'Se deja encendido en pruebas de estrés por 2 horas' })
  @IsOptional()
  @IsString()
  progressNote?: string;

  // Requerimiento: por defecto, al registrar una actividad en EN_PROCESO la
  // orden avanza sola a LISTO. Si el técnico marca esto, avanza a
  // ESPERANDO_REPUESTO en su lugar (excepción explícita, no el caso normal).
  @ApiProperty({ required: false, description: 'Si esta actividad requiere esperar un repuesto' })
  @IsOptional()
  @IsBoolean()
  needsPart?: boolean;
}
