import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { EmailService } from '../email/email.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private prisma: PrismaService,
    private whatsappService: WhatsappService,
    private emailService: EmailService,
  ) {}

  // Evita agendar dos citas al mismo técnico en un horario que se traslapa
  private async assertNoOverlap(
    assignedToId: string | undefined,
    scheduledAt: Date,
    durationMin: number,
    excludeId?: string,
  ) {
    if (!assignedToId) return;

    const start = scheduledAt;
    const end = new Date(start.getTime() + durationMin * 60000);

    const conflicting = await this.prisma.appointment.findFirst({
      where: {
        id: excludeId ? { not: excludeId } : undefined,
        assignedToId,
        status: { notIn: ['CANCELADA', 'COMPLETADA', 'NO_ASISTIO'] },
        scheduledAt: { lt: end },
      },
    });

    if (conflicting) {
      const conflictEnd = new Date(conflicting.scheduledAt.getTime() + conflicting.durationMin * 60000);
      if (conflictEnd > start) {
        throw new ConflictException('El técnico ya tiene una cita agendada que se cruza con este horario');
      }
    }
  }

  // Requerimiento 1: el cliente puede escribir la hora manualmente, así que
  // se valida contra el horario de atención y los días cerrados que el ADMIN
  // configuró en Ajustes. Se valida en el backend porque el frontend puede
  // saltarse (o desconocer) las reglas.
  private async assertWithinBusinessHours(scheduledAt: Date) {
    const settings = await this.prisma.appSettings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });

    if (scheduledAt < new Date()) {
      throw new BadRequestException('No se puede agendar en una fecha u hora que ya pasó.');
    }

    const iso = `${scheduledAt.getFullYear()}-${String(scheduledAt.getMonth() + 1).padStart(2, '0')}-${String(scheduledAt.getDate()).padStart(2, '0')}`;

    if (settings.closedWeekdays.includes(scheduledAt.getDay())) {
      throw new BadRequestException('No atendemos ese día de la semana. Elige otra fecha.');
    }
    if (settings.closedDates.includes(iso)) {
      throw new BadRequestException('Esa fecha está marcada como cerrada. Elige otra.');
    }

    const hora = scheduledAt.getHours();
    if (hora < settings.workStartHour || hora >= settings.workEndHour) {
      throw new BadRequestException(
        `El horario de atención es de ${String(settings.workStartHour).padStart(2, '0')}:00 a ${String(settings.workEndHour).padStart(2, '0')}:00. Elige una hora dentro de ese rango.`,
      );
    }

    // Tope diario configurado por el admin (0 = sin tope propio)
    if (settings.maxAppointmentsPerDay > 0) {
      const inicioDia = new Date(scheduledAt);
      inicioDia.setHours(0, 0, 0, 0);
      const finDia = new Date(inicioDia);
      finDia.setDate(finDia.getDate() + 1);

      const delDia = await this.prisma.appointment.count({
        where: {
          scheduledAt: { gte: inicioDia, lt: finDia },
          status: { notIn: ['CANCELADA', 'NO_ASISTIO'] },
        },
      });
      if (delDia >= settings.maxAppointmentsPerDay) {
        throw new BadRequestException('Ya no hay cupo disponible para ese día. Elige otra fecha.');
      }
    }

    // Capacidad de la franja: tantas citas simultáneas como técnicos activos
    const tecnicos = await this.prisma.user.count({
      where: { isActive: true, role: { name: 'TECNICO' } },
    });
    if (tecnicos === 0) {
      throw new BadRequestException('En este momento no hay técnicos disponibles para agendar.');
    }

    const inicioFranja = new Date(scheduledAt);
    inicioFranja.setMinutes(0, 0, 0);
    const finFranja = new Date(inicioFranja);
    finFranja.setHours(finFranja.getHours() + 1);

    const enFranja = await this.prisma.appointment.count({
      where: {
        scheduledAt: { gte: inicioFranja, lt: finFranja },
        status: { notIn: ['CANCELADA', 'NO_ASISTIO'] },
      },
    });
    if (enFranja >= tecnicos) {
      throw new BadRequestException('Esa hora ya está ocupada. Elige otro horario disponible.');
    }
  }

  private async create(dto: CreateAppointmentDto, source: 'PUBLICO' | 'INTERNO') {
    const scheduledAt = new Date(dto.scheduledAt);
    const durationMin = dto.durationMin ?? 30;

    // Solo se valida el horario en el agendamiento PÚBLICO: el personal
    // interno puede necesitar agendar fuera de horario en casos puntuales.
    if (source === 'PUBLICO') {
      await this.assertWithinBusinessHours(scheduledAt);
    }

    await this.assertNoOverlap(dto.assignedToId, scheduledAt, durationMin);

    const appointment = await this.prisma.appointment.create({
      data: {
        clientId: dto.clientId,
        documento: dto.documento,
        contactName: dto.contactName,
        contactLastName: dto.contactLastName,
        contactPhone: dto.contactPhone,
        contactEmail: dto.contactEmail,
        serviceTypeName: dto.serviceTypeName,
        problemDescription: dto.problemDescription,
        address: dto.address,
        city: dto.city,
        homeServiceFee: dto.homeServiceFee,
        serviceModality: dto.serviceModality,
        scheduledAt,
        durationMin,
        assignedToId: dto.assignedToId,
        notes: dto.notes,
        source,
        // Requerimiento 2: las citas agendadas se marcan prioritarias en las listas de trabajo
        priority: true,
      },
      include: { client: true, assignedTo: { select: { id: true, fullName: true } } },
    });

    this.whatsappService.sendAppointmentConfirmation(
      appointment.contactPhone,
      appointment.contactName,
      scheduledAt.toLocaleString('es-CO'),
      appointment.problemDescription,
    );

    // Confirmación por correo, si el cliente dejó su email (es opcional en el
    // formulario público). No se espera (await) para no retrasar la respuesta.
    if (appointment.contactEmail) {
      this.emailService
        .sendAppointmentConfirmation(appointment.contactEmail, {
          contactName: appointment.contactName,
          scheduledAt: appointment.scheduledAt,
          problemDescription: appointment.problemDescription,
          serviceModality: appointment.serviceModality,
          address: appointment.address,
        })
        .catch(() => undefined);
    }

    return appointment;
  }

  // Disponibilidad para el calendario del formulario público.
  // Devuelve, para cada día del mes consultado, si se pueden agendar citas y
  // qué franjas horarias siguen libres.
  //
  // Reglas de negocio (ajustables en las constantes de abajo):
  //  - No se agenda en domingo ni en fechas pasadas.
  //  - Horario de atención de 8:00 a 17:00, en bloques de 1 hora.
  //  - Cada franja admite hasta MAX_POR_FRANJA citas simultáneas (la
  //    capacidad del taller). Al llenarse, la franja deja de ofrecerse.
  async getAvailability(year: number, month: number) {
    // Horario, días cerrados y cupo diario los define el ADMIN desde Ajustes
    const settings = await this.prisma.appSettings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });
    const HORA_INICIO = settings.workStartHour;
    const HORA_FIN = settings.workEndHour;
    const DIAS_CERRADOS = settings.closedWeekdays;
    const FECHAS_CERRADAS = settings.closedDates;
    const MAX_POR_DIA = settings.maxAppointmentsPerDay;

    // La capacidad por franja se calcula automáticamente: es el número de
    // técnicos activos. Si hay 4 técnicos, se pueden atender 4 citas a la
    // misma hora; al contratar o desactivar técnicos, la agenda se ajusta
    // sola sin tocar código.
    const techniciansCount = await this.prisma.user.count({
      where: { isActive: true, role: { name: 'TECNICO' } },
    });

    // Si no hay técnicos activos, no se puede agendar nada. Se devuelve el
    // mes completo como no disponible, con un motivo explícito para que el
    // portal público muestre un mensaje claro en vez de un calendario vacío.
    const capacidadPorFranja = techniciansCount;

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const booked = await this.prisma.appointment.findMany({
      where: {
        scheduledAt: { gte: start, lt: end },
        status: { notIn: ['CANCELADA', 'NO_ASISTIO'] },
      },
      select: { scheduledAt: true },
    });

    // Se cuentan las citas ya tomadas por día+hora y también por día completo
    const counts: Record<string, number> = {};
    const dayCounts: Record<number, number> = {};
    booked.forEach((b) => {
      const d = b.scheduledAt;
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
      counts[key] = (counts[key] || 0) + 1;
      dayCounts[d.getDate()] = (dayCounts[d.getDate()] || 0) + 1;
    });

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const days: Array<{ date: string; available: boolean; reason?: string; slots: string[] }> = [];
    const diasDelMes = new Date(year, month, 0).getDate();

    for (let dia = 1; dia <= diasDelMes; dia++) {
      const fecha = new Date(year, month - 1, dia);
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

      if (fecha < hoy) {
        days.push({ date: iso, available: false, reason: 'PASADO', slots: [] });
        continue;
      }
      if (DIAS_CERRADOS.includes(fecha.getDay()) || FECHAS_CERRADAS.includes(iso)) {
        days.push({ date: iso, available: false, reason: 'CERRADO', slots: [] });
        continue;
      }
      // Tope diario configurado por el admin (0 = sin tope propio)
      if (MAX_POR_DIA > 0 && (dayCounts[dia] || 0) >= MAX_POR_DIA) {
        days.push({ date: iso, available: false, reason: 'COMPLETO', slots: [] });
        continue;
      }
      if (capacidadPorFranja === 0) {
        days.push({ date: iso, available: false, reason: 'SIN_TECNICOS', slots: [] });
        continue;
      }

      const slots: string[] = [];
      for (let hora = HORA_INICIO; hora < HORA_FIN; hora++) {
        const key = `${year}-${month - 1}-${dia}-${hora}`;
        if ((counts[key] || 0) < capacidadPorFranja) {
          slots.push(`${String(hora).padStart(2, '0')}:00`);
        }
      }

      days.push({
        date: iso,
        available: slots.length > 0,
        reason: slots.length === 0 ? 'COMPLETO' : undefined,
        slots,
      });
    }

    // Se devuelve la capacidad para que el frontend pueda explicar al cliente
    // por qué no hay disponibilidad cuando no hay técnicos activos.
    return {
      year,
      month,
      capacityPerSlot: capacidadPorFranja,
      workStartHour: HORA_INICIO,
      workEndHour: HORA_FIN,
      maxPerDay: MAX_POR_DIA,
      days,
    };
  }

  // Requerimiento: el cliente agenda directamente su cita, sin login
  createPublic(dto: CreateAppointmentDto) {
    return this.create(dto, 'PUBLICO');
  }

  // Agendamiento hecho por el personal de la empresa desde el panel interno
  createInternal(dto: CreateAppointmentDto) {
    return this.create(dto, 'INTERNO');
  }

  findAll(filters: { fromDate?: string; toDate?: string; assignedToId?: string }) {
    return this.prisma.appointment.findMany({
      where: {
        assignedToId: filters.assignedToId,
        scheduledAt: {
          gte: filters.fromDate ? new Date(filters.fromDate) : undefined,
          lte: filters.toDate ? new Date(filters.toDate) : undefined,
        },
      },
      include: {
        client: true,
        assignedTo: { select: { id: true, fullName: true } },
        // Permite que la tabla muestre si la cita ya derivó en una orden
        resultingOrder: { select: { id: true, orderNumber: true } },
      },
      // Las citas prioritarias aparecen primero en las listas de trabajo
      orderBy: [{ priority: 'desc' }, { scheduledAt: 'asc' }],
    });
  }

  async findOne(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { client: true, assignedTo: { select: { id: true, fullName: true } } },
    });
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    return appointment;
  }

  async update(id: string, dto: UpdateAppointmentDto) {
    const existing = await this.findOne(id);

    if (dto.scheduledAt || dto.assignedToId || dto.durationMin) {
      await this.assertNoOverlap(
        dto.assignedToId ?? existing.assignedToId ?? undefined,
        dto.scheduledAt ? new Date(dto.scheduledAt) : existing.scheduledAt,
        dto.durationMin ?? existing.durationMin,
        id,
      );
    }

    return this.prisma.appointment.update({
      where: { id },
      data: { ...dto, scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : undefined },
    });
  }

  // Asigna (o reasigna) el técnico que atenderá la cita. Valida que no se
  // cruce con otra cita del mismo técnico y avisa al cliente por WhatsApp.
  async assignTechnician(id: string, assignedToId: string | null) {
    const appointment = await this.findOne(id);

    if (assignedToId) {
      const technician = await this.prisma.user.findUnique({ where: { id: assignedToId } });
      if (!technician || !technician.isActive) {
        throw new NotFoundException('Técnico no encontrado o inactivo');
      }

      await this.assertNoOverlap(assignedToId, appointment.scheduledAt, appointment.durationMin, id);
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { assignedToId },
      include: { client: true, assignedTo: { select: { id: true, fullName: true } } },
    });

    if (assignedToId && updated.assignedTo) {
      this.whatsappService.sendAppointmentAssignment(
        updated.contactPhone,
        updated.contactName,
        updated.scheduledAt.toLocaleString('es-CO'),
        updated.assignedTo.fullName,
      );

      if (updated.contactEmail) {
        this.emailService
          .sendAppointmentAssignment(updated.contactEmail, {
            contactName: updated.contactName,
            scheduledAt: updated.scheduledAt,
            technicianName: updated.assignedTo.fullName,
          })
          .catch(() => undefined);
      }

      // Requerimiento: el técnico también recibe su propio correo, con los
      // datos que necesita para presentarse a la cita. No se espera (await)
      // para no retrasar la respuesta del panel si el correo tarda.
      this.notifyTechnicianAppointment(id, assignedToId);
    }

    return updated;
  }

  // Avisa por correo al técnico que acaba de recibir una cita. Se ejecuta en
  // segundo plano: un fallo de correo no debe impedir la asignación.
  private async notifyTechnicianAppointment(appointmentId: string, technicianId: string) {
    try {
      const [appointment, technician] = await Promise.all([
        this.prisma.appointment.findUnique({
          where: { id: appointmentId },
          include: { client: true },
        }),
        this.prisma.user.findUnique({ where: { id: technicianId } }),
      ]);

      if (!appointment || !technician) return;

      const direccion = appointment.address ?? appointment.client?.address ?? undefined;

      // Correo y WhatsApp son INDEPENDIENTES: si el técnico solo tiene uno
      // de los dos datos registrados, igual recibe el aviso por ese canal.
      if (technician.email) {
        await this.emailService.sendAppointmentAssignmentToTechnician(technician.email, {
          technicianName: technician.fullName,
          contactName: appointment.contactName,
          contactPhone: appointment.contactPhone,
          scheduledAt: appointment.scheduledAt,
          problemDescription: appointment.problemDescription ?? undefined,
          address: direccion,
          serviceModality: appointment.serviceModality ?? undefined,
        });
      } else {
        this.logger.warn(`El técnico ${technician.fullName} no tiene correo registrado`);
      }

      // Requerimiento: el mismo aviso también por WhatsApp. El detalle se
      // condensa en una sola línea porque las plantillas de Meta no admiten
      // saltos de línea dentro de una variable.
      if (technician.phone) {
        const detalle = [
          appointment.problemDescription && `Motivo: ${appointment.problemDescription}`,
          appointment.serviceModality && `Modalidad: ${appointment.serviceModality}`,
          direccion && `Dirección: ${direccion}`,
        ]
          .filter(Boolean)
          .join(' · ');

        this.whatsappService.sendAppointmentAssignmentToTechnician(technician.phone, {
          technicianName: technician.fullName,
          scheduledAtText: appointment.scheduledAt.toLocaleString('es-CO'),
          clientName: appointment.contactName,
          detail: detalle || 'Revisa el detalle en el panel.',
        });
      } else {
        this.logger.warn(`El técnico ${technician.fullName} no tiene teléfono registrado`);
      }
    } catch (error) {
      this.logger.error(`No se pudo notificar al técnico de la cita ${appointmentId}`, error);
    }
  }

  // Requerimiento: crear una orden de servicio a partir de una cita.
  // Devuelve los datos de la cita ya mapeados al formulario de ingreso, y el
  // cliente existente si la cédula ya está registrada (para no duplicarlo).
  async getPrefillForOrder(id: string, currentUser?: JwtPayload) {
    // Se consulta directamente incluyendo resultingOrder, porque el include
    // por defecto de findOne() no trae esa relación.
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { resultingOrder: { select: { id: true, orderNumber: true } } },
    });

    if (!appointment) throw new NotFoundException('Cita no encontrada');

    // Requerimiento: un técnico puede crear la orden de SU cita asignada,
    // pero no la de citas de otros técnicos. ADMIN y RECEPCION no tienen
    // esta restricción (son quienes coordinan la agenda completa).
    if (currentUser?.role === 'TECNICO' && appointment.assignedToId !== currentUser.sub) {
      throw new ForbiddenException(
        'Solo puedes crear la orden de las citas que tienes asignadas.',
      );
    }

    if (appointment.resultingOrder) {
      throw new ConflictException(
        `Esta cita ya tiene la orden de servicio ${appointment.resultingOrder.orderNumber} creada`,
      );
    }

    // Se busca al cliente por documento: si ya vino antes, se reutilizan sus
    // datos completos en vez de los de contacto sueltos de la cita.
    const existingClient = await this.prisma.client.findUnique({
      where: { documento: appointment.documento },
    });

    // Si la cita ya trae apellidos separados se usan tal cual; si no (citas
    // antiguas), se parte el nombre completo como respaldo.
    const partes = (appointment.contactName || '').trim().split(/\s+/);
    const nombre = appointment.contactLastName ? appointment.contactName : partes[0] || '';
    const apellidos = appointment.contactLastName || partes.slice(1).join(' ');

    return {
      appointmentId: appointment.id,
      serviceTypeName: appointment.serviceTypeName,
      problemDescription: appointment.problemDescription,
      assignedToId: appointment.assignedToId,
      existingClientId: existingClient?.id ?? null,
      client: existingClient
        ? {
            documento: existingClient.documento,
            nombre: existingClient.nombre,
            apellidos: existingClient.apellidos,
            ciudad: existingClient.ciudad || appointment.city || '',
            telefonoFijo: existingClient.telefonoFijo || '',
            telefonoCelular: existingClient.telefonoCelular,
            email: existingClient.email || appointment.contactEmail || '',
            address: existingClient.address || appointment.address || '',
            isCompany: existingClient.isCompany ?? false,
            companyName: existingClient.companyName || '',
            contactPerson: existingClient.contactPerson || '',
          }
        : {
            documento: appointment.documento,
            nombre,
            apellidos,
            ciudad: appointment.city || '',
            telefonoFijo: '',
            telefonoCelular: appointment.contactPhone,
            email: appointment.contactEmail || '',
            address: appointment.address || '',
          },
    };
  }

  // Marca la cita como completada una vez que su orden fue creada
  async markCompleted(id: string) {
    return this.prisma.appointment.update({
      where: { id },
      data: { status: 'COMPLETADA' },
    });
  }

  async cancel(id: string) {
    await this.findOne(id);
    return this.prisma.appointment.update({ where: { id }, data: { status: 'CANCELADA' } });
  }
}
