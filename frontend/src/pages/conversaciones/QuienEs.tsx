import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { UserRoundCheck } from "lucide-react";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import { puedeEntrar } from "../../constants/permissions";
import { clientsQueryOptions } from "../../services/clients.service";
import {
  enlazarCliente,
  type FichaDelCliente,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { motivoCorto } from "../../utils/avisoCliente";

/** Qué cliente de Eventia es. Eventia sugiere; lo confirma la persona. */
export default function QuienEs({
  chat,
  f,
  onCambio,
}: {
  readonly chat: number;
  readonly f: FichaDelCliente;
  readonly onCambio: () => unknown;
}) {
  const { userRole, permisos } = useAuth();
  const [buscando, setBuscando] = useState(false);
  // La lista completa se pide recién al buscar.
  const {
    data: clientes = [],
    isLoading,
    isError,
  } = useQuery({ ...clientsQueryOptions, enabled: buscando });
  const enlazar = useMutation({
    mutationFn: (cliente: string | null) => enlazarCliente(chat, cliente),
    onSuccess: () => setBuscando(false),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo guardar")),
    onSettled: onCambio,
  });

  if (f.cliente)
    return (
      <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
        <p className="flex items-center gap-1.5 text-xs text-emerald-800">
          <UserRoundCheck className="w-3.5 h-3.5 shrink-0" />
          Cliente de Eventia
        </p>
        <p className="font-medium text-gray-900 break-words">
          {puedeEntrar(userRole, "clients", permisos) ? (
            <a
              href={`/clients/${f.cliente.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              {f.cliente.name}
            </a>
          ) : (
            f.cliente.name
          )}
        </p>
        {[f.cliente.client_type, f.cliente.phone, f.cliente.email]
          .filter(Boolean)
          .map((dato) => (
            <p key={dato} className="text-xs text-gray-600 break-words">
              {dato}
            </p>
          ))}
        <button
          type="button"
          disabled={enlazar.isPending}
          onClick={() => enlazar.mutate(null)}
          className="mt-1 text-xs text-gray-600 underline disabled:opacity-50"
        >
          No es este cliente
        </button>
      </section>
    );

  return (
    <section className="space-y-2">
      <p className="text-xs text-gray-500">
        {f.sugeridos.length ? "¿Es uno de estos?" : "Sin cliente reconocido"}
      </p>
      {f.sugeridos.slice(0, 4).map((s) => (
        <div
          key={s.cliente_id}
          className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-gray-900 break-words">{s.nombre}</span>
            <span className="block text-xs text-gray-500">
              {motivoCorto(s)}
            </span>
          </span>
          <button
            type="button"
            disabled={enlazar.isPending}
            onClick={() => enlazar.mutate(s.cliente_id)}
            className="px-2 py-1 text-xs font-medium rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50 whitespace-nowrap disabled:opacity-50"
          >
            Es este
          </button>
        </div>
      ))}
      {buscando ? (
        isLoading || isError ? (
          <p className="text-xs text-gray-500">
            {isError ? "No se pudo cargar la lista." : "Cargando clientes…"}
          </p>
        ) : (
          <SelectWithSearch
            options={clientes.map((c) => ({
              value: c.id,
              label: c.name,
              hint: c.client_type ?? undefined,
            }))}
            value=""
            onChange={(v) => v && enlazar.mutate(v)}
            placeholder="Elige un cliente"
            searchPlaceholder="Buscar cliente…"
            disabled={enlazar.isPending}
            tamano="sm"
          />
        )
      ) : (
        <button
          type="button"
          onClick={() => setBuscando(true)}
          className="text-xs text-blue-700 hover:underline"
        >
          Buscar en Clientes
        </button>
      )}
    </section>
  );
}
