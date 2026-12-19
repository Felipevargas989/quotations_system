/**
 * LA CAJA PROYECTADA (Felipe, 19-12-2026: «ya hay que conectar y proyectar
 * hacia adelante»). Une las dos mitades del panel: lo que costarán los
 * eventos agendados (Resultado) sale de la caja en su mes, y lo que deben
 * los clientes entra en el mes en que vence.
 *
 *   - Meses pasados: solo lo real. Flujo = cobrado − pagado. Lo que quedó
 *     sin cobrar en ellos ya está vencido y se cobra HOY: pasa al mes actual.
 *   - Mes actual: lo cobrado y lo pagado hasta hoy, más lo que vence este
 *     mes, más lo vencido de antes, menos lo que falta pagar de los eventos
 *     del mes (su costo menos lo ya pagado, nunca bajo cero).
 *   - Meses futuros: entra lo que vence; sale el costo de sus eventos.
 *   - Acumulado: el flujo sumado desde el mes actual. No es el saldo del
 *     banco (Eventia no lo conoce, ni los gastos generales): es cuánto
 *     suma o resta la operación de eventos desde hoy.
 */

export interface MesParaProyectar {
  monthKey: string; // "AAAA-M", mes desde 0, como el motor
  cobrado: number;
  porCobrar: number;
  costoProveedores: number;
  costoPersonal: number;
  pagadoProveedores: number;
  pagadoPersonal: number;
}

export type Tiempo = "pasado" | "actual" | "futuro";

export interface MesProyectado {
  monthKey: string;
  tiempo: Tiempo;
  /** Vencido de meses anteriores que se suma a este (solo el mes actual). */
  vencidoArrastrado: number;
  /** Lo que falta pagar de los eventos del mes (estimado). */
  porPagar: number;
  /** Entra − sale del mes. */
  flujo: number;
  /** Flujo sumado desde el mes actual; null en los meses pasados. */
  acumulado: number | null;
}

export const tiempoDe = (monthKey: string, hoy: Date = new Date()): Tiempo => {
  const [y, m] = monthKey.split("-").map(Number);
  const a = y * 12 + m;
  const h = hoy.getFullYear() * 12 + hoy.getMonth();
  return a < h ? "pasado" : a === h ? "actual" : "futuro";
};

export function proyectarCaja(
  meses: MesParaProyectar[],
  hoy: Date = new Date(),
): MesProyectado[] {
  const tiempos = meses.map((m) => tiempoDe(m.monthKey, hoy));
  const vencido = meses.reduce(
    (s, m, i) => s + (tiempos[i] === "pasado" ? m.porCobrar : 0),
    0,
  );
  let acumulado = 0;
  return meses.map((m, i) => {
    const tiempo = tiempos[i];
    if (tiempo === "pasado") {
      return {
        monthKey: m.monthKey,
        tiempo,
        vencidoArrastrado: 0,
        porPagar: 0,
        flujo: m.cobrado - m.pagadoProveedores - m.pagadoPersonal,
        acumulado: null,
      };
    }
    const porPagar =
      Math.max(0, m.costoProveedores - m.pagadoProveedores) +
      Math.max(0, m.costoPersonal - m.pagadoPersonal);
    const vencidoArrastrado = tiempo === "actual" ? vencido : 0;
    const flujo =
      m.cobrado +
      m.porCobrar +
      vencidoArrastrado -
      m.pagadoProveedores -
      m.pagadoPersonal -
      porPagar;
    acumulado += flujo;
    return {
      monthKey: m.monthKey,
      tiempo,
      vencidoArrastrado,
      porPagar,
      flujo,
      acumulado,
    };
  });
}
