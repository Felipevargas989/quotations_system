import { Module } from '@nestjs/common';
import { ClientsModule } from 'src/clients/clients.module';
import { EmailModule } from 'src/email/email.module';
import { PaymentsModule } from 'src/payments/payments.module';
import { QuotationsModule } from 'src/quotations/quotations.module';
import { UsersModule } from 'src/users/users.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { HoyController, HoyRepository } from './hoy.controller';
import { OperativoController } from './operativo/operativo.controller';
import { OperativoRepository } from './operativo/operativo.repository';

@Module({
  imports: [
    QuotationsModule,
    ClientsModule,
    PaymentsModule,
    UsersModule,
    EmailModule,
  ],
  controllers: [AnalyticsController, HoyController, OperativoController],
  providers: [AnalyticsService, HoyRepository, OperativoRepository],
})
export class AnalyticsModule {}
