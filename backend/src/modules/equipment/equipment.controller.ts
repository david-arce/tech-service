import { Body, Controller, Get, Post, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { EquipmentService } from './equipment.service';
import { CreateEquipmentDto } from './dto/create-equipment.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateEquipmentDto } from './dto/update-equipment.dto';

@ApiTags('equipment')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class EquipmentController {
  constructor(private equipmentService: EquipmentService) {}

  // NOTA: las rutas de /clients viven ahora en ClientsModule, que además
  // maneja la trazabilidad completa. Aquí solo queda el alta rápida usada
  // por el formulario de ingreso de equipos.
  @Post('clients')
  createClient(@Body() dto: CreateClientDto) {
    return this.equipmentService.findOrCreateClient(dto);
  }

  // --- Equipos ---
  @Post('equipment')
  createEquipment(@Body() dto: CreateEquipmentDto) {
    return this.equipmentService.createEquipment(dto);
  }

  @Get('equipment')
  findAllEquipment(@Query('clientId') clientId?: string, @Query('search') search?: string) {
    return this.equipmentService.findAllEquipment({ clientId, search });
  }

  // Búsqueda de equipos por cédula del cliente o por número de serie,
  // con todo el historial técnico del equipo incluido.
  @Get('equipment/search')
  searchEquipment(@Query('documento') documento?: string, @Query('serie') serie?: string) {
    return this.equipmentService.searchEquipment({ documento, serie });
  }

  // Ficha completa: datos del equipo, su dueño y todo su historial
  @Get('equipment/:id/detail')
  getEquipmentDetail(@Param('id') id: string) {
    return this.equipmentService.getEquipmentDetail(id);
  }

  @Patch('equipment/:id')
  updateEquipment(@Param('id') id: string, @Body() dto: UpdateEquipmentDto) {
    return this.equipmentService.updateEquipment(id, dto);
  }

  // Elimina un equipo. El servicio lo rechaza si ya tiene órdenes, para no
  // dejar servicios huérfanos sin el equipo al que corresponden.
  @Delete('equipment/:id')
  removeEquipment(@Param('id') id: string) {
    return this.equipmentService.removeEquipment(id);
  }

  @Get('equipment/:id')
  findOneEquipment(@Param('id') id: string) {
    return this.equipmentService.findOneEquipment(id);
  }
}
