import { Fragment, ReactNode, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import {
  DocumentoDeLaCuenta,
  EventoDeLaCuenta,
  PendienteDeLaCuenta,
  getCuentaDelCliente,
} from "../../services/cuentaDelCliente.service";
import { formatFechaEvento, hoyEnChile } from "../../utils/dates";

// LA CUENTA DEL CLIENTE (doc 19 §9.97). Felipe, 02-01-2027: *"en el perfil
// del cliente yo debería poder ver en alguna parte si tiene deuda o no
// tiene deuda (…) las facturas pendientes"*. Arriba lo que debe, separado
// en lo que ya tiene factura y lo que no; abajo cada pendiente por
// vencimiento, y lo pagado y lo anulado plegado. No escribe nada.

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

/** Un cliente como Joker tiene 15 estadías por pagar: las primeras a la
 *  vista y el resto con un clic. */
const A_LA_VISTA = 6;

const VERDE = "bg-green-100 text-green-800";
const AZUL = "bg-blue-100 text-blue-800";
const AMBAR = "bg-amber-100 text-amber-800";
const GRIS = "bg-gray-100 text-gray-600";

const nombreDe = (d: Pick<DocumentoDeLaCuenta, "tipo" | "folio">) =>
  `${d.tipo === 39 ? "Boleta" : "Factura"} ${d.folio ?? "s/n"}`;

const textoDelVencimiento = (vence: string | null) =>
  vence
    ? `${vence.slice(0, 10) < hoyEnChile() ? "venció" : "vence"} el ${formatFechaEvento(vence)}`
    : null;

function Evento({ evento }: { evento: EventoDeLaCuenta }) {
  return (
    <Link
      to={`/negocio/${evento.id}`}
      className="text-blue-600 hover:underline"
      title="Abrir la ficha de la cotización"
    >
      N° {evento.numero}
    </Link>
  );
}

function Fila({
  titulo,
  partes,
  monto,
  chip,
  color,
}: {
  titulo: string;
  partes: ReactNode[];
  monto: number;
  chip: string;
  color: string;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_7rem_7.5rem] items-center gap-x-4 gap-y-1 border-t border-gray-100 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-900">{titulo}</p>
        <p className="text-xs text-gray-500 break-words">
          {partes.filter(Boolean).map((parte, i) => (
            <Fragment key={i}>
              {i > 0 && " · "}
              <span>{parte}</span>
            </Fragment>
          ))}
        </p>
      </div>
      <span className="text-right text-sm font-semibold text-gray-900 whitespace-nowrap tabular-nums">
        {clp(monto)}
      </span>
      <span
        className={`col-start-2 sm:col-start-3 justify-self-end sm:justify-self-start whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}
      >
        {chip}
      </span>
    </li>
  );
}

function Plegable({
  titulo,
  cuantos,
  children,
}: {
  titulo: string;
  cuantos: number;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  if (cuantos === 0) return null;
  return (
    <div className="border-t border-gray-100">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
        className="flex w-full items-center gap-2 py-2.5 text-left text-sm font-semibold text-gray-700 hover:text-gray-900"
      >
        <ChevronRight
          size={16}
          className={`shrink-0 text-gray-400 transition-transform ${abierto ? "rotate-90" : ""}`}
        />
        {titulo}
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${GRIS}`}
        >
          {cuantos}
        </span>
      </button>
      {abierto && <ul>{children}</ul>}
    </div>
  );
}

function Pendiente({
  p,
  conFacturacion,
}: {
  p: PendienteDeLaCuenta;
  conFacturacion: boolean;
}) {
  const vence = textoDelVencimiento(p.vence);
  if (p.clase === "documento")
    return (
      <Fila
        titulo={nombreDe(p)}
        partes={[
          p.evento && <Evento key="e" evento={p.evento} />,
          p.razon_social,
          vence,
          p.debe < p.total && `abonada en parte, total ${clp(p.total)}`,
        ]}
        monto={p.debe}
        chip="Por cobrar"
        color={AZUL}
      />
    );
  const sinFactura = p.clase === "sin_factura" && conFacturacion;
  return (
    <Fila
      titulo={p.evento.tipo || "Evento"}
      partes={[<Evento key="e" evento={p.evento} />, vence]}
      monto={p.debe}
      chip={
        p.clase === "facturado_fuera"
          ? "Facturada fuera"
          : sinFactura
            ? "Sin factura"
            : "Por cobrar"
      }
      color={sinFactura ? AMBAR : AZUL}
    />
  );
}

export default function CuentaDelCliente({ clientId }: { clientId: string }) {
  // Cuelga de la llave del resumen: lo que refresca uno refresca la otra.
  const consulta = useQuery({
    queryKey: ["clientSummary", clientId, "cuenta"],
    queryFn: () => getCuentaDelCliente(clientId),
    staleTime: 0,
  });
  const [todas, setTodas] = useState(false);
  const cuenta = consulta.data;
  if (cuenta === null) return null;

  const ocultas = cuenta ? cuenta.pendientes.length - A_LA_VISTA : 0;
  const filaDe = (
    d: DocumentoDeLaCuenta,
    chip: string,
    color: string,
    detalle?: string | null,
  ) => (
    <Fila
      key={d.id}
      titulo={nombreDe(d)}
      partes={[
        formatFechaEvento(d.fecha),
        d.evento && <Evento key="e" evento={d.evento} />,
        d.razon_social,
        detalle,
      ]}
      monto={d.total}
      chip={chip}
      color={color}
    />
  );

  return (
    <section className="bg-white rounded-lg shadow p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
          <Wallet size={18} className="self-center" /> Cuenta del cliente
        </h2>
        {cuenta && (
          <p
            className={`text-xl font-bold whitespace-nowrap ${cuenta.debe > 0 ? "text-red-600" : "text-green-700"}`}
          >
            {cuenta.debe > 0 ? `Debe ${clp(cuenta.debe)}` : "Sin deuda"}
          </p>
        )}
      </div>

      {consulta.isPending && (
        <p className="mt-3 text-sm text-gray-400">Cargando…</p>
      )}
      {consulta.isError && !cuenta && (
        <p className="mt-3 text-sm text-red-600">
          No se pudo cargar la cuenta del cliente.
        </p>
      )}

      {cuenta && (
        <div className="mt-3">
          {cuenta.con_facturacion && cuenta.debe > 0 && (
            <div className="mb-3 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-blue-50 px-3 py-2.5 text-sm text-blue-800">
                Con factura
                <b className="block text-lg whitespace-nowrap">
                  {clp(cuenta.con_factura)}
                </b>
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                Sin factura
                <b className="block text-lg whitespace-nowrap">
                  {clp(cuenta.sin_factura)}
                </b>
              </div>
            </div>
          )}
          <ul>
            {cuenta.pendientes
              .slice(0, todas ? undefined : A_LA_VISTA)
              .map((p) => (
                <Pendiente
                  key={p.clase === "documento" ? p.id : p.evento.id}
                  p={p}
                  conFacturacion={cuenta.con_facturacion}
                />
              ))}
          </ul>
          {ocultas > 0 && (
            <button
              type="button"
              aria-expanded={todas}
              onClick={() => setTodas((t) => !t)}
              className="w-full border-t border-gray-100 py-2.5 text-left text-sm font-semibold text-blue-600 hover:underline"
            >
              {todas ? "Ver menos" : `Ver ${ocultas} más`}
            </button>
          )}
          <Plegable titulo="Pagadas" cuantos={cuenta.pagadas.length}>
            {cuenta.pagadas.map((d) => filaDe(d, "Pagada", VERDE))}
          </Plegable>
          <Plegable titulo="Anuladas" cuantos={cuenta.anuladas.length}>
            {cuenta.anuladas.map((d) =>
              filaDe(
                d,
                "Anulada",
                GRIS,
                d.nota ? `con la nota de crédito ${d.nota}` : null,
              ),
            )}
          </Plegable>
          <Plegable
            titulo="Facturas sin evento"
            cuantos={cuenta.sin_evento.length}
          >
            {cuenta.sin_evento.map((d) =>
              filaDe(d, "Sin evento", GRIS, "no suma a la deuda"),
            )}
          </Plegable>
        </div>
      )}
    </section>
  );
}
