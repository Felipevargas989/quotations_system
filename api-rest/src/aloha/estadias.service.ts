import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlohaClient } from './aloha.client';
import { ConectorDeAlohaService } from './conector/conector.service';
import type { Llamar } from './conector/mcp';

const DIA = 86_400_000;
const TOPE_DE_NOCHES = 30;

/** Una tarifa de la casa para esa estadía, con el total que calcula Aloha. */
export interface OpcionDeEstadia {
  tarifa_id: string;
  tarifa: string;
  /** Por toda la estadía y la cabaña completa, con IVA. */
  total?: number;
  /** Con menos noches que estas no se ofrece. */
  minimo_de_noches?: number;
}

interface Estadia {
  llegada: string;
  salida: string;
  noches: number;
  personas: number;
}

/** Un tipo de cabaña con lo que queda y las tarifas directas que la venden. */
interface TipoLibre {
  id: string;
  nombre: string;
  cupo: number;
  quedan: number;
  tarifas: { id: string; nombre: string }[];
}

export interface CabanaParaLaEstadia {
  unidad_id: string;
  cabana: string;
  libres: number;
  opciones: OpcionDeEstadia[];
}

export type RespuestaDeEstadia =
  | { problema: string }
  | {
      llegada: string;
      salida: string;
      noches: number;
      personas: number;
      cabanas: CabanaParaLaEstadia[];
      aviso?: string;
    };

const esFecha = (f: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(f) &&
  !Number.isNaN(Date.parse(f)) &&
  new Date(f).toISOString().startsWith(f);

const limpio = (nombre: string) => nombre.replace(/\s+/g, ' ').trim();

/** Lo que se usa de `check_availability` y `quote_stay` (medido el
 *  22-12-2026). */
interface Disponibilidad {
  units?: {
    items?: {
      unit: { id: string; label: string };
      available: boolean;
      remaining?: number | null;
      max_occupancy?: number | null;
      rate_plans?: { id: string; label: string }[];
    }[];
  };
}
interface Cotizacion {
  available?: boolean;
  total?: { amount?: string; currency?: string } | null;
  warnings?: { code?: string; min_stay?: number }[];
}

/**
 * DISPONIBILIDAD Y VALOR DE UNA ESTADÍA (doc 28 §20 y §21). Solo lee. El
 * precio sale de las tarifas directas de la casa, las mismas de la página, y
 * lo calcula Aloha para esas fechas: aquí no se suma ni se rebaja. Sin la
 * conexión de una persona, la llave dice qué queda, pero sin precio.
 */
@Injectable()
export class EstadiasDeAlohaService {
  constructor(
    private readonly aloha: AlohaClient,
    private readonly conector: ConectorDeAlohaService,
    private readonly config: ConfigService,
  ) {}

  private get propiedad(): string {
    return (this.config.get<string>('ALOHA_PROPIEDAD') ?? '').trim();
  }

  async ver(
    companyId: number,
    llegada: string,
    salida: string,
    personas: number,
    hoy: string,
  ): Promise<RespuestaDeEstadia> {
    if (!this.aloha.conectado || !this.conector.usaAloha(companyId))
      return { problema: 'No hay conexión con el sistema de reservas.' };
    if (!esFecha(llegada) || !esFecha(salida))
      return { problema: 'Las fechas van como AAAA-MM-DD.' };
    if (!Number.isInteger(personas) || personas < 1)
      return { problema: 'Falta cuántas personas son.' };
    const noches = Math.round((Date.parse(salida) - Date.parse(llegada)) / DIA);
    if (noches < 1)
      return { problema: 'La salida tiene que ser después de la llegada.' };
    if (llegada < hoy) return { problema: 'Esa fecha de llegada ya pasó.' };
    if (noches > TOPE_DE_NOCHES)
      return { problema: 'Una estadía tan larga la ve una persona.' };

    const e = { llegada, salida, noches, personas };
    return (
      (await this.conector.conAloha(companyId, async (llamar) =>
        this.responder(e, hoy, await this.porElConector(llamar, e), (t) =>
          this.opciones(llamar, t, e),
        ),
      )) ??
      (await this.responder(e, hoy, await this.porLaLlave(e), () =>
        Promise.resolve([]),
      ))
    );
  }

  private async responder(
    e: Estadia,
    hoy: string,
    tipos: TipoLibre[],
    opciones: (t: TipoLibre) => Promise<OpcionDeEstadia[]>,
  ): Promise<RespuestaDeEstadia> {
    const caben = tipos
      .filter((t) => t.cupo >= e.personas)
      .sort((a, b) => a.cupo - b.cupo);
    if (!caben.length)
      return {
        problema: 'No caben en una sola cabaña: lo ve una persona del equipo.',
      };
    // La más chica en que caben; si no queda, la que sigue.
    const elegida = caben.find((t) => t.quedan > 0);
    if (!elegida)
      return {
        ...e,
        cabanas: [],
        aviso:
          e.llegada === hoy
            ? 'Para llegar hoy ya no se puede reservar: o no quedan, o pasó la hora de corte.'
            : 'No queda ninguna cabaña libre para todas esas noches.',
      };
    return {
      ...e,
      cabanas: [
        {
          unidad_id: elegida.id,
          cabana: elegida.nombre,
          libres: elegida.quedan,
          opciones: await opciones(elegida),
        },
      ],
      ...(elegida === caben[0]
        ? {}
        : {
            aviso:
              'De la cabaña que les corresponde no quedan: esta es más grande y se cobra completa.',
          }),
    };
  }

  private async porElConector(
    llamar: Llamar,
    e: Estadia,
  ): Promise<TipoLibre[]> {
    const d = (await llamar('check_availability', {
      property_id: this.propiedad,
      from: e.llegada,
      to: e.salida,
    })) as Disponibilidad;
    return (d.units?.items ?? []).map((u) => ({
      id: u.unit.id,
      nombre: limpio(u.unit.label),
      cupo: u.max_occupancy ?? 0,
      quedan: u.available ? (u.remaining ?? 1) : 0,
      tarifas: (u.rate_plans ?? []).map((t) => ({
        id: t.id,
        nombre: limpio(t.label),
      })),
    }));
  }

  private async porLaLlave(e: Estadia): Promise<TipoLibre[]> {
    const [unidades, libres] = await Promise.all([
      this.aloha.unidades(),
      this.aloha.libres(e.llegada, e.salida),
    ]);
    return unidades.map((u) => {
      const l = libres.find((x) => x.unit_id === u.id);
      return {
        id: u.id,
        nombre: limpio(u.name),
        cupo: u.max_occupancy ?? u.max_adults ?? 0,
        quedan: l?.available ? l.remaining_capacity : 0,
        tarifas: [],
      };
    });
  }

  private async opciones(
    llamar: Llamar,
    tipo: TipoLibre,
    e: Estadia,
  ): Promise<OpcionDeEstadia[]> {
    const vistas = await Promise.all(
      tipo.tarifas.map(async (t): Promise<OpcionDeEstadia | null> => {
        const c = (await llamar('quote_stay', {
          property_id: this.propiedad,
          unit_id: tipo.id,
          rate_plan_id: t.id,
          start_date: e.llegada,
          end_date: e.salida,
          adults: e.personas,
        })) as Cotizacion;
        // Al equipo Aloha solo le avisa; a un cliente no se le ofrece.
        const avisos = c.warnings ?? [];
        const minimo = avisos.find((w) => w.min_stay)?.min_stay;
        if (minimo)
          return {
            tarifa_id: t.id,
            tarifa: t.nombre,
            minimo_de_noches: minimo,
          };
        const total = Number(c.total?.amount);
        if (
          !c.available ||
          avisos.length ||
          c.total?.currency !== 'CLP' ||
          !(total > 0)
        )
          return null;
        return { tarifa_id: t.id, tarifa: t.nombre, total };
      }),
    );
    return vistas.filter((o): o is OpcionDeEstadia => o !== null);
  }
}
