import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateEquipmentDto } from './create-equipment.dto';

// Se omite clientId: un equipo no cambia de dueño desde la edición. Si un
// equipo pasa a otro cliente, se registra como equipo nuevo para no romper
// la trazabilidad de las órdenes ya asociadas al dueño anterior.
export class UpdateEquipmentDto extends PartialType(
  OmitType(CreateEquipmentDto, ['clientId'] as const),
) {}
