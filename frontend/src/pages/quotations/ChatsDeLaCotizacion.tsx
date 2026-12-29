import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { tieneDerecho } from "../../constants/permissions";
import { useAuth } from "../../contexts/AuthContext";
import { getChatsDeLaCotizacion } from "../../services/chatsDeLaCotizacion.service";
import { rutaDelChat } from "../../utils/rutaDelChat";
import ResumenDelChat from "./ResumenDelChat";
import VincularChat from "./VincularChat";

const A_LA_VISTA = 3;

/** Los chats de Comunicaciones con este cliente (doc 28 §98). Se reconocen
 *  solos; quien no ve Comunicaciones no ve esta parte. */
export default function ChatsDeLaCotizacion({
  quotationId,
}: {
  readonly quotationId: string;
}) {
  const { company, permisos } = useAuth();
  const ve =
    permisos.includes("conversaciones") &&
    tieneDerecho(company, "conversaciones");
  const [todos, setTodos] = useState(false);
  const [vinculando, setVinculando] = useState(false);
  const { data, isError } = useQuery({
    queryKey: ["chats-de-la-cotizacion", quotationId],
    queryFn: () => getChatsDeLaCotizacion(quotationId),
    enabled: ve,
    staleTime: 0,
  });
  if (!ve) return null;

  const chats = data?.chats ?? [];
  const vincular = data?.se_puede_vincular && (
    <button
      type="button"
      onClick={() => setVinculando(true)}
      className="text-sm font-semibold text-blue-600 hover:underline"
    >
      Vincular un chat
    </button>
  );
  return (
    <section className="px-4 pb-3">
      <div className="flex items-baseline justify-between gap-2 pb-1.5">
        <h4 className="text-xs font-semibold text-gray-600">Conversaciones</h4>
        {chats.length > 0 && vincular}
      </div>
      {!data && (
        <p className="text-sm text-gray-500">
          {isError ? "No se pudieron cargar los chats." : "Cargando…"}
        </p>
      )}
      {data && chats.length === 0 && (
        <p className="text-sm text-gray-500">
          No encontramos un chat con su teléfono ni su correo. {vincular}
        </p>
      )}
      <ul className="space-y-2">
        {(todos ? chats : chats.slice(0, A_LA_VISTA)).map((c) => (
          <li key={c.id} className="rounded-lg border border-gray-200 p-2.5">
            <ResumenDelChat c={c} />
            <Link
              to={rutaDelChat(c.id)}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-sm font-semibold text-blue-600 hover:underline"
            >
              Abrir chat
            </Link>
          </li>
        ))}
      </ul>
      {!todos && chats.length > A_LA_VISTA && (
        <button
          type="button"
          onClick={() => setTodos(true)}
          className="mt-1.5 text-sm font-semibold text-blue-600 hover:underline"
        >
          Ver los {chats.length} chats
        </button>
      )}
      {chats.length > 0 && (data?.cotizaciones_del_cliente ?? 0) > 1 && (
        <p className="mt-1.5 text-xs text-gray-500">
          Este cliente tiene {data?.cotizaciones_del_cliente} cotizaciones: los
          chats salen en{" "}
          {data?.cotizaciones_del_cliente === 2 ? "ambas" : "todas"}.
        </p>
      )}
      {vinculando && (
        <VincularChat
          quotationId={quotationId}
          onCerrar={() => setVinculando(false)}
        />
      )}
    </section>
  );
}
