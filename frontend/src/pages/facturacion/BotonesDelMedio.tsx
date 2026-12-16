import { MEDIOS_DE_PAGO, type MedioDePago } from "../../constants/facturacion";

// CON QUÉ SE PAGÓ, EN CUATRO BOTONES (doc 19 §9.86): a la vista, un clic.
// Lo usan el ingreso a mano y el pago de un evento del cierre.

export default function BotonesDelMedio({
  valor,
  onElegir,
}: {
  readonly valor: MedioDePago | null;
  readonly onElegir: (m: MedioDePago) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Medio">
      {MEDIOS_DE_PAGO.map((m) => (
        <button
          key={m.value}
          type="button"
          aria-pressed={valor === m.value}
          onClick={() => onElegir(m.value)}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
            valor === m.value
              ? "bg-blue-100 text-blue-800"
              : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
