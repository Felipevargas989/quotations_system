import { useEffect, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  aprobarEnElBanco,
  seleccionarEnElBanco,
} from "../../services/people.service";
import type { NominaDetalle } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { nombreBanco } from "../../utils/bancos";
import { formatearRut } from "../../utils/rut";
import DesgloseDePago from "./DesgloseDePago";
import { estadoDelPago } from "./estadoDelPago";
import type { PorPersona } from "./porPersona";

/**
 * EL PAGO SIGUE AL BANCO (doc 10 §22, 05-12-2026).
 *
 * Santander Office Banking paga en dos tiempos: se SELECCIONA cada
 * transferencia y después se aprueban hasta 20 juntas con Santander Pass.
 * Antes «Ya la pagué» daba por pagada a la persona al seleccionarla, y
 * cuando el banco se caía antes de aprobar quedaba gente pagada en
 * Eventia que no recibió nada (Nómina 05-12-2026: 7 personas).
 *
 * Ahora: «Seleccionada en el banco» la deja seleccionada y pasa a la
 * siguiente; «Pagos procesados» paga a todas las seleccionadas de una
 * vez; «Se cayó el banco» las devuelve a pendiente.
 */

/** El tope de Santander por aprobación: avisa, no bloquea. */
export const TOPE_DEL_BANCO = 20;

const fichasDe = (lineas: readonly PorPersona[]) =>
  lineas.flatMap((p) => p.personIds);

/**
 * LOS BOTONES DEL GRUPO SELECCIONADO, la misma pieza en el pie del pago
 * uno a uno y en la cabecera de la nómina abierta (Felipe, 05-12: «que no
 * se junten tantas cajas»). Una sola acción, un solo nombre en los dos
 * lugares: «Pagos procesados · N» paga a todas las seleccionadas y «Se
 * cayó el banco» las devuelve a pendiente. Cada pregunta reemplaza a la
 * fila de su botón. `children` es el botón propio de cada lugar.
 *
 * `apilado` (el pie del pago uno a uno, 05-12-2026). Los tres no cabían
 * a lo ancho del modal (el azul se salía de la tarjeta), y Felipe pidió:
 * *«deja el botón azul de abajo que diga pagos procesados y el verde de
 * arriba para marcar como seleccionado»*. Arriba, «Se cayó el banco» a la
 * izquierda y el verde de `children` (seleccionar y avanzar) a la
 * derecha; abajo, a todo el ancho, el azul «Pagos procesados». Cada uno
 * queda SIEMPRE en su lugar mientras se recorre: sin seleccionadas el
 * azul se apaga, no desaparece ni salta.
 *
 * LA PREGUNTA SALE DONDE SE APRETÓ (Felipe, 05-12, en el lab: la de «Se
 * cayó el banco» le salía arriba del verde, *«¿no podría ser ahí
 * mismo…?»*). En el pie, la de «Se cayó» ocupa su fila desde la
 * izquierda, donde estaba el botón rojo; el verde no cabe al lado y
 * vuelve al contestar. En la cabecera, la pregunta queda a la izquierda,
 * donde estaban los dos botones, y el botón propio sigue a la derecha.
 */
export function BotonesDelBanco({
  nominaId,
  seleccionadas,
  onCambio,
  apilado = false,
  children,
}: {
  readonly nominaId: number;
  readonly seleccionadas: readonly PorPersona[];
  readonly onCambio: () => Promise<unknown>;
  readonly apilado?: boolean;
  readonly children?: ReactNode;
}) {
  const [pregunta, setPregunta] = useState<"aprobar" | "cayo" | null>(null);
  const n = seleccionadas.length;

  const aprobar = useMutation({
    mutationFn: () => aprobarEnElBanco(nominaId, fichasDe(seleccionadas)),
    onSuccess: async (r) => {
      setPregunta(null);
      await onCambio();
      toast.success(
        r.pagadas === 1 ? "1 persona pagada" : `${r.pagadas} personas pagadas`,
      );
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  const seCayo = useMutation({
    mutationFn: () =>
      seleccionarEnElBanco(nominaId, fichasDe(seleccionadas), false),
    onSuccess: async (r) => {
      setPregunta(null);
      await onCambio();
      toast.success(
        r.personas === 1
          ? "1 persona volvió a pendiente"
          : `${r.personas} personas volvieron a pendiente`,
      );
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  const confirmar = pregunta && (
    <ConfirmInline
      question={
        pregunta === "aprobar"
          ? n === 1
            ? "¿El pago quedó procesado en el banco?"
            : `¿Los ${String(n)} pagos quedaron procesados en el banco?`
          : n === 1
            ? "¿Devolver la seleccionada a pendiente?"
            : `¿Devolver las ${String(n)} a pendiente?`
      }
      yesLabel={
        pregunta === "aprobar"
          ? n === 1
            ? "Sí, procesado"
            : "Sí, procesados"
          : "Sí, devolver"
      }
      tono={pregunta === "aprobar" ? "exito" : "peligro"}
      busy={aprobar.isPending || seCayo.isPending}
      onYes={() =>
        pregunta === "aprobar" ? aprobar.mutate() : seCayo.mutate()
      }
      onNo={() => setPregunta(null)}
    />
  );

  const botonSeCayo = n > 0 && (
    <button
      type="button"
      onClick={() => setPregunta("cayo")}
      className="whitespace-nowrap px-2 py-2 text-sm font-medium text-red-700 hover:text-red-800"
    >
      Se cayó el banco
    </button>
  );

  if (apilado) {
    return (
      <div className="flex w-full flex-col gap-2">
        <div className="flex min-h-[2.375rem] items-center justify-between gap-2">
          {pregunta === "cayo" ? (
            <span className="pl-2">{confirmar}</span>
          ) : (
            <>
              {botonSeCayo || <span />}
              {children}
            </>
          )}
        </div>
        {pregunta === "aprobar" ? (
          <div className="flex min-h-[2.25rem] items-center justify-end">
            {confirmar}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setPregunta("aprobar")}
            disabled={n === 0}
            className="w-full whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:hover:bg-blue-600"
          >
            Pagos procesados{n > 0 ? ` · ${String(n)}` : ""}
          </button>
        )}
      </div>
    );
  }

  // La cabecera de la nómina: una fila. La pregunta toma el lugar de los
  // dos botones, a la izquierda, y el botón propio sigue a la derecha.
  return (
    <div className="flex w-full items-center gap-2">
      {pregunta ? confirmar : botonSeCayo}
      {!pregunta && n > 0 && (
        <button
          type="button"
          onClick={() => setPregunta("aprobar")}
          className="whitespace-nowrap rounded-lg border border-emerald-600 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
        >
          Pagos procesados · {n}
        </button>
      )}
      <span className="flex-1" />
      {children}
    </div>
  );
}

/** EL PAGO: una persona a la vez, con el DETALLE de qué se le paga
 *  —fecha, evento o staff, jornadas aparte de propinas— y el total.
 *  Recorre solo las PENDIENTES: la seleccionada sale del recorrido igual
 *  que antes salía la pagada, y queda contada arriba. */
export default function PagoUnoAUno({
  nomina,
  porPersona,
  nombreEvento,
  onCambio,
  onCerrar,
}: {
  readonly nomina: NominaDetalle;
  readonly porPersona: PorPersona[];
  readonly nombreEvento: (qid: string | null) => string;
  readonly onCambio: () => Promise<unknown>;
  readonly onCerrar: () => void;
}) {
  const pendientes = porPersona.filter((p) => estadoDelPago(p) === "pendiente");
  const seleccionadas = porPersona.filter(
    (p) => estadoDelPago(p) === "seleccionada",
  );
  const [idx, setIdx] = useState(0);
  // La seleccionada sale de la lista y la siguiente cae en su lugar; si
  // era la última, se queda en la nueva última.
  const i = Math.min(idx, Math.max(pendientes.length - 1, 0));
  const p = pendientes[i] ?? null;

  const seleccionar = useMutation({
    // Una línea puede venir de dos fichas con el mismo RUT: la
    // transferencia es una sola, así que se seleccionan las dos.
    mutationFn: () => seleccionarEnElBanco(nomina.id, p!.personIds, true),
    // Espera a que la nómina se refresque: así el botón no queda libre
    // un instante sobre la misma persona.
    onSuccess: () => onCambio(),
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  // Nada por seleccionar ni por aprobar: no queda nada que hacer acá, y
  // el modal se CIERRA de verdad. Antes solo se escondía y la nómina lo
  // seguía teniendo abierto: al «Desmarcar» a alguien después de aprobar,
  // volvía a aparecer solo (probado en el lab el 05-12-2026).
  const nadaQueHacer = !p && seleccionadas.length === 0;
  useEffect(() => {
    if (nadaQueHacer) onCerrar();
  }, [nadaQueHacer, onCerrar]);
  if (nadaQueHacer) return null;
  const persona = p?.persona ?? null;

  // La pieza de la casa (18-08): alto FIJO y flechas (08-09) — el nombre
  // centrado entre ‹ › quietas en los extremos, con «…» si no cabe.
  const flecha = (
    activa: boolean,
    alClic: () => void,
    Icono: typeof ChevronLeft,
    rotulo: string,
  ) => (
    <button
      type="button"
      onClick={alClic}
      disabled={!activa}
      aria-label={rotulo}
      title={rotulo}
      className="p-1 rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-25 disabled:hover:bg-transparent"
    >
      <Icono className="w-5 h-5" />
    </button>
  );
  const enElTope = seleccionadas.length >= TOPE_DEL_BANCO;
  const hechas = porPersona.length - pendientes.length;
  return (
    <Modal
      altoFijo
      titulo={
        <span className="flex items-center gap-2 w-full">
          <span className="shrink-0">
            {flecha(i > 0, () => setIdx(i - 1), ChevronLeft, "Anterior")}
          </span>
          <span
            className="flex-1 min-w-0 truncate text-center"
            title={persona?.name ?? undefined}
          >
            {persona?.name ?? "Pago"}
          </span>
          <span className="shrink-0">
            {flecha(
              i < pendientes.length - 1,
              () => setIdx(i + 1),
              ChevronRight,
              "Siguiente",
            )}
          </span>
        </span>
      }
      subtitulo={
        <span className="block text-center">
          {/* EL CONTADOR EN UNA SOLA LÍNEA (Felipe, 05-12: «que no se
              junten tantas cajas»). En 20 se pone ámbar: es el tope de
              Santander por aprobación. Avisa, no frena. */}
          {p
            ? `${String(i + 1)} de ${String(pendientes.length)} por seleccionar`
            : "Nada por seleccionar"}
          {seleccionadas.length > 0 && (
            <span className={enElTope ? "text-amber-700" : "text-blue-700"}>
              {` · ${String(seleccionadas.length)} de ${String(TOPE_DEL_BANCO)} seleccionadas`}
              {enElTope && " · tope del banco, aprueba antes de seguir"}
            </span>
          )}
          <span className="block h-1.5 bg-gray-100 rounded-full mt-1.5">
            <span
              className="block h-1.5 bg-blue-600 rounded-full transition-all"
              style={{
                width: `${String((hechas / Math.max(porPersona.length, 1)) * 100)}%`,
              }}
            />
          </span>
        </span>
      }
      ancho="max-w-lg"
      onCerrar={onCerrar}
      pie={
        <BotonesDelBanco
          nominaId={nomina.id}
          seleccionadas={seleccionadas}
          onCambio={onCambio}
          apilado
        >
          {/* El verde: selecciona y avanza. Siempre en su lugar; sin
              nadie por seleccionar se apaga. */}
          <button
            type="button"
            onClick={() => seleccionar.mutate()}
            disabled={!p || seleccionar.isPending}
            className="whitespace-nowrap rounded-lg border border-emerald-600 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            {seleccionar.isPending ? "Marcando…" : "Seleccionada en el banco"}
          </button>
        </BotonesDelBanco>
      }
    >
      {p ? (
        <div>
          <p className="text-xs text-gray-500 mt-0.5">
            {persona?.rut ? formatearRut(persona.rut) : "sin RUT"}
            {persona?.bank_code && ` · ${nombreBanco(persona.bank_code)}`}
            {persona?.account_number && ` · ${persona.account_number}`}
          </p>
          {!persona?.bank_code || !persona.account_number ? (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-amber-700">
              <AlertTriangle className="w-4 h-4" /> Le faltan datos bancarios —
              se completan en Staff.
            </p>
          ) : null}

          <DesgloseDePago
            p={p}
            nombreEvento={nombreEvento}
            etiquetaTotal="Total a transferir"
          />
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-gray-500">
          No quedan por seleccionar. Aprueba en el banco y aprieta «Pagos
          procesados».
        </p>
      )}
    </Modal>
  );
}
