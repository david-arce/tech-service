import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { Prisma, OrderStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { EmailService } from '../email/email.service';
import { PdfService } from '../pdf/pdf.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { FilterOrdersDto } from './dto/filter-orders.dto';
import { CreateOrderPartDto } from './dto/create-order-part.dto';
import { CreateOrderFollowUpDto } from './dto/create-order-follow-up.dto';
import { UpdateOrderFollowUpDto } from './dto/update-order-follow-up.dto';

// Include reutilizado en varios métodos para no repetirlo
const ORDER_DETAIL_INCLUDE = {
  client: true,
  equipment: { include: { printerDetails: true } },
  createdBy: { select: { id: true, fullName: true } },
  assignedTo: { select: { id: true, fullName: true } },
  receivedBy: { select: { id: true, fullName: true } },
  performedBy: { select: { id: true, fullName: true } },
  statusHistory: { orderBy: { changedAt: 'asc' as const } },
  parts: { orderBy: { createdAt: 'asc' as const } },
  // Ascendente, igual que statusHistory: los tickets asignan cada actividad
  // al tramo de estado en que ocurrió comparando fechas, y leerlas en orden
  // cronológico hace que la bitácora se lea de principio a fin.
  followUps: { orderBy: { createdAt: 'asc' as const }, include: { createdBy: { select: { id: true, fullName: true } } } },
  originAppointment: true,
};

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private whatsappService: WhatsappService,
    private emailService: EmailService,
    private pdfService: PdfService,
  ) {}

  // Genera el número de orden y crea el registro. Reintenta con el
  // siguiente número si, por una carrera de milisegundos, otra orden se
  // adelantó a tomar ese mismo número (caso raro: dos personas creando una
  // orden en el instante exacto). Sin este reintento, esa carrera devolvería
  // un error 500 al usuario en vez de simplemente resolverse sola.
  private async createOrderWithUniqueNumber(dto: CreateOrderDto, createdById: string, isPriority: boolean) {
    const INTENTOS_MAXIMOS = 3;

    for (let intento = 1; intento <= INTENTOS_MAXIMOS; intento++) {
      const orderNumber = await this.generateOrderNumber();
      try {
        return await this.prisma.serviceOrder.create({
          data: {
            orderNumber,
            serviceType: dto.serviceType,
            serviceMode: dto.serviceMode ?? 'PRESENCIAL',
            clientId: dto.clientId,
            equipmentId: dto.equipmentId,
            // Servicios sin equipo (instalaciones, montajes en sitio): la
            // instrucción del trabajo y su ubicación viven en la propia orden.
            workDescription: dto.workDescription,
            serviceAddress: dto.serviceAddress,
            formData: dto.formData as Prisma.InputJsonValue,
            estimatedAt: dto.estimatedAt ? new Date(dto.estimatedAt) : undefined,
            createdById,
            assignedToId: dto.assignedToId,
            // Ciclo de vida: quien crea la orden es quien RECIBIÓ el equipo
            receivedById: createdById,
            originAppointmentId: dto.appointmentId,
            isPriority,
            statusHistory: {
              create: { status: 'RECIBIDO', note: 'Orden creada' },
            },
          },
          include: { client: true, equipment: true, statusHistory: true },
        });
      } catch (error: any) {
        // P2002 = violación de restricción única (Prisma). Solo se reintenta
        // ese caso específico; cualquier otro error se propaga tal cual.
        const esColisionDeNumero =
          error?.code === 'P2002' && error?.meta?.target?.includes?.('orderNumber');
        if (!esColisionDeNumero || intento === INTENTOS_MAXIMOS) throw error;
        this.logger.warn(`Colisión generando ${orderNumber}, reintentando (intento ${intento})`);
      }
    }
    // Inalcanzable en la práctica (el for siempre retorna o lanza), pero
    // TypeScript exige un valor de retorno en todos los caminos.
    throw new Error('No se pudo generar un número de orden único');
  }

  // Genera un consecutivo legible tipo OS-2026-0001 para el ticket y el QR.
  // Público porque el frontend lo usa para mostrar el número en el formulario
  // ANTES de guardar la orden (ver /orders/next-number).
  //
  // IMPORTANTE: se calcula a partir del NÚMERO MÁS ALTO ya usado, no de
  // cuántas órdenes existen actualmente (count). Con count(), borrar una
  // orden (ver OrdersService.remove) hace que el conteo baje, y el
  // siguiente "+1" puede volver a caer sobre un número que ya está en uso
  // por una orden que sigue existiendo — eso fue justo el bug reportado:
  // "OS-2026-0002" se generaba una y otra vez porque ya se había borrado
  // otra orden antes, sin que el conteo lo reflejara correctamente.
  async generateOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const last = await this.prisma.serviceOrder.findFirst({
      where: { orderNumber: { startsWith: `OS-${year}-` } },
      orderBy: { orderNumber: 'desc' },
      select: { orderNumber: true },
    });
    const lastSeq = last ? parseInt(last.orderNumber.split('-').pop()!, 10) || 0 : 0;
    const next = String(lastSeq + 1).padStart(4, '0');
    return `OS-${year}-${next}`;
  }

  // Requerimiento 2: ingreso de equipos/servicio mediante formulario dinámico
  // Requerimiento 6: crea la orden que luego se convierte en ticket imprimible
  async create(dto: CreateOrderDto, createdById: string) {
    // Si la orden nace de una cita agendada (portal público o interno),
    // hereda su prioridad para que aparezca primero en la lista de espera.
    let isPriority = false;
    if (dto.appointmentId) {
      const appointment = await this.prisma.appointment.findUnique({ where: { id: dto.appointmentId } });
      if (!appointment) throw new NotFoundException('Cita de origen no encontrada');
      isPriority = appointment.priority;
    }

    // La prioridad existe para que las citas agendadas no se queden sin
    // atender: en cuanto la orden YA tiene técnico asignado, deja de estar
    // en espera y cede el turno a las demás. Antes esto solo se limpiaba al
    // asignar el técnico DESPUÉS (ver update()); si la orden se creaba ya
    // con técnico desde el formulario, se quedaba marcada como prioritaria
    // para siempre.
    if (dto.assignedToId) {
      isPriority = false;
    }

    const order = await this.createOrderWithUniqueNumber(dto, createdById, isPriority);

    // Requerimiento: confirmar la orden con el cliente por WhatsApp y enviarle
    // el comprobante (PDF A4) por correo y WhatsApp. Nada de esto se espera
    // (await), para no retrasar la respuesta al usuario que hace el ingreso.
    //
    // Si la plantilla de confirmación (orden_recibida) ya tiene el PDF como
    // encabezado (WHATSAPP_TEMPLATES_CON_PDF), el PDF va DENTRO de ese mismo
    // mensaje; si no, la confirmación sale como siempre y el PDF aparte.
    if (this.whatsappService.templateIncludesPdf('WHATSAPP_TEMPLATE_ORDER_RECEIVED')) {
      this.sendReceipt(order.id, { whatsappVia: 'confirmacion' }).catch((err) =>
        this.logger.warn(`No se pudo enviar el comprobante de ${order.orderNumber}: ${err?.message}`),
      );
    } else {
      this.whatsappService.sendOrderConfirmation(
        order.client.telefonoCelular,
        order.orderNumber,
        this.resumenServicio(order),
        this.nombreCliente(order.client),
      );
      this.sendReceipt(order.id).catch((err) =>
        this.logger.warn(`No se pudo enviar el comprobante de ${order.orderNumber}: ${err?.message}`),
      );
    }

    // Requerimiento: si la orden nace con un técnico ya asignado (el
    // selector "Técnico que realiza el ingreso" del formulario de creación),
    // se le notifica igual que cuando se asigna después desde el detalle de
    // la orden — es el mismo evento, solo que ocurre en el mismo momento de
    // crear en vez de en una edición posterior.
    if (dto.assignedToId) {
      this.notifyTechnicianAssignment(order.id, dto.assignedToId);
    }

    return order;
  }

  // Requerimiento: en el WhatsApp de "orden recibida" se muestra un resumen
  // corto de QUÉ se recibió, en vez del tipo de servicio (que casi siempre
  // era "OTRO" desde que se quitó ese campo del ingreso):
  //  - con equipo: tipo + marca + modelo  → "Impresora HP LaserJet Pro M404"
  //  - sin equipo: el trabajo a realizar, acortado a pocas palabras
  private resumenServicio(order: {
    serviceType?: string | null;
    workDescription?: string | null;
    equipment?: {
      type?: string | null;
      customType?: string | null;
      brand?: string | null;
      model?: string | null;
      area?: string | null;
    } | null;
  }): string {
    const eq = order.equipment;
    if (eq) {
      const tipo = eq.customType || eq.type;
      const marca = eq.brand && eq.brand !== 'Sin marca' ? eq.brand : '';
      const resumen = [tipo, marca, eq.model].map((t) => (t || '').trim()).filter(Boolean).join(' ');
      // En empresas con muchos equipos, el área ayuda a saber cuál es
      if (resumen) return eq.area?.trim() ? `${resumen} - ${eq.area.trim()}` : resumen;
    }
    const trabajo = (order.workDescription || '').replace(/\s+/g, ' ').trim();
    if (trabajo) {
      if (trabajo.length <= 60) return trabajo;
      const corte = trabajo.slice(0, 59);
      const espacio = corte.lastIndexOf(' ');
      let texto = (espacio > 30 ? corte.slice(0, espacio) : corte).replace(/[\s,;:.-]+$/, '');
      // No terminar en un conector suelto ("…reestructuración de la…")
      const CONECTORES = /\s+(de|del|la|las|el|los|y|e|o|u|con|en|a|al|para|por|sin|un|una)$/i;
      while (CONECTORES.test(texto)) texto = texto.replace(CONECTORES, '');
      return `${texto}…`;
    }
    if (!order.serviceType || order.serviceType === 'OTRO') return 'servicio técnico';
    return String(order.serviceType).replace(/_/g, ' ').toLowerCase();
  }

  // Nombre a mostrar al cliente: razón social si es empresa
  private nombreCliente(client: { nombre: string; isCompany?: boolean | null; companyName?: string | null }): string {
    return client.isCompany && client.companyName ? client.companyName : client.nombre;
  }

  // Genera la orden en hoja A4 (una sola vez) y la envía al cliente por
  // correo y por WhatsApp. Se usa al crear la orden y desde el botón
  // "Enviar comprobante" del detalle.
  // Requerimiento: se envía el PDF A4 (más completo y legible), no el
  // ticket térmico de 80 mm, que está pensado para imprimir en rollo.
  //
  // `whatsappVia` decide cómo viaja el PDF por WhatsApp:
  //  - 'confirmacion': dentro de la plantilla orden_recibida (con encabezado PDF)
  //  - 'auto' (por defecto): plantilla dedicada orden_comprobante si existe;
  //    si no, la plantilla con PDF que corresponda al estado de la orden
  //    (orden_lista si ya está LISTA/ENTREGADA, orden_recibida si no); y como
  //    último recurso, documento libre (solo llega con ventana de 24h).
  async sendReceipt(orderId: string, opts: { whatsappVia?: 'auto' | 'confirmacion' } = {}) {
    const order = await this.findOne(orderId);
    const pdfBuffer = await this.pdfService.generateTicketPdfA4(order);
    const clientName = order.client.isCompany && order.client.companyName
      ? order.client.companyName
      : `${order.client.nombre} ${order.client.apellidos}`.trim();

    const wa = this.whatsappService;
    const enviarConfirmacion = () =>
      wa.sendOrderConfirmation(
        order.client.telefonoCelular,
        order.orderNumber,
        this.resumenServicio(order),
        this.nombreCliente(order.client),
        pdfBuffer,
      );
    const enviarLista = () =>
      wa.sendCompletionNotice(
        order.client.telefonoCelular,
        order.orderNumber,
        order.totalCost ? Number(order.totalCost) : undefined,
        pdfBuffer,
      );
    const enviarDocumento = () =>
      wa.sendOrderReceiptDocument(order.client.telefonoCelular, { clientName, orderNumber: order.orderNumber, pdfBuffer });

    let whatsappPromise: Promise<boolean>;
    if (opts.whatsappVia === 'confirmacion') {
      whatsappPromise = enviarConfirmacion();
    } else if (wa.hasReceiptDocumentTemplate()) {
      whatsappPromise = enviarDocumento();
    } else if (['LISTO', 'ENTREGADO'].includes(order.status) && wa.templateIncludesPdf('WHATSAPP_TEMPLATE_ORDER_READY')) {
      whatsappPromise = enviarLista();
    } else if (wa.templateIncludesPdf('WHATSAPP_TEMPLATE_ORDER_RECEIVED')) {
      whatsappPromise = enviarConfirmacion();
    } else {
      whatsappPromise = enviarDocumento();
    }

    const [emailSent, whatsappSent] = await Promise.all([
      order.client.email
        ? this.emailService
            .sendOrderReceipt(order.client.email, order.orderNumber, pdfBuffer)
            .then(Boolean)
            .catch(() => false)
        : Promise.resolve(false),
      whatsappPromise.catch(() => false),
    ]);

    if (emailSent) {
      await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { emailSentAt: new Date() } });
    }
    return {
      email: { sent: emailSent, to: order.client.email || null },
      whatsapp: { sent: whatsappSent, to: order.client.telefonoCelular || null },
    };
  }

  // Botón "Enviar comprobante": a diferencia del envío automático, aquí sí
  // se informa al usuario por qué canales salió y si alguno falló.
  async resendReceipt(orderId: string) {
    const r = await this.sendReceipt(orderId);
    const enviados = [
      r.email.sent ? `correo (${r.email.to})` : null,
      r.whatsapp.sent ? `WhatsApp (${r.whatsapp.to})` : null,
    ].filter(Boolean);

    if (enviados.length === 0) {
      throw new BadRequestException(
        'No se pudo enviar el comprobante por correo ni por WhatsApp. Revisa los datos de contacto del cliente y la configuración.',
      );
    }
    const avisos = [
      !r.email.to ? 'el cliente no tiene correo registrado' : !r.email.sent ? 'falló el correo' : null,
      !r.whatsapp.sent ? 'falló el WhatsApp' : null,
    ].filter(Boolean);

    return {
      message: `Comprobante enviado por ${enviados.join(' y ')}${avisos.length ? ` (${avisos.join('; ')})` : ''}`,
      ...r,
    };
  }

  // Requerimiento 3: histórico con filtros de búsqueda.
  // Requerimiento: un técnico VE todas las órdenes (para tener contexto del
  // taller completo), pero solo puede EDITAR las asignadas a él — esa
  // restricción se aplica en update()/updateStatus()/addFollowUp(), no aquí.
  async findAll(filters: FilterOrdersDto, currentUser?: JwtPayload) {
    const where: Prisma.ServiceOrderWhereInput = {
      status: filters.status,
      serviceType: filters.serviceType,
      assignedToId: filters.assignedToId,
      createdAt: {
        gte: filters.fromDate ? new Date(filters.fromDate) : undefined,
        lte: filters.toDate ? new Date(filters.toDate) : undefined,
      },
      OR: filters.search
        ? [
            { orderNumber: { contains: filters.search, mode: 'insensitive' } },
            { client: { nombre: { contains: filters.search, mode: 'insensitive' } } },
            { client: { apellidos: { contains: filters.search, mode: 'insensitive' } } },
            { client: { documento: { contains: filters.search } } },
            { client: { telefonoCelular: { contains: filters.search } } },
            { client: { companyName: { contains: filters.search, mode: 'insensitive' } } },
            { equipment: { serie: { contains: filters.search, mode: 'insensitive' } } },
            { equipment: { area: { contains: filters.search, mode: 'insensitive' } } },
          ]
        : undefined,
    };

    const orders = await this.prisma.serviceOrder.findMany({
      where,
      include: {
        client: true,
        equipment: true,
        createdBy: { select: { id: true, fullName: true } },
        assignedTo: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // La prioridad solo cuenta mientras la orden ESPERA técnico: una orden
    // de cita agendada sube al principio para que no se quede sin atender,
    // pero en cuanto tiene técnico cede el turno y vuelve a su lugar
    // cronológico. Antes se ordenaba por isPriority a secas, así que una
    // orden ya asignada (o incluso entregada) seguía apareciendo primera.
    //
    // Se hace en memoria porque Prisma no puede ordenar por una condición
    // compuesta ("prioritaria Y sin técnico"). Es seguro porque este listado
    // no pagina: siempre trae el conjunto completo que cumple el filtro.
    const esperaConPrioridad = (o: { isPriority: boolean; assignedToId: string | null }) =>
      o.isPriority && !o.assignedToId;

    return orders.sort((a, b) => {
      const pa = esperaConPrioridad(a);
      const pb = esperaConPrioridad(b);
      if (pa !== pb) return pa ? -1 : 1;
      // Mismo grupo: la más reciente primero, por número de orden (el
      // consecutivo refleja el orden real de ingreso, sin empates).
      return b.orderNumber.localeCompare(a.orderNumber);
    });
  }

  async findOne(id: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: ORDER_DETAIL_INCLUDE,
    });
    if (!order) throw new NotFoundException('Orden no encontrada');
    return order;
  }

  // Requerimiento: consulta pública de estado, sin necesidad de login.
  // Se exige también el teléfono del cliente como verificación mínima para
  // no exponer los datos de cualquier orden solo con adivinar el número.
  async trackPublic(orderNumber: string, phone: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { orderNumber },
      include: {
        client: true,
        equipment: true,
        statusHistory: { orderBy: { changedAt: 'asc' } },
      },
    });

    if (!order || order.client.telefonoCelular !== phone) {
      throw new NotFoundException('No encontramos una orden con esos datos. Verifica el número de orden y el teléfono.');
    }

    // Respuesta reducida: no se exponen notas internas, precios ni datos del técnico
    return {
      orderNumber: order.orderNumber,
      serviceType: order.serviceType,
      status: order.status,
      statusHistory: order.statusHistory.map((h) => ({ status: h.status, changedAt: h.changedAt })),
      equipment: order.equipment ? { type: order.equipment.type, brand: order.equipment.brand, model: order.equipment.model } : null,
      createdAt: order.createdAt,
      estimatedAt: order.estimatedAt,
    };
  }

  // Requerimiento 5: el cliente consulta el estado de TODOS sus servicios
  // con su cédula, sin necesidad de recordar el número de orden.
  async trackByDocument(documento: string) {
    const client = await this.prisma.client.findUnique({ where: { documento } });

    if (!client) {
      throw new NotFoundException('No encontramos servicios registrados con ese documento.');
    }

    const orders = await this.prisma.serviceOrder.findMany({
      where: { clientId: client.id },
      include: {
        equipment: true,
        statusHistory: { orderBy: { changedAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Respuesta reducida: sin notas internas, costos ni datos del técnico
    return {
      clientName: `${client.nombre} ${client.apellidos}`,
      orders: orders.map((order) => ({
        orderNumber: order.orderNumber,
        serviceType: order.serviceType,
        status: order.status,
        statusHistory: order.statusHistory.map((h) => ({ status: h.status, changedAt: h.changedAt })),
        equipment: order.equipment
          ? { type: order.equipment.type, brand: order.equipment.brand, model: order.equipment.model }
          : null,
        createdAt: order.createdAt,
        estimatedAt: order.estimatedAt,
      })),
    };
  }

  // Requerimiento 9: el admin puede ver qué órdenes toma cada usuario
  async findByUser(userId: string) {
    return this.prisma.serviceOrder.findMany({
      where: { OR: [{ createdById: userId }, { assignedToId: userId }] },
      include: { client: true, equipment: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Requerimiento: un técnico VE todas las órdenes, pero solo puede EDITAR
  // las que tiene asignadas. ADMIN y RECEPCION no tienen esta restricción.
  // Se llama desde todos los métodos que modifican una orden.
  private assertPuedeEditar(order: { assignedToId: string | null }, currentUser?: JwtPayload) {
    if (!currentUser || currentUser.role !== 'TECNICO') return;
    if (order.assignedToId !== currentUser.sub) {
      throw new ForbiddenException(
        'Solo puedes modificar las órdenes que tienes asignadas. Esta orden está asignada a otro técnico.',
      );
    }
  }

  async update(id: string, dto: UpdateOrderDto, currentUser?: JwtPayload) {
    const existing = await this.findOne(id);
    this.assertPuedeEditar(existing, currentUser);

    // Requerimiento: solo ADMIN puede asignar/reasignar el técnico de una
    // orden. Un técnico puede seguir editando diagnóstico, fecha de inicio,
    // etc., pero no tocar assignedToId.
    if (dto.assignedToId !== undefined && currentUser && currentUser.role !== 'ADMIN') {
      throw new ForbiddenException('Solo un administrador puede asignar técnicos a una orden');
    }

    // Requerimiento: editar la fecha de la orden. Pueden hacerlo ADMIN (en
    // cualquier orden) y TÉCNICO (solo en las suyas: assertPuedeEditar, al
    // inicio de este método, ya rechazó cualquier orden ajena). RECEPCION
    // no, porque esa fecha es la que usan los informes y las metas: moverla
    // cambia el período de facturación en que cuenta la orden.
    let nuevaFecha: Date | undefined;
    if (dto.createdAt !== undefined) {
      if (currentUser && !['ADMIN', 'TECNICO'].includes(currentUser.role)) {
        throw new ForbiddenException('No tienes permiso para cambiar la fecha de una orden');
      }
      nuevaFecha = new Date(dto.createdAt);
      // Margen de 5 minutos por posibles desfases de reloj entre el
      // navegador y el servidor; más allá de eso, una fecha futura es un
      // error de digitación.
      if (nuevaFecha.getTime() > Date.now() + 5 * 60 * 1000) {
        throw new BadRequestException('La fecha de la orden no puede estar en el futuro');
      }
    }

    // Requerimiento: los servicios agendados aparecen como prioridad en la
    // lista de espera y MANTIENEN esa posición HASTA QUE se asignan a un
    // técnico. Al asignarlos, salen de la cola prioritaria.
    const isBeingAssigned = Boolean(dto.assignedToId);

    // Solo se notifica si el técnico REALMENTE cambió: sin esta comparación,
    // cualquier edición de la orden (cambiar el costo, el diagnóstico)
    // volvería a enviarle el mismo correo al técnico ya asignado.
    const tecnicoCambio = isBeingAssigned && dto.assignedToId !== existing.assignedToId;

    await this.prisma.serviceOrder.update({
      where: { id },
      data: {
        ...dto,
        serviceStartDate: dto.serviceStartDate ? new Date(dto.serviceStartDate) : undefined,
        createdAt: nuevaFecha,
        ...(isBeingAssigned ? { isPriority: false } : {}),
      },
    });

    if (tecnicoCambio) {
      // No se espera (await) para no retrasar la respuesta del panel si el
      // correo tarda; si falla, queda registrado en el log del EmailService.
      this.notifyTechnicianAssignment(id, dto.assignedToId!);
    }

    // Si cambió la mano de obra, el total debe reflejarlo
    return this.recalculateTotal(id);
  }

  // Avisa por correo al técnico que acaba de recibir una orden, con los
  // datos que necesita para empezar. Se ejecuta en segundo plano.
  private async notifyTechnicianAssignment(orderId: string, technicianId: string) {
    try {
      const [order, technician] = await Promise.all([
        this.prisma.serviceOrder.findUnique({
          where: { id: orderId },
          include: { client: true, equipment: true },
        }),
        this.prisma.user.findUnique({ where: { id: technicianId } }),
      ]);

      // Se registra explícitamente por qué no se envió, en vez de fallar en
      // silencio: un técnico sin datos de contacto es un problema de datos
      // que conviene detectar, no un caso a ignorar calladamente.
      if (!order) {
        this.logger.warn(`No se notificó: la orden ${orderId} no existe`);
        return;
      }
      if (!technician) {
        this.logger.warn(`No se notificó: el técnico ${technicianId} no existe`);
        return;
      }

      const clientName = `${order.client.nombre} ${order.client.apellidos}`;
      const equipo = order.equipment ? `${order.equipment.brand} ${order.equipment.model}` : undefined;

      // Correo y WhatsApp son INDEPENDIENTES: si el técnico solo tiene uno
      // de los dos datos registrados, igual recibe el aviso por ese canal.
      if (technician.email) {
        const enviado = await this.emailService.sendOrderAssignment(technician.email, {
          technicianName: technician.fullName,
          orderNumber: order.orderNumber,
          clientName,
          clientPhone: order.client.telefonoCelular,
          serviceType: order.serviceType,
          equipment: equipo,
          workDescription: order.workDescription ?? undefined,
          serviceAddress: order.serviceAddress ?? order.client.address,
          isPriority: order.isPriority,
        });
        this.logger.log(`Correo de asignación a ${technician.email}: ${enviado ? 'OK' : 'FALLÓ'}`);
      } else {
        this.logger.warn(`El técnico ${technician.fullName} no tiene correo registrado`);
      }

      // Requerimiento: el mismo aviso también por WhatsApp. El detalle se
      // condensa en una sola línea porque las plantillas de Meta no admiten
      // saltos de línea dentro de una variable.
      if (technician.phone) {
        const detalle = [
          equipo && `Equipo: ${equipo}`,
          order.workDescription && `Trabajo: ${order.workDescription}`,
          order.isPriority && 'PRIORITARIA',
        ]
          .filter(Boolean)
          .join(' · ');

        this.whatsappService.sendOrderAssignmentToTechnician(technician.phone, {
          technicianName: technician.fullName,
          orderNumber: order.orderNumber,
          clientName,
          detail: detalle || 'Revisa el detalle en el panel.',
        });
      } else {
        this.logger.warn(`El técnico ${technician.fullName} no tiene teléfono registrado`);
      }
    } catch (error) {
      this.logger.error(`No se pudo notificar al técnico de la orden ${orderId}`, error);
    }
  }

  // Requerimiento 7: el flujo de estados es obligatorio EXCEPTO
  // ESPERANDO_REPUESTO, que es opcional (puede que no se requiera repuesto).
  // CANCELADO se permite desde cualquier punto.
  private static readonly FLUJO_OBLIGATORIO: OrderStatus[] = [
    'RECIBIDO',
    'DIAGNOSTICO',
    'EN_PROCESO',
    'LISTO',
    'ENTREGADO',
  ];

  private assertValidTransition(from: OrderStatus, to: OrderStatus) {
    if (to === 'CANCELADO' || from === to) return;

    // Volver a un estado anterior siempre se permite (corregir un error, o
    // devolver a proceso una orden que quedó lista por equivocación).
    const orden = OrdersService.FLUJO_OBLIGATORIO;

    // ESPERANDO_REPUESTO es un desvío opcional: se entra desde cualquier
    // etapa y se vuelve al flujo normal sin romper la secuencia.
    if (to === 'ESPERANDO_REPUESTO' || from === 'ESPERANDO_REPUESTO') return;

    const iFrom = orden.indexOf(from);
    const iTo = orden.indexOf(to);
    if (iFrom === -1 || iTo === -1) return;

    // No se pueden saltar etapas obligatorias hacia adelante
    if (iTo > iFrom + 1) {
      const saltada = orden[iFrom + 1];
      throw new BadRequestException(
        `No se puede pasar de ${from} a ${to} sin registrar antes el estado ${saltada}.`,
      );
    }
  }

  // Cambia el estado y deja rastro en el historial (Requerimiento 3)
  async updateStatus(id: string, dto: UpdateOrderStatusDto, currentUser?: JwtPayload) {
    const existing = await this.findOne(id);
    this.assertPuedeEditar(existing, currentUser);
    this.assertValidTransition(existing.status, dto.status);

    const updated = await this.prisma.serviceOrder.update({
      where: { id },
      data: {
        status: dto.status,
        statusHistory: { create: { status: dto.status, note: dto.note } },
      },
      include: {
        statusHistory: { orderBy: { changedAt: 'asc' } },
        client: true,
        equipment: true,
        parts: true,
        // Requerimiento 2: las actividades del seguimiento técnico se
        // incluyen en el correo de cambio de estado
        followUps: { orderBy: { createdAt: 'asc' } },
      },
    });

    // Requerimiento: el cliente recibe por WhatsApp el mismo aviso de
    // cambio de estado que por correo (adaptado al formato de plantilla).
    const ESTADOS_LEGIBLES: Record<string, string> = {
      RECIBIDO: 'Recibido en el laboratorio',
      DIAGNOSTICO: 'En diagnóstico',
      EN_PROCESO: 'En reparación',
      ESPERANDO_REPUESTO: 'Esperando repuesto',
      LISTO: 'Listo para recoger',
      ENTREGADO: 'Entregado',
      CANCELADO: 'Cancelado',
    };
    const estadoLegible = ESTADOS_LEGIBLES[dto.status] || dto.status;

    // Resumen de la última actividad registrada, para que el WhatsApp lleve
    // el mismo contexto que el correo (aunque de forma más breve).
    const ultimaActividad = updated.followUps?.[updated.followUps.length - 1];
    const resumenActividad = ultimaActividad
      ? `Última actividad: ${ultimaActividad.activity}`
      : dto.note
        ? `Nota: ${dto.note}`
        : '';

    // Un solo WhatsApp por cambio de estado, igual que el correo: cuando
    // el estado es LISTO se envía la versión enriquecida con el total a
    // pagar (sendCompletionNotice) en vez del aviso genérico.
    // Si la plantilla orden_lista ya tiene el PDF como encabezado, se envía
    // más abajo, cuando el PDF esté generado (ver pdfPromise).
    const listaConPdf = dto.status === 'LISTO' && this.whatsappService.templateIncludesPdf('WHATSAPP_TEMPLATE_ORDER_READY');
    // Igual para los demás cambios de estado, si a orden_estado_actualizado
    // también se le agregó el PDF como encabezado en Meta.
    const estadoConPdf = dto.status !== 'LISTO' && this.whatsappService.templateIncludesPdf('WHATSAPP_TEMPLATE_ORDER_STATUS');
    if (dto.status === 'LISTO') {
      if (!listaConPdf) {
        this.whatsappService.sendCompletionNotice(
          updated.client.telefonoCelular,
          updated.orderNumber,
          existing.totalCost ? Number(existing.totalCost) : undefined,
        );
      }
    } else if (!estadoConPdf) {
      this.whatsappService.sendStatusUpdate(
        updated.client.telefonoCelular,
        updated.orderNumber,
        estadoLegible,
        resumenActividad,
      );
    }

    // Requerimiento 5: avisar al cliente por correo en CADA cambio de estado.
    // Cuando queda LISTO, además se adjunta la orden en A4 (con el trabajo
    // realizado y los costos) en el correo, y se envía también por WhatsApp.
    // Todo va en segundo plano: si el PDF falla, el correo sale igual sin
    // adjunto. El PDF se genera una sola vez y se usa en ambos canales.
    const pdfPromise: Promise<Buffer | undefined> =
      dto.status === 'LISTO' || estadoConPdf
        ? this.findOne(id)
            .then((full) => this.pdfService.generateTicketPdfA4(full))
            .catch((err) => {
              this.logger.warn(`No se pudo generar el PDF A4 de ${updated.orderNumber}: ${err?.message}`);
              return undefined;
            })
        : Promise.resolve(undefined);

    if (estadoConPdf) {
      // Un solo mensaje: el aviso de cambio de estado con el PDF adjunto
      // (la actividad va acortada; el detalle completo está en el PDF)
      pdfPromise
        .then((pdfBuffer) =>
          this.whatsappService.sendStatusUpdate(
            updated.client.telefonoCelular,
            updated.orderNumber,
            estadoLegible,
            resumenActividad,
            pdfBuffer,
          ),
        )
        .catch(() => undefined);
    }

    if (listaConPdf) {
      // Un solo mensaje: el aviso de "orden lista" con el PDF adjunto
      pdfPromise
        .then((pdfBuffer) =>
          this.whatsappService.sendCompletionNotice(
            updated.client.telefonoCelular,
            updated.orderNumber,
            existing.totalCost ? Number(existing.totalCost) : undefined,
            pdfBuffer,
          ),
        )
        .catch(() => undefined);
    } else if (dto.status === 'LISTO') {
      pdfPromise
        .then((pdfBuffer) =>
          pdfBuffer
            ? this.whatsappService.sendOrderReceiptDocument(updated.client.telefonoCelular, {
                clientName: updated.client.isCompany && updated.client.companyName
                  ? updated.client.companyName
                  : `${updated.client.nombre} ${updated.client.apellidos}`.trim(),
                orderNumber: updated.orderNumber,
                pdfBuffer,
              })
            : false,
        )
        .catch(() => undefined);
    }

    if (updated.client.email) {
      const email = updated.client.email;
      pdfPromise
        .then((pdfBuffer) => this.emailService.sendOrderStatusUpdate(email, {
          // El correo solo adjunta el PDF cuando la orden queda LISTA
          pdfBuffer: dto.status === 'LISTO' ? pdfBuffer : undefined,
          clientName: `${updated.client.nombre} ${updated.client.apellidos}`,
          orderNumber: updated.orderNumber,
          clientPhone: updated.client.telefonoCelular,
          status: dto.status,
          note: dto.note,
          equipment: updated.equipment ? `${updated.equipment.brand} ${updated.equipment.model}` : undefined,
          // Cuando el servicio queda LISTO se envía además el trabajo
          // realizado y el desglose de costos, para que el cliente sepa
          // qué se hizo y cuánto pagar antes de venir a recoger.
          description: existing.solution || existing.diagnosis || undefined,
          laborCost: Number(updated.laborCost ?? 0),
          partsCost: Number(updated.partsCost ?? 0),
          totalCost: Number(updated.totalCost ?? 0),
          activities: updated.followUps?.map((f) => ({
            activity: f.activity,
            progressNote: f.progressNote ?? undefined,
            status: f.status,
            createdAt: f.createdAt,
          })),
        }))
        .catch(() => undefined);
    }

    return updated;
  }

  // Requerimiento: alertar cuando una orden lleva demasiado tiempo EN SU
  // ESTADO ACTUAL. Cada estado tiene su propio umbral en horas, configurable
  // por el admin; los estados sin regla usan el umbral general.
  //
  // Se mide desde el último cambio de estado (no desde el ingreso), que es
  // lo que realmente indica si el técnico dejó estancada esa etapa.
  async findOverdue(userId?: string) {
    const [settings, rules] = await Promise.all([
      this.prisma.appSettings.upsert({
        where: { id: 'singleton' },
        update: {},
        create: { id: 'singleton' },
      }),
      this.prisma.statusAlertRule.findMany({ where: { isActive: true } }),
    ]);

    // Mapa estado -> horas permitidas
    const horasPorEstado: Partial<Record<OrderStatus, number>> = {};
    rules.forEach((r) => {
      horasPorEstado[r.status] = r.hours;
    });

    const candidatas = await this.prisma.serviceOrder.findMany({
      where: {
        status: { notIn: ['ENTREGADO', 'CANCELADO'] },
        ...(userId ? { assignedToId: userId } : {}),
      },
      include: {
        client: true,
        equipment: true,
        assignedTo: { select: { id: true, fullName: true } },
        // El último cambio de estado marca desde cuándo lleva ahí
        statusHistory: { orderBy: { changedAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'asc' },
    });

    const ahora = Date.now();

    const atrasadas = candidatas
      .map((o) => {
        // Si por algún motivo no hay historial, se toma la fecha de ingreso
        const desde = o.statusHistory[0]?.changedAt ?? o.createdAt;
        const horasEnEstado = Math.floor((ahora - desde.getTime()) / (1000 * 60 * 60));
        const limite = horasPorEstado[o.status] ?? settings.pendingAlertHours;

        return { ...o, hoursInStatus: horasEnEstado, thresholdHours: limite, since: desde };
      })
      .filter((o) => o.hoursInStatus >= o.thresholdHours)
      // Las más excedidas primero
      .sort((a, b) => b.hoursInStatus - b.thresholdHours - (a.hoursInStatus - a.thresholdHours));

    return {
      defaultThresholdHours: settings.pendingAlertHours,
      count: atrasadas.length,
      orders: atrasadas,
    };
  }

  // Requerimiento 8: el costo total es la mano de obra más la suma de las
  // partes utilizadas. Se recalcula cada vez que cambia cualquiera de los dos.
  async recalculateTotal(orderId: string) {
    // Se suma cantidad × valor unitario de cada parte (aggregate de Prisma
    // no permite multiplicar columnas, por eso se calcula aquí).
    const [order, partRows] = await Promise.all([
      this.prisma.serviceOrder.findUniqueOrThrow({ where: { id: orderId }, select: { laborCost: true } }),
      this.prisma.orderPart.findMany({ where: { orderId }, select: { valor: true, cantidad: true } }),
    ]);

    const labor = Number(order.laborCost ?? 0);
    const parts = partRows.reduce((acc, p) => acc + Number(p.valor) * (p.cantidad ?? 1), 0);

    return this.prisma.serviceOrder.update({
      where: { id: orderId },
      data: { partsCost: parts, totalCost: labor + parts },
      include: ORDER_DETAIL_INCLUDE,
    });
  }

  // Persiste la respuesta Sí/No de "¿se usaron partes?" aunque todavía no
  // se haya cargado ninguna parte en la tabla.
  async setPartsUsedFlag(orderId: string, partsUsedFlag: boolean) {
    await this.findOne(orderId);
    return this.prisma.serviceOrder.update({
      where: { id: orderId },
      data: { partsUsedFlag },
    });
  }

  // --- Requerimiento 4: partes utilizadas (código, referencia, valor) ---
  async addPart(orderId: string, dto: CreateOrderPartDto, currentUser?: JwtPayload) {
    const order = await this.findOne(orderId);
    this.assertPuedeEditar(order, currentUser);
    const cantidad = dto.cantidad ?? 1;
    const codigo = dto.codigo.trim();

    // Si ya está registrada la misma parte (mismo código y mismo precio
    // unitario), se suma la cantidad a esa fila en vez de duplicarla.
    const existente = await this.prisma.orderPart.findFirst({
      where: { orderId, codigo: { equals: codigo, mode: 'insensitive' }, valor: dto.valor },
    });
    if (existente) {
      await this.prisma.orderPart.update({
        where: { id: existente.id },
        data: { cantidad: (existente.cantidad ?? 1) + cantidad },
      });
    } else {
      await this.prisma.orderPart.create({
        data: { codigo, referencia: dto.referencia.trim(), valor: dto.valor, cantidad, orderId },
      });
    }
    await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { partsUsedFlag: true } });
    // El costo total se recalcula automáticamente al cambiar las partes
    return this.recalculateTotal(orderId);
  }

  async removePart(orderId: string, partId: string, currentUser?: JwtPayload) {
    this.assertPuedeEditar(await this.findOne(orderId), currentUser);
    const part = await this.prisma.orderPart.findUnique({ where: { id: partId } });
    if (!part || part.orderId !== orderId) throw new NotFoundException('Parte no encontrada en esta orden');
    await this.prisma.orderPart.delete({ where: { id: partId } });

    const remaining = await this.prisma.orderPart.count({ where: { orderId } });
    if (remaining === 0) {
      await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { partsUsedFlag: false } });
    }
    await this.recalculateTotal(orderId);
    return { message: 'Parte eliminada' };
  }

  // --- Requerimiento 4: bitácora de actividades y seguimiento ---
  // Requerimiento: qué actividades anteriores se pueden corregir según el
  // estado actual de la orden.
  //  - EN_PROCESO → "Editar diagnóstico": las actividades de DIAGNOSTICO.
  //  - LISTO      → "Editar proceso": las de EN_PROCESO (y ESPERANDO_REPUESTO,
  //                 que es parte del mismo proceso de reparación).
  // Fuera de esos casos no se edita nada: la bitácora es un historial y no
  // debe reescribirse libremente. El frontend usa la misma regla.
  static readonly ETAPAS_EDITABLES: Partial<Record<OrderStatus, OrderStatus[]>> = {
    EN_PROCESO: ['DIAGNOSTICO'],
    LISTO: ['EN_PROCESO', 'ESPERANDO_REPUESTO'],
  };

  // Solo cambia el TEXTO de la actividad: no mueve el estado de la orden, no
  // envía notificaciones y conserva autor, fecha y etapa originales.
  async updateFollowUp(orderId: string, followUpId: string, dto: UpdateOrderFollowUpDto, currentUser?: JwtPayload) {
    const order = await this.findOne(orderId);
    this.assertPuedeEditar(order, currentUser);

    const followUp = await this.prisma.orderFollowUp.findUnique({ where: { id: followUpId } });
    if (!followUp || followUp.orderId !== orderId) {
      throw new NotFoundException('Actividad no encontrada en esta orden');
    }

    const editables = OrdersService.ETAPAS_EDITABLES[order.status] || [];
    if (!editables.includes(followUp.status)) {
      throw new BadRequestException(
        order.status === 'EN_PROCESO'
          ? 'En proceso solo se puede editar el diagnóstico.'
          : order.status === 'LISTO'
            ? 'En listo solo se pueden editar las actividades del proceso.'
            : `No se pueden editar actividades mientras la orden está en estado ${order.status}.`,
      );
    }

    return this.prisma.orderFollowUp.update({
      where: { id: followUpId },
      data: { activity: dto.activity.trim() },
      include: { createdBy: { select: { id: true, fullName: true } } },
    });
  }

  async addFollowUp(orderId: string, dto: CreateOrderFollowUpDto, createdById: string, currentUser?: JwtPayload) {
    const order = await this.findOne(orderId);
    this.assertPuedeEditar(order, currentUser);

    // Requerimiento: no se registran actividades en RECIBIDO (aún no hay
    // nada que reportar), LISTO (el trabajo ya terminó, solo falta
    // entregar) ni ENTREGADO (el servicio ya cerró). El frontend ya oculta
    // el formulario en estos casos, pero se valida también aquí — el
    // frontend nunca es la última línea de defensa.
    const ESTADOS_SIN_SEGUIMIENTO: OrderStatus[] = ['RECIBIDO', 'LISTO', 'ENTREGADO'];
    if (ESTADOS_SIN_SEGUIMIENTO.includes(order.status)) {
      throw new BadRequestException(
        `No se pueden registrar actividades mientras la orden está en estado ${order.status}.`,
      );
    }

    // El primer técnico que registra una actividad queda marcado como quien
    // REALIZÓ el servicio, si no había uno registrado antes.
    if (!order.performedById) {
      await this.prisma.serviceOrder.update({
        where: { id: orderId },
        data: { performedById: createdById },
      });
    }

    // Requerimiento 6: cada entrada de seguimiento queda ligada al estado en
    // el que estaba la orden, para llevar una bitácora separada por etapa.
    //
    // needsPart NO es una columna del modelo: es un flag de control que solo
    // decide a qué estado avanzar automáticamente más abajo, así que se
    // excluye explícitamente del payload que se guarda (...datosGuardables).
    const { needsPart, ...datosGuardables } = dto;
    const followUp = await this.prisma.orderFollowUp.create({
      data: { ...datosGuardables, orderId, createdById, status: order.status },
      include: { createdBy: { select: { id: true, fullName: true } } },
    });

    // Requerimiento: avanzar solo al registrar una actividad ahorra el paso
    // manual de cambiar el estado, pero el cambio manual SIGUE disponible
    // (por si el técnico necesita devolver la orden a un estado anterior).
    //
    // Deliberadamente NO avanza de LISTO a ENTREGADO: ese paso significa que
    // el cliente ya recogió el equipo en persona, y no debe dispararse solo
    // porque el técnico dejó una nota (ej. "cliente contactado, pendiente
    // recogida") — ENTREGADO se mantiene siempre como cambio manual.
    const siguienteEstado = this.siguienteEstadoAutomatico(order.status, dto.needsPart);
    if (siguienteEstado) {
      try {
        await this.updateStatus(orderId, {
          status: siguienteEstado,
          note: dto.needsPart
            ? 'Avance automático: la actividad requiere esperar un repuesto'
            : 'Avance automático al registrar una actividad de seguimiento',
        });
      } catch (error) {
        // Un fallo al avanzar el estado no debe hacer perder la actividad
        // ya registrada: se deja constancia y se sigue, la orden queda en
        // su estado actual para que se avance manualmente si hace falta.
        this.logger.error(`No se pudo avanzar automáticamente el estado de la orden ${orderId}`, error);
      }
    }

    return followUp;
  }

  // Determina a qué estado avanzar automáticamente tras una actividad, según
  // el flujo obligatorio. Devuelve null si no aplica avance automático (el
  // estado no está en el flujo principal, ya es el último, o es el paso
  // LISTO → ENTREGADO, que se excluye a propósito).
  //
  // `needsPart`: caso de excepción marcado explícitamente por el técnico.
  // El caso normal (sin marcar) es EN_PROCESO → LISTO; si se marca, esa vez
  // va a ESPERANDO_REPUESTO en su lugar.
  private siguienteEstadoAutomatico(actual: OrderStatus, needsPart?: boolean): OrderStatus | null {
    if (actual === 'EN_PROCESO' && needsPart) return 'ESPERANDO_REPUESTO';

    // ESPERANDO_REPUESTO es un desvío fuera del flujo obligatorio (por eso
    // no aparece en FLUJO_OBLIGATORIO), así que necesita su propio caso: una
    // vez llegó el repuesto y el técnico registra la actividad, se entiende
    // que el trabajo quedó listo para entregar.
    if (actual === 'ESPERANDO_REPUESTO') return 'LISTO';

    const flujo = OrdersService.FLUJO_OBLIGATORIO;
    const indice = flujo.indexOf(actual);
    if (indice === -1 || indice >= flujo.length - 1) return null;

    const siguiente = flujo[indice + 1];
    if (siguiente === 'ENTREGADO') return null;

    return siguiente;
  }

  // Elimina una orden por completo. Su historial de estados, partes y
  // seguimientos se borran en cascada (configurado en el schema).
  //
  // Es una acción destructiva e irreversible, restringida a ADMIN en el
  // controlador: se usa para corregir órdenes creadas por error, no como
  // parte del flujo normal. Para cancelar un servicio que sí ocurrió,
  // existe el estado CANCELADO, que conserva la trazabilidad.
  async remove(id: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id },
      select: { id: true, orderNumber: true },
    });
    if (!order) throw new NotFoundException('Orden no encontrada');

    await this.prisma.serviceOrder.delete({ where: { id } });
    return { message: `Orden ${order.orderNumber} eliminada` };
  }
}
