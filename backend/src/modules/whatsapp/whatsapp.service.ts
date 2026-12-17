import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';

// Integración con la API oficial de WhatsApp Business (Meta Cloud API).
//
// Nota de implementación: se usa la Cloud API oficial en vez de librerías no
// oficiales (como whatsapp-web.js) para evitar el riesgo de bloqueo del
// número en producción. Requiere WHATSAPP_PHONE_NUMBER_ID y
// WHATSAPP_ACCESS_TOKEN configurados.
//
// PLANTILLAS vs. TEXTO LIBRE:
// WhatsApp solo permite texto libre dentro de las 24h siguientes a que el
// cliente escribió por última vez (ventana de conversación abierta). Fuera
// de esa ventana, es OBLIGATORIO usar una plantilla aprobada por Meta.
// Por eso cada notificación aquí intenta primero la plantilla configurada
// en las variables WHATSAPP_TEMPLATE_*; si esa variable no está definida
// (por ejemplo, mientras esperas la aprobación de Meta), cae de vuelta a
// texto libre, que solo llegará si la ventana de 24h sigue abierta.
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  // Deja registro del mensaje en la bandeja de entrada (WhatsappMessage),
  // para que el hilo de conversación muestre TODO lo enviado al cliente,
  // no solo las respuestas manuales de un técnico. Se guarda sin
  // "sentById" porque lo disparó el sistema, no una persona.
  private async recordOutbound(toPhone: string, body: string) {
    try {
      const soloDigitos = toPhone.replace(/\D/g, '');
      const client = await this.prisma.client.findFirst({
        where: { telefonoCelular: { contains: soloDigitos.slice(-10) } },
      });
      await this.prisma.whatsappMessage.create({
        data: { phone: this.normalizePhone(toPhone), direction: 'OUTBOUND', body, clientId: client?.id },
      });
    } catch (error) {
      // No debe romper el envío si falla el registro (ej. BD momentáneamente caída)
      this.logger.warn('No se pudo registrar el mensaje saliente en la bandeja', error);
    }
  }

  private get apiUrl(): string {
    const base = this.configService.get('WHATSAPP_API_URL');
    const phoneId = this.configService.get('WHATSAPP_PHONE_NUMBER_ID');
    return `${base}/${phoneId}/messages`;
  }

  private get headers() {
    return {
      Authorization: `Bearer ${this.configService.get('WHATSAPP_ACCESS_TOKEN')}`,
      'Content-Type': 'application/json',
    };
  }

  private get templateLanguage(): string {
    return this.configService.get('WHATSAPP_TEMPLATE_LANGUAGE') || 'es';
  }

  // Envía un mensaje de texto simple. Solo llega si el cliente escribió en
  // las últimas 24h; fuera de esa ventana, Meta lo rechaza silenciosamente.
  async sendTextMessage(toPhone: string, message: string) {
    try {
      await axios.post(
        this.apiUrl,
        {
          messaging_product: 'whatsapp',
          to: this.normalizePhone(toPhone),
          type: 'text',
          text: { body: message },
        },
        { headers: this.headers },
      );
      await this.recordOutbound(toPhone, message);
    } catch (error) {
      // No relanzamos el error: un fallo de WhatsApp no debe tumbar el flujo
      // de creación de la orden. Se registra para revisión manual.
      this.logger.error(`Error enviando WhatsApp a ${toPhone}`, error?.response?.data || error);
    }
  }

  // Envía un mensaje usando una PLANTILLA aprobada por Meta. Funciona
  // siempre, sin importar si la ventana de 24h está abierta o cerrada.
  // `params` se rellenan en orden en las variables {{1}}, {{2}}, {{3}}... de
  // la plantilla, tal como quedó aprobada en Meta.
  // `params` vacío (o sin pasarlo) omite el bloque "components": necesario
  // para plantillas sin variables, como la de prueba "hello_world" de Meta.
  // `languageCode` permite forzar un idioma puntual (hello_world es en_US,
  // mientras que tus plantillas propias probablemente sean "es").
  async sendTemplateMessage(
    toPhone: string,
    templateName: string,
    params: string[] = [],
    languageCode?: string,
    // Para plantillas con ENCABEZADO de tipo DOCUMENTO (PDF de la orden)
    headerDocument?: { id: string; filename: string },
    // Uso interno: presupuesto de caracteres para las variables (ver abajo)
    paramsBudget = WhatsappService.PARAMS_BUDGET,
  ): Promise<void> {
    // Meta rechaza (error #132005) un mensaje si el texto de la plantilla más
    // las variables pasa de 1024 caracteres. Pasaba con actividades largas
    // en orden_estado_actualizado. Las variables se recortan para que entre
    // todas no pasen de un presupuesto, dejando espacio al texto fijo.
    //
    // Requerimiento: si el mensaje lleva el PDF de la orden, los textos
    // largos (la actividad) se acortan a unas pocas palabras: el detalle
    // completo ya va en el PDF.
    const saneados = params.map((t) => this.sanitizeTemplateParam(t));
    const textos = this.fitParamsToBudget(
      headerDocument ? saneados.map((t) => this.acortar(t, WhatsappService.MAX_CON_PDF)) : saneados,
      paramsBudget,
    );
    const components: any[] = [];
    if (headerDocument) {
      components.push({ type: 'header', parameters: [{ type: 'document', document: headerDocument }] });
    }
    if (params.length > 0) {
      components.push({
        type: 'body',
        parameters: textos.map((text) => ({ type: 'text', text })),
      });
    }
    try {
      await axios.post(
        this.apiUrl,
        {
          messaging_product: 'whatsapp',
          to: this.normalizePhone(toPhone),
          type: 'template',
          template: {
            name: templateName,
            language: { code: languageCode || this.templateLanguage },
            ...(components.length > 0 ? { components } : {}),
          },
        },
        { headers: this.headers },
      );
      // Se guarda una representación legible del contenido de la plantilla
      // (no el texto exacto que Meta compone, que solo Meta conoce), para
      // que el hilo de la conversación no quede vacío en ese punto.
      await this.recordOutbound(
        toPhone,
        `[Plantilla: ${templateName}]${headerDocument ? ` [PDF: ${headerDocument.filename}]` : ''} ${textos.join(' · ')}`,
      );
    } catch (error) {
      // Si aun así Meta dice que es muy largo (la plantilla tiene mucho texto
      // fijo), se reintenta UNA vez recortando las variables con más fuerza.
      const code = error?.response?.data?.error?.code;
      if (code === 132005 && paramsBudget > WhatsappService.PARAMS_BUDGET_MIN) {
        this.logger.warn(`Plantilla "${templateName}" demasiado larga; se reintenta con el texto de las variables recortado.`);
        return this.sendTemplateMessage(
          toPhone,
          templateName,
          params,
          languageCode,
          headerDocument,
          WhatsappService.PARAMS_BUDGET_MIN,
        );
      }
      this.logger.error(
        `Error enviando plantilla "${templateName}" por WhatsApp a ${toPhone}`,
        error?.response?.data || error,
      );
      // Se relanza SOLO aquí (a diferencia de los demás métodos, que tragan
      // el error a propósito): este método también lo usa el endpoint de
      // prueba /whatsapp/test-template, donde sí quieres ver el error real
      // en pantalla para poder depurar la configuración.
      throw error;
    }
  }

  // Presupuesto total (en caracteres) para la suma de todas las variables de
  // una plantilla. Meta permite 1024 entre texto fijo + variables; con 550
  // queda margen para el texto fijo de las plantillas actuales (~450).
  private static readonly PARAMS_BUDGET = 550;
  private static readonly PARAMS_BUDGET_MIN = 250;
  // Largo máximo de cada variable cuando el mensaje lleva el PDF adjunto
  // (unas 10-12 palabras). Las variables cortas no se ven afectadas.
  private static readonly MAX_CON_PDF = 80;

  // Acorta un texto a `max` caracteres sin partir palabras, terminando en "…"
  private acortar(texto: string, max: number): string {
    if (texto.length <= max) return texto;
    const corte = texto.slice(0, max - 1);
    const ultimoEspacio = corte.lastIndexOf(' ');
    return `${(ultimoEspacio > max * 0.5 ? corte.slice(0, ultimoEspacio) : corte).replace(/[\s,;:.-]+$/, '')}…`;
  }

  // Recorta las variables más largas (normalmente la descripción de la
  // actividad) hasta que la suma quepa en el presupuesto. Las cortas
  // (nombre, número de orden, estado) casi nunca se tocan. El recorte se
  // hace en un límite de palabra y termina en "…".
  private fitParamsToBudget(textos: string[], budget: number): string[] {
    const resultado = [...textos];
    const total = () => resultado.reduce((acc, t) => acc + t.length, 0);
    let guard = 0;
    while (total() > budget && guard++ < 20) {
      const idx = resultado.reduce((max, t, i, arr) => (t.length > arr[max].length ? i : max), 0);
      const exceso = total() - budget;
      const largoObjetivo = Math.max(20, resultado[idx].length - exceso - 1);
      const corte = resultado[idx].slice(0, largoObjetivo);
      const ultimoEspacio = corte.lastIndexOf(' ');
      resultado[idx] = `${(ultimoEspacio > largoObjetivo * 0.6 ? corte.slice(0, ultimoEspacio) : corte).replace(/[\s,;:.-]+$/, '')}…`;
      if (largoObjetivo === 20) break;
    }
    return resultado;
  }

  // Meta rechaza (error #132018) cualquier variable de plantilla que tenga
  // saltos de línea, tabulaciones o más de 4 espacios seguidos. Eso pasaba
  // con textos escritos por el usuario en varias líneas (la actividad del
  // seguimiento, la descripción del trabajo, etc.). Aquí se aplanan a una
  // sola línea: cada salto se convierte en " - " y los espacios repetidos
  // en uno solo. También se recorta a un largo seguro y nunca se envía vacío.
  private sanitizeTemplateParam(text: unknown): string {
    const limpio = String(text ?? '')
      .replace(/\r\n|\r|\n/g, ' - ')
      .replace(/\t/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/(\s*-\s*){2,}/g, ' - ')
      .trim()
      .replace(/^-\s*|\s*-$/g, '')
      .trim();
    if (!limpio) return '-';
    return limpio.length > 900 ? `${limpio.slice(0, 897)}...` : limpio;
  }

  // Envía por plantilla si está configurada; si no, cae a texto libre (solo
  // funcionará dentro de la ventana de 24h). Centraliza ese comportamiento
  // para no repetirlo en cada método de notificación.
  //
  // `pdf`: si la plantilla de esa variable está marcada como "con PDF" en
  // WHATSAPP_TEMPLATES_CON_PDF, el PDF se sube y va como encabezado de
  // documento. Devuelve true si la plantilla se envió.
  private async sendTemplateOrText(
    envVar: string,
    params: string[],
    fallbackMessage: string,
    toPhone: string,
    pdf?: { buffer: Buffer; filename: string },
  ): Promise<boolean> {
    const templateName = this.configService.get(envVar);
    if (templateName) {
      // A diferencia del endpoint de prueba, aquí SÍ se atrapa el error:
      // un fallo de WhatsApp nunca debe tumbar el flujo de negocio (crear
      // una orden, cambiar un estado, etc.). sendTemplateMessage ya lo
      // registra en el log antes de relanzarlo.
      try {
        let headerDocument: { id: string; filename: string } | undefined;
        if (this.templateIncludesPdf(envVar)) {
          if (!pdf) {
            // Meta rechaza una plantilla con encabezado de documento si no
            // se le manda el documento: mejor registrarlo claramente.
            this.logger.error(`La plantilla "${templateName}" requiere el PDF de la orden y no se pudo generar.`);
            return false;
          }
          headerDocument = { id: await this.uploadMedia(pdf.buffer, pdf.filename, 'application/pdf'), filename: pdf.filename };
        }
        await this.sendTemplateMessage(toPhone, templateName, params, undefined, headerDocument);
        return true;
      } catch {
        return false;
      }
    }
    this.logger.warn(`${envVar} no configurada: se intenta texto libre (requiere ventana de 24h abierta).`);
    await this.sendTextMessage(toPhone, fallbackMessage);
    return true;
  }

  // Requerimiento: las plantillas YA aprobadas (orden_recibida, orden_lista)
  // se pueden editar en Meta para agregarles un encabezado de DOCUMENTO.
  // En ese caso se listan en WHATSAPP_TEMPLATES_CON_PDF (separadas por
  // coma) y el sistema les adjunta el PDF de la orden, en un solo mensaje
  // en vez de enviar el PDF aparte.
  templateIncludesPdf(envVar: string): boolean {
    const templateName = (this.configService.get<string>(envVar) || '').trim();
    if (!templateName) return false;
    const conPdf = (this.configService.get<string>('WHATSAPP_TEMPLATES_CON_PDF') || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    return conPdf.includes(templateName);
  }

  // Si existe una plantilla dedicada solo al PDF (orden_comprobante)
  hasReceiptDocumentTemplate(): boolean {
    return Boolean(this.configService.get('WHATSAPP_TEMPLATE_ORDER_RECEIPT_DOC'));
  }

  // Requerimiento 5: confirmar la orden con el cliente
  async sendOrderConfirmation(
    toPhone: string,
    orderNumber: string,
    // Resumen de lo recibido: equipo (tipo, marca, modelo) o trabajo a realizar
    serviceSummary: string,
    clientName = '',
    pdfBuffer?: Buffer,
  ) {
    const fallback =
      `Hola, hemos recibido tu solicitud. Tu orden de servicio es *${orderNumber}* ` +
      `(${serviceSummary}). Te avisaremos por este medio cuando esté lista.`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_ORDER_RECEIVED',
      [clientName || 'cliente', orderNumber, serviceSummary],
      fallback,
      toPhone,
      pdfBuffer ? { buffer: pdfBuffer, filename: `orden-${orderNumber}.pdf` } : undefined,
    );
  }

  // Requerimiento: mismo aviso que recibe el cliente por correo en cada
  // cambio de estado, adaptado al formato de plantilla (texto simple, sin
  // el detalle completo del historial que sí lleva el correo).
  async sendStatusUpdate(
    toPhone: string,
    orderNumber: string,
    statusLabel: string,
    activitySummary = '',
    pdfBuffer?: Buffer,
  ) {
    const fallback = `Tu orden *${orderNumber}* cambió de estado: *${statusLabel}*.${activitySummary ? `\n${activitySummary}` : ''}`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_ORDER_STATUS',
      [orderNumber, statusLabel, activitySummary],
      fallback,
      toPhone,
      pdfBuffer ? { buffer: pdfBuffer, filename: `orden-${orderNumber}.pdf` } : undefined,
    );
  }

  // Requerimiento 5: enviar comprobante automáticamente cuando el servicio termina
  async sendCompletionNotice(toPhone: string, orderNumber: string, totalCost?: number, pdfBuffer?: Buffer) {
    const totalText = totalCost ? `$${totalCost.toLocaleString('es-CO')}` : 'Por confirmar';
    const fallback = `Tu orden *${orderNumber}* está lista para recoger. Valor total: ${totalText}\n¡Gracias por confiar en nosotros!`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_ORDER_READY',
      [orderNumber, totalText],
      fallback,
      toPhone,
      pdfBuffer ? { buffer: pdfBuffer, filename: `orden-${orderNumber}.pdf` } : undefined,
    );
  }

  // Confirmación de cita agendada, en el mismo formato que el correo
  async sendAppointmentConfirmation(toPhone: string, contactName: string, scheduledAtText: string, reason: string) {
    const fallback = `Hola ${contactName}, confirmamos tu cita para el ${scheduledAtText}. ¡Te esperamos!`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_APPOINTMENT_CONFIRMED',
      [contactName, scheduledAtText, reason],
      fallback,
      toPhone,
    );
  }

  // Aviso de qué técnico atenderá la cita, igual que el correo equivalente
  async sendAppointmentAssignment(toPhone: string, contactName: string, scheduledAtText: string, technicianName: string) {
    const fallback = `Hola ${contactName}, tu cita del ${scheduledAtText} será atendida por nuestro técnico ${technicianName}.`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_APPOINTMENT_ASSIGNED',
      [contactName, scheduledAtText, technicianName],
      fallback,
      toPhone,
    );
  }

  // --- Avisos dirigidos al TÉCNICO (no al cliente) ---
  //
  // Requerimiento: el técnico recibe el mismo aviso que le llega por correo,
  // también por WhatsApp. Son plantillas SEPARADAS de las del cliente porque
  // el contenido es distinto: al técnico se le dice qué trabajo tiene que
  // hacer, no que su equipo está listo.
  //
  // Ambas necesitan su propia plantilla aprobada en Meta (ver los nombres
  // en las variables WHATSAPP_TEMPLATE_TECH_*). Sin configurarlas, caen a
  // texto libre, que solo llega si el técnico escribió al número de la
  // empresa en las últimas 24h — en la práctica, hay que crearlas.
  async sendOrderAssignmentToTechnician(
    toPhone: string,
    data: { technicianName: string; orderNumber: string; clientName: string; detail: string },
  ) {
    const fallback =
      `Hola ${data.technicianName}, se te asignó la orden *${data.orderNumber}* ` +
      `del cliente ${data.clientName}.\n${data.detail}`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_TECH_ORDER_ASSIGNED',
      [data.technicianName, data.orderNumber, data.clientName, data.detail],
      fallback,
      toPhone,
    );
  }

  async sendAppointmentAssignmentToTechnician(
    toPhone: string,
    data: { technicianName: string; scheduledAtText: string; clientName: string; detail: string },
  ) {
    const fallback =
      `Hola ${data.technicianName}, se te asignó una cita para el ${data.scheduledAtText} ` +
      `con ${data.clientName}.\n${data.detail}`;
    return this.sendTemplateOrText(
      'WHATSAPP_TEMPLATE_TECH_APPOINTMENT_ASSIGNED',
      [data.technicianName, data.scheduledAtText, data.clientName, data.detail],
      fallback,
      toPhone,
    );
  }

  // Sube un archivo a los servidores de Meta y devuelve su media ID.
  // Así el PDF no necesita estar en una URL pública: se genera en memoria y
  // se entrega directo a WhatsApp. Meta conserva el archivo 30 días.
  private async uploadMedia(buffer: Buffer, filename: string, mimeType: string): Promise<string> {
    const base = this.configService.get('WHATSAPP_API_URL');
    const phoneId = this.configService.get('WHATSAPP_PHONE_NUMBER_ID');
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', mimeType);
    // Se copia a un Uint8Array: las versiones recientes de los tipos de
    // TypeScript no aceptan un Buffer directo como parte de un Blob.
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), filename);

    const { data } = await axios.post(`${base}/${phoneId}/media`, form, {
      // Sin Content-Type: axios pone multipart/form-data con su boundary
      headers: { Authorization: `Bearer ${this.configService.get('WHATSAPP_ACCESS_TOKEN')}` },
      maxBodyLength: Infinity,
    });
    return data.id;
  }

  // Requerimiento: enviar al cliente por WhatsApp el comprobante de la orden
  // (hoja A4 en PDF) como documento adjunto.
  //
  // Fuera de la ventana de 24h WhatsApp solo deja enviar PLANTILLAS, así
  // que se usa una plantilla con encabezado de tipo DOCUMENTO
  // (WHATSAPP_TEMPLATE_ORDER_RECEIPT_DOC). Su cuerpo recibe {{1}} = nombre
  // del cliente y {{2}} = número de orden. Si la variable no está
  // configurada, se intenta como documento libre (solo llega si el cliente
  // escribió en las últimas 24h).
  //
  // Devuelve true/false en vez de lanzar error: un fallo de WhatsApp nunca
  // debe tumbar el flujo de la orden.
  async sendOrderReceiptDocument(
    toPhone: string,
    data: { clientName: string; orderNumber: string; pdfBuffer: Buffer },
  ): Promise<boolean> {
    if (!toPhone) return false;
    const filename = `orden-${data.orderNumber}.pdf`;
    const templateName = this.configService.get('WHATSAPP_TEMPLATE_ORDER_RECEIPT_DOC');

    try {
      const mediaId = await this.uploadMedia(data.pdfBuffer, filename, 'application/pdf');

      const payload = templateName
        ? {
            messaging_product: 'whatsapp',
            to: this.normalizePhone(toPhone),
            type: 'template',
            template: {
              name: templateName,
              language: { code: this.templateLanguage },
              components: [
                {
                  type: 'header',
                  parameters: [{ type: 'document', document: { id: mediaId, filename } }],
                },
                {
                  type: 'body',
                  parameters: [data.clientName, data.orderNumber].map((text) => ({
                    type: 'text',
                    text: this.sanitizeTemplateParam(text),
                  })),
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: this.normalizePhone(toPhone),
            type: 'document',
            document: { id: mediaId, filename, caption: `Comprobante de tu orden ${data.orderNumber}` },
          };

      if (!templateName) {
        this.logger.warn(
          'WHATSAPP_TEMPLATE_ORDER_RECEIPT_DOC no configurada: el PDF se envía como documento libre (requiere ventana de 24h abierta).',
        );
      }

      await axios.post(this.apiUrl, payload, { headers: this.headers });
      await this.recordOutbound(toPhone, `[Documento PDF] Comprobante de la orden ${data.orderNumber}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Error enviando el PDF de la orden ${data.orderNumber} por WhatsApp a ${toPhone}`,
        error?.response?.data || error,
      );
      return false;
    }
  }

  // Envía un documento a partir de una URL pública (no se usa para el
  // comprobante, que se sube directo con uploadMedia).
  async sendDocument(toPhone: string, documentUrl: string, caption: string) {
    try {
      await axios.post(
        this.apiUrl,
        {
          messaging_product: 'whatsapp',
          to: this.normalizePhone(toPhone),
          type: 'document',
          document: { link: documentUrl, caption },
        },
        { headers: this.headers },
      );
    } catch (error) {
      this.logger.error(`Error enviando documento WhatsApp a ${toPhone}`, error?.response?.data || error);
    }
  }

  // WhatsApp espera el número en formato internacional sin signos: 573001234567
  private normalizePhone(phone: string): string {
    return phone.replace(/[^\d]/g, '');
  }
}
