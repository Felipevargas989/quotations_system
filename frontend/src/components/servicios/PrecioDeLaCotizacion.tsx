import { NumberInput } from "../inputs";
import Interruptor from "../Interruptor";

// EL PRECIO DE LA COTIZACIÓN: descuento o MONTO CERRADO (doc 27; Felipe,
// 17-12-2026, con la 883: baja de 160 a 100 personas y se sigue cobrando lo
// adjudicado). Con monto cerrado, el total es ese monto aunque cambien los
// servicios o las personas, y la diferencia con la lista sale sola, sin
// inventar un servicio para cuadrar. La misma tarjeta en el cotizador y en
// Post-Venta → Servicios. La cuenta la hace `computeMoney` (@dinero).

const pesos = (n: number) =>
  `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-CL")}`;
const conSigno = (n: number) => (n > 0 ? `+${pesos(n)}` : pesos(n));

/** Cuánto descuenta cada cargo, en %. El mismo tope en las dos pantallas. */
export const topeDeDescuento = (cargo?: string | null): number => {
  if (cargo === "administrador") return 40;
  if (cargo === "vendedor" || cargo === "operaciones") return 15;
  return 0;
};

/** Lo que va a la cuenta y a guardar: un solo modo a la vez. El monto
 *  cerrado en 0 (recién prendido y vacío) todavía no cierra nada. */
export const precioParaLaCuenta = (
  tipo: "%" | "$",
  descuento: number,
  montoCerrado: number | null,
) => ({
  discount_percentage: montoCerrado === null && tipo === "%" ? descuento : 0,
  discount_amount: montoCerrado === null && tipo === "$" ? descuento : 0,
  monto_cerrado: montoCerrado || null,
});

export function TarjetaDePrecio({
  cargo,
  tipo,
  onTipo,
  descuento,
  onDescuento,
  montoCerrado,
  onMontoCerrado,
  subtotal,
  totalConIva,
  bloqueada = false,
}: {
  readonly cargo?: string | null;
  readonly tipo: "%" | "$";
  readonly onTipo: (tipo: "%" | "$") => void;
  readonly descuento: number;
  readonly onDescuento: (valor: number) => void;
  /** null = sin monto cerrado. */
  readonly montoCerrado: number | null;
  readonly onMontoCerrado: (monto: number | null) => void;
  /** Los servicios a precio de lista. */
  readonly subtotal: number;
  readonly totalConIva: number;
  readonly bloqueada?: boolean;
}) {
  const tope = topeDeDescuento(cargo);
  if (tope <= 0) return null;
  const topeEnPesos = Math.round((subtotal * tope) / 100);
  const administra = cargo === "administrador";
  const cerrado = montoCerrado !== null;

  return (
    <div className="bg-white rounded-xl shadow p-4">
      {(administra || cerrado) && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-gray-900">Monto cerrado</h3>
          <Interruptor
            prendido={cerrado}
            etiqueta="Monto cerrado"
            candado={!administra || bloqueada}
            motivo={
              administra ? undefined : "El monto cerrado lo pone administración"
            }
            // Parte en lo que se cobra hoy: prenderlo no mueve el total.
            onCambiar={(si) =>
              onMontoCerrado(si ? Math.round(totalConIva) : null)
            }
          />
        </div>
      )}

      {cerrado ? (
        <>
          <div className="mt-2">
            <NumberInput
              id="monto_cerrado"
              name="monto_cerrado"
              value={montoCerrado || undefined}
              onChange={(v) => onMontoCerrado(v || 0)}
              min={1}
              currency
              placeholder="0"
              className="text-right font-bold"
              disabled={!administra || bloqueada}
            />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Se cobra esto, con IVA, aunque cambies servicios o personas.
          </p>
        </>
      ) : (
        <>
          <h3
            className={`text-sm font-semibold text-gray-900 mb-2 ${administra ? "mt-3 border-t border-gray-100 pt-3" : ""}`}
          >
            Descuento
          </h3>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-gray-300 overflow-hidden shrink-0">
              {(["%", "$"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => t !== tipo && onTipo(t)}
                  disabled={bloqueada}
                  className={`px-3 py-2 text-sm font-bold ${
                    tipo === t
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex-1">
              <NumberInput
                id="descuento"
                name="descuento"
                value={descuento || undefined}
                onChange={(v) => onDescuento(v || 0)}
                min={0}
                max={tipo === "%" ? tope : topeEnPesos}
                currency={tipo === "$"}
                placeholder="0"
                className="text-right"
                disabled={bloqueada}
              />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {tipo === "%"
              ? `Máximo: ${tope}% (${cargo})`
              : `Máximo: ${pesos(topeEnPesos)} — equivale al ${tope}% (${cargo})`}
          </p>
        </>
      )}
    </div>
  );
}

/** En el resumen, de la lista al total: el descuento, o el ajuste del monto
 *  cerrado. `rebaja` = lista − total: negativa si se cobra más que la lista. */
export function LineasDelPrecio({
  rebaja,
  subtotal,
  cerrado,
  porcentaje,
}: {
  readonly rebaja: number;
  readonly subtotal: number;
  readonly cerrado: boolean;
  /** El % del descuento, si va por %. */
  readonly porcentaje?: number | null;
}) {
  if (Math.round(rebaja) === 0) return null;
  const color = !cerrado
    ? "text-red-600"
    : rebaja > 0
      ? "text-amber-700"
      : "text-emerald-700";
  return (
    <div className="bg-gray-100 px-4 py-2 border-b text-sm">
      <div className="flex justify-between text-gray-600">
        <span>
          {cerrado ? "A precio de lista" : "Subtotal antes descuento"}
        </span>
        <span>{pesos(subtotal)}</span>
      </div>
      <div className={`flex justify-between ${color}`}>
        <span>
          {cerrado
            ? "Ajuste por monto cerrado"
            : `Descuento${porcentaje != null ? ` (${porcentaje}%)` : ""}`}
        </span>
        <span className="whitespace-nowrap">{conSigno(-rebaja)}</span>
      </div>
    </div>
  );
}

/** La misma línea, chica, en el desglose del «Total con IVA». */
export function LineaChicaDelPrecio({
  rebaja,
  cerrado,
}: {
  readonly rebaja: number;
  readonly cerrado: boolean;
}) {
  if (Math.round(rebaja) === 0) return null;
  return (
    <div className="flex justify-between gap-2">
      <span>{cerrado ? "Ajuste por monto cerrado" : "Descuento"}</span>
      <span>{conSigno(-rebaja)}</span>
    </div>
  );
}
