import { Body, Controller, Get, Post, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';

@ApiTags('appointments')
@Controller('appointments')
export class AppointmentsController {
  constructor(private appointmentsService: AppointmentsService) {}

  // Requerimiento 2: el cliente agenda directamente su cita, SIN necesidad
  // de registro ni inicio de sesión. Es la ÚNICA ruta de este controlador
  // que queda abierta al público.
  // Disponibilidad del calendario para el formulario público. Es abierta
  // (sin login) porque la consulta el cliente antes de agendar.
  @Get('availability')
  getAvailability(@Query('year') year: string, @Query('month') month: string) {
    const now = new Date();
    return this.appointmentsService.getAvailability(
      Number(year) || now.getFullYear(),
      Number(month) || now.getMonth() + 1,
    );
  }

  @Post('public')
  createPublic(@Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.createPublic(dto);
  }

  // Agendamiento hecho por el personal de la empresa desde el panel interno.
  // Requerimiento: los técnicos no gestionan citas, solo ADMIN y RECEPCION.
  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN, RoleName.RECEPCION)
  create(@Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.createInternal(dto);
  }

  // Requerimiento: los técnicos pueden ver todas las citas agendadas (modo
  // visor), pero no crearlas, editarlas ni asignarlas.
  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAll(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('assignedToId') assignedToId?: string,
  ) {
    return this.appointmentsService.findAll({ fromDate, toDate, assignedToId });
  }

  // Requerimiento: el técnico ve en su panel las citas asignadas a él
  @Get('mine')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findMine(@CurrentUser() user: JwtPayload) {
    return this.appointmentsService.findAll({ assignedToId: user.sub });
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findOne(@Param('id') id: string) {
    return this.appointmentsService.findOne(id);
  }

  // Datos de la cita listos para prellenar el formulario de ingreso de equipo
  //
  // Requerimiento: un técnico puede crear la orden de SU cita asignada (es
  // quien recibe al cliente), pero no la de citas de otros técnicos — esa
  // verificación se hace en el servicio, que conoce a quién está asignada.
  @Get(':id/order-prefill')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN, RoleName.RECEPCION, RoleName.TECNICO)
  getOrderPrefill(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.appointmentsService.getPrefillForOrder(id, user);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN, RoleName.RECEPCION)
  update(@Param('id') id: string, @Body() dto: UpdateAppointmentDto) {
    return this.appointmentsService.update(id, dto);
  }

  // Asignar/reasignar el técnico de una cita. Solo ADMIN, ya que es quien
  // distribuye la carga de trabajo entre los técnicos.
  @Patch(':id/assign')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  assignTechnician(@Param('id') id: string, @Body() body: { assignedToId: string | null }) {
    return this.appointmentsService.assignTechnician(id, body.assignedToId ?? null);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN, RoleName.RECEPCION)
  cancel(@Param('id') id: string) {
    return this.appointmentsService.cancel(id);
  }
}
