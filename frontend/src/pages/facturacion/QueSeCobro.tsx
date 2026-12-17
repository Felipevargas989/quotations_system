import { Plus, Trash2 } from "lucide-react";
import NumberInput from "../../components/inputs/NumberInput";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import type { ItemDelTarifario } from "../../services/boletas.service";
import {
  extraNuevo,
  OTRO,
  sumaDeLosExtras,
  valorDelExtra,
  type ExtraElegido,
} from "./extrasDelPago";
import { clp } from "./solicitudes";

// «QUÉ SE COBRÓ», EN LA VENTANA DEL PAGO (doc 26 §7.3): los extras del
// tarifario, uno por línea, con su cantidad y su total; «Otro» para lo que no
// está. Sale en la caja y como línea aparte en la boleta o factura.

export default function QueSeCobro({
  extras,
  tarifario,
  onCambiar,
  saldo,
}: {
  readonly extras: ExtraElegido[];
  /** Solo los activos. */
  readonly tarifario: ItemDelTarifario[];
  readonly onCambiar: (extras: ExtraElegido[]) => void;
  /** Lo que falta en Aloha cuando se cobran solo extras: «Otro» parte con
   *  lo que queda. */
  readonly saldo?: number | null;
}) {
  const poner = (clave: string, cambio: Partial<ExtraElegido>) =>
    onCambiar(extras.map((e) => (e.clave === clave ? { ...e, ...cambio } : e)));
  const elegir = (e: ExtraElegido, que: string) => {
    const queda =
      (saldo ?? 0) -
      sumaDeLosExtras(
        extras.filter((x) => x.clave !== e.clave),
        tarifario,
      );
    poner(e.clave, {
      que,
      cantidad: 1,
      nombre: "",
      monto: que === OTRO && queda > 0 ? queda : undefined,
    });
  };

  return (
    <div className="space-y-2">
      {extras.length > 0 && (
        <p className="-mb-1 text-xs text-gray-500">Qué se cobró</p>
      )}
      {extras.map((e) => (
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
                onChange={(v) => elegir(e, v ?? "")}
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
              {valorDelExtra(e, tarifario) > 0 &&
                clp(valorDelExtra(e, tarifario))}
            </span>
            <button
              type="button"
              aria-label="Quitar el extra"
              onClick={() =>
                onCambiar(extras.filter((x) => x.clave !== e.clave))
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
                aria-label="Monto del extra"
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
      {extras.length < 10 && (
        <button
          type="button"
          onClick={() => onCambiar([...extras, extraNuevo()])}
          className="flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
        >
          <Plus size={13} />
          {extras.length ? "Agregar otro" : "Incluye un extra (tinaja, vino…)"}
        </button>
      )}
    </div>
  );
}
