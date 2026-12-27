import { useState } from "react";
import NumberInput from "../../components/inputs/NumberInput";
import type { MedioDePago } from "../../constants/facturacion";
import {
  anotarEnElCierre,
  traerPagoDeEvento,
  validarMedio,
  type CierreDeCaja,
  type LineaDelCuadre,
  type TipoDeMovimiento,
} from "../../services/caja.service";
import FormularioDelMovimiento from "./FormularioDelMovimiento";
import TraerPagoDeEvento from "./TraerPagoDeEvento";

// ¿QUÉ PASÓ? (doc 19 §9.90): lo que no se arregla tocando una venta. O
// recepción informó mal el total, o falta anotar algo. Lo que informó
// recepción no se cambia: lo correcto queda al lado, con su motivo (§9.89).

const BOTON =
  "rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50";

function TotalCorrecto({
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
    l.validacion?.monto ?? undefined,
  );
  const [motivo, setMotivo] = useState(l.validacion?.motivo ?? "");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block w-36">
          <span className="text-xs text-gray-600">Total correcto</span>
          <NumberInput
            value={monto}
            min={0}
            currency
            onChange={setMonto}
            className="text-sm"
          />
        </label>
        <label className="block min-w-[12rem] flex-1">
          <span className="text-xs text-gray-600">¿Dónde lo viste?</span>
          <input
            value={motivo}
            maxLength={200}
            placeholder="Voucher o banco"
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
            className={BOTON}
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

type Paso = "informado" | "falta" | "evento" | TipoDeMovimiento | null;

export default function QuePaso({
  cierre: c,
  linea: l,
  guardando,
  onGuardar,
}: {
  readonly cierre: CierreDeCaja;
  readonly linea: LineaDelCuadre;
  readonly guardando: boolean;
  /** Al guardar bien, la lista vuelve a dibujar esto desde cero. */
  readonly onGuardar: (hacer: () => Promise<CierreDeCaja>) => void;
}) {
  const [paso, setPaso] = useState<Paso>(null);
  const medio: MedioDePago = l.medio;
  const cerrar = () => setPaso(null);
  const caja = "bg-blue-50 px-4 py-3";

  if (paso === "informado")
    return (
      <div className={caja}>
        <TotalCorrecto
          linea={l}
          guardando={guardando}
          onGuardar={(monto, motivo) =>
            onGuardar(() => validarMedio(c.id, { medio, monto, motivo }))
          }
          onCancelar={cerrar}
        />
      </div>
    );
  if (paso === "evento")
    return (
      <div className={caja}>
        <TraerPagoDeEvento
          cierreId={c.id}
          medioDelGrupo={medio}
          guardando={guardando}
          onTraer={(d) => onGuardar(() => traerPagoDeEvento(c.id, d))}
          onCancelar={cerrar}
        />
      </div>
    );
  if (paso === "falta") {
    const opciones: [Paso, string][] = [
      ["evento", "Pago de un evento"],
      ["ingreso", "Otro ingreso"],
      // Un retiro o un gasto sale siempre del efectivo.
      ...(medio === "efectivo"
        ? ([
            ["retiro", "Retiro"],
            ["gasto", "Gasto"],
          ] as [Paso, string][])
        : []),
    ];
    return (
      <div className={`${caja} space-y-3`}>
        <p className="text-sm font-semibold text-gray-900">¿Qué falta?</p>
        <div className="flex flex-wrap gap-2">
          {opciones.map(([cual, texto]) => (
            <button
              key={cual}
              type="button"
              onClick={() => setPaso(cual)}
              className={BOTON}
            >
              {texto}
            </button>
          ))}
          <button
            type="button"
            onClick={cerrar}
            className="px-2 py-2 text-sm text-gray-600 hover:underline"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }
  if (paso)
    return (
      <div className={caja}>
        <FormularioDelMovimiento
          nuevo={{ tipo: paso, medio }}
          guardando={guardando}
          onGuardar={(d) => onGuardar(() => anotarEnElCierre(c.id, d))}
          onCancelar={cerrar}
        />
      </div>
    );
  // Un medio que cuadra no pide nada; con el total corregido, se puede
  // volver a lo informado.
  if (!l.diferencia && !l.validacion) return null;
  return (
    <div className="space-y-2 px-4 py-3">
      {!!l.diferencia && (
        <p className="text-sm text-gray-700">
          <strong>¿Qué pasó?</strong> Si una venta tiene mal el medio, tócala
          arriba.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {/* El efectivo contado se explica con movimientos (§9.89). */}
        {medio !== "efectivo" && l.validado != null && (
          <button
            type="button"
            onClick={() => setPaso("informado")}
            className={BOTON}
          >
            Recepción informó mal
          </button>
        )}
        {!!l.diferencia && (
          <button
            type="button"
            onClick={() => setPaso("falta")}
            className={BOTON}
          >
            Falta anotar algo
          </button>
        )}
      </div>
    </div>
  );
}
