import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { EquipmentModule } from './modules/equipment/equipment.module';
import { OrdersModule } from './modules/orders/orders.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { HistoryModule } from './modules/history/history.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { PdfModule } from './modules/pdf/pdf.module';
import { EmailModule } from './modules/email/email.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { ClientsModule } from './modules/clients/clients.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [
    // Variables de entorno disponibles en toda la app
    ConfigModule.forRoot({ isGlobal: true }),

    // Rate limiting básico: máx 100 peticiones por minuto por IP
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),

    PrismaModule,
    AuthModule,
    UsersModule,
    RolesModule,
    EquipmentModule,
    OrdersModule,
    AppointmentsModule,
    HistoryModule,
    WhatsappModule,
    PdfModule,
    EmailModule,
    SettingsModule,
    UploadsModule,
    ClientsModule,
    ReportsModule,
  ],
  providers: [
    // Aplica el rate limiting a toda la API automáticamente
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
