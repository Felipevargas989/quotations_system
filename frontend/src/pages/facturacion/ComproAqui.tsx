import { Plus, Trash2 } from "lucide-react";
import NumberInput from "../../components/inputs/NumberInput";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import type { ItemDelTarifario } from "../../services/boletas.service";
import {
  compraNueva,
  OTRO,
  valorDeLaCompra,
  type CompraElegida,
} from "./extrasDelPago";
import { clp } from "./solicitudes";

// «COMPRÓ ALGO MÁS AQUÍ», EN LA VENTANA DEL PAGO (doc 26 §7.3): lo que el
// huésped compra en recepción, del tarifario, una cosa por línea; «Otro»
// para lo que no está. Se suma al cobro y sale en su línea de la boleta. No
// paga lo pendiente en Aloha ni se carga allá: se cobraría dos veces.

export default function ComproAqui({
  compras,
  tarifario,
  onCambiar,
}: {
  readonly compras: CompraElegida[];
  /** Solo los activos. */
  readonly tarifario: ItemDelTarifario[];
  readonly onCambiar: (compras: CompraElegida[]) => void;
}) {
  const poner = (clave: string, cambio: Partial<CompraElegida>) =>
    onCambiar(
      compras.map((e) => (e.clave === clave ? { ...e, ...cambio } : e)),
    );

  return (
    <div className="space-y-2">
      {compras.length > 0 && (
        <div>
          <p className="font-semibold text-gray-900">Compró aquí</p>
          <p className="text-xs text-gray-500">
            Se cobra ahora. No lo cargues también en Aloha.
          </p>
        </div>
      )}
      {compras.map((e) => (
        <div key={e.clave} className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <SelectWithSearch
                options={[
                  ...tarifario.map((t) => ({
                    value: String(t.id),
                    label: t.nombre,
                    hint: clp(t.precio),
                  })),
                  { value: OTRO, label: "Otro", hint: "tour, lo que sea" },
                ]}
                value={e.que}
                onChange={(v) =>
                  poner(e.clave, {
                    que: v ?? "",
                    cantidad: 1,
                    nombre: "",
                    monto: undefined,
                  })
                }
                placeholder="Tinaja, vino, otro…"
                tamano="sm"
                sinLimpiar
                mostrarConteo={false}
              />
            </div>
            {e.que && e.que !== OTRO && (
              <div className="w-14 shrink-0" role="group" aria-label="Cantidad">
                <NumberInput
                  value={e.cantidad}
                  min={1}
                  onChange={(v) =>
                    poner(e.clave, { cantidad: v ? Math.round(v) : undefined })
                  }
                  className="text-center text-sm"
                />
              </div>
            )}
            <span className="w-16 shrink-0 whitespace-nowrap text-right font-medium text-gray-900">
              {valorDeLaCompra(e, tarifario) > 0 &&
                clp(valorDeLaCompra(e, tarifario))}
            </span>
            <button
              type="button"
              aria-label="Quitar la compra"
              onClick={() =>
                onCambiar(compras.filter((x) => x.clave !== e.clave))
              }
              className="shrink-0 text-gray-400 hover:text-red-600"
            >
              <Trash2 size={14} />
            </button>
          </div>
          {e.que === OTRO && (
            <div className="flex gap-2 pr-[1.375rem]">
              <input
                type="text"
                value={e.nombre ?? ""}
                maxLength={60}
                aria-label="Qué es"
                placeholder="Qué es: tour a la viña…"
                onChange={(x) => poner(e.clave, { nombre: x.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
              />
              <div
                className="w-28 shrink-0"
                role="group"
                aria-label="Monto de la compra"
              >
                <NumberInput
                  value={e.monto}
                  min={1}
                  currency
                  placeholder="$"
                  onChange={(v) =>
                    poner(e.clave, { monto: v ? Math.round(v) : undefined })
                  }
                  className="text-sm"
                />
              </div>
            </div>
          )}
        </div>
      ))}
      {compras.length < 9 && (
        <button
          type="button"
          onClick={() => onCambiar([...compras, compraNueva()])}
          className="flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
        >
          <Plus size={13} />
          {compras.length
            ? "Agregar otro"
            : "Compró algo más aquí (tinaja, vino…)"}
        </button>
      )}
    </div>
  );
}
