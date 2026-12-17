import { Controller, Get, Post, Body, Param, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { IsString } from 'class-validator';
import { RoleName } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { WhatsappService } from './whatsapp.service';
import { WhatsappInboxService } from './whatsapp-inbox.service';

class SendMessageDto {
  @IsString()
  phone: string;

  @IsString()
  message: string;
}

class TestTemplateDto {
  @IsString()
  phone: string;
}

class ReplyDto {
  @IsString()
  message: string;
}

@ApiTags('whatsapp')
@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private whatsappService: WhatsappService,
    private inboxService: WhatsappInboxService,
    private configService: ConfigService,
  ) {}

  // Endpoint público requerido por Meta para verificar el webhook al configurarlo
  // en la consola de WhatsApp Business (Meta for Developers).
  @Get('webhook')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    const expectedToken = this.configService.get('WHATSAPP_VERIFY_TOKEN');
    if (mode === 'subscribe' && token === expectedToken) {
      return challenge;
    }
    throw new BadRequestException('Token de verificación inválido');
  }

  // Meta envía aquí los eventos entrantes: mensajes del cliente,
  // confirmaciones de entrega/lectura, etc. Requerimiento: los mensajes que
  // el cliente responde (ej. a la confirmación de la orden) se guardan para
  // que un técnico pueda verlos y contestar desde la app.
  @Post('webhook')
  async receiveWebhook(@Body() payload: any) {
    try {
      const entries = payload?.entry ?? [];
      for (const entry of entries) {
        for (const change of entry.changes ?? []) {
          // "messages" trae mensajes nuevos del cliente; "statuses" trae
          // confirmaciones de entrega/lectura de LO QUE NOSOTROS enviamos,
          // que por ahora se ignoran (no aporta al hilo de conversación).
          const mensajes = change.value?.messages ?? [];
          for (const msg of mensajes) {
            const texto = msg.text?.body ?? `[mensaje de tipo ${msg.type}, no es texto]`;
            await this.inboxService.recordInboundMessage(msg.from, texto, msg.id, msg.type);
          }
        }
      }
    } catch (error) {
      // Nunca se debe fallar la respuesta al webhook: si Meta recibe un
      // error, reintenta el mismo evento repetidamente.
    }
    return { received: true };
  }

  // --- Bandeja de entrada (Requerimiento: chat bidireccional) ---
  // Abierta a cualquier usuario autenticado (no solo ADMIN): la idea es que
  // cualquier técnico pueda responder si el cliente escribe.
  @Get('conversations')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findConversations() {
    return this.inboxService.findConversations();
  }

  @Get('conversations/:phone/messages')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  findThread(@Param('phone') phone: string) {
    return this.inboxService.findThread(phone);
  }

  @Post('conversations/:phone/reply')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  reply(@Param('phone') phone: string, @Body() dto: ReplyDto, @CurrentUser() user: JwtPayload) {
    return this.inboxService.reply(phone, dto.message, user.sub);
  }

  // Endpoint interno protegido para que el equipo envíe un mensaje manual
  // desde el panel de administración (ej. recordatorio de cita).
  // Restringido a ADMIN: es un envío arbitrario a cualquier número, no debe
  // quedar disponible para cualquier usuario autenticado.
  @Post('send')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  send(@Body() dto: SendMessageDto) {
    return this.whatsappService.sendTextMessage(dto.phone, dto.message);
  }

  // Prueba de conectividad con la plantilla "hello_world" que Meta aprueba
  // automáticamente para cualquier número, sin necesidad de crear ni
  // esperar aprobación de plantillas propias.
  // Restringido a ADMIN: es una herramienta de diagnóstico de configuración.
  @Post('test-template')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN)
  async testTemplate(@Body() dto: TestTemplateDto) {
    try {
      await this.whatsappService.sendTemplateMessage(dto.phone, 'hello_world', [], 'en_US');
      return { message: `Plantilla "hello_world" enviada a ${dto.phone}. Revisa ese WhatsApp.` };
    } catch (error: any) {
      const metaError = error?.response?.data?.error;
      throw new BadRequestException({
        message: metaError?.message || 'No se pudo enviar el mensaje de WhatsApp',
        metaErrorCode: metaError?.code,
        metaErrorType: metaError?.type,
        metaErrorSubcode: metaError?.error_subcode,
        hint:
          metaError?.code === 190
            ? 'El token de acceso es inválido o expiró. Genera uno nuevo en Meta.'
            : metaError?.code === 100 && metaError?.error_subcode === 33
              ? 'Revisa que WHATSAPP_PHONE_NUMBER_ID sea el ID del NÚMERO, no el de la cuenta de WhatsApp Business (WABA).'
              : metaError?.message?.includes('not in allowed list') || metaError?.code === 131030
                ? 'Este número no está verificado como destinatario de prueba. Agrégalo en Meta → API Setup → Destinatario.'
                : undefined,
      });
    }
  }
}
