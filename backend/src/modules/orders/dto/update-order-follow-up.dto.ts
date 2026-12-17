import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Requerimiento: corregir el texto de una actividad ya registrada
// ("Editar diagnóstico" en EN_PROCESO, "Editar proceso" en LISTO).
// Solo se edita el texto: el estado al que pertenece la actividad, su
// autor y su fecha se conservan tal cual.
export class UpdateOrderFollowUpDto {
  @ApiProperty({ example: 'Se detecta falla en el fusor, requiere cambio' })
  @IsString()
  @IsNotEmpty({ message: 'La actividad no puede quedar vacía' })
  activity: string;
}
