import { Module } from '@nestjs/common';
import { ConversacionesController } from './conversaciones.controller';
import { ConversacionesRepository } from './conversaciones.repository';
import { ConversacionesService } from './conversaciones.service';
import { MetaClient } from './meta/meta.client';
import { MetaController } from './meta/meta.controller';

/** La bandeja de los canales de afuera (doc 28). */
@Module({
  // La de Meta va primero: `conversaciones/meta` no debe caer en `:id`.
  controllers: [MetaController, ConversacionesController],
  providers: [ConversacionesService, ConversacionesRepository, MetaClient],
})
export class ConversacionesModule {}
