import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessagesSquare, Send } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  enviarSeguimientoPorWhatsapp,
  verSeguimientoPorWhatsapp,
} from "../services/seguimientoPorWhatsapp.service";
import { humanizeApiError } from "../utils/apiErrors";
import { formatPhone } from "../utils/phone";
import { rutaDelChat } from "../utils/rutaDelChat";
import Modal from "./Modal";
import { toast } from "./toast/Toast";

/** Lo que le va a llegar al cliente, antes de mandarlo (doc 28 §90). */
export default function SeguimientoPorWhatsapp({
  id,
  numero,
  enlace,
  onCerrar,
}: {
  readonly id: string;
  readonly numero: number;
  /** El WhatsApp de quien está mirando, si la empresa no tiene conectado. */
  readonly enlace?: string | null;
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isError } = useQuery({
    queryKey: ["seguimiento-whatsapp", id],
    queryFn: () => verSeguimientoPorWhatsapp(id),
    // Pudo escribir recién: se mira cada vez que se abre.
    staleTime: 0,
    gcTime: 0,
  });
  const enviar = useMutation({
    mutationFn: () =>
      enviarSeguimientoPorWhatsapp(id, { otra_vez: !!data?.ya_enviado }),
    onSuccess: (r) => {
      if (r.accion === "saltada") toast.error(`No salió: ${r.motivo ?? ""}`);
      else {
        if (r.accion === "enviado")
          toast.success(`N° ${String(numero)}: WhatsApp enviado.`);
        else if (r.chat) void navigate(rutaDelChat(r.chat));
        onCerrar();
      }
      return Promise.all(
        [
          ["seguimientos", id],
          ["seguimientos", "map"],
          ["seguimiento-ia", "pendientes"],
          ["seguimiento-ia", "por-whatsapp"],
          ["conversaciones"],
        ].map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo enviar")),
  });

  const sinSalida = data && (!data.canal || !data.telefono);
  return (
    <Modal
      titulo={`WhatsApp · N° ${String(numero)}`}
      ancho="max-w-lg"
      onCerrar={onCerrar}
      pie={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCerrar}
            className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
          >
            Cancelar
          </button>
          {data?.abierto ? (
            <Link
              to={rutaDelChat(data.abierto)}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <MessagesSquare className="w-4 h-4" /> Abrir el chat
            </Link>
          ) : sinSalida && enlace ? (
            <a
              href={enlace}
              target="_blank"
              rel="noreferrer"
              onClick={onCerrar}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Abrir mi WhatsApp
            </a>
          ) : (
            <button
              type="button"
              disabled={!data || sinSalida || enviar.isPending}
              onClick={() => enviar.mutate()}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {enviar.isPending
                ? "Enviando…"
                : data?.ya_enviado
                  ? "Enviar otra vez"
                  : "Enviar"}
            </button>
          )}
        </div>
      }
    >
      {isError ? (
        <p className="text-sm text-red-700">
          No se pudo cargar. Cierra y prueba otra vez.
        </p>
      ) : !data ? (
        <p className="text-sm text-gray-500">Cargando…</p>
      ) : !data.telefono ? (
        <p className="text-sm text-gray-700">
          El cliente no tiene un celular anotado.
        </p>
      ) : !data.canal ? (
        <p className="text-sm text-gray-700">
          No hay un WhatsApp conectado desde donde escribir.
        </p>
      ) : data.abierto ? (
        <p className="text-sm text-gray-700">
          {data.nombre} escribió hace menos de 24 horas: respóndele directo en
          su chat.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            Para{" "}
            <span className="font-medium text-gray-900">
              {data.nombre}, {formatPhone(data.telefono)}
            </span>
            {data.canal.tipo === "prueba"
              ? ". Es un ensayo: no le llega a nadie."
              : `, desde el ${data.canal.nombre}`}
          </p>
          {data.ya_enviado && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Ya se le escribió el{" "}
              {new Date(data.ya_enviado).toLocaleDateString("es-CL", {
                day: "numeric",
                month: "long",
              })}
              .
            </p>
          )}
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-gray-900">
            {data.texto}
          </p>
          <p className="text-xs text-gray-500">
            WhatsApp cobra este mensaje. La respuesta llega a Comunicaciones.
          </p>
        </div>
      )}
    </Modal>
  );
}
