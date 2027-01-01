import { Module } from '@nestjs/common';
import { BancoController } from './banco.controller';
import { BancoRepository } from './banco.repository';
import { BancoService } from './banco.service';

@Module({
  controllers: [BancoController],
  providers: [BancoService, BancoRepository],
})
export class BancoModule {}
