import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { FilterOrdersDto } from '../orders/dto/filter-orders.dto';

// Este módulo reutiliza el mismo modelo de ServiceOrder que 'orders',
// pero está pensado como la vista de "histórico" pura para consulta,
// reportes y auditoría (Requerimiento 3), separada de la operación diaria.
@Injectable()
export class HistoryService {
  constructor(private prisma: PrismaService) {}

  async search(filters: FilterOrdersDto) {
    return this.prisma.serviceOrder.findMany({
      where: {
        status: filters.status,
        serviceType: filters.serviceType,
        assignedToId: filters.assignedToId,
        createdAt: {
          gte: filters.fromDate ? new Date(filters.fromDate) : undefined,
          lte: filters.toDate ? new Date(filters.toDate) : undefined,
        },
        AND: this.buildGeneralSearch(filters.search),
      },
      include: {
        client: true,
        equipment: true,
        createdBy: { select: { id: true, fullName: true } },
        assignedTo: { select: { id: true, fullName: true } },
        statusHistory: { orderBy: { changedAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Requerimiento: búsqueda GENERAL del historial. Un solo cuadro de texto
  // busca en la orden, el cliente (nombre, apellidos, empresa, cédula/NIT,
  // teléfono, correo), el equipo (serie, marca, modelo, tipo), el técnico y
  // el trabajo registrado. Si se escriben varias palabras ("juan hp"), CADA
  // palabra debe aparecer en algún campo, así se puede combinar cliente +
  // equipo y afinar resultados.
  private buildGeneralSearch(search?: string): Prisma.ServiceOrderWhereInput[] | undefined {
    const terms = (search || '').trim().split(/\s+/).filter(Boolean).slice(0, 8);
    if (terms.length === 0) return undefined;

    const ci = (value: string) => ({ contains: value, mode: Prisma.QueryMode.insensitive });

    return terms.map((term) => ({
      OR: [
        { orderNumber: ci(term) },
        { workDescription: ci(term) },
        { serviceAddress: ci(term) },
        { diagnosis: ci(term) },
        { solution: ci(term) },
        {
          client: {
            OR: [
              { nombre: ci(term) },
              { apellidos: ci(term) },
              { companyName: ci(term) },
              { contactPerson: ci(term) },
              { documento: ci(term) },
              { telefonoCelular: ci(term) },
              { telefonoFijo: ci(term) },
              { email: ci(term) },
            ],
          },
        },
        {
          equipment: {
            OR: [
              { serie: ci(term) },
              { area: ci(term) },
              { brand: ci(term) },
              { model: ci(term) },
              { type: ci(term) },
              { customType: ci(term) },
            ],
          },
        },
        { assignedTo: { fullName: ci(term) } },
      ],
    }));
  }

  // Resumen rápido para dashboards: cuántas órdenes hay por estado
  async summary() {
    const grouped = await this.prisma.serviceOrder.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    return grouped.map((g) => ({ status: g.status, count: g._count._all }));
  }
}
