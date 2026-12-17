import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { WhatsappService } from './whatsapp.service';

// Convierte los mensajes sueltos guardados en la tabla en "conversaciones"
// agrupadas por teléfono, tal como se necesita para la bandeja de entrada.
@Injectable()
export class WhatsappInboxService {
  private readonly logger = new Logger(WhatsappInboxService.name);

  constructor(
    private prisma: PrismaService,
    private whatsappService: WhatsappService,
  ) {}

  // Se llama desde el webhook cada vez que Meta notifica un mensaje nuevo
  // del cliente. Guarda el mensaje y, si el teléfono coincide con un
  // cliente ya registrado, lo enlaza automáticamente.
  async recordInboundMessage(phone: string, body: string, waMessageId: string, messageType = 'text') {
    // Evita duplicados si Meta reintenta la entrega del mismo evento
    if (waMessageId) {
      const existing = await this.prisma.whatsappMessage.findUnique({ where: { waMessageId } });
      if (existing) return existing;
    }

    const client = await this.matchClientByPhone(phone);

    return this.prisma.whatsappMessage.create({
      data: {
        phone,
        direction: 'INBOUND',
        body,
        messageType,
        waMessageId: waMessageId || undefined,
        clientId: client?.id,
      },
    });
  }

  // Empareja por los últimos dígitos: el teléfono que llega de Meta trae
  // indicativo de país (ej. 573001234567) y el que se guardó al registrar
  // el cliente puede o no tenerlo (ej. 3001234567), así que se compara por
  // coincidencia de sufijo en vez de igualdad exacta.
  private async matchClientByPhone(phone: string) {
    const soloDigitos = phone.replace(/\D/g, '');
    const clientes = await this.prisma.client.findMany({
      where: { telefonoCelular: { contains: soloDigitos.slice(-10) } },
    });
    return clientes[0] ?? null;
  }

  // Lista de conversaciones para la bandeja: una fila por teléfono, con el
  // último mensaje y el nombre del cliente si se logró enlazar.
  async findConversations() {
    const ultimoPorTelefono = await this.prisma.whatsappMessage.groupBy({
      by: ['phone'],
      _max: { createdAt: true },
    });

    const conversaciones = await Promise.all(
      ultimoPorTelefono.map(async ({ phone, _max }) => {
        const ultimo = await this.prisma.whatsappMessage.findFirst({
          where: { phone, createdAt: _max.createdAt! },
          include: { client: { select: { id: true, nombre: true, apellidos: true, isCompany: true, companyName: true } } },
        });

        // La ventana de 24h para texto libre se cuenta desde el último
        // mensaje ENTRANTE (el cliente escribiendo abre la ventana).
        const ultimoEntrante = await this.prisma.whatsappMessage.findFirst({
          where: { phone, direction: 'INBOUND' },
          orderBy: { createdAt: 'desc' },
        });
        const ventanaAbierta = ultimoEntrante
          ? Date.now() - ultimoEntrante.createdAt.getTime() < 24 * 60 * 60 * 1000
          : false;

        return {
          phone,
          lastMessage: ultimo,
          client: ultimo?.client ?? null,
          windowOpenUntil: ultimoEntrante ? new Date(ultimoEntrante.createdAt.getTime() + 24 * 60 * 60 * 1000) : null,
          windowOpen: ventanaAbierta,
        };
      }),
    );

    return conversaciones.sort(
      (a, b) => (b.lastMessage?.createdAt.getTime() ?? 0) - (a.lastMessage?.createdAt.getTime() ?? 0),
    );
  }

  // Hilo completo de mensajes con un teléfono específico
  async findThread(phone: string) {
    return this.prisma.whatsappMessage.findMany({
      where: { phone },
      include: { sentBy: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  // Requerimiento: un técnico responde manualmente dentro de la ventana de
  // 24h abierta por el último mensaje del cliente.
  async reply(phone: string, body: string, sentById: string) {
    await this.whatsappService.sendTextMessage(phone, body);

    return this.prisma.whatsappMessage.create({
      data: { phone, direction: 'OUTBOUND', body, sentById },
      include: { sentBy: { select: { id: true, fullName: true } } },
    });
  }
}
