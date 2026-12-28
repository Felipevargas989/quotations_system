import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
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
import ComproAqui from "./ComproAqui";
import DebitoOCredito, { BotonesDeTarjeta } from "./DebitoOCredito";
import {
  correoDe,
  estadoDelDocumento,
  faltaDelDocumento,
  montoDelDocumento,
  pideLosPesos,
  type DatosDelDocumento,
} from "./documentoDelPago";
import {
  ALOJAMIENTO,
  comprasCompletas,
  conceptosPedidos,
  faltaDecirQueEs,
  sumaDeLasCompras,
  textoDeLosConceptos,
  type CompraElegida,
  type LoPendiente,
} from "./extrasDelPago";
import PendienteEnAloha from "./PendienteEnAloha";
import { medioCobrado } from "./pendientesDeCabana";
import { clp, horaDe } from "./solicitudes";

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
// DOS PARTES (§7.3, 17-12-2026): lo pendiente en Aloha, que solo se nombra, y
// lo que compró aquí, que se suma aparte. También compra quien ya pagó todo.

const diaMes = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("es-CL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })
    .slice(0, 5);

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
    c.falta === 0 ? medioCobrado(c) : null,
  );
  const [doc, setDoc] = useState<DatosDelDocumento>({
    tipo: "boleta",
    correo: c.correo ?? "",
    receptor: RECEPTOR_VACIO,
  });
  const [sinSaldo, setSinSaldo] = useState(false);
  const cobraElCanal = (x: string) =>
    canales.find((y) => y.canal === x)?.quien === "canal";
  // Si cobra el canal, lo que queda no es alojamiento: hay que decir qué es.
  const deQueParte = (x: string): LoPendiente => ({
    que: cobraElCanal(x) ? "" : ALOJAMIENTO,
    nombre: "",
  });
  const [pendiente, setPendiente] = useState(() => deQueParte(c.canal ?? ""));
  const [compras, setCompras] = useState<CompraElegida[]>([]);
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
  const resuelta = c.estado === "pagada" || c.estado === "ya_pagada";
  const otraMoneda = c.falta == null;
  // Lo pendiente en Aloha: fijo si el canal cobró el alojamiento.
  const cobraSaldo = !resuelta && (!loCobraElCanal || quedanExtras);
  const saldo = cobraSaldo ? ((loCobraElCanal ? c.falta : escrito) ?? 0) : 0;
  const enCompras = sumaDeLasCompras(compras, tarifario);
  const monto = saldo + enCompras;
  const cobrando = cobraSaldo || compras.length > 0;
  const conceptos = conceptosPedidos(pendiente, saldo, compras);
  const faltaDecir =
    !comprasCompletas(compras, tarifario) ||
    (saldo > 0 && faltaDecirQueEs(pendiente));
  const menos = !otraMoneda && saldo > 0 && saldo < (c.falta ?? 0);
  const deMas = !otraMoneda && saldo > (c.falta ?? 0);
  const nombre = c.numero ? `Cabaña ${c.numero}` : (c.cabana ?? "Cabaña");

  // Doc 26 §7.2: el documento. Con uno en camino no se puede pedir otro.
  const estadoDoc = estadoDelDocumento(c);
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
    setMonto(c.falta || undefined);
    setPendiente(deQueParte(nuevo));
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
          ...(conceptos.length ? { conceptos } : {}),
        });
        if (!pideDoc) return undefined;
        try {
          await pedir();
          return `${nombre}: ${clp(monto)} en la caja y ${doc.tipo} solicitada`;
        } catch (e) {
          // La plata ya entró: no se cobra de nuevo, se pide de nuevo.
          toast.error(
            `La ${doc.tipo} no se pudo solicitar: ${humanizeApiError(e, "inténtalo de nuevo.")} Pídela con «Solicitar» en la fila.`,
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
    resuelta && pideDoc && !cobrando ? (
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
    ) : resuelta && !cobrando ? (
      <button type="button" onClick={onCerrar} className={BLANCO}>
        Cerrar
      </button>
    ) : !cobrando ? (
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
        {cobraSaldo && !compras.length ? (
          <button
            type="button"
            disabled={ocupado || !canal || c.registrado > (c.aparte ?? 0)}
            onClick={() => sinCobro(`${nombre}: ya estaba pagada`)}
            title="Pagó antes por web o transferencia, o la cobró el canal: no entra a la caja."
            className={`${BLANCO} mr-auto`}
          >
            Ya estaba pagada
          </button>
        ) : (
          <button type="button" onClick={onCerrar} className={BLANCO}>
            Cancelar
          </button>
        )}
        <button
          type="button"
          disabled={
            ocupado ||
            !cajaAbierta ||
            !canal ||
            !monto ||
            !medio ||
            deMas ||
            faltaDecir ||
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

  // §7.5: pagó con tarjeta en Aloha; falta decir cuál.
  const soloTarjeta =
    resuelta &&
    !cobrando &&
    c.pagos.length > 0 &&
    c.pagos.every((p) => p.medio === "tarjeta");
  const pagoCon = soloTarjeta ? (
    <div className="flex items-center justify-between gap-2">
      <span className="text-gray-700">¿Débito o crédito?</span>
      <BotonesDeTarjeta valor={medio ?? "tarjeta"} onElegir={setMedio} />
    </div>
  ) : (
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
          {resuelta && (c.canal || !cobrando) ? (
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
                      {textoDeLosConceptos(p.conceptos, p.monto)}
                    </span>
                  )}
                  <span className="block truncate text-xs text-gray-500">
                    {p.origen === "aloha"
                      ? `${diaMes(p.registrado_en)} ${horaDe(p.registrado_en)} · Entró solo desde Aloha`
                      : `${horaDe(p.registrado_en)}${p.registrado_por_nombre ? ` · ${p.registrado_por_nombre}` : ""}`}
                  </span>
                  {p.entrada === "por_revisar" && (
                    <span className="block text-xs text-amber-700">
                      No suma en la caja hasta que lo revisen
                    </span>
                  )}
                </span>
                {/* Lo de Aloha se anula en Aloha; aquí solo se dice cuál
                    tarjeta fue, si no se pregunta más abajo. */}
                {p.origen === "aloha" ? (
                  p.medio !== "efectivo" &&
                  !(soloTarjeta && pideDoc) && (
                    <DebitoOCredito pagoId={p.id} medio={p.medio} />
                  )
                ) : quitando === p.id ? (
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
            {cobraSaldo
              ? "Aquí se cobra solo lo que falta."
              : "No se cobra aquí ni entra a la caja."}
          </p>
        )}
        {cobraSaldo && elegido?.quien === "tarjeta_virtual" && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
            Se cobra con la tarjeta virtual que manda {elegido.nombre}, no al
            huésped.
          </p>
        )}
        {cobraSaldo && elegido && !elegido.quien && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
            Falta definir si {elegido.nombre} cobra por su lado. Si ya cobró,
            marca «Ya estaba pagada».
          </p>
        )}
        {cobraSaldo && (
          <PendienteEnAloha
            fijo={loCobraElCanal}
            monto={saldo || undefined}
            rotulo={
              otraMoneda
                ? `Monto en pesos, el del voucher (reserva por ${c.moneda} ${c.total.toLocaleString("es-CL")})`
                : "Monto"
            }
            onMonto={setMonto}
            pendiente={pendiente}
            tarifario={tarifario}
            onCambiar={setPendiente}
          />
        )}
        {deMas && (
          <p className="text-xs text-red-700">
            En Aloha faltan {clp(c.falta ?? 0)}. Si compró algo más, agrégalo
            abajo.
          </p>
        )}
        {menos && (
          <label className="flex items-center gap-2 text-gray-700">
            <input
              type="checkbox"
              checked={sinSaldo}
              onChange={(e) => setSinSaldo(e.target.checked)}
            />
            Con esto queda pagada (el resto lo pagó antes)
          </label>
        )}
        <ComproAqui
          compras={compras}
          tarifario={tarifario}
          onCambiar={setCompras}
        />
        {compras.length > 0 && (
          <p className="flex justify-between border-t border-gray-200 pt-2 text-base font-semibold text-gray-900">
            <span>Total a cobrar</span>
            <span>{clp(monto)}</span>
          </p>
        )}
        {(cobrando || (resuelta && pideDoc)) && pagoCon}
        {pideDoc && (cobrando || resuelta) && (
          <CamposDelDocumento
            datos={doc}
            onCambiar={(cambio) => setDoc((d) => ({ ...d, ...cambio }))}
            monto={montoDelDocumento(c, saldo, enCompras)}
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
