import { Module } from '@nestjs/common';
import { ImpuestosController } from './impuestos.controller';
import { ImpuestosRepository } from './impuestos.repository';
import { ImpuestosService } from './impuestos.service';

@Module({
  controllers: [ImpuestosController],
  providers: [ImpuestosService, ImpuestosRepository],
})
export class ImpuestosModule {}
