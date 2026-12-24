import { Module } from '@nestjs/common';
import { ClientsModule } from 'src/clients/clients.module';
import { CompaniesModule } from 'src/companies/companies.module';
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
import { ReabrirNominaService } from './reabrir-nomina.service';
import { TareasDelDiaRepository } from './tareas-del-dia.repository';
import { TareasDelDiaService } from './tareas-del-dia.service';
import { TipoDePersonaRepository } from './tipo-de-persona.repository';
import { TipoDePersonaService } from './tipo-de-persona.service';
import { MisPagosRepository } from './turnos/mis-pagos.repository';
import { MisPagosService } from './turnos/mis-pagos.service';
import { TurnosPublicosController } from './turnos/turnos-publicos.controller';
import { TurnosController } from './turnos/turnos.controller';
import { TurnosRepository } from './turnos/turnos.repository';
import { TurnosService } from './turnos/turnos.service';

// ClientsModule: lo que ve cada cargo según el tipo de cliente (doc 22 §9).
@Module({
  imports: [ClientsModule, CompaniesModule],
  controllers: [PeopleController, TurnosController, TurnosPublicosController],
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
    ReabrirNominaService,
    TareasDelDiaService,
    TareasDelDiaRepository,
    // El link para confirmar turnos (doc 10 §27).
    TurnosService,
    TurnosRepository,
    MisPagosService,
    MisPagosRepository,
  ],
  exports: [PeopleService],
})
export class PeopleModule {}
