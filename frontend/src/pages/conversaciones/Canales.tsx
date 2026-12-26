import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, Plus } from "lucide-react";
import Modal from "../../components/Modal";
import type { Canal } from "../../services/conversaciones.service";
import AvisosAlEquipo from "./AvisosAlEquipo";
import ConectarCorreo from "./ConectarCorreo";
import ConectarPagina from "./ConectarPagina";
import ConectarWhatsapp from "./ConectarWhatsapp";
import ConfigurarCanal from "./ConfigurarCanal";
import { CANAL } from "./conversaciones";
import CorreosAfuera from "./CorreosAfuera";

const COMO: Record<Canal["belia"], string> = {
  apagada: "Bela apagada",
  sugiere: "Bela sugiere",
  sola: "Bela responde sola",
};

/** Los canales y cómo se atiende cada uno (doc 28 §31). Solo el
 *  administrador. */
export default function Canales({
  canales,
  onCerrar,
}: {
  readonly canales: Canal[];
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  // Sin elegir, el primero: la lista puede llegar con la ventana ya abierta.
  // `null` es «Conectar un canal».
  const [elegido, setElegido] = useState<number | "avisos" | null>();
  const canal =
    elegido === undefined
      ? (canales.find((c) => c.activo) ?? canales[0])
      : canales.find((c) => c.id === elegido);
  const conectando = !canal && elegido !== "avisos";
  const refrescar = () =>
    void qc.invalidateQueries({ queryKey: ["conversaciones"] });
  const fila = (puesto: boolean) =>
    `w-full text-left rounded-lg border px-3 py-2 ${
      puesto
        ? "border-violet-300 bg-violet-50"
        : "border-transparent hover:bg-gray-50"
    }`;

  return (
    <Modal titulo="Canales" ancho="max-w-3xl" onCerrar={onCerrar}>
      <div className="grid grid-cols-1 md:grid-cols-[14rem_minmax(0,1fr)]">
        <nav
          aria-label="Canales"
          className="p-3 space-y-1 border-b md:border-b-0 md:border-r border-gray-200"
        >
          {canales.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-current={c === canal}
              onClick={() => setElegido(c.id)}
              className={fila(c === canal)}
            >
              <span
                className={`text-[11px] px-1.5 rounded-full border ${CANAL[c.tipo].chip}`}
              >
                {CANAL[c.tipo].nombre}
              </span>
              <span className="block truncate text-sm font-medium text-gray-900">
                {c.nombre}
              </span>
              <span
                className={`block text-xs ${c.ultimo_error ? "text-red-700" : "text-gray-600"}`}
              >
                {!c.activo
                  ? "Desconectado"
                  : c.ultimo_error
                    ? "Con un problema"
                    : COMO[c.belia]}
              </span>
            </button>
          ))}
          <button
            type="button"
            aria-current={elegido === "avisos"}
            onClick={() => setElegido("avisos")}
            className={`${fila(elegido === "avisos")} flex items-center gap-1.5 text-sm font-medium text-gray-900`}
          >
            <BellRing className="w-4 h-4 text-amber-600" /> Avisos al equipo
          </button>
          <button
            type="button"
            aria-current={conectando}
            onClick={() => setElegido(null)}
            className={`${fila(conectando)} flex items-center gap-1.5 text-sm text-blue-700`}
          >
            <Plus className="w-4 h-4" /> Conectar un canal
          </button>
        </nav>

        <div className="p-5 min-w-0">
          {canal?.ultimo_error && (
            <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
              {canal.ultimo_error}
            </p>
          )}
          {elegido === "avisos" ? (
            <AvisosAlEquipo />
          ) : canal?.activo ? (
            <div key={canal.id} className="space-y-5">
              <ConfigurarCanal canal={canal} />
              {canal.tipo === "correo" && <CorreosAfuera canal={canal.id} />}
            </div>
          ) : (
            <div className="space-y-6">
              <p className="text-xs text-gray-600">
                {canal
                  ? "Está desconectado. Para usarlo de nuevo, conéctalo aquí: conserva sus chats y su configuración."
                  : "Un canal nuevo lo ves solo tú, con Bela sugiriendo."}
              </p>
              {(!canal || canal.tipo === "correo") && (
                <ConectarCorreo alTerminar={refrescar} />
              )}
              {canal?.tipo !== "whatsapp" && canal?.tipo !== "correo" && (
                <ConectarPagina alTerminar={refrescar} />
              )}
              {(!canal || canal.tipo === "whatsapp") && (
                <ConectarWhatsapp alTerminar={refrescar} />
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
