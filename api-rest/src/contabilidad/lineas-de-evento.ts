import { computeMoney, type MoneySnapshot } from 'src/quotations/utils/money';

// LO QUE FALTA FACTURAR DE UN EVENTO, repartido en las líneas del negocio
// según los servicios de su cotización (doc 29 §3.5), sin base. Es la misma
// regla con que se reparten en Clay las facturas ya emitidas.

type Servicio = NonNullable<MoneySnapshot['fixed_services']>[number] & {
  codigo?: string | null;
  nombre?: string | null;
};
export type ServiciosDelEvento = {
  fixed_services?: Servicio[] | null;
  variable_services?:
    | {
        people?: number | null;
        day?: number | string | null;
        items?: Servicio[] | null;
      }[]
    | null;
};

/** Sin servicios con precio, la venta queda aquí. */
const SIN_SEPARAR = '4.01.01.01';
const ALIMENTACION = '4.01.01.08';
const CABANAS = '4.01.01.09';
const INTERMEDIACIONES = '4.01.01.10';
const SALONES_Y_OTROS = '4.01.01.11';

/** Los servicios fijos que hace otro: producción de Navidad, músicos,
 *  masajes, escenario, pantalla, fotos, decoración, juegos, transporte. */
const LOS_HACE_OTRO = new Set(
  (
    '41 44 45 52 55 71 96 97 98 157 176 202 204 206 207 208 209 222 224 225 ' +
    '226 227 228 229 230'
  ).split(' '),
);

const cuentaDelVariable = (nombre: string) =>
  /alojamiento|caba[ñn]a/i.test(nombre)
    ? CABANAS
    : /^(ticket diario|tour |piscina|tinaja|entrada)/i.test(nombre)
      ? SALONES_Y_OTROS
      : ALIMENTACION;

/** Los días del evento en que se sirve algo de comer. La caja sin día es del
 *  primero, como en el cotizador. */
export function diasConComida(
  fecha: string,
  hasta: string,
  servicios?: ServiciosDelEvento | null,
): string[] {
  const dias = new Set<string>();
  for (const caja of servicios?.variable_services ?? []) {
    const come = caja.items?.some(
      (s) => cuentaDelVariable((s.nombre ?? '').trim()) === ALIMENTACION,
    );
    if (!come) continue;
    const [a, m, d] = fecha.split('-').map(Number);
    const corrido = Math.max(1, Number(caja.day) || 1) - 1;
    const dia = new Date(Date.UTC(a, m - 1, d + corrido))
      .toISOString()
      .slice(0, 10);
    dias.add(dia < hasta ? dia : hasta);
  }
  return [...dias].sort();
}

/** Pesos enteros por cuenta; siempre suman el monto que se reparte. */
export function repartirEvento(
  monto: number,
  personas: number,
  servicios?: ServiciosDelEvento | null,
): Map<string, number> {
  const total = Math.round(monto);
  const pesos = new Map<string, number>();
  const sumar = (cuenta: string, items: MoneySnapshot) => {
    const x = computeMoney({ items, people_count: personas }).subtotalAmount;
    if (x > 0) pesos.set(cuenta, (pesos.get(cuenta) ?? 0) + x);
  };
  for (const caja of servicios?.variable_services ?? [])
    for (const s of caja.items ?? [])
      sumar(cuentaDelVariable((s.nombre ?? '').trim()), {
        variable_services: [{ people: caja.people, items: [s] }],
      });
  for (const s of servicios?.fixed_services ?? [])
    sumar(
      LOS_HACE_OTRO.has(s.codigo ?? '') ? INTERMEDIACIONES : SALONES_Y_OTROS,
      {
        fixed_services: [s],
      },
    );
  const suma = [...pesos.values()].reduce((s, x) => s + x, 0);
  if (!suma) return new Map([[SIN_SEPARAR, total]]);
  const partes = [...pesos]
    .map(([cuenta, x]): [string, number] => [
      cuenta,
      Math.round((total * x) / suma),
    ])
    .sort((a, b) => b[1] - a[1]);
  // El peso del redondeo va a la línea más grande.
  partes[0][1] += total - partes.reduce((s, [, x]) => s + x, 0);
  return new Map(partes);
}
