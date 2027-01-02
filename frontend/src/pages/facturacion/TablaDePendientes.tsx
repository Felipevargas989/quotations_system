import { useState, type ReactNode } from "react";
import ConfirmInline from "../../components/ConfirmInline";
import { CLASE_TABLA } from "./CajaDePendientes";
import {
  MOTIVOS_DE_NO_EMITIR,
  type MotivoDeNoEmitir,
} from "./motivosDeNoEmitir";

// LAS MISMAS SEIS COLUMNAS EN EVENTOS, CABAÑAS Y RECEPCIÓN (doc 19 §9.82).
// Felipe, 10-12-2026: *"veamos si podemos unificar las columnas de las tres
// pestañas para que tengan relación"*. Cada pestaña llena las mismas seis,
// en el mismo orden y con el mismo ancho:
//
// | Columna | Eventos            | Cabañas                  | Recepción                |
// |---------|--------------------|--------------------------|--------------------------|
// | Fecha   | del evento         | la estadía               | cuándo se pidió          |
// | Qué     | evento y N°        | reserva y cabaña         | documento y lo vendido   |
// | Cliente | cliente            | huésped y su correo      | quién la pidió y correo  |
// | Estado  | Pendiente/Parcial  | Check-in/Revisar/…       | Pendiente                |
// | Total   | queda · emitido    | por boletear · pagado    | total · medio de pago    |
// | Acción  | No emitir          | No emitir                | No emitir                |
//
// Nada se parte en dos líneas: lo que no cabe termina en «…» y se lee
// entero con el mouse.

/** La tabla de las tres: ancho fijo, para que nada se mueva al preguntar. */
export const CLASE_TABLA_DE_PENDIENTES = `${CLASE_TABLA} min-w-[60rem] table-fixed`;

/** Una celda de las tres, arriba. */
export const CELDA = "px-2 py-2 align-top";
/** La línea chica de debajo, siempre en una línea. */
export const DEBAJO = "block truncate text-xs text-gray-500";

/** El ancho de cada columna y sus títulos, iguales en las tres. */
export function CabeceraDePendientes({
  casilla = null,
}: {
  /** La casilla de «Marcar todas», si la hay. */
  readonly casilla?: ReactNode;
}) {
  return (
    <>
      <colgroup>
        <col className="w-9" />
        <col className="w-32" />
        <col />
        <col className="w-56" />
        <col className="w-32" />
        <col className="w-64" />
        <col className="w-32" />
      </colgroup>
      <thead>
        <tr className="text-left">
          <th className="pl-3">{casilla}</th>
          <th className="px-2">Fecha</th>
          <th className="px-2">Qué</th>
          <th className="px-2">Cliente</th>
          <th className="px-2">Estado</th>
          <th className="px-2 text-right">Total</th>
          <th className="px-2 pr-3 text-right">Acción</th>
        </tr>
      </thead>
    </>
  );
}

/** Dos líneas en una celda: arriba lo principal y abajo el detalle chico. */
export function DosLineas({
  arriba,
  abajo,
  claseArriba = "text-gray-900",
  tituloArriba,
  tituloAbajo,
}: {
  readonly arriba: ReactNode;
  readonly abajo?: ReactNode;
  readonly claseArriba?: string;
  readonly tituloArriba?: string;
  readonly tituloAbajo?: string;
}) {
  return (
    <>
      <span title={tituloArriba} className={`block truncate ${claseArriba}`}>
        {arriba}
      </span>
      {abajo != null && abajo !== "" && (
        <span title={tituloAbajo} className={DEBAJO}>
          {abajo}
        </span>
      )}
    </>
  );
}

/** «Total»: el monto en negrita y, debajo, siempre su detalle. */
export function CeldaDeTotal({
  monto,
  detalle,
}: {
  readonly monto: string;
  readonly detalle: string;
}) {
  return (
    <td className={`${CELDA} text-right`}>
      <span className="block whitespace-nowrap font-semibold text-gray-900">
        {monto}
      </span>
      <span title={detalle} className={`${DEBAJO} whitespace-nowrap`}>
        {detalle}
      </span>
    </td>
  );
}

// «NO EMITIR»: UN SOLO BOTÓN DE FILA EN LAS TRES (§9.82). Felipe: *"ponemos
// todo en acción, en recepción, cabañas y eventos, el nombre rechazar, o le
// ponemos a todo ya está facturado"*. El botón es el mismo; el porqué se
// elige de una lista corta antes de confirmar.

/** El botón de la columna «Acción». */
export function BotonNoEmitir({
  onClick,
  disabled = false,
}: {
  readonly onClick: () => void;
  readonly disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="whitespace-nowrap rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
    >
      No emitir
    </button>
  );
}

// Con varios motivos se está rechazando una solicitud de recepción, y cada
// motivo termina distinto: la confirmación dice qué pasa (Felipe, 18-12-2026:
// «¿cómo debería funcionar?»).
const CONFIRMACION_DE_RECHAZO: Record<
  MotivoDeNoEmitir,
  { readonly pregunta: string; readonly si: string }
> = {
  "Ya está facturado": {
    pregunta: "¿Sacar de la lista? Queda como nota de venta.",
    si: "Sí, sacar",
  },
  "Está repetida": {
    pregunta: "¿Rechazar? Recepción verá que estaba repetida.",
    si: "Sí, rechazar",
  },
  "Tiene un error": {
    pregunta: "¿Devolver a recepción para que la corrija?",
    si: "Sí, devolver",
  },
};

/** Lo mismo, de todo lo marcado (§9.92). */
const CONFIRMACION_DE_VARIAS: Record<MotivoDeNoEmitir, (n: number) => string> =
  {
    "Ya está facturado": (n) =>
      `¿Sacar ${n} de la lista? Quedan como notas de venta.`,
    "Está repetida": (n) =>
      `¿Rechazar ${n}? Recepción verá que estaban repetidas.`,
    "Tiene un error": (n) => `¿Devolver ${n} a recepción para que las corrija?`,
  };

/**
 * La pregunta, en una línea bajo la fila. Con un solo motivo, una sola
 * pregunta: «¿Sacar de la lista porque ya está facturado?» Sí, sacar · No.
 * Con varios (una solicitud de recepción): «¿Por qué no se emite?», el
 * motivo y la confirmación de lo que pasa con ese motivo.
 */
export function PreguntaDeNoEmitir({
  motivos = MOTIVOS_DE_NO_EMITIR,
  cuantas = 1,
  ocupado = false,
  onSi,
  onNo,
}: {
  readonly motivos?: readonly MotivoDeNoEmitir[];
  readonly cuantas?: number;
  readonly ocupado?: boolean;
  readonly onSi: (motivo: MotivoDeNoEmitir) => void;
  readonly onNo: () => void;
}) {
  const [motivo, setMotivo] = useState<MotivoDeNoEmitir | null>(
    motivos.length === 1 ? motivos[0] : null,
  );
  // Con un solo motivo, una sola pregunta (Felipe, 18-12-2026: «no
  // entiendo estas preguntas», cuando salían «¿Por qué?» y «¿No emitir?»
  // juntas y el único motivo parecía un botón).
  if (motivos.length === 1) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
        <ConfirmInline
          question={
            cuantas > 1
              ? `¿Sacar ${cuantas} de la lista porque ya se facturaron?`
              : `¿Sacar de la lista porque ${motivos[0].toLowerCase()}?`
          }
          yesLabel="Sí, sacar"
          tono="normal"
          busy={ocupado}
          onYes={() => onSi(motivos[0])}
          onNo={onNo}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
      <span className="font-medium text-gray-700">
        {cuantas > 1 ? "¿Por qué no se emiten?" : "¿Por qué no se emite?"}
      </span>
      <span
        role="radiogroup"
        aria-label="Por qué no se emite"
        className="inline-flex gap-1"
      >
        {motivos.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={motivo === m}
            onClick={() => setMotivo(m)}
            className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 font-semibold ${
              motivo === m
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {m}
          </button>
        ))}
      </span>
      {motivo ? (
        <ConfirmInline
          question={
            cuantas > 1
              ? CONFIRMACION_DE_VARIAS[motivo](cuantas)
              : CONFIRMACION_DE_RECHAZO[motivo].pregunta
          }
          yesLabel={CONFIRMACION_DE_RECHAZO[motivo].si}
          tono="normal"
          busy={ocupado}
          onYes={() => onSi(motivo)}
          onNo={onNo}
        />
      ) : (
        <button
          type="button"
          onClick={onNo}
          className="rounded-lg bg-gray-100 px-2.5 py-1 font-semibold text-gray-600 hover:bg-gray-200"
        >
          No
        </button>
      )}
    </div>
  );
}

/** La fila de la pregunta, a lo ancho de las siete columnas. */
export function FilaDeLaPregunta({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={7} className="px-3 pb-2.5">
        {children}
      </td>
    </tr>
  );
}
