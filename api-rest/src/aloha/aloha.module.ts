import { Module } from '@nestjs/common';
import { AlohaClient } from './aloha.client';
import { AlohaController } from './aloha.controller';
import { AlohaRepository } from './aloha.repository';
import { AlohaService } from './aloha.service';
import { CierresDeCabanasController } from './cierres/cierres.controller';
import { CierresDeCabanasRepository } from './cierres/cierres.repository';
import { CierresDeCabanasService } from './cierres/cierres.service';
import { ConectorDeAlohaService } from './conector/conector.service';
import { ConexionConAlohaRepository } from './conector/conexion.repository';
import { VueltaDeAlohaController } from './conector/vuelta.controller';
import { EstadiasDeAlohaService } from './estadias.service';
import { LinksDePagoClient } from './links-de-pago.client';
import { PagosDeAlohaRepository } from './pagos.repository';
import { ReservasDeAlohaRepository } from './reservas.repository';

/** Los avisos de Aloha, el sistema de las cabañas, y el cierre de cabañas
 *  desde una cotización con alojamiento (doc 26). */
@Module({
  controllers: [
    AlohaController,
    CierresDeCabanasController,
    // La vuelta de Aloha al autorizar el conector (doc 26 §7).
    VueltaDeAlohaController,
  ],
  providers: [
    AlohaService,
    CierresDeCabanasService,
    CierresDeCabanasRepository,
    AlohaRepository,
    AlohaClient,
    LinksDePagoClient,
    ReservasDeAlohaRepository,
    PagosDeAlohaRepository,
    ConectorDeAlohaService,
    ConexionConAlohaRepository,
    EstadiasDeAlohaService,
  ],
  // Facturación las usa para «Por boletear» (doc 26 §4).
  // Cotizaciones libera las cabañas al anular o cambiar la fecha (§5.2).
  exports: [
    // Avisa al chat apenas se mueve una reserva (doc 28 §48).
    AlohaService,
    AlohaClient,
    // Anular el link de una reserva del chat (doc 28 §23).
    LinksDePagoClient,
    ReservasDeAlohaRepository,
    CierresDeCabanasService,
    // El canal de la reserva, para el cobro en recepción (doc 26 §7).
    ConectorDeAlohaService,
    // Disponibilidad y valor, para BelIA en Conversaciones (doc 28 §20).
    EstadiasDeAlohaService,
  ],
})
export class AlohaModule {}
