import { hoyEnChile } from 'src/payments/cuotas-que-se-llenan';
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
 * «MIS PAGOS» (doc 10 §27.1, 13-12-2026): qué se le debe y qué se le pagó a
 * un freelance. Reglas puras: lo trabajado es deuda desde el día siguiente,
 * esté o no liquidado (Felipe, 13-12). «Pagado» son las marcas de
 * `payroll_people` (§22), cada una por su lado: la jornada y la propina
 * pueden ir en nóminas distintas.
 */
export interface FilaDePago extends JornadaParaConfirmar {
  kind: string;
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
}

/** Una transferencia: lo que se le pagó en UNA nómina, para que calce con el
 *  abono del banco (Felipe, 13-12). */
export interface Transferencia {
  pagado_el: string | null;
  total: number;
  dias: number;
  lineas: LineaDePago[];
}

/** Días que el link sigue abierto después de su último pago o turno. */
export const DIAS_DE_GRACIA = 30;

const diaDe = (f: { day: string }) => String(f.day).slice(0, 10);

/** Trabajado: un día que ya pasó; el de hoy todavía no. No cuenta el día que
 *  avisó que no podía y nadie volvió a confirmar. */
export function yaSeTrabajo(
  f: JornadaParaConfirmar,
  r: RespuestaGuardada | undefined,
  hoy: string,
) {
  if (diaDe(f) >= hoy) return false;
  if (f.status === 'confirmado') return true;
  return !(r?.respuesta === 'no' && r.firma === firmaDe(f));
}

const enOrden = (ls: LineaDePago[]) =>
  ls.sort((a, b) => b.dia.localeCompare(a.dia));
const suma = (ls: readonly LineaDePago[]) =>
  ls.reduce((t, l) => t + (l.total ?? 0), 0);
const cuantosDias = (ls: readonly LineaDePago[]) =>
  new Set(ls.map((l) => l.dia)).size;

export function misPagos(d: {
  filas: readonly FilaDePago[];
  marcas: readonly MarcaDePago[];
  respuestas: ReadonlyMap<number, RespuestaGuardada>;
  hoy: string;
}) {
  const marcaDe = new Map(d.marcas.map((m) => [m.payroll_id, m]));
  const porPagar: LineaDePago[] = [];
  const porNomina = new Map<number, LineaDePago[]>();

  // Las jornadas antes que las filas de solo propina: así la propina de otro
  // evento del mismo día se junta con la jornada de ese día.
  const orden = [...d.filas].sort(
    (a, b) => Number(!!a.solo_propina) - Number(!!b.solo_propina),
  );
  for (const cruda of orden) {
    const f = conFoto(cruda);
    const seDebe =
      f.kind === 'freelance' &&
      sigueEnPie(cruda) &&
      yaSeTrabajo(cruda, d.respuestas.get(f.id), d.hoy);

    /** Dónde va: su transferencia, lo pendiente, o null si no se muestra. Lo
     *  que está en una nómina va SIEMPRE, también la propina de un día de
     *  planta: si no, el total no calza con el banco. */
    const donde = (
      nomina: number | null,
      cual: 'jornada_paid' | 'propina_paid',
    ) => {
      if (nomina == null) return seDebe ? porPagar : null;
      if (!marcaDe.get(nomina)?.[cual]) return porPagar;
      const lista = porNomina.get(nomina) ?? [];
      porNomina.set(nomina, lista);
      return lista;
    };

    const dia = diaDe(f);
    const monto = Number(f.amount ?? 0);
    const propina = Number(f.tip_amount ?? 0);
    let suya: LineaDePago | undefined;
    const nueva = (jornada: number | null, deOtro: number): LineaDePago => ({
      dia,
      cargo: f.management_resources?.name ?? null,
      jornada,
      propina: deOtro,
      total: jornada === null ? null : jornada + deOtro,
    });

    if (!f.solo_propina || monto > 0) {
      const lista = donde(f.payroll_id, 'jornada_paid');
      // Sin monto y fuera de una nómina: se muestra «por definir», sin sumar.
      if (lista && (monto > 0 || f.payroll_id == null)) {
        suya = nueva(monto > 0 ? monto : null, 0);
        lista.push(suya);
      }
    }
    if (propina > 0) {
      const lista = donde(f.tip_payroll_id, 'propina_paid');
      const misma = lista?.find((l) =>
        f.solo_propina ? l.dia === dia && l.total !== null : l === suya,
      );
      if (misma && misma.total !== null) {
        misma.propina += propina;
        misma.total += propina;
      } else lista?.push(nueva(0, propina));
    }
  }

  const transferencias = [...porNomina.entries()]
    .sort(([a], [b]) => b - a)
    .map(([nomina, lineas]): Transferencia => {
      const cuando = marcaDe.get(nomina)?.paid_at;
      return {
        pagado_el: cuando ? hoyEnChile(new Date(cuando)) : null,
        total: suma(lineas),
        dias: cuantosDias(lineas),
        lineas: enOrden(lineas),
      };
    })
    .filter((x) => x.lineas.length > 0)
    .sort((a, b) => (b.pagado_el ?? '').localeCompare(a.pagado_el ?? ''));
  return {
    saldo: suma(porPagar),
    dias: cuantosDias(porPagar),
    por_pagar: enOrden(porPagar),
    transferencias,
  };
}

/**
 * ¿SIRVE TODAVÍA? No vence mientras tenga algo por pagar, ni
 * hasta 30 días después de su último pago o turno, lo que sea posterior. Se
 * calcula al abrir: los links creados antes siguen con su mismo código.
 */
export function sigueVigente(d: {
  pagos: ReturnType<typeof misPagos>;
  ultimoTurno: string | null;
  hoy: string;
}) {
  if (d.pagos.por_pagar.length > 0) return true;
  const ultimo = [
    d.ultimoTurno ?? '',
    ...d.pagos.transferencias.map((x) => x.pagado_el ?? ''),
  ].reduce((a, b) => (a > b ? a : b));
  return ultimo !== '' && masDias(ultimo, DIAS_DE_GRACIA) >= d.hoy;
}

/** Los 4 últimos números del RUT, antes del guion. null = sin RUT. */
export const claveDelRut = (rut: string | null | undefined) =>
  normalizarRut(rut ?? '')
    ?.split('-')[0]
    .slice(-4) ?? null;
