import { useState } from "react";
import { toast } from "../../components/toast/Toast";
import { humanizeApiError } from "../../utils/apiErrors";
import type { MotivoDeNoEmitir } from "./motivosDeNoEmitir";
import { PreguntaDeNoEmitir } from "./TablaDePendientes";

// «NO EMITIR» DE TODO LO MARCADO (doc 19 §9.92; Felipe, 1-1-2027: *"si
// selecciono 4 y pongo las 4 no emitir"*). El mismo botón en Eventos,
// Cabañas y Recepción, al lado de «Emitir seleccionadas» y solo con algo
// marcado. Pregunta una vez, guarda de a una como la fila, y lo que falla
// queda marcado en la lista.

export type ParaNoEmitir = { readonly id: string; readonly nombre: string };

type Props = {
  readonly filas: readonly ParaNoEmitir[];
  /** Sin ellos, los de siempre. */
  readonly motivos?: readonly MotivoDeNoEmitir[];
  /** Guarda una, igual que el botón de su fila. */
  readonly una: (id: string, motivo: MotivoDeNoEmitir) => Promise<unknown>;
  /** Las que quedaron guardadas: hay que desmarcarlas y recargar. */
  readonly onListas: (ids: readonly string[]) => void;
};

/** Sin nada marcado no hay botón, y una pregunta a medias se olvida. */
export default function NoEmitirVarias(props: Props) {
  return props.filas.length === 0 ? null : <BotonYPregunta {...props} />;
}

function BotonYPregunta({ filas, motivos, una, onListas }: Props) {
  const [preguntando, setPreguntando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const guardar = async (motivo: MotivoDeNoEmitir) => {
    setOcupado(true);
    const listas: string[] = [];
    const fallaron: string[] = [];
    let porque = "";
    for (const f of filas)
      try {
        await una(f.id, motivo);
        listas.push(f.id);
      } catch (e) {
        fallaron.push(f.nombre);
        porque ||= humanizeApiError(e, "No se pudo guardar.");
      }
    setOcupado(false);
    setPreguntando(false);
    if (listas.length > 0)
      toast.success(
        motivo === "Ya está facturado"
          ? `${listas.length} fuera de la lista: se ven abajo, en «Emitidos», como nota de venta.`
          : `${listas.length} sin emitir: ${motivo.toLowerCase()}.`,
      );
    if (fallaron.length > 0)
      toast.error(`Falta ${fallaron.join(", ")}: ${porque}`);
    onListas(listas);
  };

  return (
    <>
      <button
        type="button"
        disabled={preguntando}
        onClick={() => setPreguntando(true)}
        className="whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        No emitir ({filas.length})
      </button>
      {preguntando && (
        <div className="order-last basis-full rounded-lg bg-blue-50 px-3 py-2">
          <PreguntaDeNoEmitir
            {...(motivos && { motivos })}
            cuantas={filas.length}
            ocupado={ocupado}
            onSi={(m) => void guardar(m)}
            onNo={() => setPreguntando(false)}
          />
        </div>
      )}
    </>
  );
}
