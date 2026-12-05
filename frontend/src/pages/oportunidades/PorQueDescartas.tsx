import { useState } from "react";
import Modal from "../../components/Modal";
import {
  LARGO_DEL_DETALLE,
  MOTIVOS_DEL_DESCARTE,
  type MotivoDelDescarte,
} from "../../services/decisiones";

// EL PORQUÉ DE UN DESCARTE (decisión 113 del doc 17): el ciclo de
// aprendizaje del semáforo. Felipe eligió el modal: «debería ser un modal
// que aparezca cuando uno pincha el botón». Se abre al apretar «Descartar»
// (en la bandeja, el panel y la ficha) o «Desistir» (en las exigencias):
// elegir un motivo descarta y lo anota en el mismo clic; también se puede
// descartar sin motivo o cancelar.
//
// Decisión 162 (05-12-2026): siete motivos, cada uno con su línea chica, y
// «Otro» abre una línea para escribir el porqué antes de descartar.

export default function PorQueDescartas({
  titulo = "¿Por qué la descartas?",
  subtitulo = "Así el semáforo aprende.",
  sinMotivo = "Descartar sin motivo",
  ocupado = false,
  onElegir,
  onCancelar,
}: {
  readonly titulo?: string;
  readonly subtitulo?: string;
  readonly sinMotivo?: string;
  readonly ocupado?: boolean;
  /** null = sin motivo; `detalle`, solo con «Otro». */
  readonly onElegir: (
    motivo: MotivoDelDescarte | null,
    detalle?: string,
  ) => void;
  readonly onCancelar: () => void;
}) {
  const [conOtro, setConOtro] = useState(false);
  const [detalle, setDetalle] = useState("");
  return (
    <Modal
      titulo={titulo}
      subtitulo={subtitulo}
      ancho="max-w-md"
      onCerrar={onCancelar}
      pie={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onElegir(null)}
            className="text-sm text-gray-500 underline hover:text-gray-700 disabled:opacity-50"
          >
            {sinMotivo}
          </button>
          <button
            type="button"
            onClick={onCancelar}
            className="px-3 py-1.5 text-sm font-semibold text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
          >
            Cancelar
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {MOTIVOS_DEL_DESCARTE.map((m) => {
          const esOtro = m.valor === "otro";
          const marcado = esOtro && conOtro;
          return (
            <button
              key={m.valor}
              type="button"
              aria-label={m.etiqueta}
              title={m.detalle}
              disabled={ocupado}
              onClick={() => (esOtro ? setConOtro(true) : onElegir(m.valor))}
              className={`px-3 py-2 text-left rounded-lg border disabled:opacity-50 ${
                esOtro ? "col-span-2" : ""
              } ${
                marcado
                  ? "bg-blue-50 border-blue-300"
                  : "bg-white border-gray-200 hover:bg-gray-50"
              }`}
            >
              <span className="block text-sm font-semibold text-gray-700">
                {m.etiqueta}
              </span>
              <span className="block text-xs text-gray-500">{m.detalle}</span>
            </button>
          );
        })}
      </div>
      {conOtro && (
        <div className="mt-3 flex items-center gap-2">
          <input
            autoFocus
            value={detalle}
            maxLength={LARGO_DEL_DETALLE}
            onChange={(e) => setDetalle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter")
                onElegir("otro", detalle.trim() || undefined);
            }}
            placeholder="¿Por qué? (opcional)"
            aria-label="¿Por qué? (opcional)"
            className="flex-1 min-w-0 px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onElegir("otro", detalle.trim() || undefined)}
            className="px-3 py-1.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            Listo
          </button>
        </div>
      )}
    </Modal>
  );
}
