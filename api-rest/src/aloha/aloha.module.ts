import { Module } from '@nestjs/common';
import { AlohaController } from './aloha.controller';
import { AlohaRepository } from './aloha.repository';
import { AlohaService } from './aloha.service';

/** Los avisos de Aloha, el sistema de las cabañas (doc 26). */
@Module({
  controllers: [AlohaController],
  providers: [AlohaService, AlohaRepository],
})
export class AlohaModule {}
