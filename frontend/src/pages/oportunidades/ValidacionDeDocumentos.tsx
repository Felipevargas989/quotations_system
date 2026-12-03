import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import {
  getAdjuntos,
  getAnalisis,
  pedirValidacion,
} from "../../services/oportunidades.service";
import {
  getVeredicto,
  type EstadoDeLaFila,
  type FilaDelVeredicto,
  type VeredictoDeLaValidacion,
} from "../../services/veredicto.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatMomento } from "../../utils/dates";
import { textoDeCosto } from "./oportunidades.utils";
import { claveDeLaPostulacion } from "./useGeneraciones";

// «VALIDAR TODO» (doc 17: sprint 3, paso 3; decisiones 79 y 83). La IA lee
// cada archivo del ZIP y lo revisa contra lo que piden las bases.
//
// Desde la decisión 159 (02-12) esta pantalla SOLO PINTA. Felipe, después
// de cuatro parches sobre el aviso falso del OS10 de la 1532886-7:
// "¿podemos dejar de hacer parche sobre parche sobre parche?". Lo que se ve
// lo calcula el motor en un solo lugar (`el-veredicto.ts`): una fila por
// requisito con un solo estado, los hechos exactos (la firma que falta, lo
// vencido de «Mi empresa») en la misma fila, y el cartel de arriba de esos
// estados y de nada más. Salieron de aquí la lista de las bases que
// buscaba por el nombre del archivo, las notas del armado y de la firma, y
// las reglas que las cruzaban (decisiones 151, 153, 154 y 158).

/** Cada estado, en una palabra y con su color (lo rojo deja fuera). */
const SELLO: Record<EstadoDeLaFila, { label: string; clases: string }> = {
  falta: { label: "Falta", clases: "bg-red-50 text-red-700" },
  vencido: { label: "Vencido", clases: "bg-red-50 text-red-700" },
  firmar: { label: "Firmar", clases: "bg-red-50 text-red-700" },
  corregir: { label: "Corregir", clases: "bg-red-50 text-red-700" },
  sin_leer: { label: "Sin leer", clases: "bg-orange-100 text-orange-800" },
  revisar: { label: "Revisar", clases: "bg-amber-100 text-amber-800" },
  listo: { label: "Listo", clases: "bg-green-50 text-green-700" },
  pendiente: { label: "Pendiente", clases: "bg-gray-100 text-gray-600" },
};

/** El cartel de arriba, uno por cada estado del veredicto. */
const CARTEL: Record<
  VeredictoDeLaValidacion["cartel"],
  { titulo: string; clases: string } | null
> = {
  validando: null,
  sin_validar: null,
  no: {
    titulo: "Todavía no: falta algo obligatorio",
    clases: "bg-red-50 border-red-200 text-red-800",
  },
  sin_leer: {
    titulo: "Todavía no: la IA no pudo leer todo el ZIP",
    clases: "bg-orange-50 border-orange-200 text-orange-800",
  },
  vieja: {
    titulo: "Cambió algo desde la última validación: vuelve a validar",
    clases: "bg-blue-50 border-blue-200 text-blue-800",
  },
  avisos: {
    titulo: "Lista para postular",
    clases: "bg-green-50 border-green-200 text-green-800",
  },
  listo: {
    titulo: "Lista para postular",
    clases: "bg-green-50 border-green-200 text-green-800",
  },
};

const claveDelVeredicto = (oportunidadId: number) => [
  "oportunidades",
  "validacion",
  oportunidadId,
  "veredicto",
];

export default function ValidacionDeDocumentos({
  oportunidadId,
}: {
  readonly oportunidadId: number;
}) {
  const qc = useQueryClient();
  const { data: analisis } = useQuery({
    queryKey: ["oportunidades", "analisis", oportunidadId],
    queryFn: () => getAnalisis(oportunidadId),
  });
  // Lo que cambia en «Mi postulación» (subir, firmar, editar) cambia el
  // veredicto: entra a la clave para que se vuelva a pedir.
  const { data: postulacion = [] } = useQuery({
    queryKey: claveDeLaPostulacion(oportunidadId),
    queryFn: () => getAdjuntos(oportunidadId, "postulacion"),
  });
  const marca = postulacion
    .map((a) => `${a.id}:${a.origen}:${a.editado_en ?? a.creado_en}`)
    .join("|");
  const { data: v, isPending } = useQuery({
    queryKey: [...claveDelVeredicto(oportunidadId), marca],
    queryFn: () => getVeredicto(oportunidadId),
    refetchInterval: (q) =>
      q.state.data?.cartel === "validando" ? 5000 : false,
  });

  const pedir = useMutation({
    mutationFn: () => pedirValidacion(oportunidadId),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: claveDelVeredicto(oportunidadId) }),
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo pedir la validación.")),
  });

  const hayAnalisis = analisis?.estado === "listo";
  const procesando = v?.cartel === "validando" || pedir.isPending;
  const val = v?.validacion ?? null;
  const filas = v?.filas ?? [];
  const pendientes = filas.filter((f) => f.estado !== "listo");
  const deLaIA = filas.filter((f) => f.de === "ia" && f.que);
  const cumplen = deLaIA.filter((f) => f.estado === "listo").length;
  const cartel = v ? CARTEL[v.cartel] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={() => pedir.mutate()}
          disabled={procesando || !hayAnalisis}
          title={!hayAnalisis ? "Primero analiza las bases" : undefined}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {procesando ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <ShieldCheck size={14} />
          )}
          Validar todo
        </button>
        <span className="text-xs text-gray-500">
          {isPending
            ? "Cargando…"
            : procesando
              ? "Revisando todo contra las bases… suele tardar entre 1 y 3 minutos."
              : val?.estado === "listo"
                ? `Última: ${formatMomento(val.terminado_en ?? val.creado_en, "diaHora")} · ${cumplen} de ${deLaIA.length} requisitos cumplen${v?.lectura ? ` · leyó ${v.lectura.leidos} de ${v.lectura.de} ${v.lectura.de === 1 ? "documento" : "documentos"} del ZIP` : ""}${val.costo_usd != null ? ` · costó ${textoDeCosto(val.costo_usd)}` : ""}`
                : val?.estado === "error"
                  ? `Intentado el ${formatMomento(val.terminado_en ?? val.creado_en, "diaHora")}`
                  : hayAnalisis
                    ? "La IA lee todo lo que va en el ZIP y lo revisa contra lo que piden las bases. Si nada cambió, repite el mismo veredicto sin costo. La decisión de subir es tuya."
                    : "Primero analiza las bases: la validación revisa su checklist."}
        </span>
      </div>

      {!procesando && val?.estado === "error" && (
        <p className="text-sm text-red-600">{val.error}</p>
      )}
      {!procesando && v && (
        <div className="space-y-2">
          {cartel && (
            <p
              className={`inline-block rounded border px-2 py-1 text-sm font-semibold ${cartel.clases}`}
            >
              {cartel.titulo}
            </p>
          )}
          {v.cartel === "vieja" && v.cambios.length > 0 && (
            <p className="text-xs text-gray-600">{v.cambios.join(" ")}</p>
          )}
          {v.cartel === "avisos" && (
            <p className="text-xs text-gray-500">
              Lo amarillo son avisos: no impiden postular.
            </p>
          )}
          {pendientes.length > 0 && (
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
              {pendientes.map((f, i) => (
                <FilaDelPaso3
                  key={`${i}-${f.que}-${f.detalle[0] ?? ""}`}
                  fila={f}
                />
              ))}
            </ul>
          )}
        </div>
      )}
      {/* Decisión 159.2: lo leído tiene que calzar con lo que va en el ZIP;
          si no, se ve. Lo que no abrió sale en su fila como «Sin leer». */}
      {!procesando &&
        v?.lectura &&
        val?.estado === "listo" &&
        v.lectura.leidos < v.lectura.de && (
          <p className="text-xs font-semibold text-orange-700">
            La IA leyó {v.lectura.leidos} de {v.lectura.de} documentos del ZIP:
            lo que no pudo abrir sale como «Sin leer».
          </p>
        )}
    </div>
  );
}

/** Una fila: el sello del estado siempre en el mismo lugar, el requisito
 *  (o el archivo), lo que hay que hacer y dónde lo encontró la IA. */
function FilaDelPaso3({ fila }: { readonly fila: FilaDelVeredicto }) {
  const sello = SELLO[fila.estado];
  const [primero, ...resto] = fila.detalle;
  const titulo = fila.que || primero || "";
  const detalle = fila.que ? fila.detalle : resto;
  const conDonde = Boolean(fila.donde) && fila.de === "ia";
  return (
    <li className="flex gap-3 px-3 py-2">
      <span
        className={`mt-0.5 h-fit w-20 shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-center text-xs font-semibold ${sello.clases}`}
      >
        {sello.label}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-gray-900">{titulo}</p>
        {(detalle.length > 0 || conDonde) && (
          <div className="space-y-0.5 text-xs text-gray-500">
            {detalle.map((d) => (
              <p key={d}>{d}</p>
            ))}
            {conDonde && <p className="text-gray-400">En «{fila.donde}»</p>}
          </div>
        )}
      </div>
    </li>
  );
}
