import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getChat,
  getCliente,
  type Canal,
  type Conversacion,
} from "../../services/conversaciones.service";
import Cabanas from "./Cabanas";
import Historia from "./Historia";
import ProximaReserva from "./ProximaReserva";
import Etiquetas from "./Etiquetas";
import QuienEs from "./QuienEs";
import {
  CANAL,
  diaEnPalabras,
  horaDe,
  nombreDe,
  telefonoDe,
} from "./conversaciones";
import { esProxima } from "./reservas";

/** Quién escribe: el cliente reconocido con su historia y, abajo, los datos
 *  del chat. */
export default function Ficha({
  c,
  canales,
  onAbrir,
  reservaAbierta,
  onVerReserva,
}: {
  readonly c: Conversacion;
  readonly canales: Canal[];
  readonly onAbrir: (c: Conversacion) => void;
  readonly reservaAbierta: boolean;
  readonly onVerReserva: () => void;
}) {
  const qc = useQueryClient();
  const canal = canales.find((k) => k.id === c.canal_id);
  const { data: f, isError } = useQuery({
    // Con las etiquetas: al mandarse una cotización, la ficha se vuelve a leer.
    queryKey: ["cliente-del-chat", c.id, String(c.etiquetas)],
    queryFn: () => getCliente(c.id),
    staleTime: 60_000,
  });
  // La misma lectura del chat abierto, que la mantiene al día.
  const { data: chat } = useQuery({
    queryKey: ["conversacion", c.id],
    queryFn: () => getChat(c.id),
  });
  const proxima =
    chat?.reserva && esProxima(chat.reserva) ? chat.reserva : undefined;
  const fecha = (iso: string | null) =>
    iso ? `${diaEnPalabras(iso)}, ${horaDe(iso)}` : "—";
  const telefono = telefonoDe(c, canal?.tipo);
  const datos: [string, string][] = [
    ...(telefono ? [["Teléfono", telefono] as [string, string]] : []),
    ...(c.contacto_correo
      ? [["Correo", c.contacto_correo] as [string, string]]
      : []),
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
      <Etiquetas etiquetas={c.etiquetas} />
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
          {proxima && (
            <ProximaReserva
              r={proxima}
              abierta={reservaAbierta}
              onVer={onVerReserva}
            />
          )}
          {f.cliente && <Historia f={f} canales={canales} onAbrir={onAbrir} />}
          <Cabanas chat={c.id} proxima={proxima} />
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
