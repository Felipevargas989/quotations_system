import { Controller, Get, Headers, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/auth/public.decorator';
import { empresaDelRobot } from 'src/robot-oc/llave-del-robot';
import { ConversacionesRepository } from '../conversaciones.repository';
import type { Canal } from '../tipos';
import { CorreoRepository } from './correo.repository';

const DIA_MS = 86_400_000;

/** Un canal que ve solo quien lo conectó está a prueba: el equipo todavía no
 *  contesta ahí, y la rutina no puede dejar esos correos sin borrador. */
const yaSeAtiende = (c: Canal): boolean => !!c.personal || !c.solo_para;

/** Lo que la rutina de correo de la empresa necesita saber de Eventia: qué
 *  hilos no tocar y qué dudosos van en el resumen del día (doc 28 §78). */
@Injectable()
export class CorreoParaLaRutina {
  constructor(
    private readonly repo: CorreoRepository,
    private readonly chats: ConversacionesRepository,
  ) {}

  async hoy(empresa: number, ahora = Date.now()) {
    const canales = (await this.chats.canales(empresa)).filter(
      (c) => c.tipo === 'correo' && c.activo,
    );
    const atendidos = await Promise.all(
      canales.filter(yaSeAtiende).map(async (c) => ({
        buzon: c.id_externo,
        hilos: await this.repo.hilosDe(c, new Date(ahora - 7 * DIA_MS)),
      })),
    );
    // El buzón de una persona no se cuenta en el resumen de otra.
    const dudosos = await Promise.all(
      canales
        .filter((c) => !c.personal)
        .map(async (c) =>
          (await this.repo.loQueNoEntro(c, new Date(ahora - DIA_MS)))
            .filter((x) => x.clase === 'duda')
            .map(({ de, asunto, motivo, recibido_en }) => ({
              buzon: c.id_externo,
              de,
              asunto,
              motivo,
              recibido_en,
            })),
        ),
    );
    return { atendidos, dudosos: dudosos.flat() };
  }
}

/** Sin sesión de persona: la abre la llave de la rutina (`x-robot-key`). Solo
 *  lee, y no entrega el texto de ningún correo. */
@Public()
@Controller('robot/correo')
export class CorreoParaLaRutinaController {
  constructor(
    private readonly servicio: CorreoParaLaRutina,
    private readonly config: ConfigService,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get()
  hoy(@Headers('x-robot-key') llave: string | undefined) {
    return this.servicio.hoy(empresaDelRobot(this.config, llave));
  }
}
