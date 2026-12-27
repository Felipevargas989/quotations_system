import { useState } from "react";
import NumberInput from "../../components/inputs/NumberInput";
import type { MedioDePago } from "../../constants/facturacion";
import type { ParteDelPago } from "../../services/caja.service";
import BotonesDelMedio from "./BotonesDelMedio";

// CÓMO SE PAGÓ UNA VENTA O UNA CABAÑA, ENTERA O EN DOS MEDIOS (doc 19 §9.89
// y §9.90). El monto no cambia: al dividir se escribe la primera parte y la
// segunda es lo que queda.

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

export default function ComoSePago({
  pago: p,
  guardando,
  onGuardar,
  onCancelar,
}: {
  readonly pago: {
    monto: number;
    medio: MedioDePago | "tarjeta" | null;
    partes?: ParteDelPago[] | null;
  };
  readonly guardando: boolean;
  readonly onGuardar: (partes: ParteDelPago[]) => void;
  readonly onCancelar: () => void;
}) {
  const [medio, setMedio] = useState<MedioDePago | null>(
    p.partes?.[0].medio ?? (p.medio === "tarjeta" ? null : p.medio),
  );
  const [dividido, setDividido] = useState(!!p.partes);
  const [primera, setPrimera] = useState<number | undefined>(
    p.partes?.[0].monto,
  );
  const [otro, setOtro] = useState<MedioDePago | null>(
    p.partes?.[1]?.medio ?? null,
  );
  const resto = p.monto - (primera ?? 0);
  const listo =
    !!medio &&
    (!dividido || (!!otro && otro !== medio && !!primera && resto > 0));

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-gray-900">¿Cómo se pagó?</p>
      <div className="flex flex-wrap items-end gap-3">
        <BotonesDelMedio valor={medio} onElegir={setMedio} />
        {dividido && (
          <label className="block w-36">
            <span className="text-xs text-gray-600">Primera parte</span>
            <NumberInput
              value={primera}
              min={1}
              max={p.monto - 1}
              currency
              onChange={setPrimera}
              className="text-sm"
            />
          </label>
        )}
      </div>
      {dividido && (
        <div
          className="flex flex-wrap items-center gap-3 border-t border-blue-200 pt-3"
          role="group"
          aria-label="Segunda parte"
        >
          <BotonesDelMedio valor={otro} onElegir={setOtro} />
          <span className="whitespace-nowrap text-sm font-semibold text-gray-900">
            {primera && resto > 0 ? clp(resto) : "—"}
          </span>
        </div>
      )}
      {dividido && !!otro && otro === medio && (
        <p className="text-xs text-red-700">Elige dos medios distintos.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!listo || guardando}
          onClick={() =>
            medio &&
            onGuardar(
              dividido && otro && primera
                ? [
                    { medio, monto: primera },
                    { medio: otro, monto: resto },
                  ]
                : [{ medio, monto: p.monto }],
            )
          }
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Guardar
        </button>
        <button
          type="button"
          onClick={() => setDividido(!dividido)}
          className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
        >
          {dividido ? "Un solo medio" : "Con dos medios"}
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
