import { Fragment, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import Modal from "../../components/Modal";
import NumberInput from "../../components/inputs/NumberInput";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO, type MedioDePago } from "../../constants/facturacion";
import type { Receptor } from "../../services/facturas.service";
import CamposDelReceptor from "../postventa/facturacion/CamposDelReceptor";
import { clp } from "./solicitudes";
import {
  cuantos,
  emitirEnTanda,
  faltaDeLaFila,
  montoDeLaFila,
  type DatosDeLaFila,
  type FilaParaEmitir,
  type ResultadoDeLaFila,
  type TipoDeDocumento,
} from "./tanda";

// «EMITIR SELECCIONADAS»: LA MISMA VENTANA EN CABAÑAS Y EN RECEPCIÓN (doc 19
// §9.77 y §9.80; Felipe, 09-12-2026: *"selecciono, puede ser boleta, puede
// ser factura, sigue el mismo proceso, las mismas piezas gráficas"*). La
// ventana muestra lo que va a salir, fila por fila: qué es, a quién, el
// documento (boleta o factura, que se cambia ahí mismo), el monto, el medio
// de pago (el que trae cada una, §9.94) y el correo. La factura pide el
// RUT, que llena el resto. La fila incompleta queda en ámbar y no sale hasta
// completarla. Se emite de a una y se detiene en la primera que falla.
// §9.81: también Eventos. Su fila trae el documento armado desde la OC y se
// revisa bajo ella («Revisar»: el documento, «Corregir» y «Aprobar»); solo
// sale la aprobada. Sin correo, la fila de una cabaña muestra el teléfono
// del huésped que trae Aloha.
// §9.94: cada fila sale con el medio que ya trae (el que anotó recepción o
// el de Aloha). «Medio para las que faltan» solo llena las que no traen
// ninguno; cambiar uno anotado se hace en su fila, y la fila lo dice.

const OPCIONES = MEDIOS_DE_PAGO.map((m) => ({
  value: m.value,
  label: m.label,
}));
const medioDe = (m: string) =>
  MEDIOS_DE_PAGO.find((x) => x.value === m)?.label ?? (m || "—");
const NOMBRE: Record<TipoDeDocumento, string> = {
  boleta: "Boleta",
  factura: "Factura",
};

// LA TABLA CABE EN LA VENTANA (Felipe, 11-12-2026, con la #481 de Santo
// Tomás: *"hay que definir los límites y que sea del ancho que tiene el
// modal"*). Tabla de ancho fijo: cada columna tiene su ancho y «A quién» se
// queda con lo que sobra. Siete columnas no cabían sin recortar el número
// de la OC y la razón social, así que el correo va bajo «A quién», en su
// segunda línea (el campo, en Cabañas y Recepción). Lo largo se recorta con
// «…» y se lee entero al pasar el mouse; montos, chips y el selector
// boleta/factura no se parten. Con selectores (Cabañas, Recepción) sus
// columnas son más anchas; sin ellos (Eventos) el ancho se lo llevan el
// número de la OC y el resultado, que siempre queda a la vista.
const ANCHOS_CON_CAMPOS = {
  que: "w-[9rem]",
  documento: "w-[8.75rem]",
  monto: "w-[6.5rem]",
  medio: "w-[10.5rem]",
  resultado: "w-[8rem]",
};
const ANCHOS_DE_LECTURA = {
  que: "w-[11.5rem]",
  documento: "w-[6rem]",
  monto: "w-[6.5rem]",
  medio: "w-[8.5rem]",
  resultado: "w-[9.5rem]",
};
const CELDA = "px-2 py-2";

function Resultado({ r }: { readonly r: ResultadoDeLaFila }) {
  if (r.como === "emitida")
    return (
      <span className="whitespace-nowrap text-xs font-semibold text-emerald-700">
        N° {r.folio ?? "—"}
        {r.aviso && (
          <span
            title={r.aviso}
            className="line-clamp-2 whitespace-normal font-normal text-amber-700"
          >
            {r.aviso}
          </span>
        )}
      </span>
    );
  if (r.como === "solicitada")
    return (
      <span className="whitespace-nowrap text-xs font-semibold text-blue-700">
        Solicitada
      </span>
    );
  if (r.como === "por_confirmar")
    return (
      <span className="whitespace-nowrap text-xs font-semibold text-amber-700">
        Por confirmar
      </span>
    );
  return (
    <span
      className="line-clamp-3 text-xs font-semibold text-red-700"
      title={r.texto}
    >
      No salió: {r.texto}
    </span>
  );
}

export default function EmisionDeSeleccionadas({
  filas,
  solicita = false,
  fuente,
  emitirUna,
  onCerrar,
  onCambio,
  panelDe,
  abierta: abiertaFuera,
  onAbrir,
  bloquearEscape = false,
}: {
  readonly filas: readonly FilaParaEmitir[];
  /** Recepción solicita: cada fila queda como solicitud. */
  readonly solicita?: boolean;
  /** De dónde sale el monto, para el subtítulo («Aloha», «la caja»). */
  readonly fuente: string;
  readonly emitirUna: (
    id: string,
    datos: DatosDeLaFila,
  ) => Promise<ResultadoDeLaFila>;
  readonly onCerrar: () => void;
  /** Algo salió: la lista se pone al día. */
  readonly onCambio: () => void;
  /** §9.81: lo que se revisa bajo la fila abierta (Eventos). */
  readonly panelDe?: (id: string) => ReactNode;
  /** La fila abierta, si quien llama la maneja. */
  readonly abierta?: string | null;
  readonly onAbrir?: (id: string | null) => void;
  /** Con otra ventana encima (la pro forma), Escape no cierra esta. */
  readonly bloquearEscape?: boolean;
}) {
  const [abiertaDentro, setAbiertaDentro] = useState<string | null>(null);
  const abierta = abiertaFuera !== undefined ? abiertaFuera : abiertaDentro;
  const abrir = onAbrir ?? setAbiertaDentro;
  const [datos, setDatos] = useState<Record<string, DatosDeLaFila>>(() =>
    Object.fromEntries(filas.map((f) => [f.id, f.inicial])),
  );
  const [resultados, setResultados] = useState<
    Record<string, ResultadoDeLaFila>
  >({});
  const [enviando, setEnviando] = useState(false);
  const [terminada, setTerminada] = useState(false);

  const cambiar = (id: string, d: Partial<DatosDeLaFila>) =>
    setDatos((x) => ({ ...x, [id]: { ...x[id], ...d } }));
  const cambiarReceptor = (id: string, d: Partial<Receptor>) =>
    setDatos((x) => ({
      ...x,
      [id]: { ...x[id], receptor: { ...x[id].receptor, ...d } },
    }));
  const editables = filas.filter((f) => !f.fija);
  // Las que no traen medio de su fuente, menos las elegidas a mano.
  const [aMano, setAMano] = useState<ReadonlySet<string>>(new Set());
  const sinMedio = editables.filter((f) => !f.inicial.medio);
  const porLlenar = sinMedio.filter((f) => !aMano.has(f.id));
  const aLasQueFaltan = (medio: MedioDePago | "") =>
    setDatos((x) => {
      const n = { ...x };
      for (const f of porLlenar) n[f.id] = { ...n[f.id], medio };
      return n;
    });
  const elegirMedio = (id: string, medio: MedioDePago | "") => {
    cambiar(id, { medio });
    setAMano((x) => new Set(x).add(id));
  };

  // La fila fija se lee de lo que trae (en Eventos cambia al armar o
  // corregir el documento); la editable, de lo que se cambió acá.
  const datosDe = (f: FilaParaEmitir): DatosDeLaFila =>
    f.fija ? f.inicial : (datos[f.id] ?? f.inicial);
  const falta = (f: FilaParaEmitir) => faltaDeLaFila(f, datosDe(f));
  const pendientes = filas.filter((f) => !resultados[f.id]);
  const listas = pendientes.filter((f) => !falta(f));
  const total = listas.reduce((s, f) => s + montoDeLaFila(f, datosDe(f)), 0);
  const porMedio = MEDIOS_DE_PAGO.map((m) => {
    const van = listas.filter((f) => !f.fija && datosDe(f).medio === m.value);
    return {
      ...m,
      n: van.length,
      monto: van.reduce((s, f) => s + montoDeLaFila(f, datosDe(f)), 0),
    };
  }).filter((m) => m.n > 0);
  const verbo = solicita ? "Solicitar" : "Emitir";
  const que = cuantos(listas.map((f) => datosDe(f).tipo));
  const anchos = editables.length > 0 ? ANCHOS_CON_CAMPOS : ANCHOS_DE_LECTURA;

  const emitir = async () => {
    setEnviando(true);
    const { salieron, detenida } = await emitirEnTanda(
      listas.map((f) => ({ id: f.id, datos: datosDe(f) })),
      emitirUna,
      (id, res) => setResultados((x) => ({ ...x, [id]: res })),
    );
    setEnviando(false);
    setTerminada(true);
    if (salieron > 0) onCambio();
    const hecho = solicita ? "solicitados" : "emitidos";
    if (detenida)
      toast.warn(
        `Se detuvo: ${salieron} ${hecho}. La que no salió dice por qué; las siguientes no se mandaron.`,
        { sticky: true },
      );
    else
      toast.success(
        `${salieron} ${salieron === 1 ? "documento" : "documentos"} ${hecho}.`,
      );
  };

  return (
    <Modal
      titulo={
        terminada
          ? `${verbo} seleccionadas: resultado`
          : `¿${verbo} ${que} por ${clp(total)}?`
      }
      subtitulo={
        terminada
          ? undefined
          : `Una por una, con lo que hoy figura en ${fuente}. Si una no sale, se detiene ahí.`
      }
      ancho="max-w-5xl"
      bloquearEscape={enviando || bloquearEscape}
      onCerrar={enviando ? () => undefined : onCerrar}
      pie={
        <div className="flex items-center justify-end gap-2">
          {terminada ? (
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Cerrar
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onCerrar}
                disabled={enviando}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void emitir()}
                disabled={enviando || listas.length === 0}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enviando ? "Enviando…" : `Sí, ${verbo.toLowerCase()} ${que}`}
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {!terminada && editables.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            {porMedio.length > 0 && (
              <p
                data-testid="por-medio"
                className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-700"
              >
                {porMedio.map((m) => (
                  <span key={m.value} className="whitespace-nowrap">
                    {m.label} ({m.n}): <strong>{clp(m.monto)}</strong>
                  </span>
                ))}
              </p>
            )}
            {porLlenar.length > 0 && (
              <div
                role="group"
                aria-label="Medio para las que faltan"
                className="flex items-center gap-2"
              >
                <span className="whitespace-nowrap text-sm text-gray-700">
                  Medio para las que faltan ({porLlenar.length})
                </span>
                <div className="w-44">
                  <SelectWithSearch
                    options={OPCIONES}
                    value=""
                    onChange={(v) =>
                      aLasQueFaltan((v ?? "") as MedioDePago | "")
                    }
                    placeholder="Elegir medio"
                    tamano="sm"
                    sinLimpiar
                    mostrarConteo={false}
                    disabled={enviando}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {/* Sin desplazamiento: la tabla mide lo que mide la ventana. */}
        <div className="rounded-lg border border-gray-200">
          <table
            className="w-full table-fixed text-sm"
            data-testid="tabla-de-la-tanda"
          >
            <colgroup>
              <col className={anchos.que} />
              <col />
              <col className={anchos.documento} />
              <col className={anchos.monto} />
              <col className={anchos.medio} />
              <col className={anchos.resultado} />
            </colgroup>
            <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
              <tr>
                <th className={`whitespace-nowrap rounded-tl-lg ${CELDA}`}>
                  Qué
                </th>
                <th className={`whitespace-nowrap ${CELDA}`}>
                  A quién · Correo
                </th>
                <th className={`whitespace-nowrap ${CELDA}`}>Documento</th>
                <th className={`whitespace-nowrap text-right ${CELDA}`}>
                  Monto
                </th>
                <th className={`truncate ${CELDA}`}>Medio de pago</th>
                <th className={`rounded-tr-lg ${CELDA}`} />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const d = datosDe(f);
                const res = resultados[f.id];
                const le = res ? null : falta(f);
                const rev = f.revision;
                const abiertaEsta =
                  !!panelDe && !!rev && !terminada && abierta === f.id;
                const bloqueada = enviando || !!res || !!f.fija;
                const fondo = le ? "bg-amber-50" : "";
                return (
                  <Fragment key={f.id}>
                    <tr
                      data-testid={`tanda-${f.id}`}
                      className={`border-t border-gray-100 align-top ${fondo}`}
                    >
                      <td className={`${CELDA} text-gray-900`}>
                        <span title={f.titulo} className="block truncate">
                          {f.titulo}
                        </span>
                        {f.detalle && (
                          <span
                            title={f.detalle}
                            className="block truncate text-xs text-gray-500"
                          >
                            {f.detalle}
                          </span>
                        )}
                      </td>
                      <td className={`${CELDA} text-gray-900`}>
                        <span
                          title={f.quien ?? undefined}
                          className="block truncate"
                        >
                          {f.quien ?? "—"}
                        </span>
                        <div className="mt-0.5">
                          {f.fija ? (
                            <span
                              title={d.correo}
                              className="block truncate text-xs text-gray-500"
                            >
                              {d.correo || "Sin correo"}
                            </span>
                          ) : (
                            <>
                              <input
                                type="email"
                                aria-label={`Correo de ${f.titulo}`}
                                value={d.correo}
                                disabled={bloqueada}
                                title={d.correo || undefined}
                                placeholder="cliente@correo.cl"
                                onChange={(e) =>
                                  cambiar(f.id, { correo: e.target.value })
                                }
                                className="w-full min-w-0 rounded-lg border border-gray-300 px-2 py-1 text-sm disabled:bg-gray-50"
                              />
                            </>
                          )}
                          {!d.correo.trim() && f.telefono && (
                            <span
                              title={`Tel. ${f.telefono}: pídele el correo`}
                              className="mt-0.5 block truncate text-xs text-gray-500"
                            >
                              Tel. {f.telefono}: pídele el correo
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={CELDA}>
                        {f.fija ? (
                          <span
                            title={f.fija}
                            className="whitespace-nowrap rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700"
                          >
                            {NOMBRE[d.tipo]}
                          </span>
                        ) : (
                          <div
                            role="group"
                            aria-label={`Documento de ${f.titulo}`}
                            className="flex w-max overflow-hidden rounded-lg border border-gray-300"
                          >
                            {(["boleta", "factura"] as const).map((t) => (
                              <button
                                key={t}
                                type="button"
                                aria-pressed={d.tipo === t}
                                disabled={bloqueada}
                                onClick={() => cambiar(f.id, { tipo: t })}
                                className={`px-2.5 py-1 text-xs ${
                                  d.tipo === t
                                    ? "bg-blue-600 font-semibold text-white"
                                    : "bg-white text-gray-700 hover:bg-gray-50"
                                } disabled:cursor-not-allowed`}
                              >
                                {NOMBRE[t]}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap text-right font-semibold text-gray-900 ${CELDA}`}
                      >
                        {f.pideMonto && !f.fija && !res ? (
                          <>
                            <NumberInput
                              aria-label={`Monto en pesos de ${f.titulo}`}
                              value={d.monto}
                              min={1}
                              currency
                              disabled={bloqueada}
                              placeholder="$"
                              onChange={(v) =>
                                cambiar(f.id, {
                                  monto: v ? Math.round(v) : undefined,
                                })
                              }
                              className="!px-2 !py-1 text-right text-sm"
                            />
                            <span
                              title={`En Aloha figura ${f.pideMonto}: escribe los pesos del voucher`}
                              className="mt-0.5 block truncate text-xs font-normal text-gray-500"
                            >
                              {f.pideMonto}
                            </span>
                          </>
                        ) : (
                          clp(montoDeLaFila(f, d))
                        )}
                      </td>
                      <td className={CELDA}>
                        {f.fija ? (
                          <span
                            title={f.medioTexto ?? medioDe(d.medio)}
                            className="block truncate text-gray-900"
                          >
                            {f.medioTexto ?? medioDe(d.medio)}
                          </span>
                        ) : (
                          <div aria-label={`Medio de ${f.titulo}`} role="group">
                            <SelectWithSearch
                              options={OPCIONES}
                              value={d.medio}
                              onChange={(v) =>
                                elegirMedio(f.id, (v ?? "") as MedioDePago | "")
                              }
                              placeholder="Elegir"
                              tamano="sm"
                              sinLimpiar
                              mostrarConteo={false}
                              disabled={bloqueada}
                            />
                            {f.inicial.medio && d.medio !== f.inicial.medio && (
                              <span className="mt-0.5 block truncate text-xs font-semibold text-amber-800">
                                Venía en {medioDe(f.inicial.medio)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className={CELDA}>
                        {res ? (
                          <Resultado r={res} />
                        ) : rev && panelDe && !terminada ? (
                          <button
                            type="button"
                            onClick={() => abrir(abiertaEsta ? null : f.id)}
                            disabled={enviando}
                            aria-expanded={abiertaEsta}
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold disabled:opacity-50 ${
                              rev.estado === "aprobada"
                                ? "bg-emerald-50 text-emerald-700"
                                : rev.estado === "error"
                                  ? "bg-red-50 text-red-700"
                                  : rev.estado === "armando"
                                    ? "bg-gray-100 text-gray-600"
                                    : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {abiertaEsta ? (
                              <ChevronDown size={12} />
                            ) : (
                              <ChevronRight size={12} />
                            )}
                            {rev.estado === "armando" && (
                              <Loader2 size={12} className="animate-spin" />
                            )}
                            {rev.estado === "aprobada"
                              ? "Aprobada"
                              : rev.estado === "error"
                                ? "No se pudo armar"
                                : rev.estado === "armando"
                                  ? "Armando…"
                                  : "Revisar"}
                          </button>
                        ) : le ? (
                          <span className="block text-xs font-semibold leading-snug text-amber-800">
                            {le}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                    {abiertaEsta && !res && (
                      <tr className="bg-blue-50/40">
                        <td colSpan={6} className="px-3 pb-3 pt-1">
                          <div className="rounded-lg border border-blue-200 bg-white p-3">
                            {panelDe?.(f.id)}
                          </div>
                        </td>
                      </tr>
                    )}
                    {d.tipo === "factura" && !f.fija && !res && (
                      <tr className={fondo}>
                        <td colSpan={6} className="px-3 pb-3">
                          <div className="rounded-lg border border-gray-200 bg-white p-3">
                            <p className="mb-2 text-xs text-gray-500">
                              Factura de {f.titulo}: escribe el RUT y se llena
                              el resto.
                            </p>
                            <CamposDelReceptor
                              receptor={d.receptor}
                              onChange={(campo, valor) =>
                                cambiarReceptor(f.id, { [campo]: valor })
                              }
                              onLlenar={(r) => cambiarReceptor(f.id, r)}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
