import { NumberInput } from "../../../components/inputs";
import type { GruposChicos } from "../../../utils/gruposChicos";

/** El mínimo de personas del formulario público y los dos botones de su
 *  aviso (migración 255, Felipe, 19-12-2026). Vacío = sin mínimo. */
export default function GruposChicosDelFormulario({
  valor,
  onChange,
}: {
  valor: GruposChicos;
  onChange: (v: GruposChicos) => void;
}) {
  const caja =
    "w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500";
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Mínimo de personas del formulario público
      </label>
      <NumberInput
        name="minimo_personas_formulario"
        value={valor.minimo ? Number(valor.minimo) : undefined}
        onChange={(v) => onChange({ ...valor, minimo: v ? String(v) : "" })}
        min={2}
        max={1000}
        placeholder="Ej: 10 — vacío = sin mínimo"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          value={valor.reservas}
          onChange={(e) => onChange({ ...valor, reservas: e.target.value })}
          maxLength={300}
          placeholder="Enlace para reservar cabaña"
          className={caja}
        />
        <input
          type="text"
          value={valor.carta}
          onChange={(e) => onChange({ ...valor, carta: e.target.value })}
          maxLength={300}
          placeholder="Enlace de la carta"
          className={caja}
        />
      </div>
      <p className="text-xs text-gray-500">
        Si piden para menos personas (adultos y niños), el formulario no envía y
        muestra «Cotizamos eventos desde N personas» con los botones «Reservar
        cabaña» y «Ver la carta». El enlace que dejes vacío no sale.
      </p>
    </div>
  );
}
