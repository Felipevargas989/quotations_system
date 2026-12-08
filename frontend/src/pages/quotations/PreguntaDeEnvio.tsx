import { useEffect, useState } from "react";
import ConfirmInline from "../../components/ConfirmInline";
import RevisionAntesDelEnvio from "../../components/RevisionAntesDelEnvio";
import { revisionDelEnvio } from "../../services/quotations.service";

// LA PREGUNTA DE «ENVIAR COTIZACIÓN» EN LA FICHA (doc 13), con la revisión
// antes del envío (doc 13 §«La revisión de lo que lleva», 08-12-2026): al
// abrirse pide la revisión al motor. Con algo grave, la caja roja con
// «Revisado, sale igual» y su motivo reemplaza al «Sí, enviar»; con avisos,
// van en ámbar sobre la pregunta. El motor vuelve a revisar al enviar: si
// la revisión no llega, la pregunta sale igual y el motor decide.

type Props = {
  quotationId: string;
  correo: string | null;
  enviando: boolean;
  /** Enviar; con `saleIgual`, el motivo de «Revisado, sale igual». */
  onEnviar: (saleIgual?: string) => void;
  onNo: () => void;
};

export default function PreguntaDeEnvio({
  quotationId,
  correo,
  enviando,
  onEnviar,
  onNo,
}: Props) {
  const [revision, setRevision] = useState<{
    graves: string[];
    avisos: string[];
  } | null>(null);
  const [revisando, setRevisando] = useState(true);
  useEffect(() => {
    let vigente = true;
    setRevisando(true);
    revisionDelEnvio(quotationId)
      .then((r) => vigente && setRevision(r))
      .catch(() => vigente && setRevision(null))
      .finally(() => vigente && setRevisando(false));
    return () => {
      vigente = false;
    };
  }, [quotationId]);

  if (revisando) {
    return (
      <p className="px-3 py-1 text-xs text-gray-500">Revisando lo que lleva…</p>
    );
  }
  if (revision?.graves.length) {
    return (
      <div className="max-w-md rounded-lg border border-red-200 bg-white px-3 py-2">
        <p className="mb-1.5 text-sm font-semibold text-red-800">
          No sale: la revisión encontró algo grave.
        </p>
        <RevisionAntesDelEnvio
          graves={revision.graves}
          avisos={revision.avisos}
          ocupado={enviando}
          onSaleIgual={(motivo) => onEnviar(motivo)}
        />
        <button
          type="button"
          onClick={onNo}
          className="mt-1.5 w-full text-xs font-medium text-gray-500 hover:text-gray-800"
        >
          Cerrar y corregir
        </button>
      </div>
    );
  }
  return (
    <div className="max-w-md space-y-1.5 rounded-lg bg-blue-50 px-3 py-1">
      {revision?.avisos.length ? (
        <div className="pt-1.5">
          <RevisionAntesDelEnvio graves={[]} avisos={revision.avisos} />
        </div>
      ) : null}
      <ConfirmInline
        question={
          correo
            ? `¿Enviar el PDF a ${correo}?`
            : "¿Enviar la cotización por correo?"
        }
        yesLabel="Sí, enviar"
        tono="normal"
        busy={enviando}
        onYes={() => onEnviar()}
        onNo={onNo}
      />
    </div>
  );
}
