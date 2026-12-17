import { Module } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { WhatsappInboxService } from './whatsapp-inbox.service';
import { WhatsappController } from './whatsapp.controller';

@Module({
  controllers: [WhatsappController],
  providers: [WhatsappService, WhatsappInboxService],
  exports: [WhatsappService],
})
export class WhatsappModule {}
