import { useMemo, useRef, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { Check, FileText, Pencil, Loader2 } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { marcaDelAmbiente } from "../../constants/facturacion";
import {
  emitirDte,
  guardarAprobada,
  prepararDte,
  proFormaDelDte,
  revisarDte,
  type DtePedido,
  type EventoPorFacturar,
  type FacturaAprobada,
  type OcSinLeer,
  type PreparacionDelDte,
} from "../../services/facturas.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatMomento } from "../../utils/dates";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import CorregirDte, { type EnCorreccion } from "./CorregirDte";
import EmisionDeSeleccionadas from "./EmisionDeSeleccionadas";
import type { DatosDeLaFila, FilaParaEmitir, ResultadoDeLaFila } from "./tanda";
import DocumentoDelDte from "./DocumentoDelDte";
import type { FilaDeLaOc } from "./FacturasDeLaOc";
import LoDelEvento from "./LoDelEvento";
import VisorDeLaProForma from "./VisorDeLaProForma";
import {
  nombreDeLaLinea,
  porClave,
  revisablesDe,
  type Revisable,
} from "./revisables";
import {
  loQueLeFalta,
  revisarUnoParaLaMasiva,
  type RevisadoParaLaMasiva,
} from "./revisarUnoParaLaMasiva";

// §9.81 (Felipe, 09-12-2026: *"las mismas piezas gráficas, los mismos
// comportamientos y la misma navegabilidad"*): desde ahora todo esto vive
// en la ventana común «Emitir seleccionadas» (`EmisionDeSeleccionadas`),
// la misma de Cabañas y Recepción. Cada documento es una fila; «Revisar»
// abre bajo ella lo de siempre (lo del evento, el documento, «Corregir»,
// «Aprobar» y la pro forma) y «Sí, emitir…» emite las aprobadas. Las
// flechas «2 de 5» y «Facturar las N aprobadas» salieron: las reemplazan
// las filas y el botón de la ventana.
//
// «FACTURAR SELECCIONADOS» DE «POR FACTURAR» (doc 19 §9.31; Felipe, 08-11:
// *"ahí debería desplegarse un modal con la misma estructura de documento
// (…) así puedo revisar una por una (como cuando reviso los pagos, con la
// flecha arriba con un botón de corregir y un botón de aprobar) y luego al
// final pinchar el facturar todas"*; vio la maqueta y dijo *"sí, así"*).
// Reemplaza a la facturación masiva de §9.21:
// - BelIA arma el documento de cada evento marcado como «Emitir DTE» al
//   abrirse (`revisarUnoParaLaMasiva`: sus OC, factura o boleta, desde la
//   OC con saldo o la cotización).
// - Se revisan uno por uno, con las flechas arriba («2 de 5»), como los
//   días de las fichas en Personas. Arriba, «Lo del evento» (sus OC y lo
//   que hay que mirar); abajo, el documento con las secciones de «Nuevo
//   documento» (`DocumentoDelDte`).
// - «Corregir» (§9.32; Felipe, 08-11: *"no me gustan todos estos chip"*)
//   abre el mismo documento por secciones, con casillas (`CorregirDte`, la
//   pieza de «Nuevo DTE»), desde lo que se está revisando (lo de BelIA o lo
//   ya corregido). Abajo, «Cancelar», «Listo» (vuelve al documento con lo
//   corregido) y «Aprobar». Corregir uno ya aprobado lo deja sin aprobar
//   hasta que se apruebe de nuevo.
// - «Aprobar» lo deja listo, tal como se ve, y pasa al siguiente sin
//   aprobar. Lo que no está listo no se aprueba: dice qué le falta.
// - «Facturar las N aprobadas · $X» las emite una tras otra (desde el 08-11,
//   §9.33, sin volver a preguntar: cada una ya se aprobó); si una se corta o
//   no sale, se detiene ahí (lo emitido queda emitido). Las que no se
//   aprobaron no se emiten.
// - Un evento con varias OC con saldo va en una factura por OC (Felipe,
//   08-11: *"una factura por cada OC"*, como Santo Tomás con sus tres): cada
//   una se revisa, aprueba y emite aparte, a nombre del comprador de su OC.
//   BelIA lee el evento una sola vez, y la barra cuenta lo de las anteriores
//   del mismo evento.
// - Lo aprobado queda guardado (§9.48; Felipe, 11-11: *"ya revisé y dejé la
//   facturación hecha (…) la próxima persona, cuando decida facturar, la
//   factura está lista, llegar y pinchar no más"*): «Aprobar» guarda el
//   documento tal como se ve y quien entre después, otro día u otra
//   persona, lo encuentra aprobado, con quién lo aprobó. Al abrirse, el
//   motor lo revisa de nuevo: si algo cambió y ya no está listo, vuelve a
//   quedar sin aprobar y dice qué le falta. «Corregir» lo saca de lo
//   guardado, y lo emitido también.

/** Una aprobada guardada se abre con su documento, revisado de nuevo por
 *  el motor; lo de BelIA va igual, para que «Corregir» tenga de dónde. */
const revisarLaGuardada = async (
  it: Revisable,
  guardada: FacturaAprobada,
  preparar: (id: string) => Promise<PreparacionDelDte>,
): Promise<RevisadoParaLaMasiva> => {
  const [deBelia, vista] = await Promise.all([
    revisarUnoParaLaMasiva(it.evento.id, it.ocId, preparar, it.linea).catch(
      () => null,
    ),
    revisarDte(it.evento.id, guardada.pedida),
  ]);
  return {
    ...(deBelia ?? {}),
    tipo: guardada.pedida.tipo,
    pedida: guardada.pedida,
    vista,
  };
};

/** §9.59: la factura de una línea de la OC lleva su línea, también si
 *  «Corregir» armó el documento de nuevo. */
const conSuLinea = (pedida: DtePedido, it: Revisable): DtePedido =>
  it.linea != null && it.ocId != null
    ? { ...pedida, orden_de_compra_id: it.ocId, linea_de_la_oc: it.linea }
    : pedida;

const claseBoton =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";

export default function RevisionDeLaFacturacion({
  eventos,
  noLeidas,
  aprobadas = [],
  onCerrar,
  onEmitidos,
}: {
  /** Los marcados, en el orden de la lista. */
  readonly eventos: readonly EventoPorFacturar[];
  readonly noLeidas: readonly OcSinLeer[];
  /** §9.48: lo aprobado y guardado, como estaba al abrir la ventana. */
  readonly aprobadas?: readonly FacturaAprobada[];
  readonly onCerrar: () => void;
  readonly onEmitidos: () => void;
}) {
  const items = useMemo(() => revisablesDe(eventos), [eventos]);
  // Fijas mientras la ventana está abierta, como los eventos.
  const [guardadas] = useState(() => porClave(aprobadas));
  // Las facturas de un mismo evento comparten la lectura de BelIA.
  const preparaciones = useRef(new Map<string, Promise<PreparacionDelDte>>());
  const prepararUnaVez = (id: string) => {
    const guardada = preparaciones.current.get(id);
    if (guardada) return guardada;
    const nueva = prepararDte(id);
    preparaciones.current.set(id, nueva);
    return nueva;
  };
  const revisados = useQueries({
    queries: items.map((it) => ({
      queryKey: ["facturacion", "revision", it.clave],
      queryFn: () => {
        const guardada = guardadas.get(it.clave);
        return guardada
          ? revisarLaGuardada(it, guardada, prepararUnaVez)
          : revisarUnoParaLaMasiva(
              it.evento.id,
              it.ocId,
              prepararUnaVez,
              it.linea,
            );
      },
      gcTime: 0,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      retry: false,
    })),
  });
  // §9.60: las guardadas armadas (listas para revisar) no cuentan como
  // aprobadas.
  const aprobadaGuardada = (clave: string) => {
    const g = guardadas.get(clave);
    return !!g && g.estado !== "armada";
  };
  // Parte en la primera que falta por aprobar (o en la primera, si todas
  // vienen aprobadas: llegar y facturar).
  const [indice, setIndice] = useState(() =>
    Math.max(
      0,
      items.findIndex((x) => !aprobadaGuardada(x.clave)),
    ),
  );
  const [corregidos, setCorregidos] = useState<
    Record<string, RevisadoParaLaMasiva>
  >({});
  const [marcados, setAprobados] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        items.filter((x) => aprobadaGuardada(x.clave)).map((x) => x.clave),
      ),
  );
  // §9.60: las armadas, guardadas para revisar sin aprobar.
  const [armadas, setArmadas] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        items
          .filter((x) => guardadas.get(x.clave)?.estado === "armada")
          .map((x) => x.clave),
      ),
  );
  // Lo que se está guardando o quitando: «Facturar» lo espera, para que
  // nada quede guardado después de emitido.
  const enCamino = useRef(new Set<Promise<unknown>>());
  const seguir = (p: Promise<unknown>) => {
    enCamino.current.add(p);
    void p.finally(() => enCamino.current.delete(p));
  };
  const [corrigiendo, setCorrigiendo] = useState(false);
  // Lo que se está corrigiendo, con su revisión del motor.
  const [enCurso, setEnCurso] = useState<EnCorreccion | null>(null);
  // §9.81: el documento abierto bajo su fila (al abrir, el primero que
  // falta por aprobar).
  const [abierto, setAbierto] = useState(true);
  // §9.63: la pro forma que se está armando («bajar» o «guardar»).
  const [armandoProForma, setArmandoProForma] = useState(false);
  const [proForma, setProForma] = useState<{
    pdf: Blob;
    archivo: string;
  } | null>(null);

  const dteDe = (j: number): RevisadoParaLaMasiva | undefined =>
    corregidos[items[j].clave] ?? revisados[j]?.data;
  // Aprobado de verdad: una guardada que al abrirse ya no está lista (algo
  // cambió desde que se aprobó) no cuenta hasta corregirla y aprobarla.
  const aprobados: ReadonlySet<string> = new Set(
    items
      .filter((x, j) => marcados.has(x.clave) && dteDe(j)?.vista.ok !== false)
      .map((x) => x.clave),
  );
  const item = items[indice];
  const evento = item.evento;
  const consulta = revisados[indice];
  const dte = dteDe(indice);
  const aprobado = aprobados.has(item.clave);
  const armada = !aprobado && armadas.has(item.clave);
  const guardada = guardadas.get(item.clave);
  // Lo de las otras facturas APROBADAS de este mismo evento (una por OC):
  // la barra del evento las cuenta como facturadas; las que no se
  // aprueban, no (Felipe, 08-11: *"solo debería sumar las que están
  // aprobadas + ya facturadas"*).
  const enEstaRevision = items.reduce(
    (s, x, j) =>
      j !== indice && x.evento.id === evento.id && aprobados.has(x.clave)
        ? s + (dteDe(j)?.vista.montos?.total ?? 0)
        : s,
    0,
  );
  // §9.60: las facturas de la OC de esta, una por fila (la que se revisa,
  // las aprobadas, las armadas y las por revisar).
  const ocDe = (j: number) =>
    items[j].ocId ?? dteDe(j)?.pedida.orden_de_compra_id ?? null;
  const ocActual = ocDe(indice);
  const vistaActual =
    (corrigiendo ? enCurso?.dte.vista : null) ?? dte?.vista ?? null;
  // Quién dejó la que se revisa en su estado, si sigue como se guardó.
  const quienLaGuardo =
    guardada &&
    !corregidos[item.clave] &&
    (aprobado || armada) &&
    (guardada.estado === "armada") === armada
      ? `${guardada.aprobada_por_nombre} · ${formatMomento(guardada.aprobada_en, "diaMes")}`
      : null;
  // Sin OC, las del evento sin OC (§9.60, «Opción 1, lista»).
  const filasDeLaOc: FilaDeLaOc[] = items.flatMap((x, j): FilaDeLaOc[] => {
    if (x.evento.id !== evento.id || ocDe(j) !== ocActual) return [];
    const d = j === indice ? undefined : dteDe(j);
    const pedida =
      j === indice
        ? ((corrigiendo ? enCurso?.dte.pedida : null) ?? dte?.pedida)
        : d?.pedida;
    return [
      {
        clave: x.clave,
        etiqueta:
          x.linea != null
            ? nombreDeLaLinea(x.linea).replace("línea", "Línea")
            : (j === indice ? dte : dteDe(j))?.tipo === 39
              ? "Boleta"
              : "Factura",
        nota: pedida?.referencias.find((r) => r.tipo === "802")?.folio || null,
        monto: (j === indice ? vistaActual : d?.vista)?.montos?.total ?? null,
        estado: aprobados.has(x.clave)
          ? "aprobada"
          : armadas.has(x.clave)
            ? "armada"
            : "por_revisar",
        actual: j === indice,
        quien: j === indice ? quienLaGuardo : null,
      },
    ];
  });
  const falta = dte ? loQueLeFalta(dte.vista) : null;

  const ir = (j: number) => {
    setCorrigiendo(false);
    setEnCurso(null);
    setIndice(j);
    setAbierto(true);
  };

  /** §9.48: «Aprobar» la guarda aprobada; §9.60: «Dejar armada», lista
   *  para revisar, sin aprobarla. */
  const guardar = (
    estado: "armada" | "aprobada",
    corregido?: RevisadoParaLaMasiva,
  ) => {
    const documento = corregido ?? dte;
    if (!documento) return;
    if (corregido) setCorregidos((c) => ({ ...c, [item.clave]: corregido }));
    const { clave } = item;
    const sacar = (s: ReadonlySet<string>) => {
      const n = new Set(s);
      n.delete(clave);
      return n;
    };
    const nuevos = new Set(aprobados);
    const nuevasArmadas = new Set(armadas);
    if (estado === "aprobada") {
      nuevos.add(clave);
      nuevasArmadas.delete(clave);
    } else {
      nuevos.delete(clave);
      nuevasArmadas.add(clave);
    }
    setAprobados(nuevos);
    setArmadas(nuevasArmadas);
    seguir(
      guardarAprobada(
        evento.id,
        item.ocId,
        conSuLinea(documento.pedida, item),
        estado,
      ).catch((err) => {
        setAprobados(sacar);
        setArmadas(sacar);
        toast.error(
          humanizeApiError(
            err,
            estado === "aprobada"
              ? `No se pudo guardar la aprobación del #${evento.numero}.`
              : `No se pudo dejar armada la del #${evento.numero}.`,
          ),
        );
      }),
    );
    setCorrigiendo(false);
    setEnCurso(null);
    // Sigue con el próximo que falta por aprobar (y, al armar, por armar).
    // §9.81: después de la última vuelve a las de arriba que quedaron sin
    // aprobar (una saltada con otra fila).
    const falta = (x: Revisable) =>
      !nuevos.has(x.clave) &&
      (estado === "aprobada" || !nuevasArmadas.has(x.clave));
    const despues = items.findIndex((x, j) => j > indice && falta(x));
    const siguiente =
      despues >= 0
        ? despues
        : items.findIndex((x, j) => j < indice && falta(x));
    if (siguiente >= 0) setIndice(siguiente);
    else setAbierto(false);
  };
  // §9.60 (Felipe, 25-11: *"el dejar armada es un proceso interno (…)
  // nosotros corregimos, aprobamos, facturamos"*): la ventana solo aprueba;
  // la armada la deja el sistema.
  const aprobar = (corregido?: RevisadoParaLaMasiva) =>
    guardar("aprobada", corregido);

  // §9.61 (Felipe, 27-11, con la línea 40 de la #407): «Corregir» ya no
  // borra lo guardado. Antes lo quitaba al abrir, y con «Cancelar» (o sin
  // volver a aprobar) la factura armada se perdía y había que pedir de nuevo
  // la nota de pedido. Ahora lo guardado sigue igual hasta que se guarda lo
  // corregido: «Aprobar» lo reemplaza aprobado y «Listo» lo deja armado.
  const corregir = () => {
    setEnCurso(null);
    setCorrigiendo(true);
  };

  /** «Listo»: vuelve al documento con lo corregido, sin aprobarlo. Si la
   *  factura ya estaba guardada, lo corregido queda guardado como armada. */
  const listo = () => {
    if (!enCurso) return;
    const corregido = enCurso.dte;
    const { clave } = item;
    setCorregidos((c) => ({ ...c, [clave]: corregido }));
    if (marcados.has(clave) || armadas.has(clave)) {
      const eraAprobada = marcados.has(clave);
      setAprobados((a) => {
        const n = new Set(a);
        n.delete(clave);
        return n;
      });
      setArmadas((a) => new Set(a).add(clave));
      seguir(
        guardarAprobada(
          evento.id,
          item.ocId,
          conSuLinea(corregido.pedida, item),
          "armada",
        ).catch((err) => {
          // No se guardó: lo guardado sigue como estaba.
          if (eraAprobada) setAprobados((a) => new Set(a).add(clave));
          else setArmadas((a) => new Set(a).add(clave));
          toast.error(
            humanizeApiError(
              err,
              `No se pudo guardar lo corregido del #${evento.numero}.`,
            ),
          );
        }),
      );
    }
    setCorrigiendo(false);
    setEnCurso(null);
  };

  /** §9.81: cada aprobada sale con la emisión de siempre, desde la misma
   *  ventana que Cabañas y Recepción (que se detiene en la primera que
   *  falla). Antes espera lo que se está guardando, para que nada quede
   *  guardado después de emitido. */
  const emitirUna = async (clave: string): Promise<ResultadoDeLaFila> => {
    await Promise.allSettled([...enCamino.current]);
    const j = items.findIndex((x) => x.clave === clave);
    const d = j >= 0 ? dteDe(j) : undefined;
    if (!d) return { como: "error", texto: "El documento no está armado." };
    const doc = await emitirDte(
      items[j].evento.id,
      conSuLinea(d.pedida, items[j]),
    );
    if (doc.estado === "por_confirmar") return { como: "por_confirmar" };
    return {
      como: "emitida",
      folio: doc.folio,
      aviso: marcaDelAmbiente(doc.ambiente).trim() || null,
    };
  };

  // LA PRO FORMA (doc 19 §9.63; Felipe, 02-12: muchos clientes piden ver la
  // factura antes de que se emita). Sale de lo que se está mirando: lo
  // corregido si se está corrigiendo, y si no, lo revisado. No emite ni
  // guarda nada: se abre en su visor.
  const pedidaActual =
    (corrigiendo ? enCurso?.dte.pedida : null) ?? dte?.pedida;
  const verProForma = async () => {
    if (!pedidaActual) return;
    setArmandoProForma(true);
    try {
      const { pdf, archivo } = await proFormaDelDte(
        evento.id,
        conSuLinea(pedidaActual, item),
      );
      setProForma({
        pdf,
        archivo:
          archivo ??
          `Pro forma ${evento.numero}${item.ocNumero ? ` OC ${item.ocNumero}` : ""}.pdf`,
      });
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo armar la pro forma."));
    } finally {
      setArmandoProForma(false);
    }
  };

  // CADA BOTÓN, SIEMPRE EN SU LUGAR (Felipe, 01-12): «Pro forma» a la
  // izquierda; «Corregir» y «Aprobar» a la derecha, y al corregir,
  // «Cancelar», «Listo» y «Aprobar» en el mismo lugar. «Facturar» ya no va
  // acá: es el «Sí, emitir…» de la ventana (§9.81).
  const anchoAprobar = "min-w-[6.75rem] justify-center";
  const porQueNo =
    corrigiendo && enCurso && !enCurso.listo
      ? loQueLeFalta(enCurso.dte.vista)
      : null;

  const panel = (
    <div className="space-y-3">
      <LoDelEvento
        evento={evento}
        noLeidas={noLeidas}
        vista={(corrigiendo ? enCurso?.dte.vista : null) ?? dte?.vista ?? null}
        tipo={(corrigiendo ? enCurso?.dte.tipo : null) ?? dte?.tipo}
        ocActual={ocActual}
        enEstaRevision={enEstaRevision}
        filasDeLaOc={filasDeLaOc}
      />
      {corrigiendo && dte ? (
        <CorregirDte
          key={item.clave}
          quotationId={evento.id}
          inicial={dte}
          onCambio={setEnCurso}
        />
      ) : dte ? (
        <DocumentoDelDte pedida={dte.pedida} vista={dte.vista} />
      ) : consulta?.isError ? (
        <p className="text-sm text-red-600">
          {humanizeApiError(consulta.error, "No se pudo armar este documento.")}
        </p>
      ) : (
        // §9.80: sin «BelIA está…» a la vista; solo que se está armando.
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 size={14} className="animate-spin" /> Armando el documento…
        </p>
      )}
      {porQueNo && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800"
        >
          No se puede aprobar: {porQueNo}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void verProForma()}
          disabled={!pedidaActual || armandoProForma}
          title="Muestra cómo va a quedar la factura. No emite ni guarda nada."
          className={claseBoton}
        >
          <FileText size={14} /> {armandoProForma ? "Armando…" : "Pro forma"}
        </button>
        <div className="ml-auto flex items-center gap-2">
          {corrigiendo ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setCorrigiendo(false);
                  setEnCurso(null);
                }}
                className={claseBoton}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={listo}
                disabled={!enCurso}
                className={claseBoton}
              >
                Listo
              </button>
              <button
                type="button"
                onClick={() => enCurso && aprobar(enCurso.dte)}
                disabled={!enCurso?.listo}
                title={
                  enCurso && !enCurso.listo
                    ? (loQueLeFalta(enCurso.dte.vista) ?? "Revisando…")
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 ${anchoAprobar}`}
              >
                <Check size={14} /> Aprobar
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={corregir}
                disabled={!dte}
                className={claseBoton}
              >
                <Pencil size={14} /> Corregir
              </button>
              <button
                type="button"
                onClick={() => aprobar()}
                disabled={aprobado || !dte?.vista.ok}
                title={falta ?? undefined}
                className={`${claseBoton} ${anchoAprobar} ${aprobado ? "border-emerald-300 text-emerald-700" : ""}`}
              >
                <Check size={14} /> {aprobado ? "Aprobada" : "Aprobar"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  // Cada documento, una fila de la ventana común: lo que va a salir, con su
  // revisión. Se corrige solo en «Revisar» (lleva la OC y sus referencias).
  const filas: FilaParaEmitir[] = items.map((it, j) => {
    const d = dteDe(j);
    const q = revisados[j];
    const g = guardadas.get(it.clave);
    const quien =
      g && !corregidos[it.clave]
        ? `${g.aprobada_por_nombre} · ${formatMomento(g.aprobada_en, "diaMes")}`
        : null;
    const receptor = d?.pedida.receptor;
    return {
      id: it.clave,
      titulo: `#${it.evento.numero}${it.ocNumero ? ` · OC ${it.ocNumero}` : ""}`,
      detalle:
        it.linea != null
          ? nombreDeLaLinea(it.linea)
          : (it.evento.cliente ?? null),
      quien: receptor?.razon_social || it.evento.cliente || "—",
      monto: d?.vista.montos?.total ?? 0,
      inicial: {
        tipo: d?.tipo === 39 ? "boleta" : "factura",
        medio: (d?.pedida.medio_de_pago ?? "") as DatosDeLaFila["medio"],
        correo: receptor?.correo ?? "",
        receptor: { ...RECEPTOR_VACIO, ...(receptor ?? {}) },
      },
      fija: "Se corrige en «Revisar»: lleva la OC y sus referencias.",
      medioTexto:
        d?.pedida.forma_de_pago === 2
          ? `Crédito a ${d.pedida.plazo_dias ?? 30} días`
          : null,
      revision: aprobados.has(it.clave)
        ? { estado: "aprobada", quien }
        : d
          ? { estado: "por_revisar" }
          : q?.isError
            ? {
                estado: "error",
                texto: humanizeApiError(q.error, "No se pudo armar."),
              }
            : { estado: "armando" },
    };
  });

  return (
    <>
      <EmisionDeSeleccionadas
        filas={filas}
        fuente="los documentos aprobados"
        emitirUna={emitirUna}
        onCambio={onEmitidos}
        onCerrar={onCerrar}
        panelDe={(clave) => (clave === item.clave ? panel : null)}
        abierta={abierto ? item.clave : null}
        onAbrir={(clave) => {
          if (clave == null) {
            setAbierto(false);
            setCorrigiendo(false);
            setEnCurso(null);
            return;
          }
          const j = items.findIndex((x) => x.clave === clave);
          if (j >= 0) ir(j);
        }}
        bloquearEscape={proForma !== null}
      />
      {proForma && (
        <VisorDeLaProForma
          pdf={proForma.pdf}
          archivo={proForma.archivo}
          onCerrar={() => setProForma(null)}
        />
      )}
    </>
  );
}
