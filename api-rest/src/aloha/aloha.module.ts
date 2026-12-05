import { Module } from '@nestjs/common';
import { AlohaClient } from './aloha.client';
import { AlohaController } from './aloha.controller';
import { AlohaRepository } from './aloha.repository';
import { AlohaService } from './aloha.service';
import { CierresDeCabanasController } from './cierres/cierres.controller';
import { CierresDeCabanasRepository } from './cierres/cierres.repository';
import { CierresDeCabanasService } from './cierres/cierres.service';
import { PagosDeAlohaRepository } from './pagos.repository';
import { ReservasDeAlohaRepository } from './reservas.repository';

/** Los avisos de Aloha, el sistema de las cabañas, y el cierre de cabañas
 *  desde una cotización con alojamiento (doc 26). */
@Module({
  controllers: [AlohaController, CierresDeCabanasController],
  providers: [
    AlohaService,
    CierresDeCabanasService,
    CierresDeCabanasRepository,
    AlohaRepository,
    AlohaClient,
    ReservasDeAlohaRepository,
    PagosDeAlohaRepository,
  ],
  // Facturación las usa para «Por boletear» (doc 26 §4).
  // Cotizaciones libera las cabañas al anular o cambiar la fecha (§5.2).
  exports: [AlohaClient, ReservasDeAlohaRepository, CierresDeCabanasService],
})
export class AlohaModule {}
