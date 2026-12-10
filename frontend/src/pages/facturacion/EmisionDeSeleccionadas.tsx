import { Fragment, useState } from "react";
import Modal from "../../components/Modal";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO, type MedioDePago } from "../../constants/facturacion";
import type { Receptor } from "../../services/facturas.service";
import CamposDelReceptor from "../postventa/facturacion/CamposDelReceptor";
import { clp } from "./solicitudes";
import {
  cuantos,
  emitirEnTanda,
  faltaDe,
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
// de pago (uno para todas y cambio por fila) y el correo. La factura pide el
// RUT, que llena el resto. La fila incompleta queda en ámbar y no sale hasta
// completarla. Se emite de a una y se detiene en la primera que falla.
// La fila «fija» (lo que pidió recepción) sale tal como se pidió.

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

function Resultado({ r }: { readonly r: ResultadoDeLaFila }) {
  if (r.como === "emitida")
    return (
      <span className="whitespace-nowrap text-xs font-semibold text-emerald-700">
        N° {r.folio ?? "—"}
        {r.aviso && (
          <span className="block whitespace-normal font-normal text-amber-700">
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
    <span className="block text-xs font-semibold text-red-700" title={r.texto}>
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
}) {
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
  const aTodas = (medio: MedioDePago | "") =>
    setDatos((x) => {
      const n = { ...x };
      for (const f of editables) n[f.id] = { ...n[f.id], medio };
      return n;
    });

  const falta = (f: FilaParaEmitir) => (f.fija ? null : faltaDe(datos[f.id]));
  const pendientes = filas.filter((f) => !resultados[f.id]);
  const listas = pendientes.filter((f) => !falta(f));
  const total = listas.reduce((s, f) => s + f.monto, 0);
  const verbo = solicita ? "Solicitar" : "Emitir";
  const que = cuantos(listas.map((f) => datos[f.id].tipo));

  const emitir = async () => {
    setEnviando(true);
    const { salieron, detenida } = await emitirEnTanda(
      listas.map((f) => ({ id: f.id, datos: datos[f.id] })),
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
          <div
            role="group"
            aria-label="Medio para todas"
            className="flex items-center gap-2"
          >
            <span className="whitespace-nowrap text-sm text-gray-700">
              Medio de pago para todas
            </span>
            <div className="w-56">
              <SelectWithSearch
                options={OPCIONES}
                value=""
                onChange={(v) => aTodas((v ?? "") as MedioDePago | "")}
                placeholder="Aplicar a todas"
                tamano="sm"
                sinLimpiar
                mostrarConteo={false}
              />
            </div>
          </div>
        )}
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
              <tr>
                <th className="whitespace-nowrap px-3 py-2">Qué</th>
                <th className="whitespace-nowrap px-3 py-2">A quién</th>
                <th className="whitespace-nowrap px-3 py-2">Documento</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">
                  Monto
                </th>
                <th className="whitespace-nowrap px-3 py-2">Medio de pago</th>
                <th className="whitespace-nowrap px-3 py-2">Correo</th>
                <th className="whitespace-nowrap px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const d = datos[f.id];
                const res = resultados[f.id];
                const le = res ? null : falta(f);
                const bloqueada = enviando || !!res || !!f.fija;
                const fondo = le ? "bg-amber-50" : "";
                return (
                  <Fragment key={f.id}>
                    <tr
                      data-testid={`tanda-${f.id}`}
                      className={`border-t border-gray-100 align-top ${fondo}`}
                    >
                      <td className="whitespace-nowrap px-3 py-2 text-gray-900">
                        {f.titulo}
                        {f.detalle && (
                          <span
                            title={f.detalle}
                            className="block max-w-[16rem] truncate text-xs text-gray-500"
                          >
                            {f.detalle}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-gray-900">
                        {f.quien ?? "—"}
                      </td>
                      <td className="px-3 py-2">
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
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-gray-900">
                        {clp(f.monto)}
                      </td>
                      <td className="w-48 px-3 py-2">
                        {f.fija ? (
                          <span className="whitespace-nowrap text-gray-900">
                            {medioDe(d.medio)}
                          </span>
                        ) : (
                          <div aria-label={`Medio de ${f.titulo}`} role="group">
                            <SelectWithSearch
                              options={OPCIONES}
                              value={d.medio}
                              onChange={(v) =>
                                cambiar(f.id, {
                                  medio: (v ?? "") as MedioDePago | "",
                                })
                              }
                              placeholder="Elegir"
                              tamano="sm"
                              sinLimpiar
                              mostrarConteo={false}
                              disabled={bloqueada}
                            />
                          </div>
                        )}
                      </td>
                      <td className="w-64 px-3 py-2">
                        {f.fija ? (
                          <span
                            title={d.correo}
                            className="block max-w-[14rem] truncate text-gray-900"
                          >
                            {d.correo || "Sin correo"}
                          </span>
                        ) : (
                          <input
                            type="email"
                            aria-label={`Correo de ${f.titulo}`}
                            value={d.correo}
                            disabled={bloqueada}
                            placeholder="cliente@correo.cl"
                            onChange={(e) =>
                              cambiar(f.id, { correo: e.target.value })
                            }
                            className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm disabled:bg-gray-50"
                          />
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {res ? (
                          <Resultado r={res} />
                        ) : le ? (
                          <span className="whitespace-nowrap text-xs font-semibold text-amber-800">
                            {le}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                    {d.tipo === "factura" && !f.fija && !res && (
                      <tr className={fondo}>
                        <td colSpan={7} className="px-3 pb-3">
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
