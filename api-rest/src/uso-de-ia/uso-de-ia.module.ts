import { Global, Module } from '@nestjs/common';
import { UsoDeIaRepository } from './uso-de-ia.repository';
import { UsoDeIaService } from './uso-de-ia.service';

// @Global, como SupabaseModule: cualquier función que le pregunte a la IA
// la recibe sin importar el módulo. Los servicios la piden con @Optional,
// así sus pruebas no cambian.
@Global()
@Module({
  providers: [UsoDeIaRepository, UsoDeIaService],
  exports: [UsoDeIaService],
})
export class UsoDeIaModule {}
