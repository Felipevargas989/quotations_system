import NumberInput from "../../components/inputs/NumberInput";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import type { ItemDelTarifario } from "../../services/boletas.service";
import { ALOJAMIENTO, OTRO, type LoPendiente } from "./extrasDelPago";
import { clp } from "./solicitudes";

// «PENDIENTE EN ALOHA», EN LA VENTANA DEL PAGO (doc 26 §7.3): Aloha manda el
// saldo y no dice de qué es. Recepción solo lo nombra: no tiene que calzar
// con el tarifario. Si el canal ya cobró el alojamiento, el saldo va fijo y
// hay que decir qué es; si no, parte en «Alojamiento» y el monto se escribe.

export default function PendienteEnAloha({
  fijo,
  monto,
  rotulo,
  onMonto,
  pendiente,
  tarifario,
  onCambiar,
}: {
  readonly fijo: boolean;
  readonly monto: number | undefined;
  readonly rotulo: string;
  readonly onMonto: (monto: number | undefined) => void;
  readonly pendiente: LoPendiente;
  /** Solo los activos. */
  readonly tarifario: ItemDelTarifario[];
  readonly onCambiar: (pendiente: LoPendiente) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="flex justify-between font-semibold text-gray-900">
        <span>Pendiente en Aloha</span>
        {fijo && <span>{clp(monto ?? 0)}</span>}
      </p>
      {!fijo && (
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">{rotulo}</span>
          <NumberInput
            value={monto}
            min={1}
            currency
            placeholder="$"
            onChange={(v) => onMonto(v ? Math.round(v) : undefined)}
          />
        </label>
      )}
      <div>
        <p className="mb-1 text-xs text-gray-500">Qué es</p>
        <SelectWithSearch
          options={[
            ...(fijo ? [] : [{ value: ALOJAMIENTO, label: "Alojamiento" }]),
            ...tarifario.map((t) => ({ value: String(t.id), label: t.nombre })),
            { value: OTRO, label: "Otro", hint: "tour, o varias cosas" },
          ]}
          value={pendiente.que}
          onChange={(v) => onCambiar({ que: v ?? "", nombre: "" })}
          placeholder="Míralo en Aloha y elígelo"
          tamano="sm"
          sinLimpiar
          mostrarConteo={false}
        />
      </div>
      {pendiente.que === OTRO && (
        <input
          type="text"
          value={pendiente.nombre}
          maxLength={60}
          aria-label="Qué es lo pendiente"
          placeholder="Tour a la viña, tinaja y vino…"
          onChange={(e) => onCambiar({ ...pendiente, nombre: e.target.value })}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
        />
      )}
    </div>
  );
}
