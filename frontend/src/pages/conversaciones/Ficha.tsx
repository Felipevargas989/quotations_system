import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCliente,
  type Canal,
  type Conversacion,
  type CotizacionEnElChat,
  type FichaDelCliente,
} from "../../services/conversaciones.service";
import { formatFechaEvento } from "../../utils/dates";
import { chipEstado, etiquetaEstado } from "../../utils/estadoCotizacion";
import { pesos } from "../../utils/reembolsosDelEvento";
import QuienEs from "./QuienEs";
import {
  CANAL,
  cuandoCorto,
  diaEnPalabras,
  horaDe,
  nombreDe,
  telefonoDe,
} from "./conversaciones";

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
          <span className="truncate">{q.event_type ?? "Sin tipo"}</span>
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

function Historia({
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
      {f.ve_cotizaciones && (
        <section>
          <h3 className="text-xs text-gray-500 mb-1">Cotizaciones</h3>
          {f.cotizaciones.length ? (
            <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100">
              {f.cotizaciones.map((q) => (
                <Cotizacion key={q.id} q={q} />
              ))}
            </ul>
          ) : (
            <p className="text-gray-500">Todavía no tiene.</p>
          )}
        </section>
      )}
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

/** Quién escribe: el cliente reconocido con su historia y, abajo, los datos
 *  del chat. */
export default function Ficha({
  c,
  canales,
  onAbrir,
}: {
  readonly c: Conversacion;
  readonly canales: Canal[];
  readonly onAbrir: (c: Conversacion) => void;
}) {
  const qc = useQueryClient();
  const canal = canales.find((k) => k.id === c.canal_id);
  const { data: f, isError } = useQuery({
    queryKey: ["cliente-del-chat", c.id],
    queryFn: () => getCliente(c.id),
    staleTime: 60_000,
  });
  const fecha = (iso: string | null) =>
    iso ? `${diaEnPalabras(iso)}, ${horaDe(iso)}` : "—";
  const telefono = telefonoDe(c, canal?.tipo);
  const datos: [string, string][] = [
    ...(telefono ? [["Teléfono", telefono] as [string, string]] : []),
    ["Canal", canal ? CANAL[canal.tipo].nombre : "—"],
    ["Cuenta", canal?.nombre ?? "—"],
    ["A cargo", c.asignada_nombre ?? "Nadie"],
    ["Primer mensaje", fecha(c.created_at)],
    ["Último del cliente", fecha(c.ultimo_del_cliente_en)],
  ];
  return (
    <aside className="p-4 space-y-4 text-sm" aria-label="Ficha">
      <h2 className="font-semibold text-base text-gray-900 break-words">
        {nombreDe(c)}
      </h2>
      {f ? (
        <>
          <QuienEs
            chat={c.id}
            f={f}
            onCambio={() =>
              // Todas: el otro chat del mismo cliente también cambia.
              qc.invalidateQueries({ queryKey: ["cliente-del-chat"] })
            }
          />
          {f.cliente && <Historia f={f} canales={canales} onAbrir={onAbrir} />}
        </>
      ) : (
        <p className="text-gray-500">
          {isError ? "No se pudo cargar el cliente." : "Buscando al cliente…"}
        </p>
      )}
      <dl className="space-y-2 border-t border-gray-200 pt-3">
        {datos.map(([que, valor]) => (
          <div key={que}>
            <dt className="text-xs text-gray-500">{que}</dt>
            <dd className="text-gray-900 break-words">{valor}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
