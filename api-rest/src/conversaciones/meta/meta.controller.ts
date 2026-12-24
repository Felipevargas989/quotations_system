import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/auth/public.decorator';
import { ConversacionesService } from '../conversaciones.service';

// LA PUERTA DE META (doc 28 §4). Pública, sin sesión: la puerta de verdad
// es la firma. Meta espera un 200 en 5 segundos; si una hora entera falla,
// deja de avisar y hay que volver a conectar la página.
@Public()
@Controller('conversaciones/meta')
export class MetaController {
  constructor(private readonly conversaciones: ConversacionesService) {}

  /** Meta comprueba que la dirección es nuestra al configurarla. */
  @Get()
  @Header('Content-Type', 'text/plain')
  comprobar(
    @Query('hub.mode') modo?: string,
    @Query('hub.verify_token') palabra?: string,
    @Query('hub.challenge') desafio?: string,
  ): string {
    const respuesta = this.conversaciones.comprobar(modo, palabra, desafio);
    if (respuesta === null) throw new ForbiddenException();
    return respuesta;
  }

  @Throttle({ default: { limit: 1200, ttl: 60_000 } })
  @HttpCode(200)
  @Post()
  async avisos(
    @Req() req: { rawBody?: Buffer },
    @Headers('x-hub-signature-256') firma?: string,
  ) {
    const r = await this.conversaciones.recibir(
      req.rawBody ?? Buffer.alloc(0),
      firma,
    );
    if (r === 'apagado') throw new ServiceUnavailableException();
    if (r === 'firma_invalida') throw new ForbiddenException();
    return { ok: true };
  }
}
