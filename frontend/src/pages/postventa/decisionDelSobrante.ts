import type { DecisionDelSobrante } from "../../services/payments.service";

/**
 * Lo que eligió la persona en «Sobran $…» de la varita (caso 353, doc 14)
 * y lo que va al motor. Aparte de `SobranteDeLaVarita` para que el
 * componente solo exporte componentes.
 */
export interface EleccionDelSobrante {
  destino: "reembolso" | "adicional";
  devuelto: boolean;
  fecha: string;
  medio: string;
}

/** Con lo que parte la pregunta: «Se devuelve», todavía no, Transferencia. */
export const eleccionInicial = (hoy: string): EleccionDelSobrante => ({
  destino: "reembolso",
  devuelto: false,
  fecha: hoy,
  medio: "Transferencia",
});

/** Lo que va al motor; null si falta algo (la fecha o el medio). */
export const decisionDe = (
  porDecidir: number,
  e: EleccionDelSobrante,
): DecisionDelSobrante | null => {
  if (e.destino === "adicional") {
    return { monto: porDecidir, destino: "adicional" };
  }
  if (!e.devuelto) return { monto: porDecidir, destino: "reembolso" };
  if (!e.fecha || !e.medio) return null;
  return {
    monto: porDecidir,
    destino: "reembolso",
    devuelto: { fecha: e.fecha, medio: e.medio },
  };
};
