import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { HistoryService } from './history.service';
import { FilterOrdersDto } from '../orders/dto/filter-orders.dto';

@ApiTags('history')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('history')
export class HistoryController {
  constructor(private historyService: HistoryService) {}

  // Requerimiento 3: módulo de historial con filtros de búsqueda
  @Get()
  search(@Query() filters: FilterOrdersDto) {
    return this.historyService.search(filters);
  }

  @Get('summary')
  summary() {
    return this.historyService.summary();
  }
}
