import type { Asignacion } from "../../types/people.types";
import { horasTrabajadas } from "../../components/inputs/HoraInput";
import { costoDeLaGente } from "./eventosDeLaSabana";

// EL PLAN DEL DÍA POR CARGO (Felipe, 10-12-2026, doc 10 §25)
//
// «Mantener siempre junto a cocina y garzón, que es lo más jodido. Y aseo,
// al final mantención». La gente del día ya no va en bloques de eventos,
// planta y staff: va toda junta por CARGO, y el evento es una etiqueta
// chica en cada fila. Acá vive lo que se puede probar sin pantalla:
// agrupar, ordenar los cargos, ordenar dentro del cargo, la cobertura
// sumada entre los eventos y el costo por evento.

/** Cuántos se necesitan de cada cargo ese día, por evento. Lleva el
 *  nombre además del número: un cargo con NADIE puesto no tiene de
 *  dónde sacarlo, y es justo el que hay que gritar. */
export interface CupoDelDia {
  readonly cargo: string;
  readonly necesita: number;
}
/** clave `${quotationId}|${cargoId}` → el cupo de ese día. */
export type Cobertura = ReadonlyMap<string, CupoDelDia>;

const sinTildes = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** El lugar del cargo en la lista (Felipe, 14-12-2026): cocina y, bajo
 *  ella, desconches; garzón y, bajo él, aseo; el resto; y administración
 *  con recepción y mantención. Por inclusión, para que «Ayudante de cocina» o «Garzón
 *  extra» queden junto a los suyos. */
export const lugarDelCargo = (cargo: string): number => {
  const c = sinTildes(cargo);
  if (c.includes("cocina")) return 0;
  if (c.includes("desconch")) return 1;
  if (c.includes("garz")) return 2;
  if (c.includes("aseo")) return 3;
  if (c.includes("administra")) return 5;
  if (c.includes("recepci")) return 6;
  if (c.includes("manten")) return 7;
  return 4;
};

/** Por su lugar; a igual lugar (el resto), por abecedario. */
export const compararCargos = (a: string, b: string): number =>
  lugarDelCargo(a) - lugarDelCargo(b) || a.localeCompare(b, "es");

/** Dentro del cargo: por hora de entrada (sin hora, al final); a igual
 *  hora, por nombre; la silla vacía, al final de todo. */
export const compararJornadas = (
  a: Pick<Asignacion, "person_id" | "starts_at" | "people">,
  b: Pick<Asignacion, "person_id" | "starts_at" | "people">,
): number => {
  const va = a.person_id == null ? 1 : 0;
  const vb = b.person_id == null ? 1 : 0;
  if (va !== vb) return va - vb;
  const ha = a.starts_at?.slice(0, 5) ?? "99:99";
  const hb = b.starts_at?.slice(0, 5) ?? "99:99";
  if (ha !== hb) return ha < hb ? -1 : 1;
  return (a.people?.name ?? "").localeCompare(b.people?.name ?? "", "es");
};

export const horasDe = (a: Asignacion): number =>
  horasTrabajadas(
    a.starts_at?.slice(0, 5) ?? null,
    a.ends_at?.slice(0, 5) ?? null,
    a.break_minutes,
  ) ?? 0;

export const nombreDelCargo = (a: Asignacion): string =>
  a.management_resources?.name ?? "Sin cargo";

export interface GrupoDeCargo {
  readonly cargo: string;
  /** Ya ordenada: por hora, por nombre, la silla vacía al final. */
  readonly gente: readonly Asignacion[];
  /** Personas con nombre (alguien con dos turnos cuenta una vez). */
  readonly personas: number;
  readonly horas: number;
  readonly costo: number;
  /** Lo que piden TODOS los eventos del día; undefined si ninguno lo pide. */
  readonly necesita?: number;
  /** La gente con nombre de este cargo puesta en los eventos del día. */
  readonly sentados: number;
  /** Los eventos que piden este cargo y no tienen a nadie de él. */
  readonly sinNadie: readonly string[];
}

/** La gente del día agrupada por cargo, en el orden de Felipe. Con
 *  `cobertura`, cada grupo suma lo que piden los eventos del día
 *  (`eventos`) y un cargo pedido sin nadie igual aparece. */
export function agruparPorCargo(
  gente: readonly Asignacion[],
  cobertura?: Cobertura,
  eventos: readonly string[] = [],
): GrupoDeCargo[] {
  const porCargo = new Map<string, Asignacion[]>();
  for (const a of gente) {
    const k = nombreDelCargo(a);
    if (!porCargo.has(k)) porCargo.set(k, []);
    porCargo.get(k)!.push(a);
  }
  const necesita = new Map<string, number>();
  const pedidoPor = new Map<string, string[]>();
  if (cobertura) {
    for (const [clave, cupo] of cobertura) {
      const q = clave.split("|")[0];
      if (!eventos.includes(q)) continue;
      necesita.set(cupo.cargo, (necesita.get(cupo.cargo) ?? 0) + cupo.necesita);
      pedidoPor.set(cupo.cargo, [...(pedidoPor.get(cupo.cargo) ?? []), q]);
      if (!porCargo.has(cupo.cargo)) porCargo.set(cupo.cargo, []);
    }
  }
  return [...porCargo.entries()]
    .sort(([a], [b]) => compararCargos(a, b))
    .map(([cargo, lista]) => {
      const conNombre = lista.filter((a) => a.person_id != null);
      const enEventos = (q: string) =>
        lista.some(
          (a) => a.quotation_id !== null && String(a.quotation_id) === q,
        );
      return {
        cargo,
        gente: [...lista].sort(compararJornadas),
        personas: new Set(conNombre.map((a) => a.person_id)).size,
        horas: conNombre.reduce((t, a) => t + horasDe(a), 0),
        costo: costoDeLaGente(lista),
        necesita: necesita.get(cargo),
        // "n de m" cuenta a la gente con nombre: la silla vacía es la que
        // falta, no una persona más.
        sentados: conNombre.filter(
          (a) =>
            a.quotation_id !== null && eventos.includes(String(a.quotation_id)),
        ).length,
        sinNadie: (pedidoPor.get(cargo) ?? []).filter((q) => !enEventos(q)),
      };
    });
}

export interface CostoDeEvento {
  /** El id del evento; null = la gente sin evento. */
  readonly id: string | null;
  readonly monto: number;
}

/** Lo que cuesta cada evento del día (en el orden de `eventos`) y lo que
 *  cuesta la gente sin evento; solo lo que suma más de $0. */
export function costoPorEvento(
  gente: readonly Asignacion[],
  eventos: readonly string[],
): CostoDeEvento[] {
  const salida: CostoDeEvento[] = eventos
    .map((id) => ({
      id,
      monto: costoDeLaGente(
        gente.filter(
          (a) => a.quotation_id !== null && String(a.quotation_id) === id,
        ),
      ),
    }))
    .filter((c) => c.monto > 0);
  const sinEvento = costoDeLaGente(
    gente.filter((a) => a.quotation_id === null),
  );
  if (sinEvento > 0) salida.push({ id: null, monto: sinEvento });
  return salida;
}
