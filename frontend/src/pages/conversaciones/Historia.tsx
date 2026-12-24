import { useState } from "react";
import type {
  Canal,
  Conversacion,
  CotizacionEnElChat,
  FichaDelCliente,
} from "../../services/conversaciones.service";
import { formatFechaEvento } from "../../utils/dates";
import { chipEstado, etiquetaEstado } from "../../utils/estadoCotizacion";
import { pesos } from "../../utils/reembolsosDelEvento";
import { CANAL, cuandoCorto } from "./conversaciones";

function Cotizacion({ q }: { readonly q: CotizacionEnElChat }) {
  return (
    <li>
      {/* En otra pestaña: el chat queda abierto. */}
      <a
        href={`/negocio/${q.id}`}
        target="_blank"
        rel="noopener noreferrer"
        className="block px-3 py-2 hover:bg-gray-50"
      >
        <span className="flex items-center gap-2">
          <span className="font-medium text-gray-900">
            N° {q.quotation_number ?? "—"}
          </span>
          <span className="flex-1" />
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${chipEstado(q.quotation_status)}`}
          >
            {etiquetaEstado(q.quotation_status)}
          </span>
        </span>
        <span className="flex gap-2 text-xs text-gray-500">
          <span className="truncate">
            {q.event_type ?? "Sin tipo"}
            {q.people_count ? ` · ${String(q.people_count)} personas` : ""}
          </span>
          <span className="flex-1" />
          <span className="whitespace-nowrap">
            {formatFechaEvento(q.event_date)}
          </span>
        </span>
        <span className="flex gap-2 text-xs tabular-nums">
          <span className="text-gray-900">
            {pesos(Number(q.total_amount) || 0)}
          </span>
          <span className="flex-1" />
          {q.saldo !== null &&
            (q.saldo > 0 ? (
              <span className="text-amber-700">Debe {pesos(q.saldo)}</span>
            ) : q.saldo < 0 ? (
              <span className="text-blue-700">A favor {pesos(-q.saldo)}</span>
            ) : (
              <span className="text-emerald-700">Pagada</span>
            ))}
        </span>
      </a>
    </li>
  );
}

/** La última a la vista, que es de la que se conversa; las demás, a un clic. */
function UltimaCotizacion({ filas }: { readonly filas: CotizacionEnElChat[] }) {
  const [todas, setTodas] = useState(false);
  const orden = [...filas].sort(
    (a, b) => (b.quotation_number ?? 0) - (a.quotation_number ?? 0),
  );
  return (
    <section>
      <h3 className="text-xs text-gray-500 mb-1">Última cotización</h3>
      <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100">
        {(todas ? orden : orden.slice(0, 1)).map((q) => (
          <Cotizacion key={q.id} q={q} />
        ))}
      </ul>
      {!todas && orden.length > 1 && (
        <button
          type="button"
          onClick={() => setTodas(true)}
          className="mt-1 text-xs text-blue-700 hover:underline"
        >
          Ver las {orden.length}
        </button>
      )}
    </section>
  );
}

/** Lo que ha hecho con nosotros (doc 28 §16 y §53). */
export default function Historia({
  f,
  canales,
  onAbrir,
}: {
  readonly f: FichaDelCliente;
  readonly canales: Canal[];
  readonly onAbrir: (c: Conversacion) => void;
}) {
  return (
    <>
      {f.cotizaciones.length > 0 && <UltimaCotizacion filas={f.cotizaciones} />}
      {f.otros_chats.length > 0 && (
        <section>
          <h3 className="text-xs text-gray-500 mb-1">Sus otros chats</h3>
          <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100">
            {f.otros_chats.map((c) => {
              const canal = canales.find((k) => k.id === c.canal_id);
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onAbrir(c)}
                    className="block w-full text-left px-3 py-2 hover:bg-gray-50"
                  >
                    <span className="flex gap-2 text-xs text-gray-500">
                      {canal && CANAL[canal.tipo].nombre}
                      <span className="flex-1" />
                      {cuandoCorto(c.ultimo_mensaje_en)}
                    </span>
                    <span className="block truncate text-gray-900">
                      {c.ultimo_mensaje}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
