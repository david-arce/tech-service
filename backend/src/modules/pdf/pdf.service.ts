import { Injectable, Logger } from '@nestjs/common';
import { readFile } from 'fs/promises';
import { resolve, basename } from 'path';
import * as puppeteer from 'puppeteer';
import * as QRCode from 'qrcode';
import { COMFORTAA_FONT_BASE64 } from './assets/comfortaa-font';

// Genera los PDF de la orden a partir de plantillas HTML renderizadas con
// Puppeteer. Este enfoque (HTML -> PDF) permite diseñar el documento con CSS
// normal y obtener alta fidelidad, en vez de dibujar el PDF a mano.
// Mismo directorio donde UploadsController escribe las fotos (ver
// uploads.controller.ts y main.ts).
const UPLOADS_PATH = resolve(process.env.UPLOADS_DIR || './uploads');

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  // Mismo logo que se usa en los correos (COMPANY_LOGO_URL), para que el
  // cliente reciba una imagen de marca consistente en todos los canales.
  //
  // IMPORTANTE: debe ser una URL PÚBLICA accesible desde internet. Puppeteer
  // renderiza el PDF en un navegador headless dentro del servidor, así que
  // no puede cargar imágenes desde localhost ni desde el disco local.
  private get branding() {
    return {
      companyName: process.env.COMPANY_NAME || 'Tekio',
      logoUrl: process.env.COMPANY_LOGO_URL || '',
    };
  }

  // URL del portal público del cliente (agendar cita / seguimiento). El
  // backend no tiene acceso a las variables VITE_* del frontend, así que se
  // configura aparte con su propia variable de entorno.
  private get clientPortalUrl(): string {
    return (process.env.CLIENT_PORTAL_URL || 'https://portal.tekiosoluciones.com').replace(/\/$/, '');
  }

  // Ticket para impresora térmica de 3 pulgadas (rollo de 80 mm)
  async generateTicketPdf(order: any): Promise<Buffer> {
    const qrDataUrl = await this.buildQrDataUrl(order);
    const html = this.buildTicketHtml(order, 'thermal', qrDataUrl);
    return this.renderHtmlToPdf(html, {
      width: '80mm',
      preferCSSPageSize: true,
      margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
    });
  }

  // Versión en hoja A4, para archivo o entrega formal al cliente
  // `incluirFotosIngreso`: si se agregan también las fotos tomadas al
  // recibir el equipo (Equipment.photoUrls). Es opcional porque no siempre
  // se necesitan en la hoja; si son muchas, simplemente continúan en la
  // página siguiente.
  async generateTicketPdfA4(order: any, incluirFotosIngreso = false): Promise<Buffer> {
    const qrDataUrl = await this.buildQrDataUrl(order);
    // Solo el A4 lleva fotos: en el ticket térmico de 80mm no caben, y la
    // impresora monocromo las dejaría ilegibles.
    const fotos = await this.loadPhotosAsDataUrls(order.photoUrls || []);
    const fotosIngreso = incluirFotosIngreso
      ? await this.loadPhotosAsDataUrls(order.equipment?.photoUrls || [])
      : [];
    const html = this.buildTicketHtml(order, 'a4', qrDataUrl, fotos, fotosIngreso);
    return this.renderHtmlToPdf(html, {
      format: 'A4',
      // Márgenes reducidos (antes 18mm/15mm) para ayudar a que el
      // contenido completo quepa en una sola hoja.
      margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
    });
  }

  // Convierte las fotos de la orden en data URIs leyéndolas del DISCO, en vez
  // de dejar que Puppeteer las descargue por su URL pública. Puppeteer corre
  // dentro del servidor y no tiene garantía de poder alcanzar el dominio
  // público (el mismo motivo por el que la fuente va incrustada en base64).
  //
  // Solo se lee el nombre de archivo (basename) de cada URL: así una URL
  // manipulada con "../" no puede sacar archivos de fuera de UPLOADS_PATH.
  // Una foto que no se encuentre se omite y se registra, en vez de romper
  // la generación de todo el PDF.
  private async loadPhotosAsDataUrls(urls: string[]): Promise<string[]> {
    const MIME: Record<string, string> = {
      webp: 'image/webp',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
    };

    const resultados = await Promise.all(
      urls.map(async (url) => {
        const nombre = basename(new URL(url, 'http://localhost').pathname);
        const extension = nombre.split('.').pop()?.toLowerCase() || '';
        const mime = MIME[extension];
        if (!mime) return null;
        try {
          const contenido = await readFile(resolve(UPLOADS_PATH, nombre));
          return `data:${mime};base64,${contenido.toString('base64')}`;
        } catch {
          this.logger.warn(`Foto no encontrada para el PDF: ${nombre}`);
          return null;
        }
      }),
    );

    return resultados.filter((r): r is string => Boolean(r));
  }

  // Etiqueta con QR para pegar en el equipo
  async generateQrLabelPdf(order: any): Promise<Buffer> {
    const qrDataUrl = await this.buildQrDataUrl(order);
    const html = this.buildQrLabelHtml(order, qrDataUrl);
    // Tamaño pequeño tipo etiqueta (aprox 6x4 cm)
    return this.renderHtmlToPdf(html, { width: '60mm', height: '40mm' });
  }

  // El QR lleva directo a la página de seguimiento del portal público, con
  // el número de orden y el teléfono ya en la URL: al escanearlo, el
  // cliente ve el estado de una vez, sin tener que escribir nada.
  private async buildQrDataUrl(order: any): Promise<string> {
    const params = new URLSearchParams({
      orderNumber: order.orderNumber,
      phone: order.client?.telefonoCelular || '',
    });
    const url = `${this.clientPortalUrl}/seguimiento?${params.toString()}`;

    return QRCode.toDataURL(url, {
      width: 300,
      margin: 1,
    });
  }

  private async renderHtmlToPdf(html: string, pdfOptions: puppeteer.PDFOptions): Promise<Buffer> {
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({ printBackground: true, ...pdfOptions });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  // `layout` = 'thermal' (rollo de 80mm, por defecto) o 'a4' (hoja completa).
  private buildTicketHtml(
    order: any,
    layout: 'thermal' | 'a4' = 'thermal',
    qrDataUrl?: string,
    fotos: string[] = [],
    fotosIngreso: string[] = [],
  ): string {
    const esTermica = layout === 'thermal';

    // Requerimiento: las actividades respetan los saltos de línea y espacios
    // tal como el técnico los escribió (white-space: pre-wrap en .act-txt),
    // para que textos largos se lean por párrafos y no como un solo bloque.
    // El texto se escapa: un "<" o "&" escrito por el usuario no debe romper
    // el HTML del PDF.
    const escapeHtml = (texto: unknown) =>
      String(texto ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .trim();
    const itemActividad = (f: any) =>
      `<li class="act">
         <div class="act-txt">${escapeHtml(f.activity)}</div>
         ${f.progressNote ? `<div class="act-txt">${escapeHtml(f.progressNote)}</div>` : ''}
         <div class="muted act-meta">${escapeHtml(f.createdBy?.fullName || 'Técnico')} · ${new Date(f.createdAt).toLocaleString('es-CO')}</div>
       </li>`;
    const b = this.branding;
    const money = (n: any) => `$${Number(n || 0).toLocaleString('es-CO')}`;

    const formEntries = Object.entries(order.formData || {})
      .map(([key, value]) => `<tr><th>${key}</th><td>${this.formatValue(value)}</td></tr>`)
      .join('');

    // Requerimiento: el historial de estados se muestra junto con las
    // actividades registradas en cada uno, para que el documento refleje el
    // trabajo real hecho en el equipo (no solo las etiquetas de estado).
    const historial = order.statusHistory || [];
    // Se registra qué actividades quedaron asignadas a algún tramo, para
    // detectar al final las que no encajaron en ninguno (ver bloque
    // "otras actividades" más abajo).
    const actividadesAsignadas = new Set<string>();

    const seguimiento = historial
      .map((h: any, i: number) => {
        // Una orden puede pasar VARIAS VECES por el mismo estado (ej.
        // EN PROCESO → LISTO → EN PROCESO). Cada actividad se asigna al
        // TRAMO en que realmente ocurrió — comparando su fecha contra la
        // ventana de ese tramo — para no repetirla en cada aparición.
        const desde = new Date(h.changedAt).getTime();
        const siguienteCambio = historial[i + 1];
        const hasta = siguienteCambio ? new Date(siguienteCambio.changedAt).getTime() : Infinity;

        const actividadesFiltradas = (order.followUps || []).filter((f: any) => {
          if (f.status !== h.status) return false;
          const cuando = new Date(f.createdAt).getTime();
          const encaja = cuando >= desde && cuando < hasta;
          if (encaja) actividadesAsignadas.add(f.id);
          return encaja;
        });

        const actividades = actividadesFiltradas
          .map(
            (f: any) =>
              // progressNote: órdenes antiguas pueden tener una nota
              // adicional del campo "seguimiento de la reparación", que ya
              // no se captura pero sí debe seguir apareciendo aquí.
              itemActividad(f),
          )
          .join('');

        // Requerimiento: si el mismo estado se repite (ej. la orden volvió
        // de LISTO a EN_PROCESO y luego a LISTO otra vez), solo tiene
        // sentido mostrar la aparición que SÍ tiene descripción — una fila
        // vacía repetida no aporta nada y confunde al cliente. RECIBIDO y
        // ENTREGADO son la excepción: siempre se muestran (son el inicio y
        // el cierre del servicio, información relevante por sí sola).
        const debeMostrarse = actividadesFiltradas.length > 0 || h.status === 'RECIBIDO' || h.status === 'ENTREGADO';
        if (!debeMostrarse) return '';

        // Requerimiento: sin fecha en RECIBIDO — el ticket ya lleva la
        // fecha de creación en el encabezado, repetirla aquí es redundante.
        const fecha =
          h.status === 'RECIBIDO' ? '' : `<span class="muted">${new Date(h.changedAt).toLocaleDateString('es-CO')}</span>`;

        return `
          <div style="margin-bottom:1.5mm;">
            <div style="display:flex;justify-content:space-between;font-weight:bold;">
              <span>${String(h.status).replace(/_/g, ' ')}</span>
              ${fecha}
            </div>
            ${actividades ? `<ul style="margin:0.5mm 0 0;padding-left:4mm;">${actividades}</ul>` : ''}
          </div>`;
      })
      .join('');

    // Red de seguridad: actividades que no encajaron en ningún tramo (ej.
    // órdenes antiguas cuyo estado ya no figura en el historial, o
    // registradas segundos antes del cambio de estado). Sin esto
    // desaparecerían del documento sin dejar rastro.
    const actividadesSinTramo = (order.followUps || [])
      .filter((f: any) => !actividadesAsignadas.has(f.id))
      .map(
        (f: any) =>
          itemActividad(f),
      )
      .join('');

    const bloqueSinTramo = actividadesSinTramo
      ? `<div style="margin-bottom:1.5mm;">
           <div style="font-weight:bold;">OTRAS ACTIVIDADES</div>
           <ul style="margin:0.5mm 0 0;padding-left:4mm;">${actividadesSinTramo}</ul>
         </div>`
      : '';

    // Requerimiento: cada parte con su referencia y su precio, no solo el total
    const partesDetalle = (order.parts || [])
      .map(
        (p: any) =>
          `<tr><th style="font-weight:normal;">${(p.cantidad ?? 1) > 1 ? `${p.cantidad} × ` : ''}${p.referencia}${
            (p.cantidad ?? 1) > 1 ? ` <span style="color:#666;">(${money(p.valor)} c/u)</span>` : ''
          }</th><td class="right">${money(Number(p.valor) * (p.cantidad ?? 1))}</td></tr>`,
      )
      .join('');

    const bloqueCostos =
      order.totalCost || order.laborCost
        ? `<div class="section-title">Costos</div>
           <table class="kv">
             <tr><th>Mano de obra</th><td class="right">${money(order.laborCost)}</td></tr>
             <tr><th>Total partes</th><td class="right">${money(order.partsCost)}</td></tr>
             <tr class="total"><th>TOTAL</th><td class="right">${money(order.totalCost)}</td></tr>
           </table>`
        : '';

    return `
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            /* Misma fuente de marca que el resto del proyecto (Comfortaa,
               autoalojada). Se incrusta como base64 en vez de referenciarla
               por URL: Puppeteer renderiza en un navegador headless dentro
               del servidor, sin garantía de acceso de red a un dominio
               público, así que la fuente debe ser autosuficiente. */
            @font-face {
              font-family: 'Comfortaa';
              src: url('data:font/woff2;base64,${COMFORTAA_FONT_BASE64}') format('woff2-variations');
              font-weight: 300 700;
              font-style: normal;
            }
            ${esTermica ? '@page { size: 80mm auto; margin: 0; }' : ''}
            * { box-sizing: border-box; }
            body {
              font-family: 'Comfortaa', Arial, Helvetica, sans-serif;
              margin: 0;
              color: #000;
              font-size: ${esTermica ? '10px' : '9.5px'};
              line-height: ${esTermica ? '1.35' : '1.2'};
            }
            .sheet { width: ${esTermica ? '72mm' : 'auto'}; padding: ${esTermica ? '4mm' : '0'}; margin: 0 auto; }

            .divider { border-top: 1px dashed #000; margin: ${esTermica ? '2.5mm 0' : '1.8mm 0'}; }
            /* Galería de fotos del servicio (solo en A4). Miniaturas de alto
               fijo para que muchas fotos ocupen poco espacio vertical;
               break-inside evita que una foto quede partida entre páginas. */
            .fotos { margin-top: 1mm; font-size: 0; }
            /* Que el título de una galería no quede solo al final de una
               página con sus fotos en la siguiente. */
            .fotos-title { break-after: avoid; page-break-after: avoid; }
            /* Actividades del seguimiento: respetan saltos de línea y
               espacios del texto original, con un poco más de interlineado
               y separación entre una actividad y la siguiente. */
            .act { margin-bottom: ${esTermica ? '1.5mm' : '1.2mm'}; }
            .act-txt { white-space: pre-wrap; overflow-wrap: anywhere; line-height: ${esTermica ? '1.35' : '1.4'}; }
            .act-meta { font-size: ${esTermica ? 'inherit' : '7.5px'}; margin-top: 0.3mm; }
            /* Se fija SOLO el alto y el ancho se calcula solo (width: auto),
               para que cada foto conserve su proporción real y se vea
               completa. Antes se forzaba un recuadro horizontal fijo con
               object-fit: cover, que recortaba fuerte las fotos verticales
               —las más comunes, porque se toman con el celular—.
               Así, una foto vertical sale angosta y alta, y una horizontal
               ancha y baja; ambas íntegras.
               max-width + object-fit: contain protegen el caso extremo de
               una panorámica muy ancha: se ajusta al ancho de la página en
               vez de desbordarla, y sin deformarse. */
            .fotos img { display: inline-block; height: 58mm; width: auto; max-width: 88mm;
                         object-fit: contain; vertical-align: top;
                         border: 1px solid #ccc; border-radius: 1mm; margin: 0 2mm 2mm 0;
                         page-break-inside: avoid; break-inside: avoid; }
            /* Encabezado con el logo, siempre a color. Una impresora térmica
               lo imprimirá en monocromo por limitación física del papel, pero
               el documento en sí conserva el color para verse bien en
               pantalla y al imprimir en láser o inyección. */
            .brand { text-align: center; margin-bottom: 2mm; }
            .brand img { max-height: ${esTermica ? '14mm' : '16mm'}; max-width: ${esTermica ? '52mm' : '55mm'}; }
            .brand-name { font-weight: bold; font-size: ${esTermica ? '13px' : '13px'}; letter-spacing: 0.5px; }

            .doc-type { text-align: center; font-weight: bold; font-size: ${esTermica ? '11px' : '11px'};
                        text-transform: uppercase; letter-spacing: 0.5px; margin: 1mm 0; }
            .order-number { text-align: center; font-size: ${esTermica ? '14px' : '10.5px'};
                            font-weight: bold; letter-spacing: 1px; }

            .section-title { font-weight: bold; text-transform: uppercase; font-size: ${esTermica ? '9px' : '9px'};
                             margin: ${esTermica ? '2.5mm 0 1mm' : '1.8mm 0 0.8mm'}; border-bottom: 1px solid #000; padding-bottom: 0.5mm; }

            table { width: 100%; border-collapse: collapse; }
            /* En A4 los datos van más compactos que el resto del texto: son
               de consulta rápida (fecha, cliente, equipo, partes) y ganar
               ese espacio vertical permite mostrar las fotos más grandes.
               En el ticket térmico se conserva el tamaño, porque ahí el
               papel es angosto y la impresión de menor calidad. */
            table.kv th, table.kv td { font-size: ${esTermica ? 'inherit' : '8.5px'};
                                       padding: ${esTermica ? '0.6mm 0' : '0.35mm 0'};
                                       vertical-align: top; }
            table.kv th { text-align: left; font-weight: normal; color: #333; width: 38%; }
            .right { text-align: right; }
            .muted { color: #555; font-size: ${esTermica ? '8px' : '7.5px'}; }
            tr.total th, tr.total td { border-top: 1px solid #000; padding-top: 1mm; font-weight: bold; font-size: ${esTermica ? '12px' : '11px'}; }

            ul { margin: 0; padding-left: 4mm; }
            li { margin-bottom: 1mm; }

            .qr { text-align: center; margin-top: 3mm; }
            .qr img { width: ${esTermica ? '24mm' : '55px'}; height: ${esTermica ? '24mm' : '55px'}; }

            .sign { margin-top: ${esTermica ? '8mm' : '18px'}; text-align: center; }
            .sign-line { border-top: 1px solid #000; margin: 0 auto 1mm; width: ${esTermica ? '46mm' : '150px'}; }

            .footer { margin-top: ${esTermica ? '3mm' : '2mm'}; text-align: center; font-size: ${esTermica ? '7.5px' : '7px'}; color: #555; }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div class="brand">
              ${
                b.logoUrl
                  ? `<img src="${b.logoUrl}" alt="${b.companyName}" />`
                  : `<div class="brand-name">${b.companyName}</div>`
              }
            </div>

            <div class="doc-type">Orden de Servicio</div>
            <div class="order-number">${order.orderNumber}</div>
            <div class="divider"></div>

            <table class="kv">
              <tr><th>Fecha</th><td>${new Date(order.createdAt).toLocaleString('es-CO')}</td></tr>
              <tr><th>Cliente</th><td>${order.client.nombre} ${order.client.apellidos}</td></tr>
              <tr><th>Documento</th><td>${order.client.documento}</td></tr>
              <tr><th>Teléfono</th><td>${order.client.telefonoCelular}</td></tr>
              ${order.client.address ? `<tr><th>Dirección</th><td>${order.client.address}</td></tr>` : ''}
            </table>

            ${
              order.equipment
                ? `<div class="section-title">Equipo</div>
                   <table class="kv">
                     <tr><th>Tipo</th><td>${order.equipment.type}</td></tr>
                     <tr><th>Equipo</th><td>${order.equipment.brand} ${order.equipment.model}</td></tr>
                     ${order.equipment.serie ? `<tr><th>Serie</th><td>${order.equipment.serie}</td></tr>` : ''}
                     ${order.equipment.area ? `<tr><th>Área</th><td>${escapeHtml(order.equipment.area)}</td></tr>` : ''}
                     ${order.equipment.description ? `<tr><th>Accesorios</th><td>${order.equipment.description}</td></tr>` : ''}
                     ${order.equipment.estadoActual ? `<tr><th>Estado</th><td>${order.equipment.estadoActual}</td></tr>` : ''}
                   </table>`
                : ''
            }

            ${
              order.workDescription
                ? `<div class="section-title">Trabajo a realizar</div>
                   <p style="margin:0 0 2mm;">${order.workDescription}</p>
                   <table class="kv">
                     <tr><th>Dirección</th><td>${order.serviceAddress || order.client?.address || '—'}</td></tr>
                   </table>`
                : ''
            }

            <div class="section-title">Servicio</div>
            <table class="kv">
              <tr><th>Tipo</th><td>${String(order.serviceType).replace(/_/g, ' ')}</td></tr>
              ${order.serviceMode ? `<tr><th>Modalidad</th><td>${order.serviceMode}</td></tr>` : ''}
              <tr><th>Estado</th><td>${String(order.status).replace(/_/g, ' ')}</td></tr>
              <tr><th>Recibió</th><td>${order.receivedBy?.fullName || order.createdBy?.fullName || '—'}</td></tr>
              ${order.performedBy ? `<tr><th>Realizó</th><td>${order.performedBy.fullName}</td></tr>` : ''}
              ${formEntries}
            </table>

            ${seguimiento ? `<div class="section-title">Seguimiento del servicio</div>${seguimiento}${bloqueSinTramo}` : ''}
            ${partesDetalle ? `<div class="section-title">Partes utilizadas</div><table class="kv">${partesDetalle}</table>` : ''}
            ${bloqueCostos}

            ${
              fotosIngreso.length
                ? `<div class="section-title fotos-title">Fotos del equipo al ingresar</div>
                   <div class="fotos">${fotosIngreso.map((src) => `<img src="${src}" alt="Foto de ingreso" />`).join('')}</div>`
                : ''
            }

            ${
              fotos.length
                ? `<div class="section-title fotos-title">Fotos del servicio</div>
                   <div class="fotos">${fotos.map((src) => `<img src="${src}" alt="Foto del servicio" />`).join('')}</div>`
                : ''
            }

            ${qrDataUrl ? `<div class="qr"><img src="${qrDataUrl}" alt="QR" /></div>` : ''}

            <div class="sign">
              <div class="sign-line"></div>
              <div class="muted">Firma de conformidad del cliente</div>
            </div>

            <div class="footer">
              Consulta el estado de tu equipo con tu documento en nuestro portal.<br/>
              ${new Date().toLocaleString('es-CO')}
            </div>
          </div>
        </body>
      </html>
    `;
  }

  private buildQrLabelHtml(order: any, qrDataUrl: string): string {
    return `
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            /* Misma fuente de marca incrustada que usa el ticket y el A4 */
            @font-face {
              font-family: 'Comfortaa';
              src: url('data:font/woff2;base64,${COMFORTAA_FONT_BASE64}') format('woff2-variations');
              font-weight: 300 700;
              font-style: normal;
            }
            @page { size: 60mm 40mm; margin: 0; }
            body { font-family: 'Comfortaa', Arial, Helvetica, sans-serif; margin: 0; padding: 2mm;
                   display: flex; align-items: center; gap: 2mm; }
            img { width: 22mm; height: 22mm; }
            .info { font-size: 7px; line-height: 1.3; overflow: hidden; }
            .order-number { font-weight: bold; font-size: 9px; }
          </style>
        </head>
        <body>
          <img src="${qrDataUrl}" alt="QR" />
          <div class="info">
            <div class="order-number">${order.orderNumber}</div>
            <div>${order.client.nombre} ${order.client.apellidos}</div>
            <div>${order.equipment ? `${order.equipment.brand} ${order.equipment.model}` : ''}</div>
            ${order.equipment?.serie ? `<div>S/N: ${order.equipment.serie}</div>` : ''}
            ${order.equipment?.area ? `<div>Área: ${String(order.equipment.area).replace(/</g, '&lt;')}</div>` : ''}
          </div>
        </body>
      </html>
    `;
  }

  // Los valores de formData pueden ser strings, arreglos o booleanos
  private formatValue(value: any): string {
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    return String(value ?? '');
  }
}
