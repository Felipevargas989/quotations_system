import { useState } from "react";
import Modal from "../../components/Modal";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO, type MedioDePago } from "../../constants/facturacion";
import {
  boletearReserva,
  type ReservaPorBoletear,
} from "../../services/aloha.service";
import { clp } from "./solicitudes";
import {
  emitirEnTanda,
  faltaDe,
  type DatosDeLaFila,
  type ResultadoDeLaFila,
} from "./tanda";

// «EMITIR SELECCIONADAS» EN CABAÑAS (doc 19 §9.77). La ventana muestra lo
// que va a salir: cabaña, huésped, monto, medio de pago (uno para todas y
// cambio por fila) y correo editable. La fila sin correo o sin medio queda
// en ámbar y no sale hasta completarla. Solo boletas: la factura y «Ya está
// boleteada» siguen de a una. Recepción solicita (una solicitud por
// cabaña), los demás emiten.

const OPCIONES = MEDIOS_DE_PAGO.map((m) => ({
  value: m.value,
  label: m.label,
}));

const cabanaDe = (r: ReservaPorBoletear) =>
  r.numero ? `Cabaña ${r.numero}` : (r.cabana ?? "Cabaña");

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

export default function EmisionEnTanda({
  reservas,
  solicita,
  onCerrar,
  onCambio,
}: {
  readonly reservas: readonly ReservaPorBoletear[];
  readonly solicita: boolean;
  readonly onCerrar: () => void;
  /** Algo salió: la lista se pone al día. */
  readonly onCambio: () => void;
}) {
  const [datos, setDatos] = useState<Record<string, DatosDeLaFila>>(() =>
    Object.fromEntries(
      reservas.map((r) => [
        r.reserva_id,
        { medio: "", correo: r.correo ?? "" },
      ]),
    ),
  );
  const [resultados, setResultados] = useState<
    Record<string, ResultadoDeLaFila>
  >({});
  const [enviando, setEnviando] = useState(false);
  const [terminada, setTerminada] = useState(false);

  const cambiar = (id: string, d: Partial<DatosDeLaFila>) =>
    setDatos((x) => ({ ...x, [id]: { ...x[id], ...d } }));
  const aTodas = (medio: MedioDePago | "") =>
    setDatos((x) =>
      Object.fromEntries(
        Object.entries(x).map(([id, d]) => [id, { ...d, medio }]),
      ),
    );

  const pendientes = reservas.filter((r) => !resultados[r.reserva_id]);
  const listas = pendientes.filter((r) => !faltaDe(datos[r.reserva_id]));
  const total = listas.reduce((s, r) => s + r.por_boletear, 0);
  const verbo = solicita ? "Solicitar" : "Emitir";
  const n = listas.length;
  const boletas = `${n} ${n === 1 ? "boleta" : "boletas"}`;

  const emitir = async () => {
    setEnviando(true);
    const { salieron, detenida } = await emitirEnTanda(
      listas.map((r) => ({
        reserva_id: r.reserva_id,
        datos: datos[r.reserva_id],
      })),
      boletearReserva,
      (id, res) => setResultados((x) => ({ ...x, [id]: res })),
    );
    setEnviando(false);
    setTerminada(true);
    if (salieron > 0) onCambio();
    const hecho = solicita ? "solicitadas" : "emitidas";
    if (detenida)
      toast.warn(
        `Se detuvo: ${salieron} ${hecho}. La que no salió dice por qué; las siguientes no se mandaron.`,
        { sticky: true },
      );
    else
      toast.success(
        `${salieron} ${salieron === 1 ? "boleta" : "boletas"} ${hecho}.`,
      );
  };

  return (
    <Modal
      titulo={
        terminada
          ? `${verbo} boletas: resultado`
          : `¿${verbo} ${boletas} por ${clp(total)}?`
      }
      subtitulo={
        terminada
          ? undefined
          : "Una por una, con lo que hoy figura en Aloha. Si una no sale, se detiene ahí."
      }
      ancho="max-w-4xl"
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
                disabled={enviando || n === 0}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enviando
                  ? "Enviando…"
                  : `Sí, ${verbo.toLowerCase()} ${boletas}`}
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {!terminada && (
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
                <th className="whitespace-nowrap px-3 py-2">Cabaña</th>
                <th className="whitespace-nowrap px-3 py-2">Huésped</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">
                  Monto
                </th>
                <th className="whitespace-nowrap px-3 py-2">Medio de pago</th>
                <th className="whitespace-nowrap px-3 py-2">Correo</th>
                <th className="whitespace-nowrap px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {reservas.map((r) => {
                const d = datos[r.reserva_id];
                const res = resultados[r.reserva_id];
                const falta = res ? null : faltaDe(d);
                const bloqueada = enviando || !!res;
                return (
                  <tr
                    key={r.reserva_id}
                    data-testid={`tanda-${r.reserva_id}`}
                    className={`border-t border-gray-100 align-top ${falta ? "bg-amber-50" : ""}`}
                  >
                    <td className="whitespace-nowrap px-3 py-2 text-gray-900">
                      {cabanaDe(r)}
                      {r.codigo && (
                        <span className="block text-xs text-gray-500">
                          {r.codigo}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-900">
                      {r.huesped ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-gray-900">
                      {clp(r.por_boletear)}
                    </td>
                    <td className="w-48 px-3 py-2">
                      <div aria-label={`Medio de ${cabanaDe(r)}`} role="group">
                        <SelectWithSearch
                          options={OPCIONES}
                          value={d.medio}
                          onChange={(v) =>
                            cambiar(r.reserva_id, {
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
                    </td>
                    <td className="w-64 px-3 py-2">
                      <input
                        type="email"
                        aria-label={`Correo de ${cabanaDe(r)}`}
                        value={d.correo}
                        disabled={bloqueada}
                        placeholder="huesped@correo.cl"
                        onChange={(e) =>
                          cambiar(r.reserva_id, { correo: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm disabled:bg-gray-50"
                      />
                    </td>
                    <td className="px-3 py-2">
                      {res ? (
                        <Resultado r={res} />
                      ) : falta ? (
                        <span className="whitespace-nowrap text-xs font-semibold text-amber-800">
                          {falta}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
