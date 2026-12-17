import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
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

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  private async ensureExists(model: any, id: string, label: string) {
    const found = await model.findUnique({ where: { id } });
    if (!found) throw new NotFoundException(`${label} no encontrada`);
    return found;
  }

  // --- Ciudades ---
  findAllCities() {
    return this.prisma.city.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
  }

  async createCity(dto: CreateValueDto) {
    const existing = await this.prisma.city.findUnique({ where: { name: dto.name } });
    if (existing) throw new ConflictException('Esa ciudad ya existe');
    return this.prisma.city.create({ data: { name: dto.name } });
  }

  async removeCity(id: string) {
    // Se desactiva en vez de borrar, para no romper referencias históricas
    await this.ensureExists(this.prisma.city, id, 'Ciudad');
    return this.prisma.city.update({ where: { id }, data: { isActive: false } });
  }

  // --- Capacidades de memoria SD ---
  findAllSdCapacities() {
    return this.prisma.sdCapacity.findMany({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
  }

  // Idempotente: permite crearlas al vuelo desde el formulario de ingreso
  async createSdCapacity(dto: CreateValueDto) {
    const existing = await this.prisma.sdCapacity.findUnique({ where: { name: dto.name } });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.sdCapacity.update({ where: { id: existing.id }, data: { isActive: true } });
      }
      return existing;
    }
    return this.prisma.sdCapacity.create({ data: { name: dto.name } });
  }

  async removeSdCapacity(id: string) {
    await this.ensureExists(this.prisma.sdCapacity, id, 'Capacidad');
    return this.prisma.sdCapacity.update({ where: { id }, data: { isActive: false } });
  }

  // --- Marcas ---
  findAllBrands() {
    return this.prisma.brand.findMany({
      where: { isActive: true },
      include: { models: { where: { isActive: true }, orderBy: { name: 'asc' } } },
      orderBy: { name: 'asc' },
    });
  }

  // Idempotente a propósito: si la marca ya existe se devuelve la existente
  // en vez de fallar, porque este endpoint también se usa para crear marcas
  // al vuelo desde el desplegable del formulario de ingreso.
  async createBrand(dto: CreateValueDto) {
    const existing = await this.prisma.brand.findUnique({ where: { name: dto.name } });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.brand.update({ where: { id: existing.id }, data: { isActive: true } });
      }
      return existing;
    }
    return this.prisma.brand.create({ data: { name: dto.name } });
  }

  async removeBrand(id: string) {
    await this.ensureExists(this.prisma.brand, id, 'Marca');
    return this.prisma.brand.update({ where: { id }, data: { isActive: false } });
  }

  // --- Modelos (asociados a una marca) ---
  findModelsByBrand(brandId: string) {
    return this.prisma.equipmentModel.findMany({
      where: { brandId, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  // También idempotente: permite crear modelos al vuelo desde el formulario
  async createModel(dto: CreateModelDto) {
    await this.ensureExists(this.prisma.brand, dto.brandId, 'Marca');

    const existing = await this.prisma.equipmentModel.findUnique({
      where: { brandId_name: { brandId: dto.brandId, name: dto.name } },
    });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.equipmentModel.update({ where: { id: existing.id }, data: { isActive: true } });
      }
      return existing;
    }
    return this.prisma.equipmentModel.create({ data: dto });
  }

  async removeModel(id: string) {
    await this.ensureExists(this.prisma.equipmentModel, id, 'Modelo');
    return this.prisma.equipmentModel.update({ where: { id }, data: { isActive: false } });
  }

  // --- Tipos de servicio (lista de valores dinámica) ---
  findAllServiceTypes() {
    return this.prisma.serviceTypeValue.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
  }

  async createServiceType(dto: CreateServiceTypeValueDto) {
    const existing = await this.prisma.serviceTypeValue.findUnique({ where: { name: dto.name } });
    if (existing) throw new ConflictException('Ese tipo de servicio ya existe');
    return this.prisma.serviceTypeValue.create({
      data: { name: dto.name, formKey: dto.formKey || 'GENERICO', allowsRemote: dto.allowsRemote ?? false },
    });
  }

  async removeServiceType(id: string) {
    await this.ensureExists(this.prisma.serviceTypeValue, id, 'Tipo de servicio');
    return this.prisma.serviceTypeValue.update({ where: { id }, data: { isActive: false } });
  }

  // --- Modalidades de servicio (Domicilio / Presencial / ...) ---
  findAllModalities() {
    return this.prisma.serviceModality.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
  }

  async createModality(dto: CreateServiceModalityDto) {
    const existing = await this.prisma.serviceModality.findUnique({ where: { name: dto.name } });
    if (existing) throw new ConflictException('Esa modalidad ya existe');
    return this.prisma.serviceModality.create({ data: dto });
  }

  async removeModality(id: string) {
    await this.ensureExists(this.prisma.serviceModality, id, 'Modalidad');
    return this.prisma.serviceModality.update({ where: { id }, data: { isActive: false } });
  }

  // --- Grupos de campos ---
  // Varios tipos de equipo comparten los mismos campos, así que se definen
  // una sola vez en un grupo y los tipos se asignan a él.
  findAllFieldGroups() {
    return this.prisma.fieldGroup.findMany({
      include: { equipmentTypes: { where: { isActive: true }, orderBy: { name: 'asc' } } },
      orderBy: { name: 'asc' },
    });
  }

  async createFieldGroup(dto: CreateFieldGroupDto) {
    const existing = await this.prisma.fieldGroup.findUnique({ where: { name: dto.name } });
    if (existing) throw new ConflictException('Ya existe un grupo con ese nombre');
    return this.prisma.fieldGroup.create({
      data: { ...dto, showPrinterFields: dto.showPrinterFields ?? false },
    });
  }

  async updateFieldGroup(id: string, dto: UpdateFieldGroupDto) {
    await this.ensureExists(this.prisma.fieldGroup, id, 'Grupo');
    return this.prisma.fieldGroup.update({ where: { id }, data: dto });
  }

  async removeFieldGroup(id: string) {
    await this.ensureExists(this.prisma.fieldGroup, id, 'Grupo');
    // Los tipos que pertenecían al grupo quedan sin grupo (onDelete: SetNull),
    // no se borran: seguirían usándose en equipos ya registrados.
    await this.prisma.fieldGroup.delete({ where: { id } });
    return { message: 'Grupo eliminado' };
  }

  // --- Tipos de equipo (lista de valores dinámica) ---
  findAllEquipmentTypes() {
    return this.prisma.equipmentTypeValue.findMany({
      where: { isActive: true },
      include: { fieldGroup: true },
      orderBy: { name: 'asc' },
    });
  }

  // Idempotente: también se usa para crear tipos al vuelo desde el
  // desplegable del formulario de ingreso.
  async createEquipmentType(dto: CreateEquipmentTypeDto) {
    const existing = await this.prisma.equipmentTypeValue.findUnique({ where: { name: dto.name } });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.equipmentTypeValue.update({
          where: { id: existing.id },
          data: { isActive: true },
          include: { fieldGroup: true },
        });
      }
      return existing;
    }
    return this.prisma.equipmentTypeValue.create({ data: dto, include: { fieldGroup: true } });
  }

  async assignFieldGroup(typeId: string, dto: AssignFieldGroupDto) {
    await this.ensureExists(this.prisma.equipmentTypeValue, typeId, 'Tipo de equipo');
    if (dto.fieldGroupId) {
      await this.ensureExists(this.prisma.fieldGroup, dto.fieldGroupId, 'Grupo');
    }
    return this.prisma.equipmentTypeValue.update({
      where: { id: typeId },
      data: { fieldGroupId: dto.fieldGroupId ?? null },
      include: { fieldGroup: true },
    });
  }

  async removeEquipmentType(id: string) {
    // Se desactiva en vez de borrar: los equipos ya registrados guardan el
    // nombre del tipo como texto y deben seguir mostrándose bien.
    await this.ensureExists(this.prisma.equipmentTypeValue, id, 'Tipo de equipo');
    return this.prisma.equipmentTypeValue.update({ where: { id }, data: { isActive: false } });
  }

  // --- Configuración operativa (singleton) ---
  // Siempre existe una única fila con id "singleton"; si aún no está creada,
  // se crea con los valores por defecto del schema.
  async getAppSettings() {
    return this.prisma.appSettings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });
  }

  async updateAppSettings(dto: UpdateAppSettingsDto) {
    if (dto.workStartHour !== undefined && dto.workEndHour !== undefined && dto.workStartHour >= dto.workEndHour) {
      throw new ConflictException('La hora de inicio debe ser anterior a la hora de cierre');
    }
    return this.prisma.appSettings.upsert({
      where: { id: 'singleton' },
      update: dto,
      create: { id: 'singleton', ...dto },
    });
  }

  // --- Reglas de alerta por estado ---
  findAllStatusAlertRules() {
    return this.prisma.statusAlertRule.findMany({ orderBy: { status: 'asc' } });
  }

  upsertStatusAlertRule(dto: UpsertStatusAlertRuleDto) {
    const data = { hours: dto.hours, isActive: dto.isActive ?? true };
    return this.prisma.statusAlertRule.upsert({
      where: { status: dto.status },
      update: data,
      create: { status: dto.status, ...data },
    });
  }

  // --- Metas (por tipo de servicio y/o por técnico) ---
  findAllGoals(userId?: string) {
    return this.prisma.serviceGoal.findMany({
      where: userId ? { userId } : undefined,
      include: { user: { select: { id: true, fullName: true } } },
      orderBy: [{ period: 'desc' }, { serviceType: 'asc' }],
    });
  }

  async createGoal(dto: CreateServiceGoalDto) {
    const existing = await this.prisma.serviceGoal.findFirst({
      where: {
        serviceType: dto.serviceType ?? null,
        userId: dto.userId ?? null,
        period: dto.period,
      },
    });
    if (existing) throw new ConflictException('Ya existe una meta con esos mismos criterios y periodo');
    return this.prisma.serviceGoal.create({ data: dto });
  }

  async updateGoal(id: string, dto: UpdateServiceGoalDto) {
    await this.ensureExists(this.prisma.serviceGoal, id, 'Meta');
    return this.prisma.serviceGoal.update({ where: { id }, data: dto });
  }

  async removeGoal(id: string) {
    await this.ensureExists(this.prisma.serviceGoal, id, 'Meta');
    await this.prisma.serviceGoal.delete({ where: { id } });
    return { message: 'Meta eliminada' };
  }

  // Compara cada meta con el número real de órdenes del periodo.
  // Si la meta es de un técnico, cuenta las órdenes que ÉL realizó
  // (performedBy/assignedTo); si es general, cuenta todas las del tipo.
  async getGoalsProgress(userId?: string) {
    const goals = await this.findAllGoals(userId);

    return Promise.all(
      goals.map(async (goal) => {
        const [year, month] = goal.period.split('-').map(Number);
        const start = new Date(year, month - 1, 1);
        const end = new Date(year, month, 1);

        // La meta se mide en DINERO: se suma el totalCost de las órdenes del
        // periodo. Solo cuentan las entregadas/listas, que son las facturables.
        const where = {
          serviceType: goal.serviceType ?? undefined,
          createdAt: { gte: start, lt: end },
          status: { in: ['LISTO' as const, 'ENTREGADO' as const] },
          ...(goal.userId ? { OR: [{ performedById: goal.userId }, { assignedToId: goal.userId }] } : {}),
        };

        const [sum, count] = await Promise.all([
          this.prisma.serviceOrder.aggregate({ where, _sum: { totalCost: true } }),
          this.prisma.serviceOrder.count({ where }),
        ]);

        const actualAmount = Number(sum._sum.totalCost ?? 0);
        const targetAmount = Number(goal.targetAmount);

        return {
          ...goal,
          targetAmount,
          actualAmount,
          ordersCount: count,
          percentage: targetAmount > 0 ? Math.min(100, Math.round((actualAmount / targetAmount) * 100)) : 0,
        };
      }),
    );
  }
}
