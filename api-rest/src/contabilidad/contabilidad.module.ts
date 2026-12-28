import { Module } from '@nestjs/common';
import { ContabilidadController } from './contabilidad.controller';
import { ContabilidadRepository } from './contabilidad.repository';
import { ContabilidadService } from './contabilidad.service';

@Module({
  controllers: [ContabilidadController],
  providers: [ContabilidadService, ContabilidadRepository],
})
export class ContabilidadModule {}
