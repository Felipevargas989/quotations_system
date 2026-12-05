import type { DocumentoPedido } from "../../services/exigencias.service";
import type { VeredictoDeLaValidacion } from "../../services/veredicto.service";
import { esOpcional } from "./checklistDeDocumentos";
import FilaDelVeredicto from "./FilaDelVeredicto";
import TituloDeBloque from "./TituloDeBloque";
import { conteoDelVeredicto, hayVeredicto } from "./relacionDeLasBases";

// LO QUE TIENES QUE PRESENTAR (bloque 4 de «Bases y criterios», decisión 80).
// Felipe, 19-10: "un checklist documental para saber si tengo toda la
// documentación".
//
// Desde la decisión 159.3 (05-12) este bloque NO calcula si un documento
// está: muestra el veredicto de «Validar todo», las mismas filas con los
// mismos sellos. Antes cruzaba lo que piden las bases con los archivos POR
// SU NOMBRE y podía decir «Falta» del OS10 que «Validar todo» ya había
// leído y dado por bueno. Sin validación todavía, muestra lo que piden las
// bases sin estado y dice que falta validar: nunca un rojo inventado.

const CUANDO_LO_PIDEN: Record<DocumentoPedido["cuando"], string | null> = {
  con_la_oferta: null,
  al_adjudicar: "lo piden al adjudicar",
  al_pagar: "lo piden para el pago",
};

/** En el orden del portal de Mercado Público. */
const PARTES: ReadonlyArray<[DocumentoPedido["parte"], string]> = [
  ["administrativa", "Administrativa"],
  ["tecnica", "Técnica"],
  ["economica", "Económica"],
  ["otra", "Otra"],
];

/** Un documento que piden las bases, sin estado (todavía no se valida). */
function LoQuePiden({ p }: { readonly p: DocumentoPedido }) {
  const opcional = esOpcional(p);
  const detalle = [
    opcional ? `opcional: ${CUANDO_LO_PIDEN[p.cuando]}` : null,
    p.condicion || null,
  ].filter(Boolean);
  return (
    <li className="px-3 py-2 space-y-0.5">
      <p className="text-sm text-gray-800">
        {p.nombre}
        {p.pagina > 0 && (
          <span className="text-xs text-gray-400"> (pág. {p.pagina})</span>
        )}
      </p>
      {(detalle.length > 0 || (p.obligatorio && !opcional)) && (
        <p className="text-xs text-gray-500">
          {detalle.join(" · ")}
          {p.obligatorio && !opcional && (
            <span className="text-red-700">
              {detalle.length > 0 ? " · " : ""}si falta, quedas fuera
            </span>
          )}
        </p>
      )}
    </li>
  );
}

export default function DocumentosAPresentar({
  pedidos,
  veredicto,
  sinChecklist,
}: {
  /** Lo que piden las bases (`documentosQuePiden`). */
  readonly pedidos: DocumentoPedido[];
  /** El veredicto de «Validar todo»; undefined mientras carga. */
  readonly veredicto: VeredictoDeLaValidacion | undefined;
  /** El análisis es de antes del checklist (19-10). */
  readonly sinChecklist: boolean;
}) {
  const validando = veredicto?.cartel === "validando";
  const validada = hayVeredicto(veredicto);
  if (!validada && pedidos.length === 0) return null;
  const conteo = validada ? conteoDelVeredicto(veredicto.filas) : null;

  return (
    <section className="bg-white rounded-lg shadow p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900">
          <TituloDeBloque numero={4}>
            Lo que tienes que presentar
          </TituloDeBloque>
        </h2>
        {conteo && (
          <p className="text-xs text-gray-500">
            Según «Validar todo»: {conteo.listos} de {conteo.total} listos
            {conteo.rojos > 0 && (
              <span className="font-semibold text-red-700">
                {" "}
                · {conteo.rojos}{" "}
                {conteo.rojos === 1 ? "pendiente" : "pendientes"}
              </span>
            )}
          </p>
        )}
      </div>

      {validada ? (
        <>
          {veredicto.cartel === "vieja" && (
            <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded px-2 py-1.5">
              Cambió algo desde la última validación: vuelve a usar «Validar
              todo» en «Mi postulación».
            </p>
          )}
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {veredicto.filas.map((f, i) => (
              <FilaDelVeredicto
                key={`${i}-${f.que}-${f.detalle[0] ?? ""}`}
                fila={f}
              />
            ))}
          </ul>
          <p className="text-xs text-gray-400">
            Es lo mismo que dice «Validar todo»: la IA leyó cada archivo del ZIP
            contra estas bases.
          </p>
        </>
      ) : (
        <>
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
            {validando
              ? "Validando… cuando termine, aquí sale qué está y qué falta."
              : "Todavía no se valida: usa «Validar todo» en «Mi postulación» para saber qué está y qué falta."}
            {sinChecklist &&
              " Vuelve a analizar las bases para la lista completa de lo que piden."}
          </p>
          {PARTES.map(([parte, nombre]) => {
            const suyas = pedidos.filter((p) => p.parte === parte);
            if (suyas.length === 0) return null;
            return (
              <div key={parte} className="space-y-1">
                <h3 className="text-xs font-semibold text-gray-600">
                  {nombre}
                </h3>
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                  {suyas.map((p, i) => (
                    <LoQuePiden key={`${p.nombre}-${i}`} p={p} />
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
