import { Body, Controller, Get, Post, Patch, Delete, Param, Query, UseGuards, Res } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Response } from 'express';
import { RoleName } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { FilterOrdersDto } from './dto/filter-orders.dto';
import { CreateOrderPartDto } from './dto/create-order-part.dto';
import { CreateOrderFollowUpDto } from './dto/create-order-follow-up.dto';
import { UpdateOrderFollowUpDto } from './dto/update-order-follow-up.dto';
import { PdfService } from '../pdf/pdf.service';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(
    private ordersService: OrdersService,
    private pdfService: PdfService,
  ) {}

  // Requerimiento: portal público de seguimiento, SIN necesidad de login.
  // Se valida con número de orden + teléfono del cliente.
  @Get('track')
  trackPublic(@Query('orderNumber') orderNumber: string, @Query('phone') phone: string) {
    return this.ordersService.trackPublic(orderNumber, phone);
  }

  // Consulta pública por cédula: devuelve todos los servicios del cliente
  @Get('track-by-document')
  trackByDocument(@Query('documento') documento: string) {
    return this.ordersService.trackByDocument(documento);
  }

  // Requerimiento 4: alertas de órdenes atrasadas. Un técnico ve solo las
  // suyas; ADMIN y RECEPCION ven todas.
  @Get('overdue')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findOverdue(@CurrentUser() user: JwtPayload) {
    return this.ordersService.findOverdue(user.role === 'TECNICO' ? user.sub : undefined);
  }

  // Requerimiento 2: crear orden a partir del formulario dinámico del servicio
  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: JwtPayload) {
    return this.ordersService.create(dto, user.sub);
  }

  // Requerimiento 3: histórico con filtros de búsqueda
  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAll(@Query() filters: FilterOrdersDto, @CurrentUser() user: JwtPayload) {
    return this.ordersService.findAll(filters, user);
  }

  // Requerimiento: cada técnico visualiza los servicios asignados en su perfil
  @Get('mine')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findMine(@CurrentUser() user: JwtPayload) {
    return this.ordersService.findByUser(user.sub);
  }

  @Get('by-user/:userId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findByUser(@Param('userId') userId: string) {
    return this.ordersService.findByUser(userId);
  }

  // Previsualizar el número de orden en el formulario de ingreso ANTES de guardar
  @Get('next-number')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getNextOrderNumber() {
    const orderNumber = await this.ordersService.generateOrderNumber();
    return { orderNumber };
  }

  // Requerimiento: un técnico solo puede ver el detalle de una orden si es
  // suya (asignada a él). Evita que entre por URL directa a la de otro técnico.
  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async findOne(@Param('id') id: string) {
    // Un técnico puede VER cualquier orden (necesita el contexto del taller
    // completo), pero solo puede EDITAR las suyas — esa restricción vive en
    // OrdersService.assertPuedeEditar, aplicada en los métodos que modifican.
    //
    // Antes aquí se bloqueaba el acceso de lectura a órdenes ajenas, lo que
    // contradecía el listado (que sí las muestra todas): el técnico veía la
    // orden en la lista, hacía clic, y recibía "no encontrada".
    return this.ordersService.findOne(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  update(@Param('id') id: string, @Body() dto: UpdateOrderDto, @CurrentUser() user: JwtPayload) {
    return this.ordersService.update(id, dto, user);
  }

  @Patch(':id/status')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto, @CurrentUser() user: JwtPayload) {
    return this.ordersService.updateStatus(id, dto, user);
  }

  // Habilita/deshabilita el bloque de partes utilizadas ("¿se usaron repuestos?")
  @Patch(':id/parts-used')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  setPartsUsed(@Param('id') id: string, @Body() body: { partsUsedFlag: boolean }) {
    return this.ordersService.setPartsUsedFlag(id, body.partsUsedFlag);
  }

  // Requerimiento 4: partes utilizadas (código, referencia, valor)
  @Post(':id/parts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  addPart(@Param('id') id: string, @Body() dto: CreateOrderPartDto, @CurrentUser() user: JwtPayload) {
    return this.ordersService.addPart(id, dto, user);
  }

  @Delete(':id/parts/:partId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  removePart(@Param('id') id: string, @Param('partId') partId: string, @CurrentUser() user: JwtPayload) {
    return this.ordersService.removePart(id, partId, user);
  }

  // Elimina la orden por completo (historial, partes y seguimientos se
  // borran en cascada). Restringido a ADMIN por ser irreversible: sirve
  // para corregir órdenes creadas por error, no para el flujo normal —
  // para eso existe el estado CANCELADO, que conserva la trazabilidad.
  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  remove(@Param('id') id: string) {
    return this.ordersService.remove(id);
  }

  // Requerimiento 4: bitácora de actividades / seguimiento de la reparación
  @Post(':id/follow-ups')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  addFollowUp(@Param('id') id: string, @Body() dto: CreateOrderFollowUpDto, @CurrentUser() user: JwtPayload) {
    return this.ordersService.addFollowUp(id, dto, user.sub, user);
  }

  // Requerimiento: "Editar diagnóstico" (en EN_PROCESO) y "Editar proceso"
  // (en LISTO) — corrige el texto de una actividad ya registrada.
  @Patch(':id/follow-ups/:followUpId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  updateFollowUp(
    @Param('id') id: string,
    @Param('followUpId') followUpId: string,
    @Body() dto: UpdateOrderFollowUpDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.ordersService.updateFollowUp(id, followUpId, dto, user);
  }

  // Requerimiento: botón "Enviar comprobante" — envía al correo del cliente
  // la orden en hoja A4 en cualquier momento.
  @Post(':id/send-receipt')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  sendReceipt(@Param('id') id: string) {
    return this.ordersService.resendReceipt(id);
  }

  // Requerimiento: generar el PDF del ticket/formulario para imprimir
  @Get(':id/ticket-pdf')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getTicketPdf(@Param('id') id: string, @Res() res: Response) {
    const order = await this.ordersService.findOne(id);
    const pdfBuffer = await this.pdfService.generateTicketPdf(order);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="ticket-${order.orderNumber}.pdf"`,
    });
    res.send(pdfBuffer);
  }

  // Misma orden pero en hoja A4, para archivo o entrega formal
  @Get(':id/ticket-pdf-a4')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getTicketPdfA4(
    @Param('id') id: string,
    @Res() res: Response,
    // ?fotosIngreso=1 agrega las fotos tomadas al recibir el equipo
    @Query('fotosIngreso') fotosIngreso?: string,
  ) {
    const order = await this.ordersService.findOne(id);
    const incluir = fotosIngreso === '1' || fotosIngreso === 'true';
    const pdfBuffer = await this.pdfService.generateTicketPdfA4(order, incluir);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="orden-${order.orderNumber}.pdf"`,
    });
    res.send(pdfBuffer);
  }

  // Requerimiento 10: generar e imprimir la etiqueta QR del equipo/orden
  @Get(':id/qr-label-pdf')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getQrLabelPdf(@Param('id') id: string, @Res() res: Response) {
    const order = await this.ordersService.findOne(id);
    const pdfBuffer = await this.pdfService.generateQrLabelPdf(order);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="etiqueta-${order.orderNumber}.pdf"`,
    });
    res.send(pdfBuffer);
  }
}
