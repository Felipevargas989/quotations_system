import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PinoLogger } from 'nestjs-pino';
import { Public } from 'src/auth/public.decorator';
import { ResponderTurnosDto, VerPagosDto, VerTurnosDto } from './turnos.dto';
import { TurnosService } from './turnos.service';

/** La página de la persona: sin sesión, con su código y límite por IP. */
@Public()
@Controller('turnos-publicos')
export class TurnosPublicosController {
  constructor(
    private readonly turnos: TurnosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TurnosPublicosController.name);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('ver')
  @HttpCode(200)
  ver(@Body() dto: VerTurnosDto) {
    return this.turnos.ver(dto.codigo);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('responder')
  @HttpCode(200)
  responder(@Body() dto: ResponderTurnosDto) {
    return this.turnos.responder(dto.codigo, dto.respuestas);
  }

  /** Además del límite por IP, 5 intentos por link, contados en la base. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('pagos')
  @HttpCode(200)
  pagos(@Body() dto: VerPagosDto) {
    return this.turnos.misPagos(dto.codigo, dto.clave);
  }
}
