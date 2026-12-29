import { Module } from '@nestjs/common';
import { AlohaModule } from 'src/aloha/aloha.module';
import { FacturacionModule } from 'src/facturacion/facturacion.module';
import { PaymentsModule } from 'src/payments/payments.module';
import { ContabilidadController } from './contabilidad.controller';
import { ContabilidadRepository } from './contabilidad.repository';
import { ContabilidadService } from './contabilidad.service';
import { ForecastCronService } from './forecast-cron.service';
import { ForecastRepository } from './forecast.repository';
import { ForecastService } from './forecast.service';
import { RepartoRepository } from './reparto.repository';
import { RepartoService } from './reparto.service';

@Module({
  // El forecast (doc 29 §3.1): lo por facturar, el saldo de cada evento y
  // las cabañas reservadas.
  imports: [FacturacionModule, PaymentsModule, AlohaModule],
  controllers: [ContabilidadController],
  providers: [
    ContabilidadService,
    ContabilidadRepository,
    ForecastService,
    ForecastRepository,
    ForecastCronService,
    RepartoService,
    RepartoRepository,
  ],
})
export class ContabilidadModule {}
