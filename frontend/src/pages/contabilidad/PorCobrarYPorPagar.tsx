import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import {
  cambiarMesDePago,
  type CuentasDeHoy,
} from "../../services/contabilidad.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { rotuloDeMes, suma } from "./mesesYMontos";

// LO POR COBRAR Y LO POR PAGAR (doc 29 §3.2, 28-12-2026). Cada proveedor
// lleva el mes en que se le paga: al cambiarlo, la caja se mueve.

export type ListaAbierta = "cobrar" | "pagar" | null;

const SIN_FECHA = "sin-fecha";
/** Cuántos proveedores se ven sin pedir el resto. */
const A_LA_VISTA = 12;

const FACTURA = {
  pendiente: { texto: "Por facturar", clases: "bg-amber-100 text-amber-800" },
  parcial: { texto: "Parcial", clases: "bg-blue-100 text-blue-800" },
  facturado: { texto: "Facturado", clases: "bg-green-100 text-green-800" },
};

const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
const diaCorto = (f: string) => f.split("-").reverse().join("-");
const hoyEnChile = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(
    new Date(),
  );

const TITULO = "px-2 py-2 text-left text-sm font-medium text-gray-600";
const CELDA = "border-t border-gray-100 px-2 py-2 text-sm text-gray-800";

function PorCobrar({ filas }: { readonly filas: CuentasDeHoy["porCobrar"] }) {
  const hoy = hoyEnChile();
  const vencido = suma(filas.filter((f) => f.vence < hoy).map((f) => f.monto));
  return (
    <>
      <p className="mb-2 text-sm text-gray-600">
        Eventos ya hechos, según Eventia. Vencen 30 días después.
        {vencido > 0 && (
          <span className="font-medium text-red-600">
            {" "}
            Vencido: {pesos(vencido)}.
          </span>
        )}
      </p>
      <table className="w-full">
        <thead>
          <tr>
            <th className={TITULO}>Evento</th>
            <th className={`${TITULO} text-right`}>Monto</th>
            <th className={TITULO}>Factura</th>
            <th className={`${TITULO} text-right`}>Vence</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id}>
              <td className={CELDA}>
                <Link
                  to={`/post-venta/${f.id}`}
                  className="text-blue-700 hover:underline"
                >
                  {f.numero} · {f.cliente}
                </Link>
              </td>
              <td className={`${CELDA} whitespace-nowrap text-right`}>
                {pesos(f.monto)}
              </td>
              <td className={CELDA}>
                {f.factura ? (
                  <span
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${FACTURA[f.factura].clases}`}
                  >
                    {FACTURA[f.factura].texto}
                  </span>
                ) : (
                  "–"
                )}
              </td>
              <td
                className={`${CELDA} whitespace-nowrap text-right ${f.vence < hoy ? "font-medium !text-red-600" : ""}`}
              >
                {diaCorto(f.vence)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function PorPagar({
  cuentas,
  mesesDePago,
}: {
  readonly cuentas: CuentasDeHoy;
  readonly mesesDePago: readonly string[];
}) {
  const cliente = useQueryClient();
  const [todos, setTodos] = useState(false);
  const cambio = useMutation({
    mutationFn: cambiarMesDePago,
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["contabilidad"] }),
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo cambiar el mes.")),
  });
  const { porPagar, provisiones } = cuentas;
  const sinFecha = suma(porPagar.filter((p) => !p.mes).map((p) => p.monto));
  const filas = todos ? porPagar : porPagar.slice(0, A_LA_VISTA);
  const resto = porPagar.slice(A_LA_VISTA);
  return (
    <>
      <p className="mb-2 text-sm text-gray-600">
        Según los libros, con IVA. Al cambiar el mes, la caja se mueve.
        {sinFecha > 0 && (
          <span className="font-medium text-amber-700">
            {" "}
            Sin fecha, fuera de la caja: {pesos(sinFecha)}.
          </span>
        )}
      </p>
      <table className="w-full">
        <thead>
          <tr>
            <th className={TITULO}>Proveedor</th>
            <th className={`${TITULO} text-right`}>Monto</th>
            <th className={`${TITULO} w-40`}>Se paga en</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((p) => {
            const opciones = [
              ...new Set([...(p.mes ? [p.mes] : []), ...mesesDePago]),
            ].sort();
            return (
              <tr key={p.clave}>
                <td className={CELDA}>{p.nombre}</td>
                <td className={`${CELDA} whitespace-nowrap text-right`}>
                  {pesos(p.monto)}
                </td>
                <td className={CELDA}>
                  <SelectWithSearch
                    options={[
                      ...opciones.map((m) => ({
                        value: m,
                        label: rotuloDeMes(m),
                      })),
                      { value: SIN_FECHA, label: "Sin fecha" },
                    ]}
                    value={p.mes || SIN_FECHA}
                    onChange={(m) =>
                      cambio.mutate({
                        clave: p.clave,
                        mes: m === SIN_FECHA ? "" : m,
                      })
                    }
                    disabled={cambio.isPending}
                    tamano="sm"
                    sinLimpiar
                    mostrarConteo={false}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {resto.length > 0 && (
        <button
          type="button"
          onClick={() => setTodos((v) => !v)}
          className="mt-2 text-sm font-medium text-blue-700 hover:underline"
        >
          {todos
            ? "Ver menos"
            : `Ver otros ${resto.length} (${pesos(suma(resto.map((p) => p.monto)))})`}
        </button>
      )}
      {provisiones.map((p) => (
        <p key={p.nombre} className="mt-3 text-sm text-gray-700">
          Aparte, fuera de la caja: {p.nombre}, {pesos(p.monto)}.
        </p>
      ))}
    </>
  );
}

export default function PorCobrarYPorPagar({
  lista,
  cuentas,
  mesesDePago,
  onCerrar,
}: {
  readonly lista: "cobrar" | "pagar";
  readonly cuentas: CuentasDeHoy;
  readonly mesesDePago: readonly string[];
  readonly onCerrar: () => void;
}) {
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">
          {lista === "cobrar" ? "Por cobrar" : "Por pagar"}
        </h2>
        <button
          type="button"
          aria-label="Cerrar la lista"
          onClick={onCerrar}
          className="rounded p-1 text-gray-600 hover:bg-gray-100"
        >
          <X size={18} />
        </button>
      </div>
      {lista === "cobrar" ? (
        <PorCobrar filas={cuentas.porCobrar} />
      ) : (
        <PorPagar cuentas={cuentas} mesesDePago={mesesDePago} />
      )}
    </section>
  );
}
