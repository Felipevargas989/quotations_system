// EL ESTADO DE UNA CABAÑA, EN UNA O DOS PALABRAS (doc 26 §7.4): el mismo
// para recepción y para quien emite, siempre en la misma columna y con el
// mismo color. «Falta pago → Falta boleta → Solicitada → Emitida».

const CHIPS = {
  falta_pago: {
    texto: "Falta pago",
    clase: "bg-amber-100 text-amber-800",
    detalle: "Todavía debe algo de la reserva.",
  },
  falta_boleta: {
    texto: "Falta boleta",
    clase: "bg-orange-100 text-orange-800",
    detalle: "Pagada y sin boleta ni factura.",
  },
  solicitada: {
    texto: "Solicitada",
    clase: "bg-blue-100 text-blue-800",
    detalle: "Recepción ya la pidió: falta emitirla.",
  },
  emitiendo: {
    texto: "Emitiendo",
    clase: "bg-blue-100 text-blue-800",
    detalle: "Se está enviando al SII.",
  },
  emitida: {
    texto: "Emitida",
    clase: "bg-emerald-100 text-emerald-800",
    detalle: "Su boleta o factura ya salió.",
  },
  pagada: {
    texto: "Pagada",
    clase: "bg-emerald-100 text-emerald-800",
    detalle: "No debe nada.",
  },
  canal: {
    texto: "Canal",
    clase: "bg-violet-100 text-violet-800",
    detalle: "La cobra el canal: no pasa por la caja.",
  },
  revisar: {
    texto: "Revisar",
    clase: "bg-red-100 text-red-800",
    detalle: "Se boleteó más de lo que hoy figura pagado.",
  },
} as const;

export type EstadoDeCabana = keyof typeof CHIPS;

export default function ChipDeCabana({
  estado,
  texto,
}: {
  readonly estado: EstadoDeCabana;
  /** En vez del de fábrica («Cobra Airbnb»). */
  readonly texto?: string;
}) {
  const c = CHIPS[estado];
  return (
    <span
      title={c.detalle}
      className={`inline-block max-w-full truncate rounded-full px-2.5 py-1 align-top text-xs font-semibold ${c.clase}`}
    >
      {texto ?? c.texto}
    </span>
  );
}
