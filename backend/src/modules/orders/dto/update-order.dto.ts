import { IsOptional, IsString, IsUUID, IsNumber, IsDateString, IsBoolean, IsArray, ArrayMaxSize } from 'class-validator';

export class UpdateOrderDto {
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  // Técnico que REALIZÓ el servicio (puede diferir de quien lo recibió)
  @IsOptional()
  @IsUUID()
  performedById?: string;

  @IsOptional()
  @IsString()
  diagnosis?: string;

  @IsOptional()
  @IsString()
  solution?: string;

  // Mano de obra. El total (mano de obra + partes) lo calcula el backend.
  @IsOptional()
  @IsNumber()
  laborCost?: number;

  // Requerimiento 4: seguimiento técnico
  @IsOptional()
  @IsDateString()
  serviceStartDate?: string;

  @IsOptional()
  @IsBoolean()
  partsUsedFlag?: boolean;

  // Fotos del servicio (avance, antes/después, instalación terminada). Se
  // envía la lista COMPLETA de URLs, no solo las nuevas: así una sola
  // operación sirve tanto para agregar como para quitar fotos. Las URLs
  // salen de POST /uploads/camera-photos, que ya las comprime a WEBP.
  // Tope de 20 para que una orden no crezca sin límite.
  // Fecha de la orden (la que se muestra en el listado, en el ticket y la
  // que usan los informes y las metas). Editable solo por ADMIN — se valida
  // en OrdersService.update — porque moverla cambia el período en que la
  // orden cuenta para la facturación.
  @IsOptional()
  @IsDateString({}, { message: 'La fecha de la orden no es válida' })
  createdAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'Una orden puede tener como máximo 20 fotos' })
  @IsString({ each: true })
  photoUrls?: string[];
}
