import { hoyEnChile } from 'src/payments/cuotas-que-se-llenan';
import { estaLiquidado } from '../people.service';
import { conFoto } from '../utils/foto-de-lo-pagado';
import { normalizarRut } from '../utils/rut';
import {
  firmaDe,
  type JornadaParaConfirmar,
  masDias,
  type RespuestaGuardada,
  sigueEnPie,
} from './turnos';

/**
 * «MIS PAGOS» (doc 10 §27.1, 13-12-2026): qué se le debe, qué está en
 * revisión y qué se le pagó a un freelance. Reglas puras; «liquidado» es
 * `estaLiquidado` (el de la nómina) y «pagado» son las marcas de
 * `payroll_people` (§22), cada una por su lado: la jornada y la propina
 * pueden ir en nóminas distintas.
 */
export type EstadoDelPago = 'por_pagar' | 'en_revision' | 'pagado';

export interface FilaDePago extends JornadaParaConfirmar {
  tip_amount: number | string | null;
  payroll_id: number | null;
  tip_payroll_id: number | null;
  monto_pagado: number | string | null;
  propina_pagada: number | string | null;
}

export interface MarcaDePago {
  payroll_id: number;
  jornada_paid: boolean | null;
  propina_paid: boolean | null;
  paid_at: string | null;
}

/** Una línea de la página. Ni evento, ni cliente, ni nómina: solo lo suyo. */
export interface LineaDePago {
  dia: string;
  cargo: string | null;
  /** null = trabajó ese día y su monto todavía no se define. */
  jornada: number | null;
  propina: number;
  total: number | null;
  estado: EstadoDelPago;
  pagado_el: string | null;
}

/** Días que el link sigue abierto después de su último pago o turno. */
export const DIAS_DE_GRACIA = 30;

const diaDe = (f: { day: string }) => String(f.day).slice(0, 10);

/** Trabajado: un día que ya pasó, o el de hoy si está confirmado. No cuenta
 *  el día que avisó que no podía y nadie volvió a confirmar. */
export function yaSeTrabajo(
  f: JornadaParaConfirmar,
  r: RespuestaGuardada | undefined,
  hoy: string,
) {
  const dia = diaDe(f);
  if (dia > hoy) return false;
  if (f.status === 'confirmado') return true;
  return dia < hoy && !(r?.respuesta === 'no' && r.firma === firmaDe(f));
}

export function misPagos(d: {
  filas: readonly FilaDePago[];
  marcas: readonly MarcaDePago[];
  fichasCerradas: ReadonlySet<string>;
  diasLiquidados: ReadonlySet<string>;
  respuestas: ReadonlyMap<number, RespuestaGuardada>;
  hoy: string;
}) {
  const marcaDe = new Map(d.marcas.map((m) => [m.payroll_id, m]));
  const lineas: LineaDePago[] = [];

  // Las jornadas antes que las filas de solo propina: así la propina de otro
  // evento del mismo día se junta con la jornada de ese día.
  const orden = [...d.filas].sort(
    (a, b) => Number(!!a.solo_propina) - Number(!!b.solo_propina),
  );
  for (const cruda of orden) {
    if (!sigueEnPie(cruda)) continue;
    const f = conFoto(cruda);
    const trabajado = yaSeTrabajo(cruda, d.respuestas.get(f.id), d.hoy);
    const liquidado = estaLiquidado(f, d.fichasCerradas, d.diasLiquidados);

    let suya: LineaDePago | undefined;
    const enQueQuedo = (
      nomina: number | null,
      cual: 'jornada_paid' | 'propina_paid',
    ): { estado: EstadoDelPago; pagado_el: string | null } | null => {
      if (nomina != null) {
        const m = marcaDe.get(nomina);
        if (!m?.[cual]) return { estado: 'por_pagar', pagado_el: null };
        return {
          estado: 'pagado',
          pagado_el: m.paid_at ? hoyEnChile(new Date(m.paid_at)) : null,
        };
      }
      if (!trabajado) return null;
      return {
        estado: liquidado ? 'por_pagar' : 'en_revision',
        pagado_el: null,
      };
    };

    const meter = (
      q: { estado: EstadoDelPago; pagado_el: string | null },
      jornada: number | null,
      propina: number,
    ) => {
      const dia = diaDe(f);
      const misma = lineas.find(
        (l) =>
          l.dia === dia &&
          l.estado === q.estado &&
          l.pagado_el === q.pagado_el &&
          propina > 0 &&
          (f.solo_propina || l === suya),
      );
      if (misma) {
        misma.propina += propina;
        if (misma.total !== null) misma.total += propina;
        return misma;
      }
      const nueva: LineaDePago = {
        dia,
        cargo: f.management_resources?.name ?? null,
        jornada,
        propina,
        total: jornada === null ? null : jornada + propina,
        ...q,
      };
      lineas.push(nueva);
      return nueva;
    };

    const monto = Number(f.amount ?? 0);
    const propina = Number(f.tip_amount ?? 0);
    if (!f.solo_propina || monto > 0) {
      const q = enQueQuedo(f.payroll_id, 'jornada_paid');
      // Sin monto solo se muestra mientras está en revisión: «por definir».
      if (q && (monto > 0 || q.estado === 'en_revision'))
        suya = meter(q, monto > 0 ? monto : null, 0);
    }
    if (propina > 0) {
      const q = enQueQuedo(f.tip_payroll_id, 'propina_paid');
      if (q) meter(q, 0, propina);
    }
  }

  const del = (estado: EstadoDelPago) =>
    lineas
      .filter((l) => l.estado === estado)
      .sort((a, b) => b.dia.localeCompare(a.dia));
  const por_pagar = del('por_pagar');
  return {
    saldo: por_pagar.reduce((t, l) => t + (l.total ?? 0), 0),
    dias: new Set(por_pagar.map((l) => l.dia)).size,
    por_pagar,
    en_revision: del('en_revision'),
    pagado: del('pagado'),
  };
}

/**
 * ¿SIRVE TODAVÍA? No vence mientras tenga algo por pagar o en revisión, ni
 * hasta 30 días después de su último pago o turno, lo que sea posterior. Se
 * calcula al abrir: los links creados antes siguen con su mismo código.
 */
export function sigueVigente(d: {
  pagos: ReturnType<typeof misPagos>;
  ultimoTurno: string | null;
  hoy: string;
}) {
  if (d.pagos.por_pagar.length > 0 || d.pagos.en_revision.length > 0)
    return true;
  const ultimo = [
    d.ultimoTurno ?? '',
    ...d.pagos.pagado.map((l) => l.pagado_el ?? ''),
  ].reduce((a, b) => (a > b ? a : b));
  return ultimo !== '' && masDias(ultimo, DIAS_DE_GRACIA) >= d.hoy;
}

/** Los 4 últimos números del RUT, antes del guion. null = sin RUT. */
export const claveDelRut = (rut: string | null | undefined) =>
  normalizarRut(rut ?? '')
    ?.split('-')[0]
    .slice(-4) ?? null;
