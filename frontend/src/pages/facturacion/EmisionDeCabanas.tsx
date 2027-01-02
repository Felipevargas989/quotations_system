import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import NumberInput from "../../components/inputs/NumberInput";
import { toast } from "../../components/toast/Toast";
import { marcarYaBoleteada } from "../../services/aloha.service";
import {
  rechazarSolicitud,
  type Solicitud,
} from "../../services/solicitudes.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { useCobrosAlDia } from "./cobros";
import EmisionDeSeleccionadas from "./EmisionDeSeleccionadas";
import { LLAVE_NOTAS_DE_VENTA } from "./llaveDeLasNotasDeVenta";
import type { MotivoDeNoEmitir } from "./motivosDeNoEmitir";
import NoEmitirVarias from "./NoEmitirVarias";
import {
  emitirPendiente,
  enSuMoneda,
  filaParaEmitir,
  medioEnPalabras,
  nombreDelPendiente,
  seEmite,
  type PendienteDeCabana,
} from "./pendientesDeCabana";
import { clp, horaDe, nombreDelTipo } from "./solicitudes";
import {
  BotonNoEmitir,
  FilaDeLaPregunta,
  PreguntaDeNoEmitir,
} from "./TablaDePendientes";

// EMITIR UNA CABAÑA DESDE SU FILA (doc 26 §7.4; Felipe, 17-12-2026): los
// botones, la ventana y los avisos, iguales en «Check-in hoy» y en
// «Pendientes de boleta o factura».

/** Tras emitir, solicitar o no emitir: todo lo que muestra esa cabaña. */
function useCabanasAlDia() {
  const queryClient = useQueryClient();
  const cobros = useCobrosAlDia();
  return () => {
    cobros();
    for (const queryKey of [["facturacion", "lista"], LLAVE_NOTAS_DE_VENTA])
      void queryClient.invalidateQueries({ queryKey });
  };
}

export const BOTON_DE_FILA =
  "whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50";

/** El botón de la fila: «Solicitar» para recepción; «Emitir», con «No
 *  emitir», para los demás. La pedida solo la emite quien la aprueba. */
export function BotonesDeEmitir({
  p,
  solicita,
  preguntando,
  onEmitir,
  onNoEmitir,
}: {
  readonly p: PendienteDeCabana;
  readonly solicita: boolean;
  readonly preguntando: boolean;
  readonly onEmitir: () => void;
  readonly onNoEmitir: () => void;
}) {
  if (!seEmite(p)) return null;
  const soloPide = solicita && !p.s;
  return (
    <span className="inline-flex items-center gap-1.5">
      {!soloPide && (
        <BotonNoEmitir disabled={preguntando} onClick={onNoEmitir} />
      )}
      <button type="button" onClick={onEmitir} className={BOTON_DE_FILA}>
        {soloPide ? "Solicitar" : "Emitir"}
      </button>
    </span>
  );
}

/** «¿Por qué no se emite?», bajo la fila. La solicitud se rechaza con su
 *  motivo; la reserva sin pedir solo sale por «Ya está facturado» (doc 26
 *  §4.2), y en otra moneda pide los pesos (§4.3). */
export function NoEmitirLaCabana({
  p,
  onListo,
}: {
  readonly p: PendienteDeCabana;
  readonly onListo: () => void;
}) {
  const alDia = useCabanasAlDia();
  const [ocupado, setOcupado] = useState(false);
  const [pesos, setPesos] = useState<number | undefined>();
  const pidePesos = !p.s && !!p.r?.pide_monto;

  const noEmitir = async (motivo: MotivoDeNoEmitir) => {
    if (pidePesos && !pesos) {
      toast.error("Falta el monto del documento, en pesos.");
      return;
    }
    setOcupado(true);
    try {
      if (p.s) {
        await rechazarSolicitud(p.s.id, motivo);
        toast.success(`No se emite: ${motivo.toLowerCase()}.`);
      } else {
        await (pidePesos
          ? marcarYaBoleteada(p.id, pesos)
          : marcarYaBoleteada(p.id));
        toast.success(
          `${nombreDelPendiente(p)} quedó como nota de venta: se ve abajo, en «Emitidos»`,
        );
      }
      onListo();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo guardar."));
    } finally {
      setOcupado(false);
      alDia();
    }
  };

  return (
    <FilaDeLaPregunta>
      {pidePesos && (
        <label className="mb-2 flex items-center justify-end gap-2 text-xs text-gray-700">
          Monto del documento, en pesos
          <span className="w-32">
            <NumberInput
              value={pesos}
              min={1}
              currency
              placeholder="$"
              onChange={(v) => setPesos(v ? Math.round(v) : undefined)}
              className="!py-1 text-right text-sm"
            />
          </span>
        </label>
      )}
      <PreguntaDeNoEmitir
        {...(p.s ? {} : { motivos: ["Ya está facturado"] as const })}
        ocupado={ocupado}
        onSi={(m) => void noEmitir(m)}
        onNo={onListo}
      />
    </FilaDeLaPregunta>
  );
}

/** Lo mismo con todas las marcadas (doc 19 §9.92). La de otra moneda pide
 *  sus pesos en la fila: aquí no va. */
export function NoEmitirLasCabanas({
  elegidas,
  onListas,
}: {
  readonly elegidas: readonly PendienteDeCabana[];
  readonly onListas: (ids: readonly string[]) => void;
}) {
  const alDia = useCabanasAlDia();
  const van = elegidas.filter((p) => p.s || !p.r?.pide_monto);
  return (
    <NoEmitirVarias
      filas={van.map((p) => ({ id: p.id, nombre: nombreDelPendiente(p) }))}
      {...(van.some((p) => !p.s) && {
        motivos: ["Ya está facturado"] as const,
      })}
      una={async (id, motivo) => {
        const s = van.find((p) => p.id === id)?.s;
        await (s ? rechazarSolicitud(s.id, motivo) : marcarYaBoleteada(id));
      }}
      onListas={(ids) => {
        onListas(ids);
        alDia();
      }}
    />
  );
}

function Aviso({
  clase,
  children,
}: {
  readonly clase: string;
  readonly children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={7} className="px-4 pb-2.5">
        <p
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs ${clase}`}
        >
          <AlertTriangle size={13} className="shrink-0" aria-hidden />
          <span>{children}</span>
        </p>
      </td>
    </tr>
  );
}

/** Lo que hay que mirar antes de emitir: boleteada de más, pedida dos veces
 *  o una emisión que no salió. */
export function AvisosDeLaCabana({
  p: { r, s },
  solicitudes,
}: {
  readonly p: PendienteDeCabana;
  readonly solicitudes: readonly Solicitud[];
}) {
  const igual = s?.igual_a
    ? solicitudes.find((o) => o.id === s.igual_a)
    : undefined;
  return (
    <>
      {r?.revisar && (
        <Aviso clase="bg-red-50 text-red-700">
          Se boleteó {clp(r.boleteado)} y hoy figura pagado{" "}
          {enSuMoneda(r) ?? clp(r.pagado)}: un pago se revirtió, se reembolsó o
          se quitó después de boletear. Se arregla con una nota de crédito.
        </Aviso>
      )}
      {igual && (
        <Aviso clase="bg-amber-50 text-amber-900">
          Igual a otra de las {horaDe(igual.created_at)} (
          {nombreDelTipo(igual.tipo)} por {clp(igual.total)},{" "}
          {medioEnPalabras(igual.medio_de_pago)}): revisa que no sea la misma.
        </Aviso>
      )}
      {s?.error && (
        <Aviso clase="bg-red-50 text-red-800">
          {s.estado === "emitiendo"
            ? `No se sabe si salió: ${s.error}. Revísala en «Emitidos» antes de hacer nada.`
            : `La última vez no salió: ${s.error}`}
        </Aviso>
      )}
    </>
  );
}

/** La ventana de siempre («Emitir seleccionadas»), con una o varias. */
export function VentanaDeEmision({
  elegidas,
  solicita,
  telefonoDe = () => null,
  onCerrar,
}: {
  readonly elegidas: readonly PendienteDeCabana[];
  readonly solicita: boolean;
  readonly telefonoDe?: (reservaId: string) => string | null;
  readonly onCerrar: () => void;
}) {
  const alDia = useCabanasAlDia();
  const conSolicitud = elegidas.filter((p) => p.s).length;
  return (
    <EmisionDeSeleccionadas
      filas={elegidas.map((p) => filaParaEmitir(p, telefonoDe(p.id)))}
      // La que ya pidió recepción se emite, aunque quien aprueba sea ella.
      solicita={solicita && conSolicitud === 0}
      fuente={
        conSolicitud === 0
          ? "Aloha"
          : conSolicitud === elegidas.length
            ? "lo que pidió recepción"
            : "Aloha y lo que pidió recepción"
      }
      emitirUna={(id, d) => {
        const p = elegidas.find((x) => x.id === id);
        if (!p) throw new Error("Esa cabaña ya no está en la lista.");
        return emitirPendiente(p, d);
      }}
      onCambio={alDia}
      onCerrar={() => {
        onCerrar();
        alDia();
      }}
    />
  );
}
