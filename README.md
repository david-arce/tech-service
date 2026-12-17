# Tekio — Sistema de Gestión de Servicios Técnicos

Aplicación web responsive para gestionar el ingreso de equipos y servicios en
sitio, órdenes de servicio, citas, clientes, usuarios y roles de una empresa
de mantenimiento de computadoras, impresoras e instalación de cámaras/redes.

> Este documento describe el **estado actual** del sistema, no un historial
> de cambios. Si necesitas el detalle de cómo se llegó hasta aquí, revisa el
> historial de commits.

## Stack

- **Backend:** Node.js + NestJS + Prisma + PostgreSQL
- **Frontend:** React + Vite + Tailwind CSS
- **Autenticación:** JWT (access + refresh token con rotación)
- **PDF/Tickets/QR:** Puppeteer + qrcode (fuente Comfortaa incrustada en base64)
- **WhatsApp:** Meta Cloud API (WhatsApp Business), con plantillas separadas
  para clientes y para técnicos
- **Correo:** API de Resend (recomendado, HTTPS) con SMTP clásico como
  respaldo automático
- **Tipografía:** una sola fuente en todo el proyecto (Comfortaa, variable,
  autoalojada — sin Google Fonts)
- **Fotos de equipos:** almacenamiento en disco vía Multer + compresión con
  sharp (ver notas de producción sobre persistencia)

## Estructura del proyecto

```
tech-services-app/
├── backend/          # API NestJS
│   ├── prisma/       # Schema de base de datos y seed
│   └── src/
│       ├── modules/
│       │   ├── auth/          # Login, JWT, refresh tokens
│       │   ├── users/         # Usuarios: crear, editar, desactivar, eliminar, restablecer contraseña
│       │   ├── roles/         # Gestión de roles
│       │   ├── clients/       # CRUD de clientes/empresas, trazabilidad, eliminar
│       │   ├── equipment/     # Equipos: crear (con deduplicación por serie), editar, eliminar
│       │   ├── orders/        # Órdenes de servicio, seguimiento técnico, avance automático de estado
│       │   ├── appointments/  # Citas internas y públicas, asignación a técnico
│       │   ├── history/       # Historial con filtros
│       │   ├── whatsapp/      # Plantillas para clientes y para técnicos
│       │   ├── email/         # Envío por Resend (API) o SMTP (respaldo)
│       │   ├── pdf/           # Tickets, PDF A4, etiquetas QR (fuente incrustada)
│       │   ├── settings/      # Ciudades, marcas, tipos de servicio, alertas, metas
│       │   └── uploads/       # Fotos de equipos (Multer + sharp)
│       └── common/    # Guards, decoradores compartidos (RBAC)
│
└── frontend/         # SPA React
    └── src/
        ├── api/          # Clientes HTTP por recurso (con soporte de mocks)
        ├── context/      # AuthContext (sesión global)
        ├── components/
        │   ├── layout/   # Sidebar, AppLayout (responsive)
        │   ├── forms/    # Formularios dinámicos, ticket imprimible, ícono de WhatsApp
        │   └── common/   # Botones, inputs, modal, badges, SearchableSelect
        ├── utils/        # Utilidades compartidas (ej. preventEnterSubmit)
        └── pages/        # Una página por módulo funcional
```

## Roles y permisos

Tres roles (`ADMIN`, `TECNICO`, `RECEPCION`, enum `RoleName` en el schema):

| | ADMIN | RECEPCION | TECNICO |
|---|---|---|---|
| Ver órdenes | Todas | Todas | **Todas** (pero solo edita las suyas) |
| Editar una orden | Cualquiera | Cualquiera | Solo si está asignada a él |
| Asignar técnico a orden/cita | ✅ | ❌ | ❌ |
| Ver informes | ✅ | ❌ | ❌ |
| Gestionar usuarios/Ajustes | ✅ | ❌ | ❌ |
| Eliminar (orden/cliente/equipo/usuario) | ✅ | ❌ | ❌ |

La restricción "un técnico solo edita lo suyo" se aplica centralizadamente en
`OrdersService.assertPuedeEditar()`, llamado desde `update`, `updateStatus`,
`addPart`, `removePart` y `addFollowUp`.

## Flujo de estados de una orden

```
RECIBIDO → DIAGNOSTICO → EN_PROCESO → LISTO → ENTREGADO
                              ↕
                      ESPERANDO_REPUESTO (opcional, desde cualquier punto)

CANCELADO: alcanzable desde cualquier estado
```

**No existe un selector manual de estado.** El avance es automático:

1. Al abrir un técnico una orden en `RECIBIDO` **que tiene asignada**, pasa
   sola a `DIAGNOSTICO` (`OrderDetailPage.jsx`, efecto al montar).
2. Al registrar una actividad de seguimiento, el estado avanza al siguiente
   (`OrdersService.siguienteEstadoAutomatico`):
   - `DIAGNOSTICO` → `EN_PROCESO`
   - `EN_PROCESO` → `LISTO`, salvo que se marque la casilla "requiere
     esperar un repuesto" (marcada por defecto) → en ese caso va a
     `ESPERANDO_REPUESTO`
   - `ESPERANDO_REPUESTO` → `LISTO`
   - **Nunca** avanza automáticamente a `ENTREGADO` (requiere confirmación
     de que el cliente recogió el equipo).
3. Los únicos controles manuales que quedan en el detalle de la orden son:
   - **"Marcar como entregado"** — habilitado solo si el estado es `LISTO`
   - **"Cancelar orden"** — deshabilitado si ya está `ENTREGADO`/`CANCELADO`,
     pide confirmación explícita

El seguimiento técnico (formulario de agregar actividad) se oculta en
`RECIBIDO` y `ENTREGADO`, pero el **historial** de actividades ya registradas
se muestra siempre, incluido en `ENTREGADO`.

## Servicios sin equipo

El formulario de "Nuevo servicio" tiene un selector de **tipo de trabajo**:

- **Ingreso de equipo** — flujo con datos del equipo (serie primero, con
  autorrelleno si ya existe)
- **Servicio en sitio** — sin datos de equipo; en su lugar, una descripción
  del trabajo (`workDescription`) y una dirección (`serviceAddress`), ambos
  campos directos en `ServiceOrder`

El selector de "Tipo de servicio" fue retirado del formulario por ser
redundante con los datos del equipo — toda orden se crea con
`serviceType: 'OTRO'`.

## Deduplicación de equipos

Un equipo se identifica por **serie + cliente dueño**, no por cada vez que
se ingresa. Al crear un equipo (`EquipmentService.createEquipment`):

1. Se normaliza la serie (sin espacios, mayúsculas).
2. Si ya existe un equipo con esa serie para ese cliente, se **reutiliza y
   actualiza** ese registro (conservando su historial de órdenes) en vez de
   crear uno nuevo.

`updateEquipment` normaliza la serie de la misma forma, para que la
detección de duplicados no se rompa al editar.

## Correo: Resend (API) con SMTP como respaldo

`EmailService` decide en el constructor:

- Si `RESEND_API_KEY` está definida → envía por la **API HTTPS de Resend**
  (puerto 443, no bloqueable por reglas de red de plataformas cloud).
- Si no, cae a SMTP clásico (`SMTP_HOST/PORT/USER/PASS`), con timeouts de
  10s y verificación de conexión al arrancar (queda en el log si falla).

**Por qué existen ambos:** en pruebas reales, Railway bloqueó los puertos
SMTP estándar (465/587) hacia varios proveedores — la API por HTTPS evita
ese problema por completo. Se conservó SMTP como alternativa para quien
despliegue en un entorno sin esa restricción.

Correos que se envían automáticamente:

| Evento | A quién |
|---|---|
| Se crea una orden | Cliente (con PDF adjunto) |
| Se asigna un técnico (al crear o después) | Técnico |
| Cambia el estado de una orden | Cliente |
| Se agenda una cita | Cliente |
| Se asigna técnico a una cita | Cliente y **técnico** |

## WhatsApp: plantillas para clientes y para técnicos

Dos familias de plantillas, todas configurables por variable de entorno
(ver `backend/.env.example` para el texto sugerido de cada una):

**Hacia el cliente:** `WHATSAPP_TEMPLATE_ORDER_RECEIVED`,
`_ORDER_STATUS`, `_ORDER_READY`, `_APPOINTMENT_CONFIRMED`, `_APPOINTMENT_ASSIGNED`.

**Hacia el técnico** (mismo evento que dispara el correo, por el otro
canal): `WHATSAPP_TEMPLATE_TECH_ORDER_ASSIGNED`,
`WHATSAPP_TEMPLATE_TECH_APPOINTMENT_ASSIGNED`. Se envían al campo `phone`
del usuario técnico — si está vacío, se registra en el log y no falla el
resto del flujo.

Todas caen a texto libre si la plantilla no está configurada (solo llega si
el destinatario escribió al número de la empresa en las últimas 24h — en
producción, hay que crear las plantillas reales en Meta).

## Multidominio (producción)

Un mismo despliegue responde distinto según el dominio (`frontend/src/App.jsx`):

| Dominio | Sirve |
|---|---|
| `panel.<tudominio>` | Aplicación completa (staff) |
| `portal.<tudominio>` | Solo `/agendar-cita` y `/seguimiento`, sin login |
| Cualquier otro | Portada institucional |

En local (`localhost`) se sirve todo junto automáticamente. Configurable con
`VITE_CLIENT_PORTAL_DOMAIN` / `VITE_STAFF_PANEL_DOMAIN`; los nombres de
dominio se normalizan (sin importar mayúsculas, espacios, `https://` de más)
para tolerar errores de configuración.

El portal público tiene un botón **"Comunícate con un asesor"** que abre
WhatsApp (`wa.me`) con un número y mensaje configurables
(`VITE_ADVISOR_WHATSAPP_NUMBER`/`_MESSAGE`); se oculta si el número no está
configurado.

## Tipografía

Una sola fuente (Comfortaa, variable, peso 300–700) autoalojada desde
`frontend/public/fonts/`. Las cuatro claves de Tailwind (`display`,
`heading`, `sans`, `mono`) apuntan todas a la misma familia. El PDF generado
por Puppeteer **incrusta la fuente como base64** directamente en el HTML
(`backend/src/modules/pdf/assets/comfortaa-font.ts`), porque el navegador
headless del servidor no tiene acceso a las fuentes del frontend ni garantía
de red hacia una URL pública.

## Tickets y PDF: seguimiento por tramos

Si una orden pasa varias veces por el mismo estado (ej. `EN_PROCESO` →
`LISTO` → `EN_PROCESO` → `LISTO`), cada actividad se asigna al **tramo de
tiempo** exacto en que ocurrió (comparando su fecha contra la ventana de ese
tramo), no a todas las apariciones de ese estado — evita duplicar la misma
actividad en el documento.

Los tramos sin ninguna actividad se ocultan del ticket/PDF, **excepto**
`RECIBIDO` (siempre visible, sin fecha — ya está en el encabezado) y
`ENTREGADO` (siempre visible, es el cierre del servicio). Una sección
"Otras actividades" recoge cualquier actividad que no encaje en ningún
tramo (ej. de un estado que ya no figura en el historial), como red de
seguridad para no perder información silenciosamente.

Las partes utilizadas se listan con referencia y precio individual, no solo
el total.

## Formularios: Enter nunca envía

Ningún formulario del proyecto se envía al presionar Enter
(`frontend/src/utils/forms.js`, `preventEnterSubmit`, aplicado a los 25
formularios del proyecto) — evita guardar datos a medio llenar por un Enter
accidental. Excepciones: el login (Enter sí inicia sesión, es lo esperado) y
los `<textarea>` (Enter inserta salto de línea con normalidad).

## Puesta en marcha (desarrollo local)

### 1. Base de datos

```bash
docker compose up -d
```

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate dev --name init
npm run prisma:seed
npm run start:dev
```

API en `http://localhost:3000/api`, Swagger en `http://localhost:3000/api/docs`.

**Usuario administrador inicial** (creado por el seed):
- Correo: `admin@tuempresa.com`
- Contraseña: `Admin123!` (cámbiala luego de tu primer login)

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Aplicación en `http://localhost:5173`.

## Modo mock (frontend sin backend)

Con `VITE_USE_MOCKS=true` en `frontend/.env` (valor por defecto), el
frontend usa datos estáticos en memoria (`src/api/mockData.js`) en vez de
llamar a la API real — útil para revisar la interfaz sin backend, base de
datos ni WhatsApp configurados. Login con cualquier correo de
`mockData.js` y contraseña `123456`. Los cambios no persisten al recargar.

Cada archivo de `frontend/src/api/*.js` revisa el flag `USE_MOCKS`
(`src/api/mockClient.js`); las páginas no distinguen si hablan con el
backend real o con los mocks.

## Notas de producción (Railway u otro hosting similar)

1. **Puppeteer/Chromium:** el build debe forzar la instalación
   (`"build": "prisma generate && npx puppeteer browsers install chrome && nest build"`
   en `package.json`). Fija `PUPPETEER_CACHE_DIR` a una ruta absoluta del
   contenedor (ej. `/app/.cache/puppeteer`) — **solo en producción**; en
   Windows local, esa variable no debe estar definida (Puppeteer usa su
   ruta por defecto correcta para el sistema operativo).

2. **Correo:** preferir `RESEND_API_KEY` sobre SMTP en plataformas cloud —
   ver la sección de correo más arriba.

3. **`.railwayignore`:** existe en `frontend/` y `backend/` para que
   `railway up` nunca suba el `.env` local (que puede traer
   `VITE_FORCE_APP_MODE` u otras variables pensadas solo para desarrollo).
   Usa `railway up --no-gitignore` para que solo se respete este archivo.

4. **`PORT` / `NODE_ENV`:** no definas `PORT` en Railway (la inyecta la
   plataforma). Define `NODE_ENV=production`.

5. **Fotos de equipos — almacenamiento efímero:** `uploads/` vive en el
   disco del contenedor; en Railway se borra en cada redeploy salvo que
   configures un volumen persistente montado en `UPLOADS_DIR`.

6. **Secretos JWT:** cambia `JWT_SECRET`/`JWT_REFRESH_SECRET` por valores
   aleatorios largos, nunca los de `.env.example`.

7. **Multidominio:** configura los 3 subdominios (`panel`, `portal`, y el
   principal) apuntando al mismo despliegue, y las variables
   `VITE_CLIENT_PORTAL_DOMAIN`/`VITE_STAFF_PANEL_DOMAIN` correspondientes.

## Rutas públicas (sin login)

| Ruta | Qué hace |
|---|---|
| `/agendar-cita` | El cliente agenda su propia cita, con botón directo a WhatsApp para hablar con un asesor |
| `/seguimiento` | El cliente consulta el estado de su orden con número de orden + teléfono, o escaneando el QR del ticket |

Endpoints backend correspondientes sin `JwtAuthGuard`: `POST /appointments/public`, `GET /orders/track`, `GET /appointments/availability`.

## Eliminar registros: reglas de protección

Todas las eliminaciones (orden, cliente, equipo, usuario) están protegidas
contra dejar datos huérfanos:

| Entidad | Se bloquea si tiene... | Alternativa sugerida |
|---|---|---|
| Orden | — (siempre se puede eliminar) | Cambiar a `CANCELADO` conserva el historial |
| Cliente | Equipos, órdenes o citas | — |
| Equipo | Órdenes | — |
| Usuario | Órdenes creadas/asignadas, citas, seguimientos | **Desactivar** (conserva historial, impide login) |

El mensaje de error explica exactamente qué actividad tiene el registro,
en vez de fallar con un error de base de datos incomprensible.

## Requerimientos cubiertos

| # | Requerimiento | Dónde está implementado |
|---|---|---|
| 1 | Login seguro con autenticación | `backend/src/modules/auth`, `LoginPage.jsx` |
| 2 | Formularios dinámicos por tipo de servicio/equipo | `EquipmentIntakePage.jsx`, `backend/src/modules/orders` |
| 3 | Histórico con filtros de búsqueda | `backend/src/modules/history`, `HistoryPage.jsx` |
| 4 | Imprimir y guardar formularios | `PrintableTicket.jsx`, `backend/src/modules/pdf` |
| 5 | Integración WhatsApp (cliente y técnico) | `backend/src/modules/whatsapp` |
| 6 | Ticket por orden, impresión instantánea | `backend/src/modules/orders`, `OrderDetailPage.jsx` |
| 7 | Responsive | Tailwind + `AppLayout.jsx`/`Sidebar.jsx` |
| 8 | Agendamiento de citas (interno + público) | `backend/src/modules/appointments`, `AppointmentsPage.jsx` |
| 9 | Gestión de usuarios y roles (crear/editar/desactivar/eliminar/restablecer contraseña) | `backend/src/modules/users`, `UsersPage.jsx` |
| 10 | Etiquetas con QR | `backend/src/modules/pdf` |
| — | Portal público de citas y seguimiento, multidominio | `App.jsx`, `AppointmentBookingPublicPage.jsx`, `OrderTrackingPublicPage.jsx` |
| — | Comprobante de la orden por correo (Resend/SMTP) | `backend/src/modules/email` |
| — | Seguimiento técnico con avance automático de estado | `OrderFollowUp`, `OrdersService.siguienteEstadoAutomatico` |
| — | Eliminar orden/cliente/equipo/usuario con protección de integridad | Ver sección "Eliminar registros" arriba |
| — | Deduplicación de equipos por serie+cliente | `EquipmentService.createEquipment` |
| — | Metas por servicio | `backend/src/modules/settings` (`/goals`), pestaña "Metas" |
| — | Campos por tipo de equipo, configurables | `EquipmentTypeValue`/`FieldGroup` en el schema, `SettingsPage.jsx` |

## Próximos pasos sugeridos

- Subir las fotos de equipos a un storage externo (S3/Cloudinary/Supabase)
  en vez de disco local, para que sobrevivan a un redeploy sin volumen.
- Agregar tests automatizados (Jest ya está configurado en el backend).
- Paginación en los listados de órdenes/historial cuando el volumen crezca.
- Reactivar el módulo de bandeja de WhatsApp (`WhatsappInboxPage.jsx`),
  actualmente desconectado del menú pero con el backend funcional.
