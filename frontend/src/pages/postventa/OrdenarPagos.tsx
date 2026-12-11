import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Wand2 } from "lucide-react";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  aplicarOrden,
  proponerOrden,
  type EstadoDelComprobante,
  type PropuestaDeOrden,
} from "../../services/payments.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatISOUTCDateToString, hoyEnChile } from "../../utils/dates";
import {
  decisionDe,
  eleccionInicial,
  type EleccionDelSobrante,
} from "./decisionDelSobrante";
import SobranteDeLaVarita from "./SobranteDeLaVarita";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

/**
 * LA VARITA «ORDENAR PAGOS» (doc 14 §Ordenar pagos; Felipe aprobó la
 * maqueta el 10-12-2026). Con pagos registrados, una cuota por cada pago
 * real y después el saldo de cada cuota por cobrar, con su fecha. El total
 * no cambia. Desde el caso 210 (10-12-2026) el pago real lo dice el
 * comprobante leído: si falta uno o no calza, la varita no ordena y lista
 * lo que hay que cargar o corregir. Primero se muestra la propuesta (el motor no cambia nada);
 * «Sí, ordenar» la aplica con la huella: si el plan cambió entretanto, el
 * motor responde 409 y se vuelve a proponer. Desde el caso 353 (10-12-2026)
 * el comprobante manda: un pago cargado por otro monto queda en lo que dice
 * su comprobante, y si los comprobantes suman más que el evento, las cuotas
 * no pasan del total y la varita pregunta qué se hace con lo que sobra
 * (`SobranteDeLaVarita`).
 */

const ELECCION_INICIAL: EleccionDelSobrante = eleccionInicial("");

const CHIP: Record<EstadoDelComprobante, { texto: string; clase: string }> = {
  calza: { texto: "calza", clase: "bg-green-100 text-green-700" },
  no_calza: { texto: "no calza", clase: "bg-amber-100 text-amber-800" },
  sin_comprobante: {
    texto: "sin comprobante",
    clase: "bg-gray-100 text-gray-500",
  },
  sin_leer: { texto: "sin leer", clase: "bg-gray-100 text-gray-500" },
};

const fecha = (d: string) => formatISOUTCDateToString(d);

export default function OrdenarPagos({
  quotationId,
  onOrdenado,
}: {
  readonly quotationId: string;
  readonly onOrdenado: () => void;
}) {
  const queryClient = useQueryClient();
  const [abierto, setAbierto] = useState(false);
  const [propuesta, setPropuesta] = useState<PropuestaDeOrden | null>(null);
  const [cargando, setCargando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [eleccion, setEleccion] =
    useState<EleccionDelSobrante>(ELECCION_INICIAL);

  const proponer = async () => {
    setCargando(true);
    setPropuesta(null);
    setEleccion({ ...ELECCION_INICIAL, fecha: hoyEnChile() });
    try {
      setPropuesta(await proponerOrden(quotationId));
    } catch (error) {
      toast.error(
        `No pude armar la propuesta: ${humanizeApiError(error, "intenta de nuevo.")}`,
      );
      setAbierto(false);
    } finally {
      setCargando(false);
    }
  };

  const abrir = () => {
    setAbierto(true);
    void proponer();
  };

  const ordenar = async () => {
    if (!propuesta) return;
    const porDecidir = propuesta.sobra?.porDecidir ?? 0;
    const decision = porDecidir > 0 ? decisionDe(porDecidir, eleccion) : null;
    if (porDecidir > 0 && !decision) {
      toast.warn("Falta la fecha o el medio de la devolución.");
      return;
    }
    setAplicando(true);
    try {
      await aplicarOrden(quotationId, propuesta.huella, decision);
      toast.success("Pagos ordenados. El plan anterior quedó guardado.");
      setAbierto(false);
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
      void queryClient.invalidateQueries({
        queryKey: ["planAcordado", quotationId],
      });
      onOrdenado();
    } catch (error) {
      const estado = (error as { response?: { status?: number } })?.response
        ?.status;
      if (estado === 409) {
        toast.warn(
          "El plan cambió mientras lo revisabas: te muestro el orden de nuevo.",
        );
        void proponer();
      } else {
        toast.error(
          `No se pudo ordenar: ${humanizeApiError(error, "intenta de nuevo.")}`,
        );
      }
    } finally {
      setAplicando(false);
    }
  };

  const p = propuesta;
  const puedeAplicar = !!p && p.puede && !p.yaOrdenado;

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-blue-600 hover:text-blue-800"
      >
        <Wand2 size={13} /> Ordenar pagos
      </button>
      {abierto && (
        <Modal
          titulo="Ordenar pagos"
          subtitulo="Una cuota por cada pago y, después, lo que falta por cobrar. El total no cambia."
          ancho="max-w-2xl"
          onCerrar={() => setAbierto(false)}
          pie={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="px-3 py-1.5 text-sm text-gray-600"
              >
                {puedeAplicar ? "Dejar como está" : "Cerrar"}
              </button>
              {puedeAplicar && (
                <button
                  type="button"
                  onClick={() => void ordenar()}
                  disabled={aplicando}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {aplicando ? "Ordenando…" : "Sí, ordenar"}
                </button>
              )}
            </div>
          }
        >
          {cargando && (
            <p className="text-sm text-gray-500">
              Revisando los pagos y sus comprobantes…
            </p>
          )}
          {p && !p.puede && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <p className="font-semibold">{p.motivo}</p>
              {(p.pendientes ?? []).length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
                  {(p.pendientes ?? []).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {p && p.puede && p.yaOrdenado && (
            <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-700">
              Los pagos ya están ordenados.
            </p>
          )}
          {p && p.puede && !p.yaOrdenado && (
            <div className="space-y-3">
              <table className="w-full text-sm">
                <tbody>
                  {p.pagos.map((pago) => (
                    <tr key={pago.numero} className="border-b border-gray-100">
                      <td className="py-1.5 pr-2 whitespace-nowrap font-medium text-gray-800">
                        {pago.medio
                          ? `Pago ${pago.numero} · ${pago.medio}`
                          : `Pago ${pago.numero}`}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap text-right font-semibold text-green-700">
                        {pago.enLaCuotaDe ? (
                          <span className="text-xs font-normal text-gray-500">
                            {clp(pago.transferencia ?? 0)} va a la cuota{" "}
                            {pago.enLaCuotaDe}
                          </span>
                        ) : (
                          clp(pago.monto)
                        )}
                        {!pago.enLaCuotaDe &&
                          pago.transferencia !== undefined && (
                            <span className="block text-[11px] font-normal text-violet-700">
                              de una transferencia de {clp(pago.transferencia)}
                            </span>
                          )}
                        {/* Lo cargado se ve siempre que el comprobante lo
                            corrige, también con tope (mejora 3, 11-12-2026). */}
                        {pago.cargado !== undefined && (
                            <span className="block text-[11px] font-normal text-amber-700">
                              cargado {clp(pago.cargado)}
                            </span>
                          )}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap text-gray-500">
                        {fecha(pago.fecha)}
                      </td>
                      <td className="py-1.5 pl-2 whitespace-nowrap text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CHIP[pago.comprobante].clase}`}
                        >
                          {CHIP[pago.comprobante].texto}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {p.saldos.map((s) => (
                    <tr
                      key={`s${s.payment_number}`}
                      className="border-b border-gray-100"
                    >
                      <td className="py-1.5 pr-2 whitespace-nowrap text-gray-700">
                        {s.payment_type || "Saldo"}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap text-right font-semibold text-amber-700">
                        {clp(s.amount)}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap text-gray-500">
                        vence {fecha(s.due_date)}
                      </td>
                      <td className="py-1.5 pl-2 whitespace-nowrap text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            s.status === "vencido"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {s.status === "vencido" ? "vencida" : "pendiente"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="pt-2 pr-2 whitespace-nowrap font-bold text-gray-800">
                      Total
                    </td>
                    <td className="pt-2 px-2 whitespace-nowrap text-right font-bold text-gray-800">
                      {clp(p.total)}
                    </td>
                    <td colSpan={2} className="pt-2 pl-2 text-xs text-gray-400">
                      no cambia
                    </td>
                  </tr>
                </tbody>
              </table>
              <SobranteDeLaVarita
                propuesta={p}
                eleccion={eleccion}
                onCambio={setEleccion}
              />
              {p.avisos.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {p.avisos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-gray-400">
                Cada pago sale de su comprobante leído por BelIA; el efectivo,
                de lo cargado. El plan de hoy queda guardado como respaldo.
              </p>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
