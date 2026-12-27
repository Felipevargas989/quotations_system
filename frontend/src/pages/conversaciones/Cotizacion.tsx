import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FileText, X } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  crearCotizacionDelChat,
  descartarCotizacionDelChat,
  enviarCotizacionDelChat,
  type CotizacionDelChat,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diaDeEstadia } from "./reservas";

const CABECERA = {
  preparada: "Datos listos para cotizar",
  armando: "Armando la cotización…",
  lista: "Cotización por enviar",
  enviando: "Enviando la cotización…",
  enviada: "Cotización enviada",
};
const BOTON =
  "px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap disabled:opacity-50";

/** El evento que BelIA dejó listo para cotizar (doc 28 §32). */
export default function Cotizacion({
  chat,
  cotizacion: c,
  onCambio,
}: {
  readonly chat: number;
  readonly cotizacion: CotizacionDelChat;
  readonly onCambio: () => unknown;
}) {
  const [confirma, setConfirma] = useState(false);
  const [cierra, setCierra] = useState(false);
  const crear = useMutation({
    mutationFn: () => crearCotizacionDelChat(chat, c.id),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo crear")),
    onSettled: onCambio,
  });
  const enviar = useMutation({
    mutationFn: () => enviarCotizacionDelChat(chat, c.id),
    onSuccess: () => toast.success("Cotización enviada"),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo enviar")),
    onSettled: () => {
      setConfirma(false);
      return onCambio();
    },
  });
  const descartar = useMutation({
    mutationFn: () => descartarCotizacionDelChat(chat, c.id),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo quitar")),
    onSettled: () => {
      setCierra(false);
      return onCambio();
    },
  });
  const ocupada = crear.isPending || enviar.isPending || descartar.isPending;
  const q = c.cotizacion;
  const personas = c.adultos + c.ninos;
  const estado = crear.isPending ? "armando" : c.estado;
  // Salió por correo: queda por si también se la quieren mandar por aquí.
  const yaSalio = estado === "lista" && !!q && q.estado !== "solicitada";

  return (
    <section
      aria-label="Cotización del evento"
      className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-blue-800">
        <FileText className="w-3.5 h-3.5 shrink-0" />
        {yaSalio ? "Cotización ya enviada" : CABECERA[estado]}
        {q && ` · N° ${String(q.numero)}`}
        <span className="flex-1" />
        {!!q?.total && (
          <span className="text-sm font-semibold whitespace-nowrap text-gray-900">
            ${q.total.toLocaleString("es-CL")}
          </span>
        )}
        {estado === "lista" && (
          <button
            type="button"
            aria-label="Quitar del chat"
            title="Quitar del chat (la cotización sigue en Eventia)"
            disabled={ocupada || !c.se_puede}
            onClick={() => (yaSalio ? descartar.mutate() : setCierra(true))}
            className="p-1 rounded text-gray-500 hover:bg-blue-100 hover:text-gray-900 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </p>
      {cierra && (
        <div className="mt-2">
          <ConfirmInline
            question="Todavía no se le envía. Queda en Eventia, pero sale del chat. ¿Quitarla?"
            yesLabel="Sí, quitar"
            tono="normal"
            busy={ocupada}
            onYes={() => descartar.mutate()}
            onNo={() => setCierra(false)}
          />
        </div>
      )}
      <p className="mt-1 text-gray-900">
        {c.tipo_evento} · {diaDeEstadia(c.fecha)}
        {c.fecha_termino && ` al ${diaDeEstadia(c.fecha_termino)}`} · {personas}{" "}
        personas
        {c.ninos > 0 && ` (${String(c.ninos)} niños)`}
      </p>
      <p className="text-xs text-gray-600 break-words">{c.pedido}</p>
      <p className="text-xs text-gray-600 break-words">
        {[c.grupo, c.nombre, c.tipo_cliente, c.telefono, c.correo]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {c.estado === "lista" && c.por_revisar.length > 0 && (
        <ul className="mt-2 space-y-0.5 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          {c.por_revisar.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
        {estado === "preparada" && (
          <>
            <button
              type="button"
              disabled={ocupada || !c.se_puede}
              onClick={() => crear.mutate()}
              className={BOTON}
            >
              Crear cotización
            </button>
            <button
              type="button"
              disabled={ocupada || !c.se_puede}
              onClick={() => descartar.mutate()}
              className="px-2 py-1.5 text-sm text-gray-600 hover:underline disabled:opacity-50"
            >
              Descartar
            </button>
          </>
        )}
        {c.estado === "lista" &&
          (confirma ? (
            <ConfirmInline
              question={`Le llega el PDF a ${c.nombre} por este chat. ¿Enviarlo?`}
              yesLabel="Sí, enviar"
              tono="exito"
              busy={ocupada}
              onYes={() => enviar.mutate()}
              onNo={() => setConfirma(false)}
            />
          ) : (
            <button
              type="button"
              disabled={ocupada || !c.se_puede}
              onClick={() => setConfirma(true)}
              className={BOTON}
            >
              Enviar por el chat
            </button>
          ))}
        {c.cotizacion_id && !confirma && (
          <a
            href={`/negocio/${c.cotizacion_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 py-1.5 text-sm font-medium text-blue-700 hover:underline"
          >
            Abrir la ficha
          </a>
        )}
        {!c.se_puede && (
          <span className="text-xs text-gray-600">
            Tu cargo no trabaja las cotizaciones de este cliente
          </span>
        )}
      </div>
    </section>
  );
}
