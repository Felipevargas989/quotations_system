import { Module, forwardRef } from '@nestjs/common';
import { ClientsModule } from 'src/clients/clients.module';
import { EmailModule } from 'src/email/email.module';
import { QuotationFollowupsModule } from 'src/quotation-followups/quotation-followups.module';
import { QuotationsModule } from 'src/quotations/quotations.module';
import { RefundsModule } from 'src/refunds/refunds.module';
import { LeerComprobanteService } from './comprobantes/leer-comprobante.service';
import { LoQueSobraService } from './ordenar/lo-que-sobra.service';
import { OrdenarPagosRepository } from './ordenar/ordenar-pagos.repository';
import { OrdenarPagosService } from './ordenar/ordenar-pagos.service';
import { PaymentsCronService } from './payments-cron.service';
import { PaymentsController } from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { SobranteAlRegistrarService } from './registrar/sobrante-al-registrar.service';
import { SaldosDeEventosService } from './saldos-de-eventos.service';

@Module({
  imports: [
    EmailModule,
    forwardRef(() => QuotationsModule),
    // Lo que ve recepción de las cuotas (doc 21).
    ClientsModule,
    // La nota de la varita en el Seguimiento (doc 14 §Ordenar pagos).
    QuotationFollowupsModule,
    // El reembolso de lo que sobra al ordenar (caso 353).
    RefundsModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaymentsRepository,
    PaymentsCronService,
    // La varita «Ordenar pagos» y BelIA que lee el comprobante (doc 14).
    OrdenarPagosService,
    OrdenarPagosRepository,
    LoQueSobraService,
    SobranteAlRegistrarService,
    LeerComprobanteService,
    // Pagado y saldo para la ficha del chat (doc 28 §16).
    SaldosDeEventosService,
  ],
  exports: [PaymentsService, SaldosDeEventosService],
})
export class PaymentsModule {}
