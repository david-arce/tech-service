import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateClientDto, UpdateClientDto } from './dto/client.dto';

@Injectable()
export class ClientsService {
  constructor(private prisma: PrismaService) {}

  // Listado con búsqueda por documento, nombre, empresa o teléfono
  async findAll(search?: string) {
    const clients = await this.prisma.client.findMany({
      where: search
        ? {
            OR: [
              { documento: { contains: search } },
              { nombre: { contains: search, mode: 'insensitive' } },
              { apellidos: { contains: search, mode: 'insensitive' } },
              { companyName: { contains: search, mode: 'insensitive' } },
              { telefonoCelular: { contains: search } },
            ],
          }
        : undefined,
      include: {
        // Conteos rápidos para la tabla, sin traer todos los registros
        _count: { select: { orders: true, equipment: true } },
      },
      orderBy: [{ isCompany: 'desc' }, { nombre: 'asc' }],
    });

    return clients;
  }

  async findOne(id: string) {
    const client = await this.prisma.client.findUnique({
      where: { id },
      include: { _count: { select: { orders: true, equipment: true } } },
    });
    if (!client) throw new NotFoundException('Cliente no encontrado');
    return client;
  }

  // Búsqueda por documento: la usa el autocompletado del ingreso de equipos
  async findByDocument(documento: string) {
    return this.prisma.client.findUnique({ where: { documento } });
  }

  async create(dto: CreateClientDto) {
    const existing = await this.prisma.client.findUnique({ where: { documento: dto.documento } });
    if (existing) {
      throw new ConflictException(`Ya existe un cliente con el documento ${dto.documento}`);
    }
    return this.prisma.client.create({ data: dto });
  }

  async update(id: string, dto: UpdateClientDto) {
    await this.findOne(id);

    // Si se cambia el documento, no puede chocar con otro cliente
    if (dto.documento) {
      const other = await this.prisma.client.findUnique({ where: { documento: dto.documento } });
      if (other && other.id !== id) {
        throw new ConflictException(`Ya existe otro cliente con el documento ${dto.documento}`);
      }
    }

    return this.prisma.client.update({ where: { id }, data: dto });
  }

  // Trazabilidad completa: todos los equipos y servicios del cliente, con
  // totales facturados. Pensado para clientes empresa con muchos equipos.
  async getTraceability(id: string) {
    const client = await this.findOne(id);

    const [equipment, orders, appointments] = await Promise.all([
      this.prisma.equipment.findMany({
        where: { clientId: id },
        include: {
          orders: {
            select: { id: true, orderNumber: true, status: true, serviceType: true, createdAt: true, totalCost: true },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.serviceOrder.findMany({
        where: { clientId: id },
        include: {
          equipment: { select: { id: true, type: true, brand: true, model: true, serie: true, area: true } },
          assignedTo: { select: { id: true, fullName: true } },
          performedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.appointment.findMany({
        where: { clientId: id },
        orderBy: { scheduledAt: 'desc' },
      }),
    ]);

    // Resumen económico: solo cuentan las órdenes ya facturables
    const facturables = orders.filter((o) => ['LISTO', 'ENTREGADO'].includes(o.status));
    const totalFacturado = facturables.reduce((acc, o) => acc + Number(o.totalCost || 0), 0);
    const enProceso = orders.filter((o) => !['ENTREGADO', 'CANCELADO'].includes(o.status)).length;

    return {
      client,
      summary: {
        totalEquipos: equipment.length,
        totalOrdenes: orders.length,
        ordenesEnProceso: enProceso,
        totalFacturado,
      },
      equipment,
      orders,
      appointments,
    };
  }

  // Requerimiento: eliminar un cliente o empresa registrado por error.
  //
  // Se bloquea si ya tiene equipos, órdenes o citas: borrarlo dejaría esos
  // registros sin el cliente al que pertenecen, rompiendo la trazabilidad
  // del historial (y la propia base de datos lo rechazaría, porque equipos
  // y órdenes exigen un cliente). Se explica el motivo en vez de fallar con
  // un error técnico incomprensible.
  async remove(id: string) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client) throw new NotFoundException('Cliente no encontrado');

    const [equipos, ordenes, citas] = await Promise.all([
      this.prisma.equipment.count({ where: { clientId: id } }),
      this.prisma.serviceOrder.count({ where: { clientId: id } }),
      this.prisma.appointment.count({ where: { clientId: id } }),
    ]);

    const total = equipos + ordenes + citas;
    if (total > 0) {
      const nombre = client.isCompany && client.companyName
        ? client.companyName
        : `${client.nombre} ${client.apellidos}`;
      throw new BadRequestException(
        `No se puede eliminar a ${nombre} porque tiene actividad registrada ` +
          `(${equipos} equipo(s), ${ordenes} orden(es), ${citas} cita(s)). ` +
          'Eliminarlo dejaría esos registros sin el cliente al que pertenecen.',
      );
    }

    await this.prisma.client.delete({ where: { id } });
    return { message: 'Cliente eliminado' };
  }
}
