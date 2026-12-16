import { Controller, Get, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from 'src/auth/public.decorator';
import { ConectorDeAlohaService } from './conector.service';

// La vuelta de Aloha después de autorizar (doc 26 §7). Pública: la abre el
// navegador sin la sesión de Eventia. La puerta de verdad es `state`, de un
// solo uso y con vencimiento, que solo conoce quien apretó «Conectar».
@Controller('aloha/conector')
export class VueltaDeAlohaController {
  constructor(
    private readonly conector: ConectorDeAlohaService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('vuelta')
  async vuelta(
    @Query('state') estado: unknown,
    @Query('code') codigo: unknown,
    @Res() res: Response,
  ) {
    const ok = await this.conector.terminar(estado, codigo);
    const web = (
      this.config.get<string>('FRONTEND_URL') ?? 'https://www.eventi-app.com'
    ).replace(/\/+$/, '');
    res.redirect(`${web}/facturacion?aloha=${ok ? 'conectado' : 'no'}`);
  }
}
