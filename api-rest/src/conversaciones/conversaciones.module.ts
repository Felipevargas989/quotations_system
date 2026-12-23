import { Module } from '@nestjs/common';
import { AlohaModule } from 'src/aloha/aloha.module';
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
import { PagoDeLaReservaService } from './reservas/pago-de-la-reserva.service';
import { ReservasDelChatService } from './reservas/reservas-del-chat.service';
import { ReservasDelChatRepository } from './reservas/reservas.repository';
import { SugerenciasRepository } from './sugerencias/sugerencias.repository';
import { SugerenciasService } from './sugerencias/sugerencias.service';

/** La bandeja de los canales de afuera (doc 28). */
@Module({
  imports: [AlohaModule, ClientsModule, PaymentsModule, StorageModule],
  // La de Meta va primero: `conversaciones/meta` no debe caer en `:id`.
  controllers: [MetaController, ConversacionesController],
  providers: [
    ConversacionesService,
    ConversacionesRepository,
    MetaClient,
    ArchivosDelChat,
    ClienteDelChat,
    // La respuesta que sugiere BelIA (doc 28 §18).
    SugerenciasService,
    SugerenciasRepository,
    // La reserva que ella deja lista (doc 28 §22).
    ReservasDelChatService,
    ReservasDelChatRepository,
    // Su link de pago y las 48 horas (doc 28 §23).
    PagoDeLaReservaService,
  ],
})
export class ConversacionesModule {}
