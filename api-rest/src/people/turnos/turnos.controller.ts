import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { RangoDeTurnosDto } from './turnos.dto';
import { TurnosService } from './turnos.service';

/** Confirmar turnos, del lado del equipo: la ficha de la persona y la
 *  planificación (doc 10 §27). El mismo cargo, módulo y permiso que el resto de Personal. */
@Roles(...ADMIN_ONLY)
@Derecho('personal')
@Controller('turnos')
export class TurnosController {
  constructor(private readonly turnos: TurnosService) {}

  @Permiso('personal')
  @Get()
  lista(@Query() q: RangoDeTurnosDto, @CurrentUser() user: User) {
    return this.turnos.lista(user.company_id, q.desde, q.hasta, q.persona);
  }

  @Permiso('personal')
  @Post('enlaces')
  @HttpCode(200)
  preparar(@Body() dto: RangoDeTurnosDto, @CurrentUser() user: User) {
    return this.turnos.preparar(
      user.company_id,
      dto.desde,
      dto.hasta,
      user.id ?? null,
      dto.persona,
    );
  }

  /** El link de una persona, tenga o no turnos por venir. */
  @Permiso('personal')
  @Post('enlaces/:persona')
  @HttpCode(200)
  linkDe(
    @Param('persona', ParseIntPipe) persona: number,
    @CurrentUser() user: User,
  ) {
    return this.turnos.linkDe(user.company_id, persona, user.id ?? null);
  }

  @Permiso('personal')
  @Post('enlaces/:persona/enviado')
  @HttpCode(200)
  enviado(
    @Param('persona', ParseIntPipe) persona: number,
    @CurrentUser() user: User,
  ) {
    return this.turnos.marcarEnviado(user.company_id, persona);
  }
}
