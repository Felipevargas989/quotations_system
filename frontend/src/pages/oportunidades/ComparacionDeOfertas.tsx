import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileWarning,
  FolderOpen,
  Loader2,
  Scale,
  Sparkles,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import MenuDeAcciones, {
  type AccionDelMenu,
} from "../../components/MenuDeAcciones";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  getComparacion,
  pedirComparacion,
} from "../../services/comparacion.service";
import {
  type AdjuntoDeOportunidad,
  getAdjuntos,
  getAnalisis,
} from "../../services/oportunidades.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { hoyEnChile } from "../../utils/dates";
import ArchivosDeLaComparacion from "./ArchivosDeLaComparacion";
import HojaDeLaComparacion from "./HojaDeLaComparacion";
import Reclamos from "./Reclamos";
import SubirALaComparacion from "./SubirALaComparacion";
import { hojasDe } from "./tablaDeLaComparacion";
import { conLineas, faltanDeMercadoPublico } from "./lineasDeLaComparacion";
import { useActa } from "./useActa";
import { useReclamos } from "./useReclamos";
import { claveDeLaCompetencia } from "./useTraerOfertas";

// LA COMPARACIÓN DE OFERTAS (decisión 41 del doc 17, 19-10). La IA pone la
// nota de cada criterio y el motor calcula los puntajes con los pesos de las
// bases; por línea desde la decisión 125. En una licitación, «Traer y
// comparar» trae lo que falte del cuadro de ofertas y compara; en una compra
// ágil, las ofertas se suben a mano.
//
// UNA SOLA HOJA (decisión 166, 15-12). Felipe: "más ejecutiva, mucho texto,
// mucho desplegable, mucho botón... Solamente para ir entendiendo mercado
// público, ir viendo los criterios y ya... hay mucho cuadro dentro de los
// cuadros"; con la maqueta: "Sí, constrúyela".
//  - Qué pasó, en una frase, y una tabla por línea (`HojaDeLaComparacion`):
//    los criterios con cómo se ganan y los puntos de cada oferta. Antes del
//    acta, el pronóstico; después, lo de la comisión (decisión 165).
//  - Lo que se usa de vez en cuando, en el menú «⋯»: comparar de nuevo, los
//    archivos y el acta, subir y el reclamo (decisión 128).
//  - Salieron de la pantalla «Por qué perdiste», «Lo que aprendemos de la
//    comisión» (la IA lo sigue usando), el detalle de cada oferta, el costo y
//    las fechas. Si faltó leer o traer algo, se avisa.

const claveDeLaComparacion = (id: number) => [
  "oportunidades",
  "comparacion",
  id,
];

/** «2026-12-22» → «22-12». */
const diaYMes = (dia: string) => `${dia.slice(8, 10)}-${dia.slice(5, 7)}`;

export default function ComparacionDeOfertas({
  oportunidadId,
  perdida = false,
  esLicitacion = false,
  actaPublicada = false,
}: {
  readonly oportunidadId: number;
  readonly perdida?: boolean;
  /** Mercado Público ya publicó la adjudicación con su acta (decisión 128). */
  readonly actaPublicada?: boolean;
  /** Una licitación tiene cuadro de ofertas público: las ofertas de los
   *  demás se traen solas (decisiones 123 y 125). */
  readonly esLicitacion?: boolean;
}) {
  const qc = useQueryClient();
  const [ventana, setVentana] = useState<
    "archivos" | "subir" | "reclamo" | null
  >(null);
  const cerrar = () => setVentana(null);
  const { data: competencia = [] } = useQuery({
    queryKey: claveDeLaCompetencia(oportunidadId),
    queryFn: () => getAdjuntos(oportunidadId, "competencia"),
  });
  const { data: mias = [], isSuccess: yaSeSabeLoMio } = useQuery({
    queryKey: ["oportunidades", "adjuntos", oportunidadId, "postulacion"],
    queryFn: () => getAdjuntos(oportunidadId, "postulacion"),
  });
  // Cómo se evalúa cada criterio, para las comparaciones de antes.
  const { data: analisis } = useQuery({
    queryKey: ["oportunidades", "analisis", oportunidadId],
    queryFn: () => getAnalisis(oportunidadId),
  });
  const {
    data: trabajo,
    dataUpdatedAt,
    isPending: cargando,
  } = useQuery({
    queryKey: claveDeLaComparacion(oportunidadId),
    queryFn: () => getComparacion(oportunidadId),
    refetchInterval: (q) =>
      q.state.data?.estado === "procesando" ? 5000 : false,
  });
  const acta = useActa(oportunidadId, actaPublicada);
  const comparacionId = trabajo?.estado === "listo" ? trabajo.id : null;
  const { data: reclamos } = useReclamos(oportunidadId, comparacionId, perdida);

  const comparar = useMutation({
    mutationFn: () => pedirComparacion(oportunidadId),
    onSuccess: (fila) =>
      qc.setQueryData(claveDeLaComparacion(oportunidadId), fila),
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo pedir la comparación.")),
  });

  // Mientras trae y compara, las ofertas van llegando: la lista se pide de
  // nuevo con cada respuesta, y una vez más al terminar.
  const veniaProcesando = useRef(false);
  useEffect(() => {
    const procesa = trabajo?.estado === "procesando";
    if (procesa || veniaProcesando.current) {
      void qc.invalidateQueries({
        queryKey: claveDeLaCompetencia(oportunidadId),
      });
    }
    veniaProcesando.current = procesa;
  }, [trabajo?.estado, dataUpdatedAt, oportunidadId, qc]);

  const procesando = trabajo?.estado === "procesando" || comparar.isPending;
  const r =
    trabajo?.estado === "listo" && trabajo.resultado
      ? conLineas(trabajo.resultado)
      : null;
  const hojas = hojasDe({
    comparacion: r,
    evaluacion: acta.evaluacion,
    perdida,
    comoSeEvalua: new Map(
      (analisis?.resultado?.criterios ?? []).map((k) => [
        k.nombre,
        k.como_se_evalua,
      ]),
    ),
  });
  const porCompetidor = new Map<string, AdjuntoDeOportunidad[]>();
  for (const a of competencia) {
    const quien = a.competidor?.trim() || "Sin nombre";
    porCompetidor.set(quien, [...(porCompetidor.get(quien) ?? []), a]);
  }
  const sinQueComparar = !esLicitacion && competencia.length === 0;
  const faltan = faltanDeMercadoPublico(r?.lectura).faltan;
  const sinLeer = trabajo?.estado === "listo" ? trabajo.no_leidos.length : 0;
  const aviso = [
    faltan > 0
      ? `Mercado Público no entregó ${faltan === 1 ? "1 archivo" : `${faltan} archivos`} de la competencia: vuelve a comparar para traer lo que falta.`
      : "",
    sinLeer > 0
      ? `La IA no pudo leer ${sinLeer === 1 ? "1 archivo" : `${sinLeer} archivos`}: el detalle está en «Ver los archivos y el acta».`
      : "",
  ].filter(Boolean);

  const faltaSubir = "Sube primero la oferta de al menos un competidor";
  const hasta = reclamos?.reclamo_hasta ?? null;
  const acciones: AccionDelMenu[] = [
    ...(r
      ? [
          {
            texto: "Volver a comparar",
            icono: <Sparkles size={14} />,
            alElegir: () => comparar.mutate(),
            desactivada: procesando || sinQueComparar,
            motivo: procesando ? "Ya se está comparando" : faltaSubir,
          },
        ]
      : []),
    {
      texto: "Ver los archivos y el acta",
      icono: <FolderOpen size={14} />,
      alElegir: () => setVentana("archivos"),
    },
    {
      texto: "Subir un archivo",
      icono: <Upload size={14} />,
      alElegir: () => setVentana("subir"),
    },
    ...(perdida && reclamos?.corresponde
      ? [
          {
            texto: `Preparar un reclamo${
              !hasta
                ? ""
                : hasta < hoyEnChile()
                  ? ` (venció el ${diaYMes(hasta)})`
                  : ` (hasta el ${diaYMes(hasta)})`
            }`,
            icono: <FileWarning size={14} />,
            alElegir: () => setVentana("reclamo"),
          },
        ]
      : []),
  ];

  return (
    <section className="bg-white rounded-lg shadow p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
          <Scale size={15} /> Comparación de ofertas
        </h2>
        <MenuDeAcciones acciones={acciones} />
      </div>

      {procesando && (
        <p className="flex items-center gap-1.5 text-sm text-gray-700">
          <Loader2 size={14} className="shrink-0 animate-spin" />
          {esLicitacion
            ? "Trayendo las ofertas y comparando: tarda entre 3 y 6 minutos."
            : "La IA está leyendo las ofertas: tarda entre 2 y 5 minutos."}
        </p>
      )}
      {acta.leyendo && (
        <p className="flex items-center gap-1.5 text-sm text-gray-700">
          <Loader2 size={14} className="shrink-0 animate-spin" />
          Leyendo el acta: tarda uno o dos minutos.
        </p>
      )}
      {trabajo?.estado === "error" && (
        <p className="text-sm text-red-600">{trabajo.error}</p>
      )}

      {hojas.map((h) => (
        <HojaDeLaComparacion key={h.nombre} hoja={h} />
      ))}

      {aviso.map((t) => (
        <p key={t} className="text-sm text-amber-800">
          {t}
        </p>
      ))}

      {!r && !cargando && !procesando && (
        <div className="space-y-3">
          {hojas.length === 0 && (
            <p className="text-sm text-gray-600">
              {esLicitacion
                ? "Compara tu oferta con las demás, criterio por criterio."
                : "Sube lo que presentaron los demás y compáralo con tu oferta, criterio por criterio."}
            </p>
          )}
          {yaSeSabeLoMio && mias.length === 0 && (
            <p className="text-sm text-amber-800">
              Todavía no hay nada en «Mi postulación»: arma o sube lo que
              presentaste, que es lo que se compara.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => comparar.mutate()}
              disabled={sinQueComparar}
              title={sinQueComparar ? faltaSubir : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <Sparkles size={14} />
              {esLicitacion ? "Traer y comparar" : "Comparar con IA"}
            </button>
            {!esLicitacion && (
              <button
                type="button"
                onClick={() => setVentana("subir")}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                <Upload size={14} />
                Subir una oferta
              </button>
            )}
          </div>
        </div>
      )}

      {ventana === "archivos" && (
        <ArchivosDeLaComparacion
          oportunidadId={oportunidadId}
          porCompetidor={porCompetidor}
          lectura={r?.lectura ?? []}
          esLicitacion={esLicitacion}
          acta={acta}
          onCerrar={cerrar}
        />
      )}
      {ventana === "subir" && (
        <SubirALaComparacion oportunidadId={oportunidadId} onCerrar={cerrar} />
      )}
      {ventana === "reclamo" && (
        <Modal titulo="Preparar un reclamo" onCerrar={cerrar}>
          <Reclamos
            oportunidadId={oportunidadId}
            comparacionId={comparacionId}
          />
        </Modal>
      )}
    </section>
  );
}
