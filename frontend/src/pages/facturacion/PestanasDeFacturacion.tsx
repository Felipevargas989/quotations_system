import SelectWithSearch from "../../components/selects/SelectWithSearch";

/**
 * LAS PESTAÑAS DE FACTURACIÓN, UN SOLO NIVEL (doc 19 §9.71, 09-12-2026;
 * Felipe: *"no me convence como está quedando, muchas pestañas"*). Los
 * orígenes (Eventos, Cabañas, Recepción y Todo) con lo pendiente de cada
 * uno en ámbar, y a la derecha «Más…» con lo que no es de un origen (Caja,
 * Pulseras, Lo vendido, Tarifario y Recibidos), en la lista de la casa.
 */

export interface PestanaDeLaBarra<K extends string> {
  key: K;
  label: string;
  /** Lo pendiente de la pestaña (no lo emitido); sin número si es 0. */
  pendientes?: number;
}

export default function PestanasDeFacturacion<K extends string>({
  pestanas,
  mas,
  valor,
  onCambio,
}: {
  readonly pestanas: readonly PestanaDeLaBarra<K>[];
  readonly mas: readonly PestanaDeLaBarra<K>[];
  readonly valor: K | null;
  readonly onCambio: (k: K) => void;
}) {
  const enMas = mas.find((m) => m.key === valor);
  return (
    <div className="flex items-end justify-between gap-4 border-b border-gray-200">
      <div role="tablist" className="flex flex-wrap gap-x-5">
        {pestanas.map((p) => (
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
        ))}
      </div>
      {mas.length > 0 && (
        <div
          className={`-mb-px w-40 shrink-0 border-b-2 pb-1 ${enMas ? "border-blue-600" : "border-transparent"}`}
        >
          <SelectWithSearch
            options={mas.map((m) => ({ value: m.key, label: m.label }))}
            value={enMas ? enMas.key : ""}
            onChange={(v) => v && onCambio(v as K)}
            placeholder="Más…"
            searchPlaceholder="Buscar…"
            aspecto="texto"
            tamano="sm"
            mostrarConteo={false}
            sinLimpiar
            claseTexto={enMas ? "text-blue-600 font-medium" : "text-gray-600"}
          />
        </div>
      )}
    </div>
  );
}
