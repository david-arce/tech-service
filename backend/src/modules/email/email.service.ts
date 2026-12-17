import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Resend } from 'resend';

// Envío de correos transaccionales (comprobante de la orden, confirmaciones,
// cambios de estado).
//
// Dos formas de enviar, con la API como prioritaria:
//
//   1. API de Resend (RESEND_API_KEY) — viaja por HTTPS puerto 443, el mismo
//      que usa el resto de la app para hablar con WhatsApp y demás. Muchas
//      plataformas cloud (Railway incluida, según se confirmó en pruebas de
//      diagnóstico) bloquean o filtran el tráfico saliente por los puertos
//      SMTP tradicionales (465/587), incluso hacia proveedores confiables
//      como Resend — la API por HTTPS evita ese problema por completo.
//
//   2. SMTP clásico (SMTP_HOST/PORT/USER/PASS) — se mantiene como respaldo,
//      por si en el futuro se usa un proveedor sin API propia, o se corre
//      en un entorno (ej. local) donde SMTP sí sea alcanzable sin problema.
//
// Si ambas están configuradas, se usa la API de Resend por ser la más
// confiable desde infraestructura cloud.
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private resend: Resend | null = null;
  private resendFrom: string | null = null;

  constructor(private configService: ConfigService) {
    const resendApiKey = this.configService.get('RESEND_API_KEY');

    if (resendApiKey) {
      this.resend = new Resend(resendApiKey);
      this.resendFrom = this.configService.get('SMTP_FROM') || 'no-reply@tuempresa.com';
      this.logger.log('Envío de correo configurado vía API de Resend (HTTPS).');
      return;
    }

    const host = this.configService.get('SMTP_HOST');
    const port = this.configService.get('SMTP_PORT');
    const user = this.configService.get('SMTP_USER');
    const pass = this.configService.get('SMTP_PASS');

    // Si no hay ninguna credencial configurada, el servicio queda inactivo y
    // solo deja constancia en el log en vez de fallar la creación de la orden.
    if (host && port && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(port),
        secure: Number(port) === 465,
        auth: { user, pass },
        // Sin esto, nodemailer espera hasta ~2 minutos por intento cuando el
        // servidor no responde (bloqueo de red, IP filtrada, etc.), dejando
        // la petición HTTP colgada todo ese tiempo. 10s es más que suficiente
        // para una conexión SMTP sana; si tarda más, algo está mal en la red.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 10_000,
      });

      // Prueba la conexión al arrancar, en vez de esperar al primer correo
      // real para descubrir que SMTP no es alcanzable. No bloquea el
      // arranque del backend (es async, sin await): si falla, solo se
      // registra en el log de inicio.
      this.transporter.verify((error) => {
        if (error) {
          this.logger.error(
            `No se pudo conectar a SMTP (${host}:${port}). Los correos NO se están enviando. Detalle: ${error.message}`,
          );
        } else {
          this.logger.log(`Conexión SMTP verificada correctamente (${host}:${port}).`);
        }
      });
    } else {
      this.logger.warn(
        'Correo no configurado: define RESEND_API_KEY (recomendado) o SMTP_HOST/PORT/USER/PASS.',
      );
    }
  }

  // Punto único de envío: decide entre la API de Resend o SMTP según lo que
  // esté configurado, para que los métodos de arriba (confirmaciones,
  // cambios de estado, etc.) no tengan que saber cuál mecanismo se está
  // usando. `attachments` sigue el formato de nodemailer (filename/content);
  // se traduce al formato de Resend cuando aplica.
  private async sendEmail(params: {
    to: string;
    subject: string;
    text: string;
    html: string;
    attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
  }): Promise<boolean> {
    if (this.resend) {
      try {
        const { error } = await this.resend.emails.send({
          from: this.resendFrom!,
          to: params.to,
          subject: params.subject,
          text: params.text,
          html: params.html,
          attachments: params.attachments?.map((a) => ({
            filename: a.filename,
            content: a.content,
          })),
        });
        if (error) {
          this.logger.error(`Error enviando correo a ${params.to} vía Resend: ${error.message}`);
          return false;
        }
        return true;
      } catch (error: any) {
        this.logger.error(`Error enviando correo a ${params.to} vía Resend`, error);
        return false;
      }
    }

    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: this.configService.get('SMTP_FROM') || 'no-reply@tuempresa.com',
          to: params.to,
          subject: params.subject,
          text: params.text,
          html: params.html,
          attachments: params.attachments,
        });
        return true;
      } catch (error) {
        this.logger.error(`Error enviando correo a ${params.to} vía SMTP`, error);
        return false;
      }
    }

    // Ninguno configurado: no es un error, simplemente el envío está
    // deshabilitado (ya se avisó en el log al arrancar).
    return false;
  }
  // Confirmación de la cita agendada por el cliente desde el portal público.
  // No lleva PDF adjunto: es una confirmación simple con los datos de la cita.
  async sendAppointmentConfirmation(
    toEmail: string,
    data: { contactName: string; scheduledAt: Date; problemDescription: string; serviceModality?: string | null; address?: string | null },
  ) {
    if ((!this.resend && !this.transporter) || !toEmail) return false;

    const fecha = data.scheduledAt.toLocaleString('es-CO', { dateStyle: 'full', timeStyle: 'short' });
    const modalidad = data.serviceModality ? `<li><strong>Modalidad:</strong> ${data.serviceModality}</li>` : '';
    const direccion = data.address ? `<li><strong>Dirección:</strong> ${data.address}</li>` : '';

    return this.sendEmail({
      to: toEmail,
      subject: 'Confirmación de tu cita',
      text:
        `Hola ${data.contactName}, hemos recibido tu solicitud de cita para el ${fecha}. ` +
        `Motivo: ${data.problemDescription}. Te contactaremos para confirmar los detalles.`,
      html: this.wrapWithBranding(`
        <p>Hola ${data.contactName},</p>
        <p>Hemos recibido tu solicitud de cita. Estos son los datos:</p>
        <ul>
          <li><strong>Fecha y hora:</strong> ${fecha}</li>
          <li><strong>Motivo:</strong> ${data.problemDescription}</li>
          ${modalidad}
          ${direccion}
        </ul>
        <p>Te contactaremos para confirmar los detalles. ¡Gracias por escribirnos!</p>
      `),
    });
  }

  // Avisa al cliente qué técnico atenderá su cita, cuando el admin la asigna
  // Requerimiento: avisar al TÉCNICO cuando se le asigna una cita, con lo
  // que necesita para presentarse: cuándo, con quién, dónde y por qué.
  // Es distinto del correo que recibe el cliente (sendAppointmentAssignment),
  // que solo le confirma el nombre del técnico que lo atenderá.
  async sendAppointmentAssignmentToTechnician(
    toEmail: string,
    data: {
      technicianName: string;
      contactName: string;
      contactPhone?: string;
      scheduledAt: Date;
      problemDescription?: string;
      address?: string;
      serviceModality?: string;
    },
  ) {
    if ((!this.resend && !this.transporter) || !toEmail) return false;

    const fecha = data.scheduledAt.toLocaleString('es-CO', { dateStyle: 'full', timeStyle: 'short' });

    return this.sendEmail({
      to: toEmail,
      subject: `Nueva cita asignada: ${data.scheduledAt.toLocaleDateString('es-CO')}`,
      text:
        `Hola ${data.technicianName}, se te asignó una cita para el ${fecha} ` +
        `con ${data.contactName}.` +
        (data.problemDescription ? ` Motivo: ${data.problemDescription}` : ''),
      html: this.wrapWithBranding(`
        <p>Hola ${data.technicianName},</p>
        <p>Se te asignó una nueva cita:</p>
        <p style="font-size:16px;font-weight:bold;color:${this.branding.primaryColor};">${fecha}</p>
        <table style="font-size:13px;border-collapse:collapse;">
          <tr><td style="padding:3px 0;color:#666;width:110px;">Cliente</td><td style="padding:3px 0;">${data.contactName}</td></tr>
          ${data.contactPhone ? `<tr><td style="padding:3px 0;color:#666;">Teléfono</td><td style="padding:3px 0;">${data.contactPhone}</td></tr>` : ''}
          ${data.serviceModality ? `<tr><td style="padding:3px 0;color:#666;">Modalidad</td><td style="padding:3px 0;">${data.serviceModality}</td></tr>` : ''}
          ${data.address ? `<tr><td style="padding:3px 0;color:#666;">Dirección</td><td style="padding:3px 0;">${data.address}</td></tr>` : ''}
        </table>
        ${data.problemDescription ? `<h3 style="margin:16px 0 6px;font-size:14px;">Motivo de la cita</h3><p style="font-size:13px;">${data.problemDescription}</p>` : ''}
        <p style="margin-top:16px;font-size:13px;">Puedes ver el detalle completo en el panel.</p>
      `),
    });
  }

  async sendAppointmentAssignment(
    toEmail: string,
    data: { contactName: string; scheduledAt: Date; technicianName: string },
  ) {
    if ((!this.resend && !this.transporter) || !toEmail) return false;

    const fecha = data.scheduledAt.toLocaleString('es-CO', { dateStyle: 'full', timeStyle: 'short' });

    return this.sendEmail({
      to: toEmail,
      subject: 'Tu cita ya tiene técnico asignado',
      text: `Hola ${data.contactName}, tu cita del ${fecha} será atendida por ${data.technicianName}.`,
      html: this.wrapWithBranding(`
        <p>Hola ${data.contactName},</p>
        <p>Tu cita del <strong>${fecha}</strong> será atendida por nuestro técnico <strong>${data.technicianName}</strong>.</p>
      `),
    });
  }

  // Datos de marca para los correos. A diferencia de los PDFs (que se
  // imprimen sobre papel preimpreso y por eso no llevan membrete), el correo
  // sí necesita identificarse: llega a la bandeja del cliente sin ningún
  // contexto visual de quién lo envía.
  // Misma URL y misma lógica que pdf.service.ts: el backend no tiene acceso
  // a las variables VITE_* del frontend, así que el dominio del portal se
  // configura aparte con su propia variable de entorno.
  private get clientPortalUrl(): string {
    return (process.env.CLIENT_PORTAL_URL || 'https://portal.tekiosoluciones.com').replace(/\/$/, '');
  }

  private get branding() {
    return {
      companyName: process.env.COMPANY_NAME || 'Tekio',
      logoUrl: process.env.COMPANY_LOGO_URL || '',
      primaryColor: process.env.COMPANY_PRIMARY_COLOR || '#15305A',
      phone: process.env.COMPANY_PHONE || '',
      email: process.env.COMPANY_EMAIL || '',
    };
  }

  // Envuelve el contenido con encabezado (logo) y pie de contacto.
  // Nota: el logo debe estar en una URL PÚBLICA; los clientes de correo no
  // pueden cargar imágenes desde localhost.
  private wrapWithBranding(content: string) {
    const b = this.branding;
    return `
      <div style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:600px;margin:0 auto;">
        <div style="border-bottom:3px solid ${b.primaryColor};padding:16px 0;text-align:center;">
          ${
            b.logoUrl
              ? `<img src="${b.logoUrl}" alt="${b.companyName}" style="max-height:56px;max-width:220px;" />`
              : `<span style="font-size:22px;font-weight:bold;color:${b.primaryColor};">${b.companyName}</span>`
          }
        </div>
        <div style="padding:20px 4px;font-size:14px;line-height:1.6;">
          ${content}
        </div>
        <div style="border-top:1px solid #e5e9f0;padding:12px 4px;text-align:center;font-size:11px;color:#999;">
          ${b.companyName}${b.phone ? ` · Tel: ${b.phone}` : ''}${b.email ? ` · ${b.email}` : ''}
        </div>
      </div>
    `;
  }

  // Requerimiento: avisar al cliente por correo cada vez que un técnico
  // cambia el estado de su servicio.
  // Los textos escritos por el técnico se escapan antes de meterlos en el
  // HTML del correo, conservando saltos de línea (white-space: pre-wrap).
  private escapeHtml(texto: unknown): string {
    return String(texto ?? '')
      .replace(/\r\n?/g, '\n')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .trim();
  }

  async sendOrderStatusUpdate(
    toEmail: string,
    data: {
      clientName: string;
      orderNumber: string;
      // Necesario para armar la URL del QR de seguimiento (junto con el
      // número de orden, precarga el formulario del portal)
      clientPhone?: string;
      status: string;
      note?: string;
      equipment?: string;
      // Se incluyen cuando el servicio queda LISTO, para que el cliente sepa
      // qué se hizo y cuánto debe pagar antes de venir a recoger.
      description?: string;
      laborCost?: number;
      partsCost?: number;
      totalCost?: number;
      // Requerimiento: se informa el trabajo realizado, sin exponer el
      // detalle de qué repuesto exacto se usó, así que aquí solo se envía
      // el valor total de partes (no la lista de referencias).
      // Actividades registradas por el técnico en el seguimiento, para que
      // el cliente vea el avance real del servicio, no solo el estado.
      activities?: Array<{ activity: string; progressNote?: string; status: string; createdAt: Date }>;
      // Requerimiento: cuando la orden queda LISTA se adjunta la orden en A4
      pdfBuffer?: Buffer;
    },
  ) {
    if ((!this.resend && !this.transporter) || !toEmail) return false;

    const ESTADOS_LEGIBLES: Record<string, string> = {
      RECIBIDO: 'Recibido en el laboratorio',
      DIAGNOSTICO: 'En diagnóstico',
      EN_PROCESO: 'En reparación',
      ESPERANDO_REPUESTO: 'Esperando repuesto',
      LISTO: 'Listo para recoger',
      ENTREGADO: 'Entregado',
      CANCELADO: 'Cancelado',
    };
    const estado = ESTADOS_LEGIBLES[data.status] || data.status;
    const money = (n?: number) => `$${Number(n ?? 0).toLocaleString('es-CO')}`;

    // Requerimiento: enlace directo al portal, con la orden y el teléfono ya
    // precargados. Se dejó de usar el QR embebido (imagen data:base64): la
    // mayoría de clientes de correo (Gmail, Outlook) lo bloquean por
    // defecto, así que quedaba invisible para casi todos los destinatarios.
    // El QR completo (que sí se ve, porque no depende de que el cliente de
    // correo cargue imágenes) sigue disponible en el PDF adjunto y en el
    // ticket impreso.
    const trackingParams = new URLSearchParams({ orderNumber: data.orderNumber, phone: data.clientPhone || '' });
    const trackingUrl = `${this.clientPortalUrl}/seguimiento?${trackingParams.toString()}`;
    const bloqueSeguimiento = `
      <div style="text-align:center;margin:20px 0;">
        <a href="${trackingUrl}" style="display:inline-block;padding:10px 18px;background:${this.branding.primaryColor};color:#fff;border-radius:6px;text-decoration:none;font-size:13px;">
          Ver estado de mi equipo
        </a>
        <p style="font-size:11px;color:#999;margin-top:8px;word-break:break-all;">${trackingUrl}</p>
      </div>`;

    // Detalle económico: solo se envía cuando el servicio ya está LISTO
    const esListo = data.status === 'LISTO';

    // Requerimiento 1: de las partes utilizadas solo se muestra el VALOR,
    // sin desglosar cada referencia (no interesa al cliente cuál repuesto
    // exacto se usó, solo cuánto costó).
    const bloqueCostos =
      esListo && (data.totalCost || data.laborCost)
        ? `
          <h3 style="margin:16px 0 6px;font-size:14px;">Detalle del servicio</h3>
          <table style="border-collapse:collapse;width:100%;max-width:420px;font-size:13px;">
            <tr><td style="padding:4px 8px;">Mano de obra</td><td style="padding:4px 8px;text-align:right;">${money(data.laborCost)}</td></tr>
            ${data.partsCost ? `<tr><td style="padding:4px 8px;">Partes utilizadas</td><td style="padding:4px 8px;text-align:right;">${money(data.partsCost)}</td></tr>` : ''}
            <tr style="border-top:2px solid #333;">
              <td style="padding:6px 8px;font-weight:bold;">Valor total</td>
              <td style="padding:6px 8px;text-align:right;font-weight:bold;font-size:15px;">${money(data.totalCost)}</td>
            </tr>
          </table>`
        : '';

    const bloqueDescripcion =
      esListo && data.description
        ? `<h3 style="margin:16px 0 6px;font-size:14px;">Trabajo realizado</h3><p style="font-size:13px;">${data.description}</p>`
        : '';

    // Requerimiento 2: actividades del seguimiento técnico, para que el
    // cliente vea el avance real del servicio (no solo la etiqueta de estado).
    const bloqueActividades =
      data.activities?.length
        ? `
          <h3 style="margin:16px 0 6px;font-size:14px;">Seguimiento del servicio</h3>
          <ul style="margin:0;padding-left:18px;font-size:13px;">
            ${data.activities
              .map(
                (a) => `
              <li style="margin-bottom:8px;">
                <div style="white-space:pre-wrap;line-height:1.45;">${this.escapeHtml(a.activity)}</div>${a.progressNote ? `<div style="color:#555;white-space:pre-wrap;">${this.escapeHtml(a.progressNote)}</div>` : ''}
                <br/><span style="color:#999;font-size:11px;">${new Date(a.createdAt).toLocaleString('es-CO')}</span>
              </li>`,
              )
              .join('')}
          </ul>`
        : '';

    return this.sendEmail({
      to: toEmail,
      subject: `Tu orden ${data.orderNumber}: ${estado}`,
      text: `Hola ${data.clientName}, el estado de tu orden ${data.orderNumber} cambió a: ${estado}.${data.note ? ` Nota: ${data.note}` : ''}`,
      html: this.wrapWithBranding(`
        <p>Hola ${data.clientName},</p>
        <p>El estado de tu orden <strong>${data.orderNumber}</strong> cambió a:</p>
        <p style="font-size:18px;font-weight:bold;color:${this.branding.primaryColor};">${estado}</p>
        ${data.equipment ? `<p>Equipo: ${data.equipment}</p>` : ''}
        ${data.note ? `<p>Nota del técnico: ${data.note}</p>` : ''}
        ${bloqueDescripcion}
        ${bloqueActividades}
        ${bloqueCostos}
        ${data.pdfBuffer ? '<p>Adjuntamos el comprobante de tu orden con el detalle del servicio.</p>' : ''}
        <p>Puedes consultar el avance en cualquier momento desde nuestro portal de seguimiento.</p>
        ${bloqueSeguimiento}
      `),
      attachments: data.pdfBuffer
        ? [{ filename: `orden-${data.orderNumber}.pdf`, content: data.pdfBuffer, contentType: 'application/pdf' }]
        : undefined,
    });
  }

  // Requerimiento 1: enviar al cliente por correo la tirilla/comprobante de
  // la orden al momento de asignarla (crearla).
  // Requerimiento: avisar al técnico cuando se le asigna una orden, con lo
  // que necesita para empezar: qué servicio es, de quién, y qué hay que
  // hacer (equipo recibido o trabajo en sitio).
  async sendOrderAssignment(
    toEmail: string,
    data: {
      technicianName: string;
      orderNumber: string;
      clientName: string;
      clientPhone?: string;
      serviceType?: string;
      equipment?: string;
      workDescription?: string;
      serviceAddress?: string;
      isPriority?: boolean;
    },
  ) {
    if ((!this.resend && !this.transporter) || !toEmail) return false;

    const detalle = data.equipment
      ? `<tr><td style="padding:3px 0;color:#666;">Equipo</td><td style="padding:3px 0;">${data.equipment}</td></tr>`
      : '';
    const trabajo = data.workDescription
      ? `<h3 style="margin:16px 0 6px;font-size:14px;">Trabajo a realizar</h3><p style="font-size:13px;">${data.workDescription}</p>`
      : '';
    const direccion = data.serviceAddress
      ? `<tr><td style="padding:3px 0;color:#666;">Dirección</td><td style="padding:3px 0;">${data.serviceAddress}</td></tr>`
      : '';
    const prioridad = data.isPriority
      ? `<p style="background:#fef3c7;color:#92400e;padding:8px 12px;border-radius:6px;font-size:13px;">Esta orden está marcada como <strong>prioritaria</strong>.</p>`
      : '';

    return this.sendEmail({
      to: toEmail,
      subject: `Nueva orden asignada: ${data.orderNumber}`,
      text:
        `Hola ${data.technicianName}, se te asignó la orden ${data.orderNumber} ` +
        `del cliente ${data.clientName}.` +
        (data.workDescription ? ` Trabajo: ${data.workDescription}` : ''),
      html: this.wrapWithBranding(`
        <p>Hola ${data.technicianName},</p>
        <p>Se te asignó una nueva orden de servicio:</p>
        <p style="font-size:18px;font-weight:bold;color:${this.branding.primaryColor};">${data.orderNumber}</p>
        ${prioridad}
        <table style="font-size:13px;border-collapse:collapse;">
          <tr><td style="padding:3px 0;color:#666;width:110px;">Cliente</td><td style="padding:3px 0;">${data.clientName}</td></tr>
          ${data.clientPhone ? `<tr><td style="padding:3px 0;color:#666;">Teléfono</td><td style="padding:3px 0;">${data.clientPhone}</td></tr>` : ''}
          ${data.serviceType ? `<tr><td style="padding:3px 0;color:#666;">Servicio</td><td style="padding:3px 0;">${String(data.serviceType).replace(/_/g, ' ')}</td></tr>` : ''}
          ${detalle}
          ${direccion}
        </table>
        ${trabajo}
        <p style="margin-top:16px;font-size:13px;">Puedes ver el detalle completo en el panel.</p>
      `),
    });
  }

  async sendOrderReceipt(toEmail: string, orderNumber: string, pdfBuffer: Buffer) {
    if ((!this.resend && !this.transporter) || !toEmail) return false;

    return this.sendEmail({
      to: toEmail,
      subject: `Comprobante de tu orden de servicio ${orderNumber}`,
      text: `Hola, adjuntamos el comprobante de tu orden de servicio ${orderNumber}. Puedes consultar el estado de tu equipo en cualquier momento desde nuestro portal de seguimiento.`,
      html: this.wrapWithBranding(
        `<p>Hola,</p><p>Adjuntamos el comprobante de tu orden de servicio <strong>${orderNumber}</strong>.</p><p>Puedes consultar el estado de tu equipo en cualquier momento desde nuestro portal de seguimiento.</p>`,
      ),
      attachments: [
        {
          filename: `orden-${orderNumber}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });
  }
}
