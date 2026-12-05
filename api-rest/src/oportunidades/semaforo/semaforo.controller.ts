import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { IsIn } from 'class-validator';
import { PinoLogger } from 'nestjs-pino';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { SemaforoService } from './semaforo.service';

/** Aprobar, rechazar o retirar una lección del semáforo (decisión 161). */
export class DecidirLeccionDto {
  @IsIn(['aprobada', 'rechazada', 'retirada'])
  estado!: 'aprobada' | 'rechazada' | 'retirada';
}

// La pestaña Semáforo de Oportunidades (decisión 161): las lecciones que
// propone la IA cada semana y la medición. Mismo candado que el resto del
// módulo. Va registrado ANTES de OportunidadesController para que
// «semaforo» no caiga en las rutas con :id.
@Roles(...ADMIN_ONLY)
@Derecho('oportunidades')
@Permiso('oportunidades')
@Controller('oportunidades/semaforo')
export class SemaforoController {
  constructor(
    private readonly semaforo: SemaforoService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SemaforoController.name);
  }

  @Get()
  elSemaforo(@CurrentUser() user: User) {
    return this.semaforo.elSemaforo(user.company_id);
  }

  /** La pasada de esta semana a pedido (en el laboratorio no corren los
   *  relojes). Una por semana: si ya hubo, no hace nada. */
  @Post('proponer')
  proponer(@CurrentUser() user: User) {
    this.logger.info(
      `POST /oportunidades/semaforo/proponer (empresa ${user.company_id})`,
    );
    return this.semaforo.pedir(user.company_id);
  }

  @Patch('lecciones/:id')
  decidir(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DecidirLeccionDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `PATCH /oportunidades/semaforo/lecciones/${id} ${dto.estado} (empresa ${user.company_id})`,
    );
    return this.semaforo.decidir(user.company_id, id, dto.estado, user.id);
  }
}
