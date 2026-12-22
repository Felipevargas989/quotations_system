import { Module } from '@nestjs/common';
import { ClientsModule } from 'src/clients/clients.module';
import { PaymentsModule } from 'src/payments/payments.module';
import { StorageModule } from 'src/storage/storage.module';
import { ArchivosDelChat } from './archivos.service';
import { ClienteDelChat } from './cliente-del-chat.service';
import { ConversacionesController } from './conversaciones.controller';
import { ConversacionesRepository } from './conversaciones.repository';
import { ConversacionesService } from './conversaciones.service';
import { MetaClient } from './meta/meta.client';
import { MetaController } from './meta/meta.controller';

/** La bandeja de los canales de afuera (doc 28). */
@Module({
  imports: [ClientsModule, PaymentsModule, StorageModule],
  // La de Meta va primero: `conversaciones/meta` no debe caer en `:id`.
  controllers: [MetaController, ConversacionesController],
  providers: [
    ConversacionesService,
    ConversacionesRepository,
    MetaClient,
    ArchivosDelChat,
    ClienteDelChat,
  ],
})
export class ConversacionesModule {}
