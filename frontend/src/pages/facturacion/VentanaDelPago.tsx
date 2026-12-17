import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
import NumberInput from "../../components/inputs/NumberInput";
import Modal from "../../components/Modal";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import {
  MEDIOS_DE_PAGO,
  nombreDelMedio,
  type MedioDePago,
} from "../../constants/facturacion";
import { boletearReserva } from "../../services/aloha.service";
import { getTarifario } from "../../services/boletas.service";
import {
  marcarSinCobro,
  quitarPago,
  registrarPago,
  volverAPendiente,
  type CanalDeVenta,
  type CobroDeCabana,
} from "../../services/cobros.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import CamposDelDocumento from "./CamposDelDocumento";
import { useCobrosAlDia } from "./cobros";
import {
  correoDe,
  estadoDelDocumento,
  faltaDelDocumento,
  montoDelDocumento,
  pideLosPesos,
  type DatosDelDocumento,
} from "./documentoDelPago";
import QueSeCobro from "./QueSeCobro";
import {
  conceptosPedidos,
  extraNuevo,
  extrasCompletos,
  sumaDeLosExtras,
  textoDeLosConceptos,
  type ExtraElegido,
} from "./extrasDelPago";
import { clp } from "./solicitudes";

// «REGISTRAR PAGO» (doc 26 §7; Felipe, 16-12-2026: *"debe ser registrar
// pago… un modal que se abra. Y en ese modal identificar desde qué OTA
// viene… dependiendo de la OTA se cobra o no se cobra"*). De dónde viene la
// reserva decide: si la cobra el canal, no hay nada que cobrar; si no,
// monto y medio, y entra a la caja abierta. El canal cobra el alojamiento;
// los extras (tinaja, tablita) los cobra recepción.
//
// CON SU BOLETA O FACTURA (§7.2, el mismo día: *"registrar pago y solicitar
// documentos debería ser el mismo paso"*): en recepción (`solicita`) un solo
// botón registra el pago y pide el documento por todo lo pagado. El pago va
// primero: si la solicitud no sale, la plata ya quedó en la caja y la fila
// ofrece pedirla de nuevo, sin cobrar otra vez. Sin nada que cobrar, la
// ventana solo pide el documento.
//
// QUÉ SE COBRÓ (§7.3, 17-12-2026): Aloha solo entrega el saldo. Cuando el
// canal ya cobró el alojamiento, se eligen los extras y ellos suman el pago;
// en las demás es opcional, y lo que no sea extra es alojamiento.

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
  solicita = false,
  onCerrar,
}: {
  readonly cobro: CobroDeCabana;
  readonly canales: CanalDeVenta[];
  readonly cajaAbierta: boolean;
  /** Recepción: pide la boleta o factura en el mismo paso. Los demás cargos
   *  emiten directo, desde «Por boletear». */
  readonly solicita?: boolean;
  readonly onCerrar: () => void;
}) {
  const alDia = useCobrosAlDia();
  const [canal, setCanal] = useState(c.canal ?? "");
  const [escrito, setMonto] = useState<number | undefined>(
    c.falta || undefined,
  );
  // El de lo ya cobrado, si fue uno solo.
  const [medio, setMedio] = useState<MedioDePago | null>(() =>
    c.falta === 0 && new Set(c.pagos.map((p) => p.medio)).size === 1
      ? c.pagos[0].medio
      : null,
  );
  const [doc, setDoc] = useState<DatosDelDocumento>({
    tipo: "boleta",
    correo: c.correo ?? "",
    receptor: RECEPTOR_VACIO,
  });
  const [sinSaldo, setSinSaldo] = useState(false);
  const [otroExtra, setOtroExtra] = useState(false);
  const cobraElCanal = (x: string) =>
    canales.find((y) => y.canal === x)?.quien === "canal";
  const [extras, setExtras] = useState<ExtraElegido[]>(() =>
    cobraElCanal(c.canal ?? "") ? [extraNuevo()] : [],
  );
  const tarifario = (
    useQuery({ queryKey: ["boletas", "tarifario"], queryFn: getTarifario })
      .data ?? []
  ).filter((t) => t.activo);
  const [quitando, setQuitando] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Una por ventana: dos clics no registran dos pagos.
  const [llave] = useState(() => crypto.randomUUID());

  const elegido = canales.find((x) => x.canal === canal);
  const loCobraElCanal = cobraElCanal(canal);
  // Lo que quedó debiendo después de lo que cobró el canal son extras.
  const quedanExtras = loCobraElCanal && c.pagado_antes > 0 && !!c.falta;
  const cobraAqui = !loCobraElCanal || quedanExtras || otroExtra;
  const resuelta = c.estado === "pagada" || c.estado === "ya_pagada";
  const otraMoneda = c.falta == null;
  // Solo extras: el pago es lo que suman. En las demás, el monto se escribe.
  const enExtras = sumaDeLosExtras(extras, tarifario);
  const monto = loCobraElCanal ? enExtras || undefined : escrito;
  const extrasDeMas = !loCobraElCanal && enExtras > (monto ?? 0);
  const faltanExtras = !extrasCompletos(extras, tarifario) || extrasDeMas;
  const menos = !otraMoneda && !!monto && monto < (c.falta ?? 0);
  const deMas = !otraMoneda && (monto ?? 0) > (c.falta ?? 0);
  const nombre = c.numero ? `Cabaña ${c.numero}` : (c.cabana ?? "Cabaña");

  // Doc 26 §7.2: el documento. Con uno en camino no se puede pedir otro.
  const estadoDoc = estadoDelDocumento(c);
  const cobrando = !resuelta && cobraAqui;
  const pideDoc =
    solicita &&
    !!c.documento &&
    estadoDoc !== "solicitada" &&
    (cobrando || estadoDoc === "por_pedir");
  const conPesos = pideLosPesos(c, cobrando);
  const faltaDoc = pideDoc ? faltaDelDocumento(doc, conPesos) : null;
  const pedir = () =>
    boletearReserva(c.reserva_id, {
      correo: correoDe(doc),
      medio_de_pago: medio as MedioDePago,
      tipo: doc.tipo,
      ...(doc.tipo === "factura" ? { receptor: doc.receptor } : {}),
      ...(conPesos && doc.pesos ? { monto: doc.pesos } : {}),
    });

  const elegirCanal = (nuevo: string) => {
    setCanal(nuevo);
    setOtroExtra(false);
    setMonto(c.falta || undefined);
    setExtras(cobraElCanal(nuevo) ? [extraNuevo()] : []);
  };

  const hacer = async (
    que: () => Promise<unknown>,
    listo: string,
    cerrar = true,
  ) => {
    setOcupado(true);
    try {
      const dicho = await que();
      toast.success(typeof dicho === "string" ? dicho : listo);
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
      async () => {
        await registrarPago(c.reserva_id, {
          canal,
          monto: Math.round(monto),
          medio,
          llave,
          ...(menos && sinSaldo ? { sin_saldo: true } : {}),
          ...(loCobraElCanal ? { extra: true } : {}),
          ...(enExtras > 0 ? { conceptos: conceptosPedidos(extras) } : {}),
        });
        if (!pideDoc) return undefined;
        try {
          await pedir();
          return `${nombre}: ${clp(monto)} en la caja y ${doc.tipo} solicitada`;
        } catch (e) {
          // La plata ya entró: no se cobra de nuevo, se pide de nuevo.
          toast.error(
            `La ${doc.tipo} no se pudo solicitar: ${humanizeApiError(e, "inténtalo de nuevo.")} Pídela con «Solicitar ${doc.tipo}» en la fila.`,
          );
          return undefined;
        }
      },
      `${nombre}: ${clp(monto)} registrados en la caja`,
    );
  };
  const soloPedir = () =>
    void hacer(pedir, `${nombre}: ${doc.tipo} solicitada`);
  const sinCobro = (listo: string) =>
    void hacer(
      () => marcarSinCobro(c.reserva_id, canal),
      listo,
      // Con algo pagado por documentar, la ventana sigue para pedirlo.
      !(solicita && estadoDoc === "por_pedir"),
    );

  const pie =
    resuelta && pideDoc ? (
      <>
        <button type="button" onClick={onCerrar} className={BLANCO}>
          Cancelar
        </button>
        <button
          type="button"
          disabled={ocupado || !cajaAbierta || !medio || !!faltaDoc}
          onClick={soloPedir}
          className={AZUL}
        >
          Solicitar {doc.tipo}
        </button>
      </>
    ) : resuelta ? (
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
            ocupado ||
            !cajaAbierta ||
            !canal ||
            !monto ||
            !medio ||
            deMas ||
            faltanExtras ||
            !!faltaDoc
          }
          onClick={registrar}
          className={AZUL}
        >
          {pideDoc
            ? `Registrar pago y solicitar ${doc.tipo}`
            : "Registrar pago"}
        </button>
      </>
    );

  const pagoCon = (
    <div>
      <p className="mb-1 text-xs text-gray-500">Pagó con</p>
      <SelectWithSearch
        options={MEDIOS_DE_PAGO.map((m) => ({ ...m }))}
        value={medio ?? ""}
        onChange={(v) => setMedio((v || null) as MedioDePago | null)}
        placeholder="Elige cómo pagó"
        tamano="sm"
        sinLimpiar
        mostrarConteo={false}
      />
    </div>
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
                  {!!p.conceptos?.length && (
                    <span className="block text-xs text-gray-700">
                      {textoDeLosConceptos(p.conceptos)}
                    </span>
                  )}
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
                setExtras([extraNuevo()]);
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
              {!loCobraElCanal && (
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-500">
                    {otraMoneda
                      ? `Monto en pesos, el del voucher (reserva por ${c.moneda} ${c.total.toLocaleString("es-CL")})`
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
              )}
              <QueSeCobro
                extras={extras}
                tarifario={tarifario}
                onCambiar={setExtras}
                saldo={loCobraElCanal ? c.falta : null}
              />
              {loCobraElCanal && (
                <p className="flex justify-between border-t border-gray-200 pt-2 font-semibold text-gray-900">
                  <span>Se cobra</span>
                  <span>{clp(monto ?? 0)}</span>
                </p>
              )}
              {quedanExtras && monto !== c.falta && !deMas && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
                  En Aloha faltan {clp(c.falta ?? 0)}
                  {monto ? `: no calza con lo elegido` : ""}.
                </p>
              )}
              {!loCobraElCanal && enExtras > 0 && !extrasDeMas && (
                <p className="text-xs text-gray-500">
                  Los otros {clp((monto ?? 0) - enExtras)} son alojamiento.
                </p>
              )}
              {extrasDeMas && (
                <p className="text-xs text-red-700">
                  Los extras suman {clp(enExtras)}: más que el monto.
                </p>
              )}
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
              {pagoCon}
            </>
          ))}
        {resuelta && pideDoc && pagoCon}
        {pideDoc && (cobrando || resuelta) && (
          <CamposDelDocumento
            datos={doc}
            onCambiar={(cambio) => setDoc((d) => ({ ...d, ...cambio }))}
            monto={montoDelDocumento(c, cobrando ? (monto ?? 0) : 0)}
            conPesos={conPesos}
          />
        )}
        {solicita && estadoDoc === "solicitada" && (
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-blue-900">
            Su boleta o factura ya está solicitada
            {cobrando
              ? ". Este pago se pide aparte, cuando la emitan."
              : ": falta que la emitan."}
          </p>
        )}
        {!cajaAbierta && (cobrando || (resuelta && pideDoc)) && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800">
            La caja está cerrada: ábrela en «Caja»{" "}
            {cobrando ? "para registrar el pago" : "para solicitar"}.
          </p>
        )}
        {faltaDoc && (monto || resuelta) && medio && (
          <p className="text-xs text-amber-700">{faltaDoc}.</p>
        )}
      </div>
    </Modal>
  );
}
