import { Fragment, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import NumberInput from "../../components/inputs/NumberInput";
import { toast } from "../../components/toast/Toast";
import { nombreDelMedio } from "../../constants/facturacion";
import {
  validarMedio,
  type CierreDeCaja,
  type LineaDelCuadre,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diaYHora } from "./horaDelCierre";
import { Seccion } from "./PiezasDelDocumento";

// EL CUADRE DE UN CIERRE, POR MEDIO DE PAGO (doc 19 §9.43 y §9.89). Lo que
// informó recepción no cambia nunca. Al lado, lo validado: quien revisa
// corrige débito, crédito o transferencia con su motivo, y la diferencia
// sale de ahí. El efectivo contado se explica con movimientos.

const clp = (n: number) =>
  `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-CL")}`;
const chip =
  "inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold";

/** «Cuadra», «Faltan $5.000» o «Sobran $500», con su color. */
function Diferencia({ valor }: { readonly valor: number | null }) {
  if (valor == null) return <span className="text-gray-400">—</span>;
  if (valor === 0)
    return (
      <span className={`${chip} border-green-200 bg-green-50 text-green-700`}>
        Cuadra
      </span>
    );
  return valor < 0 ? (
    <span className={`${chip} border-red-200 bg-red-50 text-red-700`}>
      Faltan {clp(-valor)}
    </span>
  ) : (
    <span className={`${chip} border-amber-200 bg-amber-50 text-amber-800`}>
      Sobran {clp(valor)}
    </span>
  );
}

function Validar({
  linea: l,
  guardando,
  onGuardar,
  onCancelar,
}: {
  readonly linea: LineaDelCuadre;
  readonly guardando: boolean;
  readonly onGuardar: (monto: number | null, motivo: string | null) => void;
  readonly onCancelar: () => void;
}) {
  const [monto, setMonto] = useState<number | undefined>(
    l.validado ?? undefined,
  );
  const [motivo, setMotivo] = useState(l.validacion?.motivo ?? "");
  return (
    <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block w-36">
          <span className="text-xs text-gray-600">Monto validado</span>
          <NumberInput
            value={monto}
            min={0}
            currency
            onChange={setMonto}
            className="text-sm"
          />
        </label>
        <label className="block min-w-[12rem] flex-1">
          <span className="text-xs text-gray-600">Motivo</span>
          <input
            value={motivo}
            maxLength={200}
            placeholder="Según el voucher o el banco"
            onChange={(e) => setMotivo(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={guardando || monto == null || monto < 0 || !motivo.trim()}
          onClick={() => onGuardar(monto ?? null, motivo.trim())}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Guardar
        </button>
        {l.validacion && (
          <button
            type="button"
            disabled={guardando}
            onClick={() => onGuardar(null, null)}
            className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
          >
            Volver a lo informado
          </button>
        )}
        <button
          type="button"
          onClick={onCancelar}
          className="px-2 py-2 text-sm text-gray-600 hover:underline"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

export default function CuadreDelCierre({
  cierre: c,
  onCambio,
}: {
  readonly cierre: CierreDeCaja;
  /** El cierre como quedó, con la diferencia recalculada. */
  readonly onCambio: (c: CierreDeCaja) => void;
}) {
  const [abierto, setAbierto] = useState<LineaDelCuadre["medio"] | null>(null);
  const validar = useMutation({
    mutationFn: (v: {
      medio: LineaDelCuadre["medio"];
      monto: number | null;
      motivo: string | null;
    }) => validarMedio(c.id, v),
    onSuccess: (nuevo) => {
      onCambio(nuevo);
      setAbierto(null);
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo guardar lo validado.")),
  });
  const debito = c.cuadre.lineas.find((l) => l.medio === "debito");
  const credito = c.cuadre.lineas.find((l) => l.medio === "credito");
  // Débito y crédito que se compensan: lo más común es una venta cargada
  // con el medio equivocado.
  const seCompensan =
    !!debito?.diferencia &&
    !!credito?.diferencia &&
    debito.diferencia === -credito.diferencia;
  const pesos = (n: number | null | undefined) => (n == null ? "—" : clp(n));

  return (
    <Seccion titulo="Por medio de pago">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              <th className="pb-1 font-normal">Medio</th>
              <th className="pb-1 pl-3 text-right font-normal">Informó</th>
              <th className="pb-1 pl-3 text-right font-normal">Validado</th>
              <th className="pb-1 pl-3 text-right font-normal">Eventia</th>
              <th className="pb-1 pl-3 text-right font-normal">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {c.cuadre.lineas.map((l) => (
              <Fragment key={l.medio}>
                <tr className="border-t border-gray-100">
                  <td className="py-1.5">
                    {nombreDelMedio(l.medio)}
                    {l.medio === "efectivo" && (
                      <span className="block text-xs text-gray-400">
                        sencillo + ventas + movimientos
                      </span>
                    )}
                    {/* §9.86: un ingreso con tarjeta o transferencia. */}
                    {l.medio !== "efectivo" && (l.ingresos ?? 0) > 0 && (
                      <span className="block text-xs text-green-700">
                        incluye {clp(l.ingresos ?? 0)} de ingresos
                      </span>
                    )}
                    {/* Doc 26 §6: lo que trae de las cabañas. */}
                    {(l.cabanas ?? 0) > 0 && (
                      <span className="block text-xs text-sky-700">
                        incluye {clp(l.cabanas ?? 0)} de cabañas
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pl-3 text-right text-gray-500">
                    {pesos(l.declarado)}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                    {/* El motor de antes no manda `validado`. */}
                    {l.medio !== "efectivo" && l.validado != null && (
                      <button
                        type="button"
                        aria-label={`Validar ${nombreDelMedio(l.medio)}`}
                        title="Validar"
                        onClick={() =>
                          setAbierto(abierto === l.medio ? null : l.medio)
                        }
                        className="mr-1 rounded p-1 align-middle text-blue-500 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span
                      className={
                        l.validacion
                          ? "rounded bg-blue-50 font-semibold text-blue-700"
                          : ""
                      }
                    >
                      {pesos(l.validado ?? l.declarado)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                    {clp(l.esperado)}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                    <Diferencia valor={l.diferencia} />
                  </td>
                </tr>
                {abierto === l.medio && (
                  <tr>
                    <td colSpan={5} className="pb-2">
                      <Validar
                        linea={l}
                        guardando={validar.isPending}
                        onGuardar={(monto, motivo) =>
                          validar.mutate({ medio: l.medio, monto, motivo })
                        }
                        onCancelar={() => setAbierto(null)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            <tr className="border-t border-gray-200 font-semibold">
              <td className="py-1.5">Total</td>
              <td className="whitespace-nowrap py-1.5 pl-3 text-right text-gray-500">
                {pesos(c.cuadre.declarado)}
              </td>
              <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                {pesos(c.cuadre.validado ?? c.cuadre.declarado)}
              </td>
              <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                {clp(c.cuadre.esperado)}
              </td>
              <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                <Diferencia valor={c.cuadre.diferencia} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {!!c.validaciones?.length && (
        <ul className="space-y-0.5 text-xs text-gray-500">
          {c.validaciones.map((v) => (
            <li key={`${v.medio}-${v.en}`}>
              {nombreDelMedio(v.medio)}:{" "}
              {v.monto == null
                ? "volvió a lo informado"
                : `validado en ${clp(v.monto)}`}
              {v.motivo ? ` (${v.motivo})` : ""} · {v.por ?? "—"},{" "}
              {diaYHora(v.en)}
            </li>
          ))}
        </ul>
      )}
      {seCompensan && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Débito y crédito se compensan: puede ser una venta cargada con el
          medio equivocado. Revisa los documentos y los pagos de cabañas.
        </p>
      )}
      {c.cuadre.porConfirmar > 0 && (
        <p className="text-xs text-amber-800">
          {c.cuadre.porConfirmar} documento(s) por confirmar: todavía no
          cuentan.
        </p>
      )}
    </Seccion>
  );
}
