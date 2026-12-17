import { Body, Controller, Get, Post, Put, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SettingsService } from './settings.service';
import {
  CreateValueDto,
  CreateModelDto,
  CreateServiceTypeValueDto,
  CreateServiceModalityDto,
  CreateFieldGroupDto,
  UpdateFieldGroupDto,
  CreateEquipmentTypeDto,
  AssignFieldGroupDto,
  CreateServiceGoalDto,
  UpdateServiceGoalDto,
  UpdateAppSettingsDto,
  UpsertStatusAlertRuleDto,
} from './dto/settings.dto';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  // --- Ciudades: lectura pública (la usa el formulario público de citas) ---
  @Get('cities')
  findAllCities() {
    return this.settingsService.findAllCities();
  }

  @Post('cities')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  createCity(@Body() dto: CreateValueDto) {
    return this.settingsService.createCity(dto);
  }

  @Delete('cities/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeCity(@Param('id') id: string) {
    return this.settingsService.removeCity(id);
  }

  // --- Capacidades de memoria SD ---
  @Get('sd-capacities')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAllSdCapacities() {
    return this.settingsService.findAllSdCapacities();
  }

  // Creable por cualquier usuario autenticado: se usa al vuelo desde el
  // formulario de ingreso cuando aparece una capacidad no listada.
  @Post('sd-capacities')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createSdCapacity(@Body() dto: CreateValueDto) {
    return this.settingsService.createSdCapacity(dto);
  }

  @Delete('sd-capacities/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeSdCapacity(@Param('id') id: string) {
    return this.settingsService.removeSdCapacity(id);
  }

  // --- Marcas ---
  @Get('brands')
  findAllBrands() {
    return this.settingsService.findAllBrands();
  }

  // Cualquier usuario autenticado puede crear una marca: se usa para crear
  // marcas al vuelo desde el desplegable del formulario de ingreso.
  @Post('brands')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createBrand(@Body() dto: CreateValueDto) {
    return this.settingsService.createBrand(dto);
  }

  @Delete('brands/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeBrand(@Param('id') id: string) {
    return this.settingsService.removeBrand(id);
  }

  // --- Modelos por marca ---
  @Get('models')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findModels(@Query('brandId') brandId: string) {
    return this.settingsService.findModelsByBrand(brandId);
  }

  // Igual que las marcas: creable al vuelo desde el formulario
  @Post('models')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createModel(@Body() dto: CreateModelDto) {
    return this.settingsService.createModel(dto);
  }

  @Delete('models/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeModel(@Param('id') id: string) {
    return this.settingsService.removeModel(id);
  }

  // --- Tipos de servicio (lista de valores dinámica) ---
  @Get('service-types')
  findAllServiceTypes() {
    return this.settingsService.findAllServiceTypes();
  }

  @Post('service-types')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  createServiceType(@Body() dto: CreateServiceTypeValueDto) {
    return this.settingsService.createServiceType(dto);
  }

  @Delete('service-types/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeServiceType(@Param('id') id: string) {
    return this.settingsService.removeServiceType(id);
  }

  // --- Modalidades: lectura pública (formulario público de agendamiento) ---
  @Get('modalities')
  findAllModalities() {
    return this.settingsService.findAllModalities();
  }

  @Post('modalities')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  createModality(@Body() dto: CreateServiceModalityDto) {
    return this.settingsService.createModality(dto);
  }

  @Delete('modalities/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeModality(@Param('id') id: string) {
    return this.settingsService.removeModality(id);
  }

  // --- Grupos de campos ---
  @Get('field-groups')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAllFieldGroups() {
    return this.settingsService.findAllFieldGroups();
  }

  @Post('field-groups')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  createFieldGroup(@Body() dto: CreateFieldGroupDto) {
    return this.settingsService.createFieldGroup(dto);
  }

  @Patch('field-groups/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  updateFieldGroup(@Param('id') id: string, @Body() dto: UpdateFieldGroupDto) {
    return this.settingsService.updateFieldGroup(id, dto);
  }

  @Delete('field-groups/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeFieldGroup(@Param('id') id: string) {
    return this.settingsService.removeFieldGroup(id);
  }

  // --- Tipos de equipo (lista de valores dinámica) ---
  @Get('equipment-types')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAllEquipmentTypes() {
    return this.settingsService.findAllEquipmentTypes();
  }

  // Cualquier usuario autenticado puede crear un tipo: se usa para crearlos
  // al vuelo desde el desplegable del formulario de ingreso.
  @Post('equipment-types')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createEquipmentType(@Body() dto: CreateEquipmentTypeDto) {
    return this.settingsService.createEquipmentType(dto);
  }

  @Patch('equipment-types/:id/field-group')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  assignFieldGroup(@Param('id') id: string, @Body() dto: AssignFieldGroupDto) {
    return this.settingsService.assignFieldGroup(id, dto);
  }

  @Delete('equipment-types/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeEquipmentType(@Param('id') id: string) {
    return this.settingsService.removeEquipmentType(id);
  }

  // --- Configuración operativa ---
  // Lectura abierta: el calendario público necesita conocer horario y cierres.
  @Get('app')
  getAppSettings() {
    return this.settingsService.getAppSettings();
  }

  @Patch('app')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  updateAppSettings(@Body() dto: UpdateAppSettingsDto) {
    return this.settingsService.updateAppSettings(dto);
  }

  // --- Reglas de alerta por estado ---
  @Get('status-alerts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAllStatusAlertRules() {
    return this.settingsService.findAllStatusAlertRules();
  }

  @Put('status-alerts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  upsertStatusAlertRule(@Body() dto: UpsertStatusAlertRuleDto) {
    return this.settingsService.upsertStatusAlertRule(dto);
  }

  // --- Metas ---
  @Get('goals')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findAllGoals(@Query('userId') userId?: string) {
    return this.settingsService.findAllGoals(userId);
  }

  // Acepta ?userId= para que un técnico vea el avance de SUS metas en su perfil
  @Get('goals/progress')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getGoalsProgress(@Query('userId') userId?: string) {
    return this.settingsService.getGoalsProgress(userId);
  }

  @Post('goals')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  createGoal(@Body() dto: CreateServiceGoalDto) {
    return this.settingsService.createGoal(dto);
  }

  @Patch('goals/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  updateGoal(@Param('id') id: string, @Body() dto: UpdateServiceGoalDto) {
    return this.settingsService.updateGoal(id, dto);
  }

  @Delete('goals/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  removeGoal(@Param('id') id: string) {
    return this.settingsService.removeGoal(id);
  }
}
