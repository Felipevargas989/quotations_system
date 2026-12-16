import { useCobros } from "./cobros";

/** Antes de cerrar la caja: las cabañas sin cobro registrado, sin montos
 *  (recepción cierra a ciegas). No frena el cierre (doc 26 §7). */
export default function AvisoDeCobros() {
  const q = useCobros();
  const faltan = (q.data?.reservas ?? []).filter(
    (r) => r.llego && (r.estado === "pendiente" || r.estado === "parcial"),
  );
  if (faltan.length === 0) return null;
  return (
    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
      Sin cobro registrado:{" "}
      {faltan
        .map((r) => (r.numero ? `Cabaña ${r.numero}` : (r.codigo ?? "Cabaña")))
        .join(", ")}
      . Regístralo en «Cabañas» antes de cerrar.
    </p>
  );
}
