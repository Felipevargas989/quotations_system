import { Module, forwardRef } from '@nestjs/common';
import { AlohaModule } from 'src/aloha/aloha.module';
import { AuthModule } from 'src/auth/auth.module';
import { ClientsModule } from 'src/clients/clients.module';
import { CompaniesModule } from 'src/companies/companies.module';
import { ConsultasModule } from 'src/consultas/consultas.module';
import { EmailModule } from 'src/email/email.module';
import { FacturacionModule } from 'src/facturacion/facturacion.module';
import { PaymentsModule } from 'src/payments/payments.module';
import { QuotationFollowupsModule } from 'src/quotation-followups/quotation-followups.module';
import { RefundsModule } from 'src/refunds/refunds.module';
import { StorageModule } from 'src/storage/storage.module';
import { UsersModule } from 'src/users/users.module';
import { ChoquesRepository } from './choques/choques.repository';
import { ChoquesDeFechaService } from './choques/choques.service';
import { EnvioConBeliaService } from './envio-belia/envio-con-belia.service';
import { RespuestaConBeliaService } from './envio-belia/respuesta-con-belia.service';
import { SeguimientoConBeliaService } from './envio-belia/seguimiento-con-belia.service';
import { EnvioCotizacionService } from './envio-cotizacion.service';
import {
  EventDocumentsController,
  EventDocumentsRepository,
} from './event-documents.controller';
import { GenerarRepository } from './generar/generar.repository';
import { GenerarCotizacionService } from './generar/generar.service';
import {
  PortalReceiptsController,
  PortalReceiptsRepository,
} from './portal-receipts.controller';
import { PortalController } from './portal.controller';
import { QuotationsCronService } from './quotations-cron.service';
import { QuotationsController } from './quotations.controller';
import { QuotationsRepository } from './quotations.repository';
import { QuotationsService } from './quotations.service';
import { RescateDelFormularioService } from './rescate-del-formulario.service';
import { RevisionDelEnvioService } from './revision-del-envio.service';
import { RevisionDelServicioRepository } from './revision-del-servicio.repository';
import { SeguimientoRepository } from './seguimiento/seguimiento.repository';
import { SeguimientoConIAService } from './seguimiento/seguimiento.service';

@Module({
  imports: [
    // Liberar las cabañas de Aloha al anular o cambiar la fecha (doc 26).
    AlohaModule,
    // La sesión opcional de GET /quotations/:id (comentario interno, 17-10).
    AuthModule,
    RefundsModule,
    ClientsModule,
    CompaniesModule,
    ConsultasModule,
    EmailModule,
    // La OC que se sube a Documentos la lee BelIA (doc 19 §9.26).
    FacturacionModule,
    QuotationFollowupsModule,
    StorageModule,
    forwardRef(() => PaymentsModule),
    forwardRef(() => UsersModule),
  ],
  controllers: [
    QuotationsController,
    EventDocumentsController,
    PortalController,
    PortalReceiptsController,
  ],
  providers: [
    RescateDelFormularioService,
    QuotationsService,
    EnvioCotizacionService,
    // El botón «✨ Crear con IA» (doc 16 §6, 17-10-2026).
    GenerarCotizacionService,
    GenerarRepository,
    SeguimientoConIAService,
    SeguimientoRepository,
    // El envío de las solicitadas con BelIA (doc 20 §19).
    EnvioConBeliaService,
    SeguimientoConBeliaService,
    RespuestaConBeliaService,
    ChoquesDeFechaService,
    ChoquesRepository,
    // La revisión antes del envío (doc 13), en BelIA y en la ficha.
    RevisionDelEnvioService,
    RevisionDelServicioRepository,
    QuotationsRepository,
    QuotationsCronService,
    EventDocumentsRepository,
    PortalReceiptsRepository,
  ],
  // GenerarRepository: el catálogo con ids que también usa la propuesta
  // técnica de Oportunidades (decisión 29 del doc 17, 19-10).
  // ChoquesDeFechaService: los topes de calendario que también avisa BelIA
  // (doc 20 §8b), con la misma lista del tablero.
  exports: [
    QuotationsService,
    QuotationsRepository,
    GenerarRepository,
    ChoquesDeFechaService,
    // «Prepárame el seguimiento de la 600» desde BelIA (doc 20 §17).
    SeguimientoConIAService,
    // El envío de las solicitadas con BelIA (doc 20 §19).
    EnvioConBeliaService,
    SeguimientoConBeliaService,
    RespuestaConBeliaService,
    // La cotización que arma y manda BelIA por el chat (doc 28 §32).
    EnvioCotizacionService,
    GenerarCotizacionService,
    RevisionDelEnvioService,
  ],
})
export class QuotationsModule {}
