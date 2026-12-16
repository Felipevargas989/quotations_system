import { useState } from "react";
import ConfirmInline from "../../components/ConfirmInline";
import NumberInput from "../../components/inputs/NumberInput";
import Modal from "../../components/Modal";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { nombreDelMedio, type MedioDePago } from "../../constants/facturacion";
import {
  marcarSinCobro,
  quitarPago,
  registrarPago,
  volverAPendiente,
  type CanalDeVenta,
  type CobroDeCabana,
} from "../../services/cobros.service";
import { humanizeApiError } from "../../utils/apiErrors";
import BotonesDelMedio from "./BotonesDelMedio";
import { useCobrosAlDia } from "./cobros";
import { clp } from "./solicitudes";

// «REGISTRAR PAGO» (doc 26 §7; Felipe, 16-12-2026: *"debe ser registrar
// pago… un modal que se abra. Y en ese modal identificar desde qué OTA
// viene… dependiendo de la OTA se cobra o no se cobra"*). De dónde viene la
// reserva decide: si la cobra el canal, no hay nada que cobrar; si no,
// monto y medio, y entra a la caja abierta. El canal cobra el alojamiento;
// los extras (tinaja, tablita) los cobra recepción.

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });

const boton = "rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50";
const AZUL = `${boton} bg-blue-600 text-white hover:bg-blue-700`;
const BLANCO = `${boton} border border-gray-300 text-gray-700 hover:bg-gray-50`;

export default function VentanaDelPago({
  cobro: c,
  canales,
  cajaAbierta,
  onCerrar,
}: {
  readonly cobro: CobroDeCabana;
  readonly canales: CanalDeVenta[];
  readonly cajaAbierta: boolean;
  readonly onCerrar: () => void;
}) {
  const alDia = useCobrosAlDia();
  const [canal, setCanal] = useState(c.canal ?? "");
  const [monto, setMonto] = useState<number | undefined>(c.falta || undefined);
  const [medio, setMedio] = useState<MedioDePago | null>(null);
  const [sinSaldo, setSinSaldo] = useState(false);
  const [otroExtra, setOtroExtra] = useState(false);
  const [quitando, setQuitando] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Una por ventana: dos clics no registran dos pagos.
  const [llave] = useState(() => crypto.randomUUID());

  const elegido = canales.find((x) => x.canal === canal);
  const loCobraElCanal = elegido?.quien === "canal";
  // Lo que quedó debiendo después de lo que cobró el canal son extras.
  const quedanExtras = loCobraElCanal && c.pagado_antes > 0 && !!c.falta;
  const cobraAqui = !loCobraElCanal || quedanExtras || otroExtra;
  const resuelta = c.estado === "pagada" || c.estado === "ya_pagada";
  const otraMoneda = c.falta == null;
  const menos = !otraMoneda && !!monto && monto < (c.falta ?? 0);
  const deMas = !otraMoneda && (monto ?? 0) > (c.falta ?? 0);
  const nombre = c.numero ? `Cabaña ${c.numero}` : (c.cabana ?? "Cabaña");

  const elegirCanal = (nuevo: string) => {
    setCanal(nuevo);
    setOtroExtra(false);
    setMonto(c.falta || undefined);
  };

  const hacer = async (
    que: () => Promise<unknown>,
    listo: string,
    cerrar = true,
  ) => {
    setOcupado(true);
    try {
      await que();
      toast.success(listo);
      alDia();
      if (cerrar) onCerrar();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo guardar."));
    } finally {
      setOcupado(false);
      setQuitando(null);
    }
  };

  const registrar = () => {
    if (!monto || !medio) return;
    void hacer(
      () =>
        registrarPago(c.reserva_id, {
          canal,
          monto: Math.round(monto),
          medio,
          llave,
          ...(menos && sinSaldo ? { sin_saldo: true } : {}),
          ...(loCobraElCanal ? { extra: true } : {}),
        }),
      `${nombre}: ${clp(monto)} registrados en la caja`,
    );
  };
  const sinCobro = (listo: string) =>
    void hacer(() => marcarSinCobro(c.reserva_id, canal), listo);

  const pie = resuelta ? (
    <button type="button" onClick={onCerrar} className={BLANCO}>
      Cerrar
    </button>
  ) : !cobraAqui ? (
    <>
      <button type="button" onClick={onCerrar} className={BLANCO}>
        Cancelar
      </button>
      <button
        type="button"
        disabled={ocupado}
        onClick={() => sinCobro(`${nombre}: la cobra ${elegido?.nombre}`)}
        className={AZUL}
      >
        Confirmar
      </button>
    </>
  ) : (
    <>
      <button
        type="button"
        disabled={ocupado || !canal || c.pagos.length > 0}
        onClick={() => sinCobro(`${nombre}: ya estaba pagada`)}
        title="Pagó antes por web o transferencia, o la cobró el canal: no entra a la caja."
        className={`${BLANCO} mr-auto`}
      >
        Ya estaba pagada
      </button>
      <button
        type="button"
        disabled={
          ocupado || !cajaAbierta || !canal || !monto || !medio || deMas
        }
        onClick={registrar}
        className={AZUL}
      >
        Registrar pago
      </button>
    </>
  );

  return (
    <Modal
      titulo={nombre}
      subtitulo={[c.huesped, c.codigo].filter(Boolean).join(" · ")}
      ancho="max-w-md"
      sinTope
      pie={pie}
      onCerrar={onCerrar}
    >
      <div className="space-y-4 text-sm">
        <div>
          <p className="mb-1 text-xs text-gray-500">Reserva desde</p>
          {resuelta ? (
            <p className="font-medium text-gray-900">
              {c.canal_nombre ?? "Sin definir"}
            </p>
          ) : (
            <SelectWithSearch
              options={canales.map((x) => ({
                value: x.canal,
                label: x.nombre,
              }))}
              value={canal}
              onChange={elegirCanal}
              placeholder="Elige de dónde viene"
              tamano="sm"
              sinLimpiar
              mostrarConteo={false}
            />
          )}
        </div>

        {c.pagado_antes > 0 && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
            Pagó{" "}
            {otraMoneda
              ? `${c.moneda} ${c.pagado_antes.toLocaleString("es-CL")}`
              : clp(c.pagado_antes)}{" "}
            antes de llegar.
          </p>
        )}
        {c.estado === "ya_pagada" && c.pagado_antes < c.total && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
            <span>No se cobra en recepción.</span>
            <button
              type="button"
              disabled={ocupado}
              onClick={() =>
                void hacer(
                  () => volverAPendiente(c.reserva_id),
                  `${nombre} volvió a pendiente`,
                )
              }
              className="shrink-0 font-semibold underline"
            >
              Corregir
            </button>
          </div>
        )}

        {c.pagos.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 px-3">
            {c.pagos.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-gray-900">
                    {clp(p.monto)} · {nombreDelMedio(p.medio)}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {hora(p.registrado_en)}
                    {p.registrado_por_nombre
                      ? ` · ${p.registrado_por_nombre}`
                      : ""}
                  </span>
                </span>
                {quitando === p.id ? (
                  <ConfirmInline
                    question="¿Quitar?"
                    yesLabel="Sí, quitar"
                    busy={ocupado}
                    onYes={() =>
                      void hacer(() => quitarPago(p.id), "Pago quitado")
                    }
                    onNo={() => setQuitando(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setQuitando(p.id)}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Quitar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {!resuelta && loCobraElCanal && (
          <p className="rounded-lg bg-violet-50 px-3 py-2 text-violet-800">
            <strong>{elegido?.nombre} ya cobró el alojamiento.</strong>{" "}
            {cobraAqui
              ? "Aquí se cobran solo los extras."
              : "No se cobra aquí ni entra a la caja."}
          </p>
        )}
        {!resuelta &&
          (!cobraAqui ? (
            <button
              type="button"
              onClick={() => {
                setOtroExtra(true);
                setMonto(undefined);
              }}
              className="text-sm font-semibold text-blue-700 hover:underline"
            >
              Cobrar un extra (tinaja, tablita)
            </button>
          ) : (
            <>
              {elegido?.quien === "tarjeta_virtual" && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
                  Se cobra con la tarjeta virtual que manda {elegido.nombre}, no
                  al huésped.
                </p>
              )}
              {elegido && !elegido.quien && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
                  Falta definir si {elegido.nombre} cobra por su lado. Si ya
                  cobró, marca «Ya estaba pagada».
                </p>
              )}
              <label className="block">
                <span className="mb-1 block text-xs text-gray-500">
                  {otraMoneda
                    ? `Monto en pesos, el del voucher (reserva por ${c.moneda} ${c.total.toLocaleString("es-CL")})`
                    : loCobraElCanal
                      ? "Monto de los extras"
                      : "Monto"}
                </span>
                <NumberInput
                  value={monto}
                  min={1}
                  currency
                  placeholder="$"
                  onChange={(v) => setMonto(v ? Math.round(v) : undefined)}
                />
              </label>
              {deMas && (
                <p className="text-xs text-red-700">
                  Es más de lo que falta ({clp(c.falta ?? 0)}).
                </p>
              )}
              {menos && !otroExtra && (
                <label className="flex items-center gap-2 text-gray-700">
                  <input
                    type="checkbox"
                    checked={sinSaldo}
                    onChange={(e) => setSinSaldo(e.target.checked)}
                  />
                  Con esto queda pagada (el resto lo pagó antes)
                </label>
              )}
              <div>
                <p className="mb-1 text-xs text-gray-500">Pagó con</p>
                <BotonesDelMedio valor={medio} onElegir={setMedio} />
              </div>
              {!cajaAbierta && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800">
                  La caja está cerrada: ábrela en «Caja» para registrar el pago.
                </p>
              )}
            </>
          ))}
      </div>
    </Modal>
  );
}
