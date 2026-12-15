import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import ConfirmInline from "../../components/ConfirmInline";
import FileViewLink from "../../components/FileViewLink";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import type { LecturaDeUnaOferta } from "../../services/comparacion.service";
import {
  type AdjuntoDeOportunidad,
  borrarAdjunto,
} from "../../services/oportunidades.service";
import { humanizeApiError } from "../../utils/apiErrors";
import TraerLasOfertas from "./TraerLasOfertas";
import { tamanoLegible } from "./oportunidades.utils";
import type { useActa } from "./useActa";

// LOS ARCHIVOS Y EL ACTA (decisión 166 del doc 17, 15-12): lo que se presentó
// y el acta de evaluación, en una ventana del menú «⋯». Antes iban en la
// pestaña, cada oferta en una fila que se abría. Lo que no se pudo leer o
// traer de cada una se dice bajo su nombre.

const SE_VE = /\.(pdf|docx|jpe?g|png|webp)$/i;

const lista = (xs: ReadonlyArray<{ nombre: string; motivo: string }>) =>
  xs.map((x) => `${x.nombre} (${x.motivo})`).join("; ");

const igual = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export default function ArchivosDeLaComparacion({
  oportunidadId,
  porCompetidor,
  lectura,
  esLicitacion,
  acta,
  onCerrar,
}: {
  readonly oportunidadId: number;
  /** Los archivos de la competencia, por oferente. */
  readonly porCompetidor: ReadonlyMap<string, AdjuntoDeOportunidad[]>;
  readonly lectura: readonly LecturaDeUnaOferta[];
  readonly esLicitacion: boolean;
  readonly acta: ReturnType<typeof useActa>;
  readonly onCerrar: () => void;
}) {
  return (
    <Modal titulo="Los archivos y el acta" onCerrar={onCerrar}>
      <div className="space-y-5">
        <Grupo
          titulo="Acta de evaluación"
          accion={
            <button
              type="button"
              onClick={acta.leer}
              disabled={acta.leyendo || !acta.sePuedeLeer}
              title={
                acta.sePuedeLeer
                  ? undefined
                  : "Todavía no hay acta: llega con la adjudicación, o súbela"
              }
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50"
            >
              {acta.leyendo && <Loader2 size={14} className="animate-spin" />}
              {acta.leyendo
                ? "Leyendo el acta…"
                : acta.leida
                  ? "Volver a leerla"
                  : "Leer el acta"}
            </button>
          }
        >
          {acta.error && <p className="text-sm text-red-600">{acta.error}</p>}
          {acta.actas.length === 0 ? (
            <p className="text-sm text-gray-600">
              {esLicitacion
                ? "Llega sola cuando adjudican."
                : "Mercado Público no publica acta en una compra ágil: si la tienes, súbela."}
            </p>
          ) : (
            <Archivos oportunidadId={oportunidadId} archivos={acta.actas} />
          )}
        </Grupo>

        {esLicitacion && (
          <TraerLasOfertas oportunidadId={oportunidadId} secundario />
        )}
        {porCompetidor.size === 0 && (
          <p className="text-sm text-gray-600">
            Todavía no hay archivos de la competencia.
          </p>
        )}
        {[...porCompetidor].map(([quien, archivos]) => {
          const l = lectura.find((x) => !x.es_tuya && igual(x.nombre, quien));
          return (
            <Grupo key={quien} titulo={quien}>
              <Archivos oportunidadId={oportunidadId} archivos={archivos} />
              {l && <LoQueFalto lectura={l} />}
            </Grupo>
          );
        })}
        {/* De quien no llegó ningún archivo también se dice qué faltó. */}
        {lectura
          .filter(
            (l) =>
              l.sin_leer.length + l.sin_traer.length > 0 &&
              (l.es_tuya ||
                ![...porCompetidor.keys()].some((q) => igual(q, l.nombre))),
          )
          .map((l) => (
            <Grupo key={l.oferta} titulo={l.es_tuya ? "Tu oferta" : l.nombre}>
              <LoQueFalto lectura={l} />
            </Grupo>
          ))}
      </div>
    </Modal>
  );
}

const Grupo = ({
  titulo,
  accion,
  children,
}: {
  readonly titulo: string;
  readonly accion?: ReactNode;
  readonly children: ReactNode;
}) => (
  <section aria-label={titulo} className="space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-gray-900">{titulo}</h3>
      {accion}
    </div>
    {children}
  </section>
);

/** Lo que la IA no vio de una oferta: de eso no afirma nada. */
const LoQueFalto = ({ lectura }: { readonly lectura: LecturaDeUnaOferta }) => (
  <>
    {lectura.sin_traer.length > 0 && (
      <p className="text-xs text-amber-800">
        Sin traer de Mercado Público: {lista(lectura.sin_traer)}.
      </p>
    )}
    {lectura.sin_leer.length > 0 && (
      <p className="text-xs text-amber-800">
        Sin leer: {lista(lectura.sin_leer)}.
      </p>
    )}
  </>
);

function Archivos({
  oportunidadId,
  archivos,
}: {
  readonly oportunidadId: number;
  readonly archivos: readonly AdjuntoDeOportunidad[];
}) {
  const qc = useQueryClient();
  const [borrando, setBorrando] = useState<number | null>(null);
  const borrar = useMutation({
    mutationFn: (adjuntoId: number) => borrarAdjunto(oportunidadId, adjuntoId),
    onSuccess: () => {
      setBorrando(null);
      void qc.invalidateQueries({
        queryKey: ["oportunidades", "adjuntos", oportunidadId],
      });
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo eliminar.")),
  });
  return (
    <ul className="divide-y divide-gray-100">
      {archivos.map((a) => (
        <li
          key={a.id}
          className="flex flex-wrap items-center gap-3 py-1.5 text-sm text-gray-700"
        >
          <span className="min-w-0 flex-1 break-all">
            {a.nombre}{" "}
            <span className="text-xs text-gray-500 whitespace-nowrap">
              {tamanoLegible(a.bytes)}
            </span>
          </span>
          {borrando === a.id ? (
            <ConfirmInline
              question="¿Eliminar este archivo?"
              onYes={() => borrar.mutate(a.id)}
              onNo={() => setBorrando(null)}
              busy={borrar.isPending}
            />
          ) : (
            <>
              {SE_VE.test(a.ruta) && (
                <FileViewLink url={a.ruta} title={a.nombre} />
              )}
              <button
                type="button"
                onClick={() => setBorrando(a.id)}
                aria-label={`Eliminar ${a.nombre}`}
                className="text-gray-400 hover:text-red-600"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
