import { Module } from '@nestjs/common';
import { AlohaClient } from './aloha.client';
import { AlohaController } from './aloha.controller';
import { AlohaRepository } from './aloha.repository';
import { AlohaService } from './aloha.service';
import { ReservasDeAlohaRepository } from './reservas.repository';

/** Los avisos de Aloha, el sistema de las cabañas (doc 26). */
@Module({
  controllers: [AlohaController],
  providers: [
    AlohaService,
    AlohaRepository,
    AlohaClient,
    ReservasDeAlohaRepository,
  ],
  // Facturación las usa para «Por boletear» (doc 26 §4).
  exports: [AlohaClient, ReservasDeAlohaRepository],
})
export class AlohaModule {}
