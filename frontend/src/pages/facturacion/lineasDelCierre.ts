import { nombreDelMedio, type MedioDePago } from "../../constants/facturacion";
import type {
  CierreDeCaja,
  MovimientoDeCaja,
  PagoDeAlohaDelCierre,
} from "../../services/caja.service";
import { textoDeLosConceptos } from "./extrasDelPago";
import { diaYHora, hora } from "./horaDelCierre";
import { movimientosDe, TIPO } from "./tipoDeMovimiento";

// LA LISTA ÚNICA DEL CIERRE (doc 19 §9.90; Felipe, 27-12-2026: *"dos cajas
// pueden estar entregando la información duplicada"*). Puro: cada peso que
// contó Eventia sale una sola vez, en su medio de pago. La boleta y lo
// vendido son datos de la venta. Las líneas de un medio suman siempre lo que
// dice Eventia.

export type DocumentoDelCierre = CierreDeCaja["documentos"][number];

export interface LineaDelCierre {
  clave: string;
  titulo: string;
  detalle: string;
  /** Con signo: un retiro resta. */
  monto: number;
  /** Falso: está a la vista, pero no suma. */
  cuenta: boolean;
  /** Lo que se corrige al tocarla; sin nada, no se toca. */
  venta?: DocumentoDelCierre;
  cabana?: PagoDeAlohaDelCierre;
  movimiento?: MovimientoDeCaja;
}

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
const NOMBRE_DEL_TIPO: Record<number, string> = { 33: "Factura", 39: "Boleta" };
/** §9.45: lo que pidió recepción cuenta aunque no se haya emitido. */
const ESTADO: Record<string, string> = {
  solicitud_pendiente: "solicitada",
  solicitud_rechazada: "rechazada, no va al SII",
  solicitud_aprobada: "aprobada, por confirmar",
  por_confirmar: "por confirmar, todavía no cuenta",
};

/** «Boleta 45012», «Boleta solicitada». */
export const nombreDelDocumento = (d: DocumentoDelCierre) =>
  [
    NOMBRE_DEL_TIPO[d.tipo] ?? "Documento",
    d.folio,
    d.estado === "emitido" ? null : (ESTADO[d.estado] ?? d.estado),
  ]
    .filter(Boolean)
    .join(" ");

const juntar = (...xs: (string | null | undefined | false)[]) =>
  xs.filter(Boolean).join(" · ");
const parteDe = (partes: unknown, monto: number) =>
  !!partes && `parte de ${clp(monto)}`;

/** Las líneas de cada medio; en `sin_medio`, lo que hay que clasificar. */
export const lineasDelCierre = (
  c: CierreDeCaja,
): Record<MedioDePago | "sin_medio", LineaDelCierre[]> => {
  const todas: (LineaDelCierre & {
    medio: MedioDePago | "sin_medio";
    en: string;
  })[] = [];

  for (const p of c.pagos_de_aloha ?? []) {
    const boletas = c.documentos.filter((d) => d.pago_id === p.id);
    for (const x of p.partes ?? [p])
      todas.push({
        clave: `cabana-${p.id}-${x.medio}`,
        medio: x.medio === "tarjeta" ? "sin_medio" : x.medio,
        titulo: juntar(p.cabana ?? "Cabaña", p.huesped),
        detalle: juntar(
          parteDe(p.partes, p.monto),
          textoDeLosConceptos(p.conceptos, p.monto),
          boletas.map(nombreDelDocumento).join(", "),
          hora(p.registrado_en),
        ),
        monto: x.monto,
        cuenta: true,
        // El motor de antes no manda `cambios` ni deja corregir.
        cabana: p.cambios ? p : undefined,
        en: p.registrado_en,
      });
  }

  for (const d of c.documentos) {
    if (d.pago_id) continue;
    const cuenta =
      !d.de_aloha &&
      (d.estado === "emitido" || d.estado.startsWith("solicitud_"));
    const nombre = nombreDelDocumento(d);
    for (const x of d.partes ?? [{ medio: d.medio_de_pago, monto: d.total }])
      todas.push({
        clave: `venta-${d.solicitud_id ? "s" : "d"}${d.id}-${x.medio}`,
        medio: x.medio ?? "sin_medio",
        titulo: d.descripcion || nombre,
        detalle: juntar(
          parteDe(d.partes, d.total),
          !!d.descripcion && nombre,
          d.de_aloha && "de una cabaña: cuenta su pago, no la boleta",
          d.emitido_en && hora(d.emitido_en),
        ),
        monto: x.monto,
        cuenta,
        venta: d.de_aloha ? undefined : d,
        en: d.emitido_en ?? "",
      });
  }

  for (const m of movimientosDe(c))
    todas.push({
      clave: `movimiento-${m.id}`,
      medio: m.medio ?? "efectivo",
      titulo: m.motivo,
      detalle: juntar(
        m.de_evento ? "Pago de un evento" : TIPO[m.tipo].chip,
        m.despues_del_cierre ? diaYHora(m.creado_en) : hora(m.creado_en),
        m.creado_por_nombre,
        m.despues_del_cierre && "Después del cierre",
      ),
      monto: m.tipo === "ingreso" ? m.monto : -m.monto,
      cuenta: true,
      movimiento: m,
      en: m.creado_en,
    });

  todas.sort((a, b) => a.en.localeCompare(b.en));
  const de = (medio: MedioDePago | "sin_medio"): LineaDelCierre[] =>
    todas.filter((l) => l.medio === medio);
  const hayTarjetas = todas.some((l) => l.medio === "sin_medio" && l.cuenta);
  const conElResto = (medio: MedioDePago): LineaDelCierre[] => {
    const lineas = de(medio);
    if (medio === "efectivo")
      lineas.unshift({
        clave: "sencillo",
        titulo: "Sencillo con que abrió",
        detalle: "",
        monto: c.sencillo_inicial,
        cuenta: true,
      });
    // Aloha dice «tarjeta» sin decir cuál: el motor la reparte y esa parte
    // sale en una línea, para que la lista sume lo mismo que Eventia.
    const resto =
      (c.cuadre.lineas.find((l) => l.medio === medio)?.esperado ?? 0) -
      lineas.reduce((s, l) => s + (l.cuenta ? l.monto : 0), 0);
    if (resto !== 0)
      lineas.push({
        clave: `resto-${medio}`,
        titulo: hayTarjetas ? "Tarjetas sin clasificar" : "Otros, sin detalle",
        detalle: hayTarjetas ? "Están abajo, en «Sin medio de pago»" : "",
        monto: resto,
        cuenta: true,
      });
    return lineas;
  };
  return {
    efectivo: conElResto("efectivo"),
    debito: conElResto("debito"),
    credito: conElResto("credito"),
    transferencia: conElResto("transferencia"),
    sin_medio: de("sin_medio"),
  };
};

/** Todo lo que se corrigió, del primero al último, en palabras. */
export const cambiosDelCierre = (c: CierreDeCaja) => {
  const partes = (ps: { medio: string | null; monto: number }[]) =>
    ps
      .map(
        (p) =>
          `${p.medio === "tarjeta" ? "Tarjeta" : (nombreDelMedio(p.medio) ?? "Sin medio")} ${clp(p.monto)}`,
      )
      .join(" y ");
  const deLaVenta = (d?: DocumentoDelCierre) =>
    d ? nombreDelDocumento(d) : "Una venta";
  const lista: { en: string; por: string | null; texto: string }[] = [
    ...(c.validaciones ?? []).map((v) => ({
      en: v.en,
      por: v.por,
      texto:
        v.monto == null
          ? `${nombreDelMedio(v.medio)}: volvió a lo informado`
          : `${nombreDelMedio(v.medio)}: el total correcto es ${clp(v.monto)}${v.motivo ? ` (${v.motivo})` : ""}`,
    })),
    ...c.correcciones.map((x) => ({
      en: x.created_at,
      por: x.corregido_por_nombre,
      texto: `${deLaVenta(
        c.documentos.find((d) =>
          x.solicitud_id
            ? d.solicitud_id === x.solicitud_id
            : !d.solicitud_id && d.id === x.documento_id,
        ),
      )}: de ${nombreDelMedio(x.medio_antes) ?? "sin medio"} a ${nombreDelMedio(x.medio_despues)}`,
    })),
    ...c.documentos.flatMap((d) =>
      (d.cambios ?? []).map((x) => ({
        en: x.en,
        por: x.por,
        texto: `${deLaVenta(d)}: antes decía ${partes(x.antes)}`,
      })),
    ),
    ...(c.pagos_de_aloha ?? []).flatMap((p) =>
      (p.cambios ?? []).map((x) => ({
        en: x.en,
        por: x.por,
        texto: `${p.cabana ?? "Cabaña"}: antes decía ${partes(x.antes)}`,
      })),
    ),
    ...movimientosDe(c).flatMap((m) =>
      (m.cambios ?? []).map((x) => ({
        en: x.en,
        por: x.por,
        texto: `${m.motivo}: antes decía ${TIPO[x.antes.tipo].chip} ${clp(x.antes.monto)}${
          x.antes.tipo === "ingreso"
            ? ` en ${nombreDelMedio(x.antes.medio)}`
            : ""
        }, ${x.antes.motivo}`,
      })),
    ),
    ...(c.quitados ?? []).map((m) => ({
      en: m.quitado_en,
      por: m.quitado_por_nombre,
      texto: `Se quitó: ${TIPO[m.tipo].chip} ${clp(m.monto)}, ${m.motivo}`,
    })),
  ];
  return lista.sort((a, b) => a.en.localeCompare(b.en));
};
