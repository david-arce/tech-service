import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateEquipmentDto } from './dto/create-equipment.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateEquipmentDto } from './dto/update-equipment.dto';

const EQUIPMENT_INCLUDE = {
  client: true,
  printerDetails: true,
};

@Injectable()
export class EquipmentService {
  constructor(private prisma: PrismaService) {}

  // --- Clientes ---
  async findOrCreateClient(dto: CreateClientDto) {
    const existing = await this.prisma.client.findUnique({ where: { documento: dto.documento } });
    if (existing) return existing;
    return this.prisma.client.create({ data: dto });
  }

  findAllClients(search?: string) {
    return this.prisma.client.findMany({
      where: search
        ? {
            OR: [
              { nombre: { contains: search, mode: 'insensitive' } },
              { apellidos: { contains: search, mode: 'insensitive' } },
              { documento: { contains: search } },
              { telefonoCelular: { contains: search } },
            ],
          }
        : undefined,
      orderBy: { nombre: 'asc' },
    });
  }

  // Requerimiento: consultar el historial completo de un cliente (órdenes + citas),
  // usado tanto por el portal del cliente como por el panel interno.
  async findClientHistory(clientId: string) {
    const [orders, appointments] = await Promise.all([
      this.prisma.serviceOrder.findMany({
        where: { clientId },
        include: { equipment: true, statusHistory: { orderBy: { changedAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.appointment.findMany({
        where: { clientId },
        orderBy: { scheduledAt: 'desc' },
      }),
    ]);
    return { orders, appointments };
  }

  // --- Equipos ---
  async createEquipment(dto: CreateEquipmentDto) {
    const client = await this.prisma.client.findUnique({ where: { id: dto.clientId } });
    if (!client) throw new NotFoundException('Cliente no encontrado');

    const { printerDetails, ...equipmentData } = dto;

    // Requerimiento: un equipo con la MISMA SERIE y el MISMO DUEÑO es el
    // mismo equipo físico, no uno nuevo. Sin esta verificación, cada orden
    // creaba un duplicado y el cliente terminaba con "6 equipos" que en
    // realidad eran el mismo computador entrando 6 veces al taller.
    //
    // La serie se compara normalizada (sin espacios, en mayúsculas) para
    // que "5cg0272n25" y "5CG0272N25 " se reconozcan como la misma.
    const serieNormalizada = equipmentData.serie?.trim().toUpperCase();
    if (serieNormalizada) {
      const existente = await this.prisma.equipment.findFirst({
        where: { clientId: dto.clientId, serie: serieNormalizada },
        include: EQUIPMENT_INCLUDE,
      });

      if (existente) {
        // Se actualizan los datos por si cambió algo (ej. se corrigió el
        // modelo), pero se conserva el MISMO registro y por lo tanto todo
        // su historial de órdenes.
        return this.prisma.equipment.update({
          where: { id: existente.id },
          data: {
            ...equipmentData,
            serie: serieNormalizada,
            printerDetails: printerDetails
              ? { upsert: { create: printerDetails, update: printerDetails } }
              : undefined,
          },
          include: EQUIPMENT_INCLUDE,
        });
      }
    }

    return this.prisma.equipment.create({
      data: {
        ...equipmentData,
        serie: serieNormalizada || equipmentData.serie,
        // El bloque de impresora se crea anidado en la misma transacción
        printerDetails: printerDetails ? { create: printerDetails } : undefined,
      },
      include: EQUIPMENT_INCLUDE,
    });
  }


  // Listado de equipos con búsqueda libre. Incluye el conteo de órdenes de
  // cada equipo, para saber de un vistazo cuáles ya tienen historial.
  findAllEquipment(params: { clientId?: string; search?: string } = {}) {
    const { clientId, search } = params;

    return this.prisma.equipment.findMany({
      where: {
        clientId,
        ...(search
          ? {
              OR: [
                { brand: { contains: search, mode: 'insensitive' as const } },
                { model: { contains: search, mode: 'insensitive' as const } },
                { serie: { contains: search, mode: 'insensitive' as const } },
                { type: { contains: search, mode: 'insensitive' as const } },
                { area: { contains: search, mode: 'insensitive' as const } },
                { client: { documento: { contains: search } } },
                { client: { nombre: { contains: search, mode: 'insensitive' as const } } },
                { client: { apellidos: { contains: search, mode: 'insensitive' as const } } },
                { client: { companyName: { contains: search, mode: 'insensitive' as const } } },
              ],
            }
          : {}),
      },
      include: {
        ...EQUIPMENT_INCLUDE,
        _count: { select: { orders: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Requerimiento: poder corregir/actualizar los datos de un equipo ya
  // registrado sin tener que crearlo de nuevo.
  async updateEquipment(id: string, dto: UpdateEquipmentDto) {
    await this.findOneEquipment(id);

    const { printerDetails, ...equipmentData } = dto;

    return this.prisma.equipment.update({
      where: { id },
      data: {
        ...equipmentData,
        // La serie se guarda normalizada (sin espacios, en mayúsculas) igual
        // que al crear: si aquí se guardara con otro formato, la detección de
        // equipos duplicados por serie dejaría de reconocerlo más adelante.
        serie: equipmentData.serie !== undefined
          ? equipmentData.serie?.trim().toUpperCase()
          : undefined,
        // El bloque de impresora se crea si no existía, o se actualiza si sí
        printerDetails: printerDetails
          ? { upsert: { create: printerDetails, update: printerDetails } }
          : undefined,
      },
      include: EQUIPMENT_INCLUDE,
    });
  }

  // Requerimiento: poder eliminar un equipo registrado por error.
  //
  // Se bloquea si el equipo ya tiene órdenes: borrarlo dejaría esos
  // servicios sin el equipo al que se refieren, rompiendo la trazabilidad
  // del historial del cliente. En ese caso se explica el motivo, igual que
  // se hace al intentar borrar un usuario con actividad.
  async removeEquipment(id: string) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { id },
      include: { _count: { select: { orders: true } } },
    });
    if (!equipment) throw new NotFoundException('Equipo no encontrado');

    if (equipment._count.orders > 0) {
      throw new BadRequestException(
        `No se puede eliminar este equipo porque tiene ${equipment._count.orders} servicio(s) registrado(s). ` +
          'Eliminarlo dejaría esas órdenes sin el equipo al que corresponden.',
      );
    }

    // printerDetails se borra en cascada (definido en el schema)
    await this.prisma.equipment.delete({ where: { id } });
    return { message: 'Equipo eliminado' };
  }

  async searchEquipment(params: { documento?: string; serie?: string }) {
    const { documento, serie } = params;
    if (!documento && !serie) return [];

    return this.prisma.equipment.findMany({
      where: {
        ...(serie ? { serie: { contains: serie, mode: 'insensitive' } } : {}),
        ...(documento ? { client: { documento: { contains: documento } } } : {}),
      },
      include: {
        client: true,
        printerDetails: true,
        // Historial técnico completo del equipo: todas sus órdenes pasadas
        orders: {
          include: {
            assignedTo: { select: { id: true, fullName: true } },
            performedBy: { select: { id: true, fullName: true } },
            parts: true,
            followUps: { orderBy: { createdAt: 'desc' } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOneEquipment(id: string) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { id },
      include: EQUIPMENT_INCLUDE,
    });
    if (!equipment) throw new NotFoundException('Equipo no encontrado');
    return equipment;
  }

  // Ficha completa del equipo: sus datos, su dueño y TODO su historial de
  // servicios. Es lo que se consulta antes de crear una orden nueva para
  // este equipo, para no volver a digitar los datos.
  async getEquipmentDetail(id: string) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { id },
      include: {
        client: true,
        printerDetails: true,
        orders: {
          include: {
            assignedTo: { select: { id: true, fullName: true } },
            performedBy: { select: { id: true, fullName: true } },
            parts: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!equipment) throw new NotFoundException('Equipo no encontrado');

    const facturadas = equipment.orders.filter((o) => ['LISTO', 'ENTREGADO'].includes(o.status));

    return {
      ...equipment,
      summary: {
        totalOrdenes: equipment.orders.length,
        ordenesAbiertas: equipment.orders.filter((o) => !['ENTREGADO', 'CANCELADO'].includes(o.status)).length,
        totalFacturado: facturadas.reduce((acc, o) => acc + Number(o.totalCost || 0), 0),
        ultimoServicio: equipment.orders[0]?.createdAt ?? null,
      },
    };
  }
}
