import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

// Estados que se consideran facturables para los totales de dinero.
// Una orden en proceso todavía no representa ingreso real.
const FACTURABLES = ['LISTO', 'ENTREGADO'] as const;

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  private buildDateFilter(fromDate?: string, toDate?: string) {
    if (!fromDate && !toDate) return undefined;
    return {
      gte: fromDate ? new Date(fromDate) : undefined,
      // Se suma un día para que la fecha final quede incluida completa
      lte: toDate ? new Date(new Date(toDate).setHours(23, 59, 59, 999)) : undefined,
    };
  }

  // Informe general del negocio en el rango de fechas indicado
  async getSummary(fromDate?: string, toDate?: string) {
    const createdAt = this.buildDateFilter(fromDate, toDate);
    const where: Prisma.ServiceOrderWhereInput = { createdAt };

    const [total, porEstado, porTipo, porModalidad, facturado] = await Promise.all([
      this.prisma.serviceOrder.count({ where }),

      this.prisma.serviceOrder.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),

      // Cantidad y valor por tipo de servicio
      this.prisma.serviceOrder.groupBy({
        by: ['serviceType'],
        where,
        _count: { _all: true },
        _sum: { totalCost: true },
      }),

      this.prisma.serviceOrder.groupBy({
        by: ['serviceMode'],
        where,
        _count: { _all: true },
        _sum: { totalCost: true },
      }),

      // Totales de dinero, solo sobre órdenes facturables
      this.prisma.serviceOrder.aggregate({
        where: { ...where, status: { in: [...FACTURABLES] } },
        _sum: { totalCost: true, laborCost: true, partsCost: true },
        _count: { _all: true },
      }),
    ]);

    return {
      periodo: { fromDate: fromDate ?? null, toDate: toDate ?? null },
      totalOrdenes: total,
      ordenesFacturables: facturado._count._all,
      valorTotal: Number(facturado._sum.totalCost ?? 0),
      valorManoObra: Number(facturado._sum.laborCost ?? 0),
      valorPartes: Number(facturado._sum.partsCost ?? 0),
      porEstado: porEstado.map((e) => ({ status: e.status, cantidad: e._count._all })),
      porTipoServicio: porTipo.map((t) => ({
        serviceType: t.serviceType,
        cantidad: t._count._all,
        valor: Number(t._sum.totalCost ?? 0),
      })),
      porModalidad: porModalidad.map((m) => ({
        serviceMode: m.serviceMode,
        cantidad: m._count._all,
        valor: Number(m._sum.totalCost ?? 0),
      })),
    };
  }

  // Mismo informe pero desglosado por técnico. Se atribuye la orden a quien
  // la realizó (performedBy) y, si no está registrado, a quien la tiene
  // asignada (assignedTo).
  async getByTechnician(fromDate?: string, toDate?: string) {
    const createdAt = this.buildDateFilter(fromDate, toDate);

    const technicians = await this.prisma.user.findMany({
      // Los administradores también pueden asignarse órdenes; se incluyen,
      // pero solo aparecen en el informe si tienen trabajo en el periodo.
      where: { role: { name: { in: ['TECNICO', 'ADMIN'] } } },
      select: { id: true, fullName: true, isActive: true, role: { select: { name: true } } },
      orderBy: { fullName: 'asc' },
    });

    const rows = await Promise.all(
      technicians.map(async (tech) => {
        const where: Prisma.ServiceOrderWhereInput = {
          createdAt,
          OR: [{ performedById: tech.id }, { AND: [{ performedById: null }, { assignedToId: tech.id }] }],
        };

        const [total, facturado, porTipo] = await Promise.all([
          this.prisma.serviceOrder.count({ where }),
          this.prisma.serviceOrder.aggregate({
            where: { ...where, status: { in: [...FACTURABLES] } },
            _sum: { totalCost: true },
            _count: { _all: true },
          }),
          this.prisma.serviceOrder.groupBy({
            by: ['serviceType'],
            where,
            _count: { _all: true },
            _sum: { totalCost: true },
          }),
        ]);

        return {
          esAdmin: tech.role.name === 'ADMIN',
          technician: { id: tech.id, fullName: tech.fullName, isActive: tech.isActive },
          totalOrdenes: total,
          ordenesFacturables: facturado._count._all,
          valorTotal: Number(facturado._sum.totalCost ?? 0),
          porTipoServicio: porTipo
            .map((t) => ({
              serviceType: t.serviceType,
              cantidad: t._count._all,
              valor: Number(t._sum.totalCost ?? 0),
            }))
            .sort((a, b) => b.cantidad - a.cantidad),
        };
      }),
    );

    // Los técnicos con más trabajo primero
    return rows
      .filter((r) => !r.esAdmin || r.totalOrdenes > 0)
      .map(({ esAdmin, ...row }) => row)
      .sort((a, b) => b.totalOrdenes - a.totalOrdenes);
  }
}
