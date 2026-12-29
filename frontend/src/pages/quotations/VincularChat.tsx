import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  buscarChats,
  vincularChat,
} from "../../services/chatsDeLaCotizacion.service";
import { humanizeApiError } from "../../utils/apiErrors";
import ResumenDelChat from "./ResumenDelChat";

const LETRAS = 3;
const ESPERA_MS = 300;

/** Buscar el chat por el nombre y unirlo al cliente: queda para siempre. */
export default function VincularChat({
  quotationId,
  onCerrar,
}: {
  readonly quotationId: string;
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const [texto, setTexto] = useState("");
  const [buscado, setBuscado] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBuscado(texto.trim()), ESPERA_MS);
    return () => clearTimeout(t);
  }, [texto]);
  const { data, isError } = useQuery({
    queryKey: ["chats-para-vincular", quotationId, buscado],
    queryFn: () => buscarChats(quotationId, buscado),
    enabled: buscado.length >= LETRAS,
    staleTime: 0,
  });
  const vincular = useMutation({
    mutationFn: (chat: number) => vincularChat(quotationId, chat),
    onSuccess: () => {
      toast.success("Chat vinculado al cliente.");
      onCerrar();
      return qc.invalidateQueries({ queryKey: ["chats-de-la-cotizacion"] });
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo vincular.")),
  });

  const aviso = () => {
    if (buscado.length < LETRAS) return "Escribe al menos 3 letras.";
    if (isError) return "No se pudo buscar.";
    if (!data) return "Buscando…";
    return data.length === 0 ? "Ningún chat calza con eso." : null;
  };
  return (
    <Modal titulo="Vincular un chat" onCerrar={onCerrar}>
      <input
        type="text"
        autoFocus
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        aria-label="Buscar un chat"
        placeholder="Nombre, correo o teléfono"
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
      />
      <p className="mt-2 text-sm text-gray-500">{aviso()}</p>
      <ul className="space-y-2">
        {(buscado.length < LETRAS ? [] : (data ?? [])).map((c) => (
          <li
            key={c.id}
            className="flex items-center gap-3 rounded-lg border border-gray-200 p-2.5"
          >
            <span className="min-w-0 flex-1">
              <ResumenDelChat c={c} />
            </span>
            {c.es_de ? (
              <span className="max-w-[9rem] shrink-0 text-xs text-gray-500">
                Ya es de {c.es_de}
              </span>
            ) : (
              <button
                type="button"
                disabled={vincular.isPending}
                onClick={() => vincular.mutate(c.id)}
                className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Vincular
              </button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
