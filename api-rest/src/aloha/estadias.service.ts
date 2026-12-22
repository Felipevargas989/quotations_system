import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AlohaClient,
  type TarifaDeAloha,
  type UnidadDeAloha,
} from './aloha.client';

const DIA = 86_400_000;
const TOPE_DE_NOCHES = 30;

/** Una forma de tomar la cabaña, con el precio que entrega Aloha. */
export interface OpcionDeEstadia {
  tarifa: string;
  /** Por toda la estadía y la cabaña completa, con IVA. */
  total?: number;
  por_noche?: { fecha: string; valor: number }[];
  /** Con menos noches que estas, Aloha no la vende. */
  minimo_de_noches?: number;
}

export interface CabanaParaLaEstadia {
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

const cupo = (u: UnidadDeAloha) => u.max_occupancy ?? u.max_adults ?? 0;

/**
 * DISPONIBILIDAD Y VALOR DE UNA ESTADÍA (doc 28 §20). Solo lee. El precio es
 * siempre el que calcula Aloha para esas fechas: aquí no se suma, no se
 * rebaja y no hay ninguna tarifa escrita. Si Aloha no entrega un precio, la
 * opción va sin precio.
 */
@Injectable()
export class EstadiasDeAlohaService {
  constructor(
    private readonly aloha: AlohaClient,
    private readonly config: ConfigService,
  ) {}

  /** Solo la empresa conectada a Aloha (`ALOHA_EMPRESA`). */
  sirvePara(companyId: number): boolean {
    return (
      this.aloha.conectado &&
      Number(this.config.get<string>('ALOHA_EMPRESA') ?? '') === companyId
    );
  }

  async ver(
    companyId: number,
    llegada: string,
    salida: string,
    personas: number,
    hoy: string,
  ): Promise<RespuestaDeEstadia> {
    if (!this.sirvePara(companyId))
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

    const caben = (await this.aloha.unidades())
      .filter((u) => cupo(u) >= personas)
      .sort((a, b) => cupo(a) - cupo(b));
    if (!caben.length)
      return {
        problema: 'No caben en una sola cabaña: lo ve una persona del equipo.',
      };
    const base = { llegada, salida, noches, personas };
    const libres = await this.aloha.libres(llegada, salida);
    const quedan = (u: UnidadDeAloha) => {
      const l = libres.find((x) => x.unit_id === u.id);
      return l?.available ? l.remaining_capacity : 0;
    };
    // La más chica en que caben; si no queda, la que sigue.
    const elegida = caben.find((u) => quedan(u) > 0);
    if (!elegida)
      return {
        ...base,
        cabanas: [],
        aviso:
          llegada === hoy
            ? 'Para llegar hoy ya no se puede reservar: o no quedan, o pasó la hora de corte.'
            : 'No queda ninguna cabaña libre para todas esas noches.',
      };
    return {
      ...base,
      cabanas: [
        {
          cabana: elegida.name.replace(/\s+/g, ' ').trim(),
          libres: quedan(elegida),
          opciones: await this.opciones(elegida, base),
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

  private async opciones(
    unidad: UnidadDeAloha,
    e: { llegada: string; salida: string; noches: number; personas: number },
  ): Promise<OpcionDeEstadia[]> {
    const ultima = new Date(Date.parse(e.salida) - DIA)
      .toISOString()
      .slice(0, 10);
    const tarifas = (await this.aloha.tarifas(unidad.id, e.llegada, ultima))
      // La de cerrar cabañas vale $0: jamás es un precio para un cliente.
      .filter(
        (t) =>
          t.rate_plan_id !== this.aloha.tarifaDeGrupos &&
          t.days.length > 0 &&
          t.days.every((d) => Number(d.price) > 0 && d.currency === 'CLP'),
      );
    const vistas = await Promise.all(
      tarifas.map((t) => this.opcion(unidad.id, t, e)),
    );
    return vistas.filter((o): o is OpcionDeEstadia => o !== null);
  }

  private async opcion(
    unidadId: string,
    t: TarifaDeAloha,
    e: { llegada: string; salida: string; noches: number; personas: number },
  ): Promise<OpcionDeEstadia | null> {
    const minimo = t.days[0].min_stay ?? 1;
    if (e.noches < minimo) return { tarifa: t.name, minimo_de_noches: minimo };
    const c = await this.aloha.cotizar({
      unit_id: unidadId,
      rate_plan_id: t.rate_plan_id,
      start_date: e.llegada,
      end_date: e.salida,
      adults: e.personas,
    });
    const total = Number(c.total_with_tax);
    // Un total que no se entiende no se ofrece.
    if (c.currency !== 'CLP' || !(total > 0)) return null;
    return {
      tarifa: t.name,
      total,
      por_noche: c.nightly.map((n) => ({
        fecha: n.date,
        valor: Number(n.amount),
      })),
    };
  }
}
