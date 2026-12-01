import { Controller, Headers, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from 'src/auth/public.decorator';
import { AlohaService } from './aloha.service';

// LA PUERTA DE LOS AVISOS DE ALOHA (doc 26 §3, 30-11-2026).
//
// Pública, sin sesión: la llama Aloha. La puerta de verdad es la FIRMA
// (`firma.ts`). Responde rápido, como pide Aloha (menos de 10 segundos;
// diez avisos fallidos seguidos le apagan el webhook):
//  - 200 si el aviso quedó guardado (o ya estaba);
//  - 200 también si la firma no calza, por ahora (ver abajo): queda
//    guardado como 'invalida' y nada lo usa;
//  - 503 si la puerta está apagada (falta ALOHA_EMPRESA).
@Controller('aloha')
export class AlohaController {
  constructor(private readonly aloha: AlohaService) {}

  @Public()
  // Techo holgado: un día lleno son decenas de avisos, y los reintentos
  // de Aloha no deben chocar con un 429.
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @HttpCode(200)
  @Post('avisos')
  async avisos(
    @Req() req: { rawBody?: Buffer; body?: unknown },
    @Headers() cabeceras: Record<string, string | string[] | undefined>,
    @Res({ passthrough: true }) res: Response,
  ) {
    // El cuerpo crudo lo guarda Nest (`rawBody: true` en main.ts). Si no
    // llegara, no hay cómo verificar la firma: se guarda lo interpretado
    // y la firma sale inválida, que es lo correcto.
    const crudo =
      req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    const resultado = await this.aloha.recibir(crudo, cabeceras);
    if (resultado.estado === 'apagado') {
      res.status(503);
      return { ok: false };
    }
    // Una firma inválida responde 200 igual MIENTRAS se confirma la forma
    // de `Aloha-Signature` con avisos reales: un 401 a cada aviso bueno
    // haría que Aloha apague el webhook a los diez. El aviso queda
    // guardado como 'invalida' y nada lo usa.
    return {
      ok: resultado.estado !== 'guardado' || resultado.firma !== 'invalida',
    };
  }
}
