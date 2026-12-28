import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient, esIdDeReserva } from './aloha.client';
import { AlohaRepository, type FirmaDelAviso } from './aloha.repository';
import { cabecerasDeHospitality, verificarFirmaAloha } from './firma';
import { pagoDeLaReserva, transaccionDelAviso } from './pagos';
import { PagosDeAlohaRepository } from './pagos.repository';
import {
  filaDeLaReserva,
  ReservasDeAlohaRepository,
} from './reservas.repository';

/** El cuerpo se guarda hasta este largo: un aviso de reserva pesa unos
 *  pocos KB, y la puerta es pública. */
export const LARGO_MAXIMO_DEL_CUERPO = 64 * 1024;

/** Las cabeceras de Aloha que se guardan con el aviso (las demás no
 *  dicen nada del aviso y algunas traen datos del camino). */
const CABECERAS_QUE_SE_GUARDAN = [
  'x-webhook-id',
  'x-webhook-timestamp',
  'x-webhook-retry',
  'x-webhook-event',
  'user-agent',
  'content-type',
];

export type ResultadoDelAviso =
  | { estado: 'guardado'; firma: FirmaDelAviso }
  | { estado: 'repetido' }
  | { estado: 'apagado' };

/**
 * LOS AVISOS DE ALOHA (doc 26 §3, 30-11-2026). Primer paso: recibir y
 * guardar. Nada de Eventia actúa todavía con un aviso; cuando algo lo
 * haga (doc 26 §4, «Por boletear»), leerá SOLO los de firma 'valida'.
 *
 * Encendido con dos variables del motor:
 *  - `ALOHA_EMPRESA`: la empresa de Eventia a la que pertenecen los
 *    avisos (Valle del Sol). Sin ella, la puerta está apagada.
 *  - `ALOHA_WEBHOOK_SECRET`: el secreto que Aloha muestra al crear el
 *    webhook. Sin él, el aviso se guarda como 'sin_secreto'.
 */
@Injectable()
export class AlohaService {
  /** Una reserva se movió: el chat donde se hizo se entera (doc 28 §48). No
   *  se espera: Aloha quiere su respuesta antes de 10 segundos. */
  alMoverse?: (empresa: number, reserva: string) => Promise<void>;

  /** Doc 26 §7.5: con la entrada automática prendida, los pagos los lee
   *  Facturación por el conector (la API no los trae). Sin ella, lo de
   *  siempre. Tampoco se espera. */
  alPagar?: (empresa: number) => Promise<unknown>;

  constructor(
    private readonly config: ConfigService,
    private readonly repo: AlohaRepository,
    private readonly logger: PinoLogger,
    // Doc 26 §4: con un aviso válido de una reserva, se lee la reserva en
    // la API de Aloha y se guarda al día (lo pagado, la cabaña, el huésped).
    @Optional() private readonly cliente?: AlohaClient,
    @Optional() private readonly reservas?: ReservasDeAlohaRepository,
    // Doc 26 §6: el pago avisado entra a la caja de recepción abierta.
    @Optional() private readonly pagos?: PagosDeAlohaRepository,
  ) {
    this.logger.setContext(AlohaService.name);
  }

  async recibir(
    cuerpoCrudo: Buffer,
    cabeceras: Record<string, string | string[] | undefined>,
  ): Promise<ResultadoDelAviso> {
    const empresa = Number(this.config.get<string>('ALOHA_EMPRESA'));
    if (!Number.isInteger(empresa) || empresa <= 0) {
      this.logger.warn('aviso de Aloha sin ALOHA_EMPRESA: puerta apagada');
      return { estado: 'apagado' };
    }

    const leer = (nombre: string): string | undefined => {
      const v = cabeceras[nombre];
      return Array.isArray(v) ? v[0] : v;
    };

    const secreto = limpiarSecreto(
      this.config.get<string>('ALOHA_WEBHOOK_SECRET'),
    );
    let firma: FirmaDelAviso;
    if (!secreto) {
      this.logger.warn(
        'aviso de Aloha sin ALOHA_WEBHOOK_SECRET: sin verificar',
      );
      firma = 'sin_secreto';
    } else {
      const deHospitality = cabecerasDeHospitality(leer('aloha-signature'));
      firma = verificarFirmaAloha(secreto, cuerpoCrudo, {
        firma: deHospitality.firma ?? leer('x-webhook-signature'),
        timestamp: deHospitality.timestamp ?? leer('x-webhook-timestamp'),
      })
        ? 'valida'
        : 'invalida';
    }

    const texto = cuerpoCrudo.toString('utf8');
    const guardadas: Record<string, string> = {};
    // Hospitality manda `Aloha-Signature` y `Aloha-Webhook-Id`: se
    // guardan todas las cabeceras `aloha-*` junto con el aviso.
    const nombres = [
      ...CABECERAS_QUE_SE_GUARDAN,
      ...Object.keys(cabeceras).filter((n) => n.startsWith('aloha-')),
    ];
    for (const nombre of nombres) {
      const v = leer(nombre);
      if (v) guardadas[nombre] = v.slice(0, 300);
    }
    const intento = Number(leer('x-webhook-retry'));

    const nuevo = await this.repo.guardar({
      companyId: empresa,
      avisoId:
        (leer('aloha-webhook-id') ?? leer('x-webhook-id'))?.slice(0, 100) ??
        null,
      evento: tipoDelEvento(texto) ?? leer('x-webhook-event') ?? null,
      firma,
      intento: Number.isInteger(intento) ? intento : null,
      cabeceras: guardadas,
      cuerpo: texto.slice(0, LARGO_MAXIMO_DEL_CUERPO),
    });
    if (!nuevo) return { estado: 'repetido' };
    this.logger.info(`aviso de Aloha guardado (firma ${firma})`);
    if (firma === 'valida') await this.ponerAlDia(empresa, texto);
    if (firma === 'valida' && !this.alPagar)
      await this.revertirPago(empresa, texto);
    if (firma === 'valida' && esDePago(tipoDelEvento(texto)))
      void this.alPagar?.(empresa);
    const reserva = firma === 'valida' ? reservaDelAviso(texto) : null;
    if (reserva) void this.alMoverse?.(empresa, reserva);
    return { estado: 'guardado', firma };
  }

  /** Doc 26 §4: el aviso dice qué reserva cambió (no cuánto se pagó): se
   *  lee en la API de Aloha y se guarda. Si falla, el aviso ya quedó
   *  guardado y se registra el porqué: Aloha no debe reintentar por esto. */
  private async ponerAlDia(empresa: number, texto: string): Promise<void> {
    const id = reservaDelAviso(texto);
    if (!id || !this.cliente || !this.reservas) return;
    try {
      const reserva = await this.cliente.reserva(id);
      await this.reservas.guardar(empresa, reserva);
      await this.guardarPago(empresa, texto, reserva);
    } catch (error) {
      this.logger.warn(
        `no se pudo poner al día la reserva de Aloha ${id}: ${(error as Error)?.message ?? error}`,
      );
    }
  }

  /** Doc 26 §6: un pago registrado se guarda con la caja de recepción
   *  abierta (si es de mesón). Si la reserva no trae el pago, se avisa en
   *  el registro y la caja no lo cuenta. */
  private async guardarPago(
    empresa: number,
    texto: string,
    reserva: Awaited<ReturnType<AlohaClient['reserva']>>,
  ): Promise<void> {
    if (!this.pagos || this.alPagar || tipoDelEvento(texto) !== PAGO_REGISTRADO)
      return;
    const transaccion = transaccionDelAviso(texto);
    if (!transaccion) return;
    const pago = pagoDeLaReserva(reserva, transaccion);
    if (!pago) {
      this.logger.warn(
        `la reserva de Aloha ${reserva.code ?? reserva.id} no trae el pago ${transaccion} (campos: ${Object.keys(reserva).join(', ')})`,
      );
      return;
    }
    const fila = filaDeLaReserva(reserva);
    await this.pagos.guardar(
      empresa,
      {
        reserva_id: reserva.id,
        codigo: fila.codigo,
        huesped: fila.huesped,
        cabana: fila.numero ? `Cabaña ${fila.numero}` : fila.cabana,
      },
      pago,
    );
  }

  /** Doc 26 §6: un pago revertido deja de contar en la caja. */
  private async revertirPago(empresa: number, texto: string): Promise<void> {
    if (!this.pagos || tipoDelEvento(texto) !== PAGO_ANULADO) return;
    const transaccion = transaccionDelAviso(texto);
    if (!transaccion) return;
    try {
      await this.pagos.revertir(empresa, transaccion);
    } catch (error) {
      this.logger.warn(
        `no se pudo revertir el pago de Aloha ${transaccion}: ${(error as Error)?.message ?? error}`,
      );
    }
  }
}

export const PAGO_REGISTRADO = 'booking.payment_registered';
export const PAGO_ANULADO = 'booking.payment_reverted';
const esDePago = (evento: string | null) =>
  evento === PAGO_REGISTRADO || evento === PAGO_ANULADO;

/** El secreto tal como se pegó en Railway, sin lo que suele colarse al
 *  pegar: espacios, saltos de línea o comillas alrededor. */
export function limpiarSecreto(valor: string | undefined | null): string {
  return (valor ?? '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

/** El id de la reserva de un aviso de Hospitality (`data.object` =
 *  «booking», `data.id`), o nada. */
export function reservaDelAviso(texto: string): string | null {
  try {
    const json = JSON.parse(texto) as {
      data?: { object?: unknown; id?: unknown };
    };
    if (json?.data?.object !== 'booking') return null;
    return esIdDeReserva(json.data.id) ? json.data.id : null;
  } catch {
    return null;
  }
}

/** El nombre del evento («booking.checked_in», «booking.payment_registered»…)
 *  si el cuerpo lo trae arriba. Aún no se sabe en qué campo viene: se
 *  prueban los nombres de costumbre y, si no, queda vacío. */
export function tipoDelEvento(texto: string): string | null {
  try {
    const json = JSON.parse(texto) as Record<string, unknown>;
    for (const campo of ['event', 'type', 'event_type', 'name']) {
      const v = json?.[campo];
      if (typeof v === 'string' && v.length <= 100) return v;
    }
  } catch {
    // Un cuerpo que no es JSON se guarda igual, sin nombre de evento.
  }
  return null;
}
