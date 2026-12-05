import { Module } from '@nestjs/common';
import { ClientsModule } from 'src/clients/clients.module';
import { AnticipoService } from './anticipo.service';
import { CandadoDeNominaRepository } from './candado-de-nomina.repository';
import { PagoEnElBancoRepository } from './pago-en-el-banco.repository';
import { PagoEnElBancoService } from './pago-en-el-banco.service';
import { PeopleController } from './people.controller';
import { PeopleRepository } from './people.repository';
import { PeopleService } from './people.service';
import { PropinaDeOtrosEventosRepository } from './propina-de-otros-eventos.repository';
import { PropinaDeOtrosEventosService } from './propina-de-otros-eventos.service';
import { PropinaRepartidaRepository } from './propina-repartida.repository';
import { PropinaRepartidaService } from './propina-repartida.service';
import { TareasDelDiaRepository } from './tareas-del-dia.repository';
import { TareasDelDiaService } from './tareas-del-dia.service';
import { TipoDePersonaRepository } from './tipo-de-persona.repository';
import { TipoDePersonaService } from './tipo-de-persona.service';

// ClientsModule: lo que ve cada cargo según el tipo de cliente (doc 22 §9).
@Module({
  imports: [ClientsModule],
  controllers: [PeopleController],
  providers: [
    PeopleService,
    PeopleRepository,
    TipoDePersonaService,
    TipoDePersonaRepository,
    PropinaDeOtrosEventosService,
    PropinaDeOtrosEventosRepository,
    PropinaRepartidaService,
    PropinaRepartidaRepository,
    CandadoDeNominaRepository,
    AnticipoService,
    PagoEnElBancoService,
    PagoEnElBancoRepository,
    TareasDelDiaService,
    TareasDelDiaRepository,
  ],
  exports: [PeopleService],
})
export class PeopleModule {}
