import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Modal from "../../components/Modal";
import Tooltip from "../../components/Tooltip";
import { previaPreliminar } from "../../services/people.service";
import { eventosQueryOptions } from "./FichasTab";
import type { DiaDeLinea, LineaDeNomina, PreviaNomina } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { nombreBanco, etiquetaTipoCuenta } from "../../utils/bancos";
import { formatearRut, limpiarRut } from "../../utils/rut";
import { useCopiarDato } from "../../hooks/useCopiarDato";
import { formatFechaEvento } from "../../utils/dates";

/**
 * EL CUERPO DE LA REVISIÓN — compartido (18-08).
 *
 * La misma tabla en dos momentos: en Nómina, "Revisa antes de subir al
 * banco" (lo liquidado, por pagar); y en la ficha de un evento, al
 * pinchar "Liquidar este evento…", como instancia de aprobación con lo
 * que QUEDARÍA por pagar (Felipe, 18-08: "podría traerme
 * preliminarmente el mismo modal que me mostrará después en nómina").
 * Un solo cuerpo para que las dos digan exactamente lo mismo.
 */

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

export default function CuerpoDeRevision({
  previa,
  isLoading,
  error,
}: {
  readonly previa: PreviaNomina | undefined;
  readonly isLoading: boolean;
  readonly error: unknown;
}) {
  const { data: eventos = [] } = useQuery(eventosQueryOptions);
  // Pinchar el nombre, el RUT o la cuenta los copia, para pegarlos en el banco
  // (Felipe, 18-12). El RUT va sin puntos ni guion: el banco los pone.
  const { copiado, copiar } = useCopiarDato();
  const copiable = (clave: string, mostrar: string, texto: string) => (
    <button
      type="button"
      onClick={() => void copiar(clave, texto)}
      title={copiado === clave ? "Copiado" : `Copiar ${texto}`}
      className={`-mx-1 px-1 rounded tabular-nums transition-colors ${
        copiado === clave
          ? "bg-emerald-50 text-emerald-700"
          : "hover:bg-blue-50 hover:text-blue-700"
      }`}
    >
      {mostrar}
    </button>
  );
  const nombreOrigen = useMemo(() => {
    const m = new Map(eventos.map((q) => [q.id, q.cliente]));
    return (qid: string | null) =>
      qid === null ? "Staff" : (m.get(qid) ?? "Evento");
  }, [eventos]);

  /** El desglose de una cifra: de dónde sale y cuántos días. */
  const desglose = (
    linea: LineaDeNomina,
    cual: "jornadas" | "propinas" | "total",
  ) => {
    const partes = linea.detalle
      .map((d) => ({
        nombre: nombreOrigen(d.quotation_id),
        dias: d.dias,
        monto:
          cual === "total" ? d.jornadas + d.propinas : (d[cual] ?? 0),
      }))
      .filter((d) => d.monto > 0);
    return {
      lista: partes,
      texto: partes
        .map(
          (d) =>
            `${d.nombre}: ${d.dias} ${d.dias === 1 ? "día" : "días"} · ${clp(d.monto)}`,
        )
        .join(" — "),
    };
  };

  // EL DESGLOSE AL PINCHAR (Felipe 27-08): el globito es el vistazo;
  // el clic abre el mismo desglose día a día de la pantalla de pago.
  const [viendoDetalle, setViendoDetalle] = useState<LineaDeNomina | null>(
    null,
  );

  /** La cifra con su explicación al pasar el mouse. */
  const cifra = (
    linea: LineaDeNomina,
    cual: "jornadas" | "propinas" | "total",
    monto: number,
    clase: string,
  ) => {
    if (!monto) return <span className="text-gray-400">—</span>;
    const d = desglose(linea, cual);
    return (
      <Tooltip
        // Las columnas de la derecha abren hacia la izquierda: si no, el
        // detalle se sale del modal y se corta (Felipe, 17-08).
        lado="izquierda"
        titulo={d.texto}
        contenido={
          <span className="block space-y-0.5">
            {d.lista.map((x) => (
              <span key={x.nombre} className="flex justify-between gap-3">
                <span>
                  {x.nombre}
                  <span className="text-gray-400">
                    {" "}
                    · {x.dias} {x.dias === 1 ? "día" : "días"}
                  </span>
                </span>
                <span className="tabular-nums">{clp(x.monto)}</span>
              </span>
            ))}
          </span>
        }
      >
        <button
          type="button"
          onClick={() => setViendoDetalle(linea)}
          title="Ver el desglose día a día"
          className={clase}
        >
          {clp(monto)}
        </button>
      </Tooltip>
    );
  };

  const dato = (v: string | null | undefined) =>
    v && v.trim() ? v : <span className="text-red-600">falta</span>;

  return (
    <>
      {isLoading ? (
        <p className="text-sm text-gray-500 py-6 text-center">Calculando…</p>
      ) : error || !previa ? (
        <p className="text-sm text-red-700 py-6 text-center">
          {humanizeApiError(error)}
        </p>
      ) : (
        <div className="space-y-3">
          {previa.fichas_repetidas.length > 0 && (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {previa.fichas_repetidas.join(", ")}{" "}
              {previa.fichas_repetidas.length === 1
                ? "aparece"
                : "aparecen"}{" "}
              con más de una ficha y el mismo RUT. Se paga una sola vez —
              conviene unificar esas fichas en Personal.
            </p>
          )}
          {previa.sin_cuenta.length > 0 && (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Sin cuenta bancaria: {previa.sin_cuenta.join(", ")}. La nómina
              se genera igual; ese pago tendrás que resolverlo aparte.
            </p>
          )}

          {/* Sin overflow-x-auto: ese contenedor recorta también hacia
              ARRIBA, y el detalle al pasar el mouse por una cifra de la
              primera fila quedaba cortado (Felipe, 17-08). El modal ya es
              ancho para las siete columnas; si un día no cupiera, el
              propio modal desplaza. */}
          <div className="overflow-visible">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-2 font-semibold">Persona</th>
                  <th className="py-2 pr-2 font-semibold">RUT</th>
                  <th className="py-2 pr-2 font-semibold">Banco</th>
                  <th className="py-2 pr-2 font-semibold">Cuenta</th>
                  <th className="py-2 pr-2 font-semibold">Tipo</th>
                  <th className="py-2 pr-2 font-semibold text-right">
                    Jornadas
                  </th>
                  <th className="py-2 pr-2 font-semibold text-right">
                    Propinas
                  </th>
                  <th className="py-2 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {previa.personas.map((p) => (
                  <tr key={p.person_ids.join("-")}>
                    <td className="py-2 pr-2 font-medium text-gray-900 whitespace-nowrap">
                      {copiable(
                        `nombre-${p.person_ids.join("-")}`,
                        p.nombre,
                        p.nombre,
                      )}
                      {p.person_ids.length > 1 && (
                        <span className="ml-1.5 text-xs text-amber-700">
                          ({p.person_ids.length} fichas)
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-2 tabular-nums whitespace-nowrap">
                      {p.rut
                        ? copiable(
                            `rut-${p.person_ids.join("-")}`,
                            formatearRut(p.rut),
                            limpiarRut(p.rut),
                          )
                        : dato(null)}
                    </td>
                    <td className="py-2 pr-2 whitespace-nowrap">
                      {p.bank_code ? nombreBanco(p.bank_code) : dato(null)}
                    </td>
                    <td className="py-2 pr-2 tabular-nums whitespace-nowrap">
                      {p.account_number
                        ? copiable(
                            `cuenta-${p.person_ids.join("-")}`,
                            p.account_number,
                            p.account_number,
                          )
                        : dato(null)}
                    </td>
                    {/* El tipo en su columna: pegado al número, cada
                        largo de cuenta lo corría (Felipe, 18-08). */}
                    <td className="py-2 pr-2 text-xs text-gray-400 whitespace-nowrap">
                      {/* Sin el banco entre paréntesis: ya está en su
                          columna, y «CuentaRUT (BancoEstado)» empujaba el
                          Total fuera de la ventana (Felipe, 18-12). */}
                      {p.account_type
                        ? etiquetaTipoCuenta(p.account_type as never).replace(
                            / \(.*\)$/,
                            "",
                          )
                        : ""}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums text-gray-600">
                      {cifra(p, "jornadas", p.jornadas, "cursor-help")}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums text-gray-600">
                      {cifra(p, "propinas", p.propinas, "cursor-help")}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-900">
                      {cifra(
                        p,
                        "total",
                        p.total,
                        "cursor-help font-semibold underline decoration-dotted decoration-gray-300 underline-offset-4",
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {/* LOS TRES TOTALES AL PIE (Felipe, 18-08): jornadas,
                    propinas y el total — cada uno bajo su columna. Se
                    suman de lo que se ve, así cuadran con la lista. */}
                <tr className="border-t-2 border-gray-300">
                  <td colSpan={5} className="py-2 text-right font-medium">
                    Total a subir
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums font-semibold text-gray-700">
                    {clp(previa.personas.reduce((t, p) => t + p.jornadas, 0))}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums font-semibold text-gray-700">
                    {clp(previa.personas.reduce((t, p) => t + p.propinas, 0))}
                  </td>
                  <td className="py-2 text-right tabular-nums font-bold text-gray-900">
                    {clp(previa.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        {viendoDetalle && (
        <DetalleDeLinea
          linea={viendoDetalle}
          nombreOrigen={nombreOrigen}
          onCerrar={() => setViendoDetalle(null)}
        />
      )}
      </div>
      )}
    </>
  );
}

/**
 * LA REVISIÓN ANTES DE LIQUIDAR (Felipe, 18-08): al pinchar "Liquidar
 * este evento…" se abre esto como instancia de aprobación — la misma
 * tabla que Nómina, con lo que QUEDARÍA por pagar de este evento. Si
 * aprueba, pasa a la evaluación de la gente y al cierre; si no, "Volver"
 * lo deja en la ficha para seguir ajustando, sin reabrir nada.
 */
export function RevisionAntesDeLiquidar({
  quotationId,
  nombreEvento,
  onAprobar,
  onVolver,
}: {
  readonly quotationId: string;
  readonly nombreEvento: string;
  readonly onAprobar: () => void;
  readonly onVolver: () => void;
}) {
  const {
    data: previa,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["people", "previa-preliminar", quotationId],
    queryFn: () => previaPreliminar(quotationId),
    staleTime: 0,
    refetchOnMount: "always",
  });
  return (
    <Modal
      titulo="Revisa antes de liquidar"
      subtitulo={
        previa
          ? `${nombreEvento} · ${previa.personas.length} ${
              previa.personas.length === 1 ? "persona" : "personas"
            } · ${clp(previa.total)} — así quedaría por pagar`
          : nombreEvento
      }
      ancho="max-w-5xl"
      onCerrar={onVolver}
      pie={
        <>
          <button
            type="button"
            onClick={onVolver}
            className="mr-auto px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            Volver a la ficha
          </button>
          <button
            type="button"
            onClick={onAprobar}
            disabled={isLoading || !previa}
            className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-black disabled:opacity-40 whitespace-nowrap"
          >
            Aprobar y evaluar al equipo →
          </button>
        </>
      }
    >
      <CuerpoDeRevision previa={previa} isLoading={isLoading} error={error} />
    </Modal>
  );
}

/** El mismo desglose día a día de la pantalla de pago (Felipe 27-08):
 *  secciones como banda con subtotal, cada día con su evento y área. */
function DetalleDeLinea({
  linea,
  nombreOrigen,
  onCerrar,
}: {
  readonly linea: LineaDeNomina;
  readonly nombreOrigen: (qid: string | null) => string;
  readonly onCerrar: () => void;
}) {
  const fecha = (d: string | null) => {
    if (!d) return "Sin fecha";
    const t = formatFechaEvento(d, "largo", d);
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const dias = linea.dias
    .slice()
    .sort((a, b) => (a.day ?? "").localeCompare(b.day ?? ""));
  const fila = (d: DiaDeLinea, monto: number, k: string) => (
    <li key={k} className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="block text-sm text-gray-900">{fecha(d.day)}</span>
        <span className="block text-xs text-gray-500 truncate">
          {nombreOrigen(d.quotation_id)}
          {d.area && ` · ${d.area}`}
        </span>
      </span>
      <span className="tabular-nums text-sm text-gray-900 whitespace-nowrap">
        {clp(monto)}
      </span>
    </li>
  );
  const seccion = (
    titulo: string,
    subtotal: number,
    filas: readonly ReactNode[],
  ) =>
    subtotal > 0 && (
      <section className="mt-4 first:mt-0">
        <h4 className="flex items-center justify-between bg-gray-100 rounded-md px-2.5 py-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-gray-600">
            {titulo}
          </span>
          <span className="tabular-nums text-sm font-semibold text-gray-900">
            {clp(subtotal)}
          </span>
        </h4>
        <ul className="divide-y divide-gray-100">{filas}</ul>
      </section>
    );
  return (
    <Modal titulo={linea.nombre} ancho="max-w-md" onCerrar={onCerrar}>
      {seccion(
        "Jornadas",
        linea.jornadas,
        dias
          .filter((d) => d.jornada > 0)
          .map((d) => fila(d, d.jornada, `j-${d.quotation_id ?? "dia"}-${d.day ?? ""}`)),
      )}
      {seccion(
        "Propinas",
        linea.propinas,
        dias
          .filter((d) => d.propina > 0)
          .map((d) => fila(d, d.propina, `p-${d.quotation_id ?? "dia"}-${d.day ?? ""}`)),
      )}
      <div className="flex items-center justify-between border-t border-gray-300 mt-4 pt-3">
        <span className="text-base font-bold text-gray-900">Total</span>
        <span className="tabular-nums text-base font-bold text-gray-900">
          {clp(linea.total)}
        </span>
      </div>
    </Modal>
  );
}
