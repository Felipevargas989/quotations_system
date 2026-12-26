import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { EstadiasDeAlohaService } from 'src/aloha/estadias.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import { ChoquesDeFechaService } from 'src/quotations/choques/choques.service';
import { temporadaMasCara } from 'src/quotations/generar/fechas';
import { diaDelEvento } from './avisos';

export interface FechaDelGrupo {
  fecha: string;
  fecha_termino: string | null;
  personas: number;
  alojan: boolean;
  /** La cotización, si ya existe: respeta su «Sí, puede seguir». */
  cotizacion_id?: string;
}

export interface Lugar {
  /** `no` es seguro que no se puede; `revisar`, que lo mira una persona. */
  hay: 'si' | 'no' | 'revisar';
  /** Para el equipo: nombra a los otros eventos. Nunca al cliente. */
  notas: string[];
  /** Los mismos días de otra semana, cuando ahí sí caben. Nunca en una
   *  temporada más cara que la pedida. */
  otras_fechas: string[];
}

const mover = (f: string, dias: number) =>
  new Date(Date.parse(f) + dias * 86_400_000).toISOString().slice(0, 10);
const corta = (f: string) => f.slice(0, 10).split('-').reverse().join('-');
/** De la más cerca a la más lejos, de a pocas para no apurar a Aloha. */
const TANDAS = [
  [-7, 7, -14, 14],
  [21, 28, 35, 42],
  [49, 56, 63, 70],
];
const OTRAS_FECHAS = 2;

/**
 * ¿HAY LUGAR ESE DÍA? (doc 28 §52). Cruza la fecha con los eventos aceptados
 * de Eventia y, si se quedan a alojar, con las cabañas libres de Aloha. Se
 * mira al saber la fecha y otra vez antes de mandar la cotización. Solo lee.
 */
@Injectable()
export class HayLugarService {
  constructor(
    private readonly choques: ChoquesDeFechaService,
    private readonly estadias: EstadiasDeAlohaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(HayLugarService.name);
  }

  async ver(
    companyId: number,
    g: FechaDelGrupo,
    /** Buscar otra semana si no caben: solo sirve al conversar. */
    conOtras = false,
  ): Promise<Lugar> {
    const lugar = await this.mirar(companyId, g);
    if (lugar.hay !== 'no' || !conOtras) return lugar;
    const tope = temporadaMasCara(g.fecha, g.fecha_termino);
    const libres: FechaDelGrupo[] = [];
    for (const tanda of TANDAS) {
      const vistas = await Promise.all(
        tanda
          .map((n) => ({
            ...g,
            fecha: mover(g.fecha, n),
            fecha_termino: g.fecha_termino && mover(g.fecha_termino, n),
          }))
          .filter(
            (x) =>
              x.fecha > hoyEnChile() &&
              temporadaMasCara(x.fecha, x.fecha_termino) <= tope,
          )
          .map(async (x) => ({ x, l: await this.mirar(companyId, x) })),
      );
      libres.push(...vistas.filter((v) => v.l.hay === 'si').map((v) => v.x));
      if (libres.length) break;
    }
    return {
      ...lugar,
      otras_fechas: libres.slice(0, OTRAS_FECHAS).map((x) =>
        [x.fecha, x.fecha_termino]
          .filter((f): f is string => !!f)
          .map(diaDelEvento)
          .join(' al '),
      ),
    };
  }

  private async mirar(companyId: number, g: FechaDelGrupo): Promise<Lugar> {
    const duerme = g.alojan && !!g.fecha_termino && g.fecha_termino > g.fecha;
    const [otros, cupo] = await Promise.all([
      this.choques.aceptadasEn(companyId, {
        id: g.cotizacion_id,
        event_date: g.fecha,
        event_end_date: g.fecha_termino,
        estadia: g.alojan,
      }),
      duerme
        ? this.cupo(companyId, g.fecha, g.fecha_termino as string)
        : undefined,
    ]);
    const notas = otros.map(
      (o) =>
        `Esos días ya está ${o.cliente?.trim() ?? 'otro evento'} (N° ${String(o.numero)}, ${corta(o.desde)}${o.hasta === o.desde ? '' : ` al ${corta(o.hasta)}`}${o.exclusiva ? ', con exclusividad' : ''}).`,
    );
    const noCaben = typeof cupo === 'number' && cupo < g.personas;
    if (typeof cupo === 'number')
      notas.push(
        noCaben
          ? cupo
            ? `En Aloha quedan cabañas para ${String(cupo)} personas esas noches y son ${String(g.personas)}.`
            : 'En Aloha no quedan cabañas esas noches.'
          : `En Aloha quedan cabañas para ${String(cupo)} personas esas noches.`,
      );
    else if (g.alojan)
      notas.push('Se quedan a alojar: mira si quedan cabañas en Aloha.');
    return {
      hay:
        // Con una exclusiva, una estadía la decide una persona (§82).
        noCaben || (!g.alojan && otros.some((o) => o.exclusiva))
          ? 'no'
          : otros.length || (g.alojan && typeof cupo !== 'number')
            ? 'revisar'
            : 'si',
      notas,
      otras_fechas: [],
    };
  }

  /** Si Aloha no contesta no se afirma nada: lo mira una persona. */
  private async cupo(companyId: number, llegada: string, salida: string) {
    try {
      return await this.estadias.cupoDelGrupo(companyId, llegada, salida);
    } catch (error) {
      this.logger.warn(`Aloha no dijo si caben: ${mensajeDe(error)}`);
      return null;
    }
  }
}

/** Lo que lee BelIA: sin nombrar a los otros clientes. */
export const lugarParaBelia = (l: Lugar) =>
  l.hay === 'no'
    ? {
        hay_lugar: false,
        ...(l.otras_fechas.length ? { otras_fechas: l.otras_fechas } : {}),
        que_hacer:
          'Dile que justo en esa fecha no nos queda disponibilidad y ofrécele otras_fechas, si vienen; si no, pregúntale si tiene otra. No prepares la cotización para esa fecha ni cuentes quién está.',
      }
    : {
        hay_lugar: l.hay === 'si' ? true : 'lo confirma el equipo',
        que_hacer:
          'Sigue juntando los datos. No digas que la fecha está reservada ni asegurada.',
      };
