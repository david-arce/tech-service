import { Body, Controller, Get, Post, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClientsService } from './clients.service';
import { CreateClientDto, UpdateClientDto } from './dto/client.dto';

@ApiTags('clients')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('clients')
export class ClientsController {
  constructor(private clientsService: ClientsService) {}

  @Get()
  findAll(@Query('search') search?: string) {
    return this.clientsService.findAll(search);
  }

  // Usado por el autocompletado del formulario de ingreso de equipos.
  // Va antes de :id para que no lo capture la ruta con parámetro.
  @Get('by-document/:documento')
  findByDocument(@Param('documento') documento: string) {
    return this.clientsService.findByDocument(documento);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.clientsService.findOne(id);
  }

  // Trazabilidad: equipos, órdenes, citas y totales facturados del cliente
  @Get(':id/traceability')
  getTraceability(@Param('id') id: string) {
    return this.clientsService.getTraceability(id);
  }

  @Post()
  create(@Body() dto: CreateClientDto) {
    return this.clientsService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateClientDto) {
    return this.clientsService.update(id, dto);
  }

  // Elimina un cliente. El servicio lo rechaza si ya tiene equipos, órdenes
  // o citas, para no dejar esos registros sin el cliente al que pertenecen.
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.clientsService.remove(id);
  }
}
