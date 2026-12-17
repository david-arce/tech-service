import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join, resolve } from 'path';
import { mkdirSync } from 'fs';
import { AppModule } from './app.module';

// --- DIAGNÓSTICO TEMPORAL: quitar una vez resuelto el problema de JWT_SECRET ---
// Se imprime ANTES de que Nest cree ningún servicio, porque el crash de
// JwtStrategy ocurre durante ese arranque (dentro de NestFactory.create),
// antes de que el código de más abajo llegue a ejecutarse.
// Solo se registra si existe y su longitud — nunca el valor real.
console.log('--- Diagnóstico de variables JWT ---');
console.log('JWT_SECRET presente:', Boolean(process.env.JWT_SECRET), '| longitud:', (process.env.JWT_SECRET || '').length);
console.log('JWT_REFRESH_SECRET presente:', Boolean(process.env.JWT_REFRESH_SECRET), '| longitud:', (process.env.JWT_REFRESH_SECRET || '').length);
console.log('-------------------------------------');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger('Bootstrap');

  // Sirve las fotos subidas (ver módulo "uploads", Requerimiento 7) como
  // archivos estáticos en /uploads/<archivo>.
  //
  // UPLOADS_DIR debe apuntar al MISMO directorio donde escribe multer (ver
  // uploads.controller.ts). En Railway se configura con la ruta de montaje
  // de un volumen persistente (ej. /data/uploads); sin volumen, el disco del
  // contenedor es efímero y las fotos se pierden en cada redeploy.
  const uploadsDir = process.env.UPLOADS_DIR
    ? // Ruta absoluta cuando viene de un volumen montado (ej. /data/uploads)
      resolve(process.env.UPLOADS_DIR)
    : join(__dirname, '..', 'uploads');

  // Se crea si no existe: un volumen recién montado llega vacío, y multer
  // falla al escribir si el directorio destino no está creado.
  mkdirSync(uploadsDir, { recursive: true });
  app.useStaticAssets(uploadsDir, { prefix: '/uploads/' });
  logger.log(`Archivos subidos servidos desde: ${uploadsDir}`);

  // Validación automática de DTOs en todos los endpoints
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // elimina propiedades no declaradas en el DTO
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // CORS habilitado para el/los frontend(s) autorizados.
  // FRONTEND_URL admite uno o varios orígenes separados por coma, útil si
  // tienes, por ejemplo, el dominio de Railway y un dominio propio a la vez:
  //   FRONTEND_URL=https://front-production-xxxx.up.railway.app,https://miapp.com
  // IMPORTANTE: esta variable se lee de las variables de entorno del
  // servicio en Railway (o del hosting que uses), NO del archivo .env local,
  // que nunca se sube al servidor.
  const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim().replace(/\/$/, '')) // quita espacios y "/" final
    .filter(Boolean);

  logger.log(`Orígenes permitidos por CORS: ${allowedOrigins.join(', ')}`);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api');

  // Documentación Swagger disponible en /api/docs
  const config = new DocumentBuilder()
    .setTitle('Tech Services API')
    .setDescription('API para gestión de servicios técnicos: equipos, órdenes, tickets, citas y usuarios')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  // Se escucha explícitamente en 0.0.0.0: necesario en plataformas como
  // Railway/Render para que el contenedor acepte tráfico externo.
  // Cuando Railway detiene la versión anterior en un despliegue, envía la
  // señal SIGTERM. Sin esto, Nest no ejecutaba onModuleDestroy y Prisma no
  // cerraba sus conexiones: Postgres las veía cortarse de golpe y llenaba el
  // log con "SSL error: unexpected eof" / "Connection reset by peer".
  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  logger.log(`🚀 API corriendo en el puerto ${port} (prefijo /api)`);
}
bootstrap();
