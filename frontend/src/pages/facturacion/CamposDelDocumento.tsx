import NumberInput from "../../components/inputs/NumberInput";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import CamposDelReceptor from "../postventa/facturacion/CamposDelReceptor";
import type { DatosDelDocumento, TipoDeDte } from "./documentoDelPago";
import { clp } from "./solicitudes";

// BOLETA O FACTURA, EN LA VENTANA DEL PAGO (doc 26 §7.2): el documento en
// una lista, a quién va y de cuánto sale.

const DOCUMENTOS = [
  { value: "boleta", label: "Boleta" },
  { value: "factura", label: "Factura" },
];

export default function CamposDelDocumento({
  datos: d,
  onCambiar,
  monto,
  conPesos,
}: {
  readonly datos: DatosDelDocumento;
  readonly onCambiar: (cambio: Partial<DatosDelDocumento>) => void;
  readonly monto: number;
  /** En otra moneda con abono previo, los pesos se escriben. */
  readonly conPesos: boolean;
}) {
  return (
    <>
      <div>
        <p className="mb-1 text-xs text-gray-500">Documento</p>
        <SelectWithSearch
          options={DOCUMENTOS}
          value={d.tipo}
          onChange={(v) => v && onCambiar({ tipo: v as TipoDeDte })}
          tamano="sm"
          sinLimpiar
          mostrarConteo={false}
        />
      </div>
      {d.tipo === "boleta" ? (
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">
            Correo del huésped
          </span>
          <input
            type="email"
            value={d.correo}
            maxLength={200}
            placeholder="cliente@correo.cl"
            onChange={(e) => onCambiar({ correo: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
          />
        </label>
      ) : (
        <CamposDelReceptor
          receptor={d.receptor}
          onChange={(campo, valor) =>
            onCambiar({ receptor: { ...d.receptor, [campo]: valor } })
          }
          onLlenar={(datos) =>
            onCambiar({ receptor: { ...d.receptor, ...datos } })
          }
        />
      )}
      {conPesos ? (
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">
            Monto del documento, en pesos (todo lo pagado)
          </span>
          <NumberInput
            value={d.pesos}
            min={1}
            currency
            placeholder="$"
            onChange={(v) =>
              onCambiar({ pesos: v ? Math.round(v) : undefined })
            }
          />
        </label>
      ) : (
        monto > 0 && (
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-blue-900">
            {d.tipo === "factura" ? "Factura" : "Boleta"} por el total{" "}
            <strong>{clp(monto)}</strong>
          </p>
        )
      )}
    </>
  );
}
