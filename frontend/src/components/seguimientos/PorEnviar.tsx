import type { UseQueryResult } from "@tanstack/react-query";
import { Loader2, Mail } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type {
  EscritoPorBela,
  FilaDeSeguimiento,
} from "../../services/revisarSeguimientos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatPhone } from "../../utils/phone";
import { rutaDelChat } from "../../utils/rutaDelChat";
import IconoWhatsApp from "../IconoWhatsApp";
import Encabezado from "./Encabezado";
import { ddmm } from "./fechas";

export type EstadoDelEnvio =
  | { paso: "enviando" }
  | { paso: "listo"; texto: string; chat: number | null }
  | { paso: "error"; texto: string };

const corto = (buzon: string) => `${buzon.split("@")[0]}@`;
const NOMBRE_DEL_BUZON = /@(valledelsolquillon\.cl|eventi-app\.com)$/i;

/** Uno que se envía: por dónde, su hilo y lo que se le escribe. */
export default function PorEnviar({
  fila,
  escrito,
  marcado,
  onMarcar,
  texto,
  onTexto,
  estado,
}: {
  readonly fila: FilaDeSeguimiento;
  /** Solo por correo: lo que escribió Bela. */
  readonly escrito: UseQueryResult<EscritoPorBela> | undefined;
  readonly marcado: boolean;
  readonly onMarcar: (si: boolean) => void;
  readonly texto: string;
  readonly onTexto: (t: string) => void;
  readonly estado: EstadoDelEnvio | undefined;
}) {
  const [conHilo, setConHilo] = useState(false);
  const porCorreo = fila.via === "correo";
  const correo = escrito?.data?.correo;
  const cerrado = estado?.paso === "enviando" || estado?.paso === "listo";
  const puede = !cerrado && (porCorreo ? !!correo : true);
  const cuantos = fila.van
    ? `${String(fila.van)} sin responder${fila.ultimo ? `, el último ${ddmm(fila.ultimo)}` : ""}`
    : "primer seguimiento";
  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <Encabezado
        fila={fila}
        antes={
          <input
            type="checkbox"
            aria-label={`Enviar la N° ${String(fila.quotation_number)}`}
            checked={marcado && puede}
            disabled={!puede}
            onChange={(e) => onMarcar(e.target.checked)}
            className="h-4 w-4"
          />
        }
      >
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
            porCorreo
              ? "bg-blue-50 text-blue-800"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {porCorreo ? (
            <Mail size={13} aria-hidden />
          ) : (
            <IconoWhatsApp size={13} />
          )}
          {porCorreo ? "Correo" : "WhatsApp"}
        </span>
      </Encabezado>

      {!porCorreo ? (
        <>
          <p className="mt-1 text-xs text-gray-500">
            A {fila.contacto}
            {fila.telefono && `, ${formatPhone(fila.telefono)}`} · no tiene
            correo · {cuantos}
          </p>
          <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-gray-900">
            {fila.texto}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Texto aprobado por Meta: no se puede cambiar.
          </p>
        </>
      ) : correo ? (
        <>
          <p className="mt-1 text-xs text-gray-500">
            Desde {corto(correo.buzon)} a {correo.para}
            {correo.cc.length > 0 &&
              `, con copia a ${correo.cc.join(", ")}`} ·{" "}
            {correo.sobre ? "en su hilo" : "correo nuevo, no había hilo"} ·{" "}
            {cuantos}
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            Asunto: {correo.asunto}
          </p>
          {correo.queda_de_borrador && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              El hilo está en {corto(correo.buzon)}, un buzón personal: queda de
              borrador ahí y lo envía su dueño.
            </p>
          )}
          {correo.hilo.length > 0 && (
            <button
              type="button"
              aria-expanded={conHilo}
              onClick={() => setConHilo(!conHilo)}
              className="mt-2 text-xs font-semibold text-blue-700 hover:underline"
            >
              {conHilo ? "Ocultar el hilo" : "Ver el hilo"}
            </button>
          )}
          {conHilo && (
            <ul className="mt-2 max-h-72 space-y-3 overflow-y-auto border-l-2 border-gray-200 pl-3">
              {correo.hilo.map((m) => (
                <li key={m.id} className="text-xs text-gray-600">
                  <span className="font-semibold text-gray-800">
                    {NOMBRE_DEL_BUZON.test(m.de) ? "Nosotros" : m.de}
                  </span>{" "}
                  ·{" "}
                  {new Date(m.fecha).toLocaleDateString("es-CL", {
                    timeZone: "America/Santiago",
                    day: "numeric",
                    month: "long",
                  })}
                  <span className="mt-0.5 block whitespace-pre-line">
                    {m.texto}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <textarea
            aria-label={`Correo de la N° ${String(fila.quotation_number)}`}
            rows={7}
            value={texto}
            disabled={cerrado}
            onChange={(e) => onTexto(e.target.value)}
            className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 disabled:bg-gray-50"
          />
          <p className="text-xs text-gray-500">La firma se agrega sola.</p>
        </>
      ) : escrito?.data?.motivo ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          No se escribió: {escrito.data.motivo}
        </p>
      ) : escrito?.isError ? (
        <p className="mt-2 text-xs text-red-700">
          {humanizeApiError(escrito.error, "No se pudo escribir.")}
        </p>
      ) : (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
          <Loader2 size={13} className="animate-spin" aria-hidden />
          Bela busca el hilo y lo escribe…
        </p>
      )}

      {(estado?.paso === "error" || escrito?.isError) && porCorreo && (
        <button
          type="button"
          disabled={escrito?.isFetching}
          onClick={() => void escrito?.refetch()}
          className="mt-1 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-50"
        >
          {escrito?.isFetching ? "Escribiendo…" : "Escribirlo de nuevo"}
        </button>
      )}
      <p aria-live="polite" className="text-xs font-semibold">
        {estado?.paso === "enviando" && (
          <span className="text-gray-500">Enviando…</span>
        )}
        {estado?.paso === "error" && (
          <span className="text-red-700">{estado.texto}</span>
        )}
        {estado?.paso === "listo" && (
          <span className="text-emerald-700">
            {estado.texto}{" "}
            {estado.chat && (
              <Link
                to={rutaDelChat(estado.chat)}
                target="_blank"
                className="text-blue-700 hover:underline"
              >
                Ver en Comunicaciones
              </Link>
            )}
          </span>
        )}
      </p>
    </div>
  );
}
