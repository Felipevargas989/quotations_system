import type { LateCheckout } from './late-checkout.repository';

// EL LATE CHECK-OUT (doc 28 §79): quedarse en la cabaña después de las 12:00
// cuesta la mitad de una noche con desayuno. Aquí, las cuentas y los textos
// fijos: el monto y el link no los escribe la IA.

export const HASTA = '18:00';
/** Lo que lee el huésped en su cuenta de Aloha. */
export const CARGO = `Late check-out hasta las ${HASTA}`;
/** Aloha contesta en segundos: pasado esto, quedó a medio camino. */
const COLGADO_MS = 120_000;

const pesos = (n: number | string) => `$${Number(n).toLocaleString('es-CL')}`;
const dia = (fecha: string) =>
  new Date(`${fecha}T00:00:00Z`)
    .toLocaleDateString('es-CL', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .replace(',', '');

/** Como se muestra: uno que se quedó cobrando hay que revisarlo. */
export const alDia = (late: LateCheckout): LateCheckout => ({
  ...late,
  monto: Number(late.monto),
  estado:
    late.estado === 'cobrando' &&
    Date.now() - Date.parse(late.cambio_en) > COLGADO_MS
      ? 'por_revisar'
      : late.estado,
});

export const soloDesayuno = (tarifa: string) =>
  /desayuno/i.test(tarifa) && !/almuerzo/i.test(tarifa);

/** La noche con desayuno en `get_pricing_calendar`. Sirve aunque la cabaña
 *  esté ocupada, que es lo normal: la ocupa este cliente. */
export const nocheConDesayuno = (
  visto: unknown,
  unidad: string,
): number | null => {
  type Precio = {
    rate_plan?: { label?: string };
    price?: { amount?: string; currency?: string };
  };
  const dias = (
    visto as {
      days?: { units?: { unit?: { id?: string }; rate_plans?: Precio[] }[] }[];
    } | null
  )?.days;
  const planes =
    dias?.[0]?.units?.find((u) => u.unit?.id === unidad)?.rate_plans ?? [];
  const p = planes.find((x) => soloDesayuno(x.rate_plan?.label ?? ''))?.price;
  const monto = Number(p?.amount);
  return p?.currency === 'CLP' && monto > 0 ? monto : null;
};

export const notaDelPedido = (monto: number) =>
  `Quiere late check-out hasta las ${HASTA} (${pesos(monto)}). Confírmalo en la tarjeta de su reserva.`;

export const avisoDeLink = (
  r: { nombre: string; salida: string },
  late: Pick<LateCheckout, 'monto' | 'link_pago'>,
) =>
  [
    `Listo, ${r.nombre}: el ${dia(r.salida)} pueden quedarse en la cabaña hasta las ${HASTA}. Son ${pesos(late.monto)}, con IVA.`,
    `Lo pagas en este link: ${late.link_pago ?? ''}`,
    'Cuando pagues, la confirmación puede demorar hasta 30 minutos. Te avisamos por aquí.',
  ].join('\n\n');

export const avisoDeRechazo = (r: { nombre: string; salida: string }) =>
  `${r.nombre}, el ${dia(r.salida)} no podemos dejarles la cabaña más tarde: la entregan a las 12:00. En el recinto pueden seguir hasta las 20:00, sin costo.`;

export const avisoDePagado = (
  r: { nombre: string; salida: string },
  late: Pick<LateCheckout, 'monto'>,
) =>
  `Recibimos tu pago de ${pesos(late.monto)}, ${r.nombre}. El ${dia(r.salida)} pueden quedarse en la cabaña hasta las ${HASTA}.`;

/** Lo que Bela sabe de él, junto a la reserva. */
export const lateParaBelia = (late: LateCheckout | null | undefined) => {
  const nada = { datos: {}, montos: [], enlaces: [] };
  if (!late) return nada;
  const { estado, monto, link_pago } = alDia(late);
  const lista = (
    situacion: string,
    mas: object = {},
    enlaces: string[] = [],
  ) => ({
    datos: { late_checkout: { situacion, valor: monto, ...mas } },
    montos: [monto],
    enlaces,
  });
  switch (estado) {
    case 'pedido':
    case 'cobrando':
    case 'por_revisar':
      return lista(
        'Lo pidió y recepción está viendo si se puede ese día. Todavía no está confirmado.',
      );
    case 'por_pagar':
      return lista(
        `Recepción lo confirmó hasta las ${HASTA}. Falta el pago, que todavía no aparece registrado.`,
        { como_pagar: link_pago },
        link_pago ? [link_pago] : [],
      );
    case 'pagado':
      return lista(`Pagado: pueden quedarse en la cabaña hasta las ${HASTA}.`);
    case 'rechazado':
      return lista(
        'Recepción ya le dijo que ese día no se puede: entrega la cabaña a las 12:00.',
      );
    default:
      return nada;
  }
};
