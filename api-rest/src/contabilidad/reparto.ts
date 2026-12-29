import type { LineaDelDetalle } from './contabilidad.repository';

// EL HOSPEDAJE POR CABAÑA Y EL STAFF POR CARGO (doc 29 §3.4), sin base. Los
// libros mandan en el total de cada mes; las reservas y los turnos solo dicen
// cómo se reparte. Lo que no se puede asignar se muestra, no se esconde.

export type ReservaParaRepartir = {
  llegada: string | null;
  estado: string | null;
  /** «Cabaña para 4 personas». */
  cabana: string | null;
  numero: string | null;
  noches: number | null;
  total: number;
  moneda: string;
};

/** Las reservas de antes se cargaron juntas a Aloha, que las puso en la
 *  primera cabaña libre: su tipo es cierto, su número no. */
const NUMERO_DESDE = '2026-12-01';

const VALE = ['confirmed', 'checked_in', 'checked_out'];

const sumarEn = <K>(m: Map<K, number>, k: K, v: number) =>
  m.set(k, (m.get(k) ?? 0) + v);

export function porCabana(
  lineas: readonly LineaDelDetalle[],
  reservas: readonly ReservaParaRepartir[],
): LineaDelDetalle[] {
  const validas = reservas.filter(
    (r) => r.llegada && VALE.includes(r.estado ?? ''),
  );
  // Una reserva en dólares no trae pesos: pesa sus noches al valor promedio
  // de las demás de su tipo.
  const enPesos = validas.filter((r) => r.moneda === 'CLP' && r.total > 1);
  const porNoche = (cabana: string | null) => {
    const iguales = enPesos.filter((r) => r.cabana === cabana);
    const noches = iguales.reduce((s, r) => s + (r.noches ?? 0), 0);
    return noches ? iguales.reduce((s, r) => s + r.total, 0) / noches : 0;
  };
  const pesos = new Map<string, Map<string, number>>();
  const cabanas = new Map<string, { nombre: string; dentro: string }>();
  for (const r of validas) {
    const peso =
      r.moneda === 'CLP'
        ? r.total > 1
          ? r.total
          : 0
        : (r.noches ?? 0) * porNoche(r.cabana);
    if (!peso) continue;
    const cabe = /para\s+(\d+)/i.exec(r.cabana ?? '')?.[1];
    const dentro = cabe ? `Cabañas para ${cabe}` : 'Otras cabañas';
    const llegada = r.llegada as string;
    const nombre =
      r.numero && llegada >= NUMERO_DESDE ? `Cabaña ${r.numero}` : 'Sin número';
    const clave = `${dentro}/${nombre}`;
    cabanas.set(clave, { nombre, dentro });
    const mes = llegada.slice(0, 7);
    const delMes = pesos.get(mes) ?? new Map<string, number>();
    sumarEn(delMes, clave, peso);
    pesos.set(mes, delMes);
  }
  const salida: LineaDelDetalle[] = [];
  for (const { mes, monto, proyectado } of lineas) {
    const delMes = pesos.get(mes);
    if (!delMes) {
      salida.push({ nombre: 'Sin cabaña', mes, monto, proyectado });
      continue;
    }
    const total = [...delMes.values()].reduce((s, x) => s + x, 0);
    for (const [clave, peso] of delMes)
      salida.push({
        ...(cabanas.get(clave) as { nombre: string; dentro: string }),
        mes,
        monto: (Number(monto) * peso) / total,
        proyectado,
      });
  }
  return juntar(salida);
}

export type PagoAlStaff = {
  nombre: string;
  rut: string | null;
  mes: string;
  monto: number;
};
export type PersonaDelStaff = {
  id: number;
  nombre: string;
  rut: string | null;
  cargo: string | null;
};
export type TurnoPagado = { persona: number; cargo: string; monto: number };

export const SIN_CARGO = 'Sin cargo';
const POR_ASIGNAR = 'Por asignar';

/** «11.111.111-1», «11111111-1» y «11111111» son el mismo RUT. */
const cuerpoDelRut = (rut: string | null): string => {
  const [cuerpo] = (rut ?? '').replace(/\./g, '').trim().split('-');
  return cuerpo.replace(/\D/g, '').replace(/^0+/, '');
};
/** Sin tildes ni el «202601» con que partían las nóminas de enero. */
const palabras = (nombre: string): string[] =>
  nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((p) => p.length > 1);

export function porCargo(
  pagos: readonly PagoAlStaff[],
  proyectadas: readonly LineaDelDetalle[],
  personas: readonly PersonaDelStaff[],
  turnos: readonly TurnoPagado[],
): LineaDelDetalle[] {
  const porRut = new Map(
    personas.flatMap((p) => {
      const rut = cuerpoDelRut(p.rut);
      return rut ? [[rut, p] as const] : [];
    }),
  );
  const conPalabras = personas.map((p) => ({ p, son: palabras(p.nombre) }));
  const quien = ({ rut, nombre }: PagoAlStaff) => {
    const suRut =
      cuerpoDelRut(rut) ||
      cuerpoDelRut(/RUT\s+([\d.]+)/i.exec(nombre)?.[1] ?? null);
    const exacta = suRut ? porRut.get(suRut) : undefined;
    if (exacta) return exacta;
    const suyas = palabras(nombre);
    const calzan = conPalabras.filter(({ p, son }) => {
      // Con dos RUT distintos no es la misma persona, aunque se llamen igual.
      if (suRut && cuerpoDelRut(p.rut)) return false;
      const [corto, largo] =
        son.length < suyas.length ? [son, suyas] : [suyas, son];
      return corto.length > 1 && corto.every((w) => largo.includes(w));
    });
    return calzan.length === 1 ? calzan[0].p : undefined;
  };
  const cargos = new Map<number, Map<string, number>>();
  for (const t of turnos) {
    if (!(t.monto > 0)) continue;
    const suyos = cargos.get(t.persona) ?? new Map<string, number>();
    sumarEn(suyos, t.cargo, t.monto);
    cargos.set(t.persona, suyos);
  }
  const salida: LineaDelDetalle[] = proyectadas.map((l) => ({
    ...l,
    nombre: POR_ASIGNAR,
  }));
  for (const pago of pagos) {
    const persona = quien(pago);
    // Quien hizo más de un cargo se reparte según lo que ganó en cada uno.
    const suyos = persona && cargos.get(persona.id);
    const reparte = suyos ?? new Map([[persona?.cargo || SIN_CARGO, 1]]);
    const total = [...reparte.values()].reduce((s, x) => s + x, 0);
    for (const [cargo, peso] of reparte)
      salida.push({
        nombre: cargo,
        mes: pago.mes,
        monto: (pago.monto * peso) / total,
        proyectado: false,
      });
  }
  return juntar(salida);
}

/** Una fila por nombre, mes y si es proyectado. */
function juntar(lineas: readonly LineaDelDetalle[]): LineaDelDetalle[] {
  const juntas = new Map<string, LineaDelDetalle>();
  for (const l of lineas) {
    const clave = [l.dentro, l.nombre, l.mes, l.proyectado].join('|');
    const ya = juntas.get(clave);
    if (ya) ya.monto += Number(l.monto);
    else juntas.set(clave, { ...l, monto: Number(l.monto) });
  }
  return [...juntas.values()];
}
