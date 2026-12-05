import type {
  EstadoDeLaFila,
  FilaDelVeredicto as Fila,
} from "../../services/veredicto.service";

// UNA FILA DEL VEREDICTO, IGUAL EN TODAS PARTES (decisión 159.3, 05-12): en
// «Validar todo» y en «Lo que tienes que presentar» de «Bases y criterios».
// El sello del estado siempre en el mismo lugar, el requisito (o el
// archivo), lo que hay que hacer y dónde lo encontró la IA.

/** Cada estado, en una palabra y con su color (lo rojo deja fuera). */
const SELLO: Record<EstadoDeLaFila, { label: string; clases: string }> = {
  falta: { label: "Falta", clases: "bg-red-50 text-red-700" },
  vencido: { label: "Vencido", clases: "bg-red-50 text-red-700" },
  firmar: { label: "Firmar", clases: "bg-red-50 text-red-700" },
  corregir: { label: "Corregir", clases: "bg-red-50 text-red-700" },
  sin_leer: { label: "Sin leer", clases: "bg-orange-100 text-orange-800" },
  revisar: { label: "Revisar", clases: "bg-amber-100 text-amber-800" },
  listo: { label: "Listo", clases: "bg-green-50 text-green-700" },
  pendiente: { label: "Pendiente", clases: "bg-gray-100 text-gray-600" },
};

export default function FilaDelVeredicto({ fila }: { readonly fila: Fila }) {
  const sello = SELLO[fila.estado];
  const [primero, ...resto] = fila.detalle;
  const titulo = fila.que || primero || "";
  const detalle = fila.que ? fila.detalle : resto;
  const conDonde = Boolean(fila.donde) && fila.de === "ia";
  return (
    <li className="flex gap-3 px-3 py-2">
      <span
        className={`mt-0.5 h-fit w-20 shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-center text-xs font-semibold ${sello.clases}`}
      >
        {sello.label}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-gray-900">{titulo}</p>
        {(detalle.length > 0 || conDonde) && (
          <div className="space-y-0.5 text-xs text-gray-500">
            {detalle.map((d) => (
              <p key={d}>{d}</p>
            ))}
            {conDonde && <p className="text-gray-400">En «{fila.donde}»</p>}
          </div>
        )}
      </div>
    </li>
  );
}
