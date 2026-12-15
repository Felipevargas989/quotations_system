import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import { useArrastreDeArchivos } from "../../hooks/useArrastreDeArchivos";
import { subirOfertaDeCompetidor } from "../../services/comparacion.service";
import { subirAdjunto } from "../../services/oportunidades.service";
import { humanizeApiError } from "../../utils/apiErrors";

// SUBIR UN ARCHIVO (decisión 166 del doc 17, 15-12): la oferta de un
// competidor, con su nombre, o el acta de evaluación. En una licitación las
// dos llegan solas; en una compra ágil, esta es la única manera.

export default function SubirALaComparacion({
  oportunidadId,
  onCerrar,
}: {
  readonly oportunidadId: number;
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const [esActa, setEsActa] = useState(false);
  const [nombre, setNombre] = useState("");
  const elegir = useRef<HTMLInputElement>(null);
  const refrescar = () =>
    qc.invalidateQueries({
      queryKey: ["oportunidades", "adjuntos", oportunidadId],
    });
  const subir = useMutation({
    mutationFn: async (archivos: File[]) => {
      for (const a of archivos) {
        await (esActa
          ? subirAdjunto(oportunidadId, a, "acta")
          : subirOfertaDeCompetidor(oportunidadId, a, nombre.trim()));
      }
      return archivos.length;
    },
    onSuccess: (n) => {
      toast.success(n === 1 ? "Archivo subido." : `${n} archivos subidos.`);
      void refrescar();
      onCerrar();
    },
    onError: (e) => {
      toast.error(humanizeApiError(e, "No se pudo subir."));
      void refrescar();
    },
  });
  const sinNombre = !esActa && nombre.trim() === "";
  const recibir = (archivos: File[]) => {
    if (sinNombre) {
      toast.error("Escribe primero de qué oferente es la oferta.");
      return;
    }
    subir.mutate(archivos);
  };
  const { arrastrando, zona } = useArrastreDeArchivos(recibir, {
    desactivado: subir.isPending,
  });
  const opciones = [
    { texto: "La oferta de un competidor", acta: false },
    { texto: "El acta de evaluación", acta: true },
  ];
  return (
    <Modal titulo="Subir un archivo" ancho="max-w-lg" onCerrar={onCerrar}>
      <div {...zona} className="space-y-4">
        <fieldset disabled={subir.isPending} className="space-y-1.5">
          <legend className="sr-only">Qué vas a subir</legend>
          {opciones.map((o) => (
            <label
              key={o.texto}
              className="flex items-center gap-2 text-sm text-gray-900"
            >
              <input
                type="radio"
                name="que-subir"
                checked={esActa === o.acta}
                onChange={() => setEsActa(o.acta)}
              />
              {o.texto}
            </label>
          ))}
        </fieldset>
        {!esActa && (
          <label className="block text-sm font-semibold text-gray-700">
            De qué oferente es la oferta
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Por ejemplo, Sol de Quillón SpA"
              maxLength={200}
              className="mt-1 w-full px-3 py-2 text-sm font-normal text-gray-900 border border-gray-300 rounded-lg"
            />
          </label>
        )}
        <div
          className={`flex flex-wrap items-center gap-3 p-4 rounded-lg border-2 border-dashed ${
            arrastrando ? "border-blue-400 bg-blue-50" : "border-gray-200"
          }`}
        >
          <button
            type="button"
            onClick={() => elegir.current?.click()}
            disabled={sinNombre || subir.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {subir.isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Upload size={14} />
            )}
            Elegir los archivos
          </button>
          <p className="text-xs text-gray-500">
            o arrástralos aquí · hasta 30 MB cada uno
          </p>
        </div>
        <input
          ref={elegir}
          type="file"
          multiple
          className="hidden"
          aria-label="Archivos"
          onChange={(e) => {
            const archivos = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (archivos.length > 0) recibir(archivos);
          }}
        />
      </div>
    </Modal>
  );
}
