/**
 * LAS PESTAÑAS DE FACTURACIÓN, UN SOLO NIVEL (doc 19 §9.71, 09-12-2026;
 * Felipe: *"no me convence como está quedando, muchas pestañas"*). Los
 * orígenes (Eventos, Cabañas, Recepción y Todo) con lo pendiente de cada
 * uno en ámbar, y después de una línea las que no son de un origen: Caja y
 * Pulseras (§9.72, Felipe: *"sé que caja pulseras es importante"*; salió
 * «Más…»).
 */

export interface PestanaDeLaBarra<K extends string> {
  key: K;
  label: string;
  /** Lo pendiente de la pestaña (no lo emitido); sin número si es 0. */
  pendientes?: number;
}

export default function PestanasDeFacturacion<K extends string>({
  pestanas,
  aparte,
  valor,
  onCambio,
}: {
  readonly pestanas: readonly PestanaDeLaBarra<K>[];
  /** Después de la línea: Caja y Pulseras. */
  readonly aparte: readonly PestanaDeLaBarra<K>[];
  readonly valor: K | null;
  readonly onCambio: (k: K) => void;
}) {
  const pestana = (p: PestanaDeLaBarra<K>) => (
    <button
      key={p.key}
      type="button"
      role="tab"
      aria-selected={valor === p.key}
      onClick={() => onCambio(p.key)}
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-1 pb-2 text-sm font-medium ${valor === p.key ? "border-blue-600 text-blue-600" : "border-transparent text-gray-600 hover:text-gray-900"}`}
    >
      {p.label}
      {!!p.pendientes && (
        <span
          title="Pendientes"
          className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-800"
        >
          {p.pendientes}
        </span>
      )}
    </button>
  );
  return (
    <div
      role="tablist"
      className="flex flex-wrap items-end gap-x-5 border-b border-gray-200"
    >
      {pestanas.map(pestana)}
      {pestanas.length > 0 && aparte.length > 0 && (
        <span aria-hidden="true" className="mb-2 h-4 w-px bg-gray-300" />
      )}
      {aparte.map(pestana)}
    </div>
  );
}
