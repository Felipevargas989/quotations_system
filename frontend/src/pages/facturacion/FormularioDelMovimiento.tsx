import { useState } from "react";
import NumberInput from "../../components/inputs/NumberInput";
import type {
  DatosDelMovimiento,
  MovimientoDeCaja,
  TipoDeMovimiento,
} from "../../services/caja.service";
import type { MedioDePago } from "../../constants/facturacion";
import BotonesDelMedio from "./BotonesDelMedio";
import { TIPO } from "./tipoDeMovimiento";

// ANOTAR O CORREGIR UN MOVIMIENTO CON LA CAJA YA CERRADA (doc 19 §9.86).
// Mismo orden siempre: qué es, con qué se pagó (solo un ingreso: un retiro o
// un gasto sale del efectivo), monto y motivo. Del pago de un evento se
// corrige solo el medio.

const TIPOS: TipoDeMovimiento[] = ["ingreso", "retiro", "gasto"];

export default function FormularioDelMovimiento({
  inicial,
  nuevo,
  guardando,
  onGuardar,
  onCancelar,
}: {
  /** El movimiento que se corrige; sin él, uno nuevo. */
  readonly inicial?: MovimientoDeCaja;
  /** §9.90: qué es y con qué medio ya se eligió en la lista del cierre. */
  readonly nuevo?: { tipo: TipoDeMovimiento; medio: MedioDePago };
  readonly guardando: boolean;
  readonly onGuardar: (d: DatosDelMovimiento) => void;
  readonly onCancelar: () => void;
}) {
  const [tipo, setTipo] = useState(inicial?.tipo ?? nuevo?.tipo);
  const [medio, setMedio] = useState(inicial?.medio ?? nuevo?.medio ?? null);
  const [monto, setMonto] = useState<number | undefined>(inicial?.monto);
  const [motivo, setMotivo] = useState(inicial?.motivo ?? "");
  const soloElMedio = !!inicial?.de_evento;
  const suMedio = tipo === "ingreso" ? medio : "efectivo";
  const listo = !!tipo && !!suMedio && !!monto && !!motivo.trim();

  return (
    <div className="space-y-3">
      {!soloElMedio && !nuevo && (
        <div className="flex gap-1" role="group" aria-label="Tipo">
          {TIPOS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tipo === t}
              onClick={() => setTipo(t)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                tipo === t
                  ? TIPO[t].claseChip
                  : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {TIPO[t].chip}
            </button>
          ))}
        </div>
      )}
      {tipo === "ingreso" && !nuevo && (
        <BotonesDelMedio valor={medio} onElegir={setMedio} />
      )}
      {!soloElMedio && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block w-36">
            <span className="text-xs text-gray-500">Monto</span>
            <NumberInput
              value={monto}
              min={1}
              currency
              onChange={setMonto}
              className="text-sm"
            />
          </label>
          <label className="block min-w-[12rem] flex-1">
            <span className="text-xs text-gray-500">
              {tipo ? TIPO[tipo].motivo : "Motivo"}
            </span>
            <input
              value={motivo}
              maxLength={120}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
            />
          </label>
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!listo || guardando}
          onClick={() =>
            tipo &&
            suMedio &&
            monto &&
            onGuardar({ tipo, medio: suMedio, monto, motivo: motivo.trim() })
          }
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {inicial ? "Guardar cambio" : "Guardar"}
        </button>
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
