import type { Receptor } from "../../services/facturas.service";
import type { CobroDeCabana } from "../../services/cobros.service";

// LA BOLETA O FACTURA DE UNA CABAÑA, PEDIDA JUNTO CON EL PAGO (doc 26 §7.2;
// Felipe, 16-12-2026: *"registrar pago y solicitar documentos debería ser el
// mismo paso"*). Lo puro: de cuánto sale el documento y qué le falta.

export type TipoDeDte = "boleta" | "factura";

export interface DatosDelDocumento {
  tipo: TipoDeDte;
  correo: string;
  receptor: Receptor;
  /** Solo en otra moneda con abono previo: los pesos del documento. */
  pesos?: number;
}

/** Con lo que se cobra ahora, ¿los pesos del documento se escriben? Pasa en
 *  otra moneda con algo pagado antes: eso no está en pesos. */
export const pideLosPesos = (c: CobroDeCabana, cobrando: boolean) =>
  c.documento?.pide_monto === true ||
  (cobrando && c.moneda !== "CLP" && c.pagado_antes > 0);

/**
 * De cuánto sale el documento: todo lo pagado que aún no tiene uno, con lo
 * que se cobra ahora. La misma cuenta del motor (`conLoRegistrado`), que es
 * el que manda al pedirlo. Lo comprado en recepción (§7.3) se suma aparte:
 * no está en el total de Aloha.
 */
export const montoDelDocumento = (
  c: CobroDeCabana,
  cobrando: number,
  comprando = 0,
): number => {
  const d = c.documento;
  if (!d) return 0;
  if (cobrando + comprando <= 0) return d.por_pedir;
  const aparte = c.aparte ?? 0;
  const deLaReserva = c.registrado - aparte + cobrando;
  const pagado =
    c.moneda === "CLP"
      ? Math.max(
          d.pagado - aparte,
          Math.min(c.total, c.pagado_antes + deLaReserva),
        ) +
        aparte +
        comprando
      : deLaReserva + aparte + comprando;
  return Math.max(0, pagado - d.boleteado);
};

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** El correo al que va: en la factura, el primero del receptor. */
export const correoDe = (d: DatosDelDocumento) =>
  d.tipo === "factura"
    ? ((d.receptor.correo ?? "").split(/[,;\s]+/).find(Boolean) ?? "")
    : d.correo.trim();

/** Lo que falta para pedirlo; nulo si está completo. */
export const faltaDelDocumento = (
  d: DatosDelDocumento,
  conPesos: boolean,
): string | null => {
  if (conPesos && !d.pesos) return "Falta el monto del documento en pesos";
  const r = d.receptor;
  if (
    d.tipo === "factura" &&
    ![r.rut, r.razon_social, r.giro, r.direccion, r.comuna].every((x) =>
      x?.trim(),
    )
  )
    return "Faltan datos de la factura";
  const correo = correoDe(d);
  if (!correo)
    return d.tipo === "factura"
      ? "Falta el correo para la factura"
      : "Falta el correo del huésped";
  return CORREO.test(correo) ? null : "Ese correo no es válido";
};

/** Cómo va el documento, para el botón o el chip de la fila. */
export const estadoDelDocumento = (
  c: CobroDeCabana,
): "por_pedir" | "solicitada" | "emitida" | null => {
  const d = c.documento;
  if (!d) return null;
  if (d.en_camino) return "solicitada";
  if (d.por_pedir > 0 || d.pide_monto) return "por_pedir";
  return d.boleteado > 0 ? "emitida" : null;
};

export const nombreDelDte = (tipo: number | null | undefined) =>
  tipo === 33 ? "Factura" : "Boleta";
