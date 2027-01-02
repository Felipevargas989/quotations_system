import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlohaClient } from './aloha.client';
import { ConectorDeAlohaService } from './conector/conector.service';
import type { Llamar } from './conector/mcp';

const DIA = 86_400_000;
const TOPE_DE_NOCHES = 30;
const NOCHES_PARA_BUSCAR_CERCA = 7;
const OTRAS_FECHAS = 2;
const VIERNES = 5;
const SABADO = 6;

/** Una tarifa de la casa para esa estadía, con el total que calcula Aloha. */
export interface OpcionDeEstadia {
  tarifa_id: string;
  tarifa: string;
  /** Por toda la estadía y la cabaña completa, con IVA. */
  total?: number;
  /** Solo si todas las noches valen lo mismo: un promedio sería un precio que
   *  no existe (doc 28 §85). */
  por_noche?: number;
  /** Con menos noches que estas no se ofrece. */
  minimo_de_noches?: number;
  /** Aloha la tiene cerrada para llegar o salir esos días. */
  no_se_vende?: string;
}

interface Estadia {
  llegada: string;
  salida: string;
  noches: number;
  /** Null: el cliente todavía no lo dice. */
  personas: number | null;
  todas?: boolean;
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

/** Una estadía vecina que sí tiene cabaña. */
export interface OtraFecha {
  llegada: string;
  salida: string;
  noches: number;
  dias: string;
  cabanas: CabanaParaLaEstadia[];
}

export type RespuestaDeEstadia =
  | { problema: string }
  | (Estadia & {
      /** «viernes 25 de diciembre al domingo 27 de diciembre». */
      dias: string;
      cabanas: CabanaParaLaEstadia[];
      aviso?: string;
      otras_fechas?: OtraFecha[];
    });

type Buscar = (e: Estadia) => Promise<TipoLibre[]>;
type Cotizar = (t: TipoLibre, e: Estadia) => Promise<OpcionDeEstadia[]>;

const esFecha = (f: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(f) &&
  !Number.isNaN(Date.parse(f)) &&
  new Date(f).toISOString().startsWith(f);

const mover = (fecha: string, dias: number) =>
  new Date(Date.parse(fecha) + dias * DIA).toISOString().slice(0, 10);

const unDia = (f: string) =>
  new Date(f)
    .toLocaleDateString('es-CL', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .replace(',', '');

const enPalabras = (e: { llegada: string; salida: string }) =>
  [e.llegada, e.salida].map(unDia).join(' al ');

const queCaben = (tipos: TipoLibre[], personas: number | null) =>
  tipos
    .filter((t) => t.cupo >= (personas ?? 1))
    .sort((a, b) => a.cupo - b.cupo);

/** De la más parecida a la menos: una noche menos (nunca deja menos de 2,
 *  el mínimo del verano), corrida uno o dos días, o la otra semana. */
const fechasVecinas = (e: Estadia): Estadia[] => [
  ...(e.noches > 2
    ? [
        { ...e, noches: e.noches - 1, salida: mover(e.salida, -1) },
        { ...e, noches: e.noches - 1, llegada: mover(e.llegada, 1) },
      ]
    : []),
  ...[1, -1, 2, -2, 7].map((d) => ({
    ...e,
    llegada: mover(e.llegada, d),
    salida: mover(e.salida, d),
  })),
];

/** De dos noches que juntas ya no quedan, la que sí: de esa cabaña hay más
 *  libres que en la otra, así que se vende suelta (doc 28 §95 y §104). */
const laQueSiQueda = (una: TipoLibre[], otra: TipoLibre[]) =>
  una.map((t) => {
    const o = otra.find((x) => x.id === t.id);
    return o && o.quedan < t.quedan ? t : { ...t, quedan: 0 };
  });

const esCierre = (w: { code?: string }) =>
  /CLOSED_TO_(ARRIVAL|DEPARTURE)$/.test(w.code ?? '');

/** Qué día no se puede llegar o salir: es lo que el cliente pregunta. */
const porQueNo = (avisos: { code?: string; date?: string }[], e: Estadia) =>
  avisos
    .map((w) => {
      const llega = /ARRIVAL$/.test(w.code ?? '');
      return `Con esta tarifa no se puede ${llega ? 'llegar' : 'salir'} el ${unDia(w.date ?? (llega ? e.llegada : e.salida))}.`;
    })
    .join(' ');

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
  warnings?: { code?: string; min_stay?: number; date?: string }[];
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
    personas: number | null,
    hoy: string,
    /** Cada cabaña que queda con su valor, no solo la que les corresponde. */
    todas = false,
  ): Promise<RespuestaDeEstadia> {
    if (!this.aloha.conectado || !this.conector.usaAloha(companyId))
      return { problema: 'No hay conexión con el sistema de reservas.' };
    if (!esFecha(llegada) || !esFecha(salida))
      return { problema: 'Las fechas van como AAAA-MM-DD.' };
    if (personas !== null && (!Number.isInteger(personas) || personas < 1))
      return { problema: 'Falta cuántas personas son.' };
    const noches = Math.round((Date.parse(salida) - Date.parse(llegada)) / DIA);
    if (noches < 1)
      return { problema: 'La salida tiene que ser después de la llegada.' };
    if (llegada < hoy) return { problema: 'Esa fecha de llegada ya pasó.' };
    if (noches > TOPE_DE_NOCHES)
      return { problema: 'Una estadía tan larga la ve una persona.' };

    const e = { llegada, salida, noches, personas, todas };
    return (
      (await this.conector.conAloha(companyId, async (llamar) =>
        this.responder(
          e,
          hoy,
          (x) => this.porElConector(llamar, x),
          (t, x) => this.opciones(llamar, t, x),
        ),
      )) ??
      (await this.responder(
        e,
        hoy,
        (x) => this.porLaLlave(x),
        () => Promise.resolve([]),
      ))
    );
  }

  /** Cuántas personas caben en las cabañas que quedan libres todas esas
   *  noches. Null: esta empresa no usa Aloha. */
  async cupoDelGrupo(
    companyId: number,
    llegada: string,
    salida: string,
  ): Promise<number | null> {
    if (!this.aloha.conectado || !this.conector.usaAloha(companyId))
      return null;
    const noches = Math.round((Date.parse(salida) - Date.parse(llegada)) / DIA);
    const e = { llegada, salida, noches, personas: null };
    const tipos =
      (await this.conector.conAloha(companyId, (llamar) =>
        this.porElConector(llamar, e),
      )) ?? (await this.porLaLlave(e));
    return tipos.reduce((n, t) => n + t.quedan * t.cupo, 0);
  }

  private async responder(
    e: Estadia,
    hoy: string,
    buscar: Buscar,
    opciones: Cotizar,
  ): Promise<RespuestaDeEstadia> {
    const caben = queCaben(await buscar(e), e.todas ? null : e.personas);
    if (!caben.length)
      return {
        problema:
          'No caben en una sola cabaña: consulta de nuevo con todas: true y ofrece repartirse en dos.',
      };
    const cabanas = await this.loQueHay(e, caben, opciones);
    const estadia = { ...e, dias: enPalabras(e), cabanas };
    if (!cabanas.length) {
      const otras_fechas = await this.cerca(e, hoy, buscar, opciones);
      return {
        ...estadia,
        aviso:
          e.llegada === hoy
            ? 'Para llegar hoy ya no se puede reservar: o no quedan, o pasó la hora de corte.'
            : 'No queda ninguna cabaña libre para todas esas noches.',
        ...(otras_fechas.length ? { otras_fechas } : {}),
      };
    }
    if (e.todas) return estadia;
    if (e.personas === null)
      return {
        ...estadia,
        aviso:
          'Falta saber cuántas personas son: di primero lo que hay y pregúntalo. El valor se consulta con ese dato.',
      };
    const avisos = [
      ...(cabanas[0].unidad_id === caben[0].id
        ? []
        : [
            'De la cabaña que les corresponde no quedan: esta es más grande y vale lo mismo aunque sean menos.',
          ]),
      ...(cabanas[0].opciones.some((o) => o.total || o.minimo_de_noches)
        ? []
        : [
            'Hay cabaña libre, pero aquí no viene su valor: dile que hay y que el valor lo confirma el equipo.',
          ]),
    ];
    return {
      ...estadia,
      ...(avisos.length ? { aviso: avisos.join(' ') } : {}),
    };
  }

  /** Sabiendo cuántos son, la más chica en que caben y su valor; si no,
   *  cada tipo que queda, sin valor. Con `todas`, cada tipo con su valor. */
  private async loQueHay(
    e: Estadia,
    caben: TipoLibre[],
    opciones: Cotizar,
  ): Promise<CabanaParaLaEstadia[]> {
    const libres = caben.filter((t) => t.quedan > 0);
    const conValor = e.todas || e.personas !== null;
    return Promise.all(
      (e.todas || !conValor ? libres : libres.slice(0, 1)).map(async (t) => ({
        unidad_id: t.id,
        cabana: t.nombre,
        libres: t.quedan,
        opciones: conValor ? await opciones(t, e) : [],
      })),
    );
  }

  /** Sin cabaña para esas noches, las fechas vecinas que sí tienen. Es un
   *  extra: si falla, igual se contesta que no queda. */
  private async cerca(
    e: Estadia,
    hoy: string,
    buscar: Buscar,
    opciones: Cotizar,
  ): Promise<OtraFecha[]> {
    if (e.noches > NOCHES_PARA_BUSCAR_CERCA) return [];
    try {
      const sueltas = await this.nochesQueQuedan(e, hoy, buscar);
      const vecinas = await Promise.all(
        fechasVecinas(e)
          .filter((x) => x.llegada > hoy)
          .map(async (x) => ({
            x,
            caben: queCaben(await buscar(x), x.personas),
          })),
      );
      return await Promise.all(
        [...sueltas, ...vecinas]
          .filter((v) => v.caben.some((t) => t.quedan > 0))
          .slice(0, OTRAS_FECHAS)
          .map(async ({ x, caben }) => ({
            llegada: x.llegada,
            salida: x.salida,
            noches: x.noches,
            dias: enPalabras(x),
            cabanas: await this.loQueHay(x, caben, opciones),
          })),
      );
    } catch {
      return [];
    }
  }

  /** Pidió dos noches y juntas no quedan: si una sí, es lo primero que se le
   *  ofrece. El 31 de diciembre no se suelta. */
  private async nochesQueQuedan(e: Estadia, hoy: string, buscar: Buscar) {
    if (e.noches !== 2) return [];
    const noches = [e.llegada, mover(e.llegada, 1)].map((llegada) => ({
      ...e,
      llegada,
      salida: mover(llegada, 1),
      noches: 1,
    }));
    const quedan = await Promise.all(noches.map((x) => buscar(x)));
    return noches
      .map((x, i) => ({
        x,
        caben: queCaben(laQueSiQueda(quedan[i], quedan[1 - i]), x.personas),
      }))
      .filter(({ x }) => x.llegada > hoy && !x.llegada.endsWith('-12-31'));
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
    const suelta = await this.nocheSuelta(llamar, tipo, e);
    const vistas = await Promise.all(
      tipo.tarifas.map(async (t): Promise<OpcionDeEstadia | null> => {
        const c = (await llamar('quote_stay', {
          property_id: this.propiedad,
          unit_id: tipo.id,
          rate_plan_id: t.id,
          start_date: e.llegada,
          end_date: e.salida,
          adults: Math.min(e.personas ?? 1, tipo.cupo || 1),
        })) as Cotizacion;
        // Al equipo Aloha solo le avisa; a un cliente no se le ofrece.
        const todos = c.warnings ?? [];
        const minimo = todos.find((w) => w.min_stay)?.min_stay;
        // La noche suelta no le quita un viernes a domingo: se vende.
        const avisos = suelta ? todos.filter((w) => !w.min_stay) : todos;
        if (minimo && !suelta)
          return {
            tarifa_id: t.id,
            tarifa: t.nombre,
            minimo_de_noches: minimo,
          };
        // Tiene respuesta: no hay que dejarle la duda al equipo.
        if (c.available && avisos.length && avisos.every(esCierre))
          return {
            tarifa_id: t.id,
            tarifa: t.nombre,
            no_se_vende: porQueNo(avisos, e),
          };
        const total = Number(c.total?.amount);
        if (
          !c.available ||
          avisos.length ||
          c.total?.currency !== 'CLP' ||
          !(total > 0)
        )
          return null;
        const por_noche = await this.porNoche(llamar, tipo, t.id, e, total);
        return {
          tarifa_id: t.id,
          tarifa: t.nombre,
          total,
          ...(por_noche ? { por_noche } : {}),
        };
      }),
    );
    return vistas.filter((o): o is OpcionDeEstadia => o !== null);
  }

  /**
   * Un viernes o un sábado por una noche se vende aunque el mínimo del fin de
   * semana sean 2, si de esa cabaña quedan menos libres la otra noche: ya no
   * le quita a nadie un viernes a domingo (Felipe, 27-12-2026; doc 28 §95).
   * El 31 de diciembre no se suelta. Si la consulta falla, vale el mínimo.
   */
  private async nocheSuelta(
    llamar: Llamar,
    tipo: TipoLibre,
    e: Estadia,
  ): Promise<boolean> {
    const dia = new Date(e.llegada).getUTCDay();
    if (
      e.noches !== 1 ||
      (dia !== VIERNES && dia !== SABADO) ||
      e.llegada.endsWith('-12-31')
    )
      return false;
    const otra = mover(e.llegada, dia === VIERNES ? 1 : -1);
    try {
      const libres = await this.porElConector(llamar, {
        llegada: otra,
        salida: mover(otra, 1),
        noches: 1,
        personas: null,
      });
      const o = libres.find((t) => t.id === tipo.id);
      return !!o && o.quedan < tipo.quedan;
    } catch {
      return false;
    }
  }

  /** El valor de la primera noche, si las demás valen igual. Es un extra: si
   *  falla, queda el total. Aloha la cotiza aunque el mínimo sean 2. */
  private async porNoche(
    llamar: Llamar,
    tipo: TipoLibre,
    tarifa: string,
    e: Estadia,
    total: number,
  ): Promise<number | null> {
    if (e.noches === 1) return total;
    try {
      const c = (await llamar('quote_stay', {
        property_id: this.propiedad,
        unit_id: tipo.id,
        rate_plan_id: tarifa,
        start_date: e.llegada,
        end_date: mover(e.llegada, 1),
        adults: Math.min(e.personas ?? 1, tipo.cupo || 1),
      })) as Cotizacion;
      const una = Number(c.total?.amount);
      return c.total?.currency === 'CLP' && una * e.noches === total
        ? una
        : null;
    } catch {
      return null;
    }
  }
}
