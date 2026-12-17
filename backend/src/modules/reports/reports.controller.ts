import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ReportsService } from './reports.service';

// Requerimiento: apartado de informes, exclusivo del ADMIN.
@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.ADMIN)
@Controller('reports')
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  // Informe general: cantidad de servicios, valor y tipos implementados
  @Get('summary')
  getSummary(@Query('fromDate') fromDate?: string, @Query('toDate') toDate?: string) {
    return this.reportsService.getSummary(fromDate, toDate);
  }

  // Mismo informe desglosado por técnico
  @Get('by-technician')
  getByTechnician(@Query('fromDate') fromDate?: string, @Query('toDate') toDate?: string) {
    return this.reportsService.getByTechnician(fromDate, toDate);
  }
}
