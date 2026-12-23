import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  conectarCanal,
  desconectarCanal,
  type Canal,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import ConectarWhatsapp from "./ConectarWhatsapp";
import { CANAL } from "./conversaciones";

/** Conectar o desconectar una página o un WhatsApp. Solo el administrador. */
export default function Canales({
  canales,
  onCerrar,
}: {
  readonly canales: Canal[];
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const [llave, setLlave] = useState("");
  const [quitando, setQuitando] = useState<number | null>(null);
  const refrescar = () =>
    qc.invalidateQueries({ queryKey: ["conversaciones"] });

  const conectar = useMutation({
    mutationFn: () => conectarCanal(llave),
    onSuccess: () => {
      setLlave("");
      toast.success("Página conectada");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo conectar")),
    onSettled: refrescar,
  });
  const desconectar = useMutation({
    mutationFn: desconectarCanal,
    onSuccess: () => {
      setQuitando(null);
      toast.success("Canal desconectado");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo desconectar")),
    onSettled: refrescar,
  });

  return (
    <Modal titulo="Canales" ancho="max-w-lg" onCerrar={onCerrar}>
      <div className="p-5 space-y-5">
        <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl">
          {canales.length === 0 && (
            <li className="px-3 py-3 text-sm text-gray-500">
              Todavía no hay ninguno conectado.
            </li>
          )}
          {canales.map((c) => (
            <li key={c.id} className="px-3 py-2.5 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-2 py-0.5 rounded-full border ${CANAL[c.tipo].chip}`}
                >
                  {CANAL[c.tipo].nombre}
                </span>
                <span className="font-medium text-gray-900 truncate">
                  {c.nombre}
                </span>
                <span className="flex-1" />
                {!c.activo ? (
                  <span className="text-xs text-gray-500">Desconectado</span>
                ) : quitando === c.id ? (
                  <ConfirmInline
                    question="¿Desconectar?"
                    yesLabel="Sí, desconectar"
                    busy={desconectar.isPending}
                    onYes={() => desconectar.mutate(c.id)}
                    onNo={() => setQuitando(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setQuitando(c.id)}
                    className="text-xs text-red-700 hover:underline"
                  >
                    Desconectar
                  </button>
                )}
              </div>
              {c.ultimo_error && (
                <p className="text-xs text-red-700 mt-1">{c.ultimo_error}</p>
              )}
            </li>
          ))}
        </ul>

        <p className="text-xs text-gray-600">
          Un canal nuevo lo ves solo tú. Para abrirlo al equipo: Gestión de
          usuarios, Permisos por cargo.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            conectar.mutate();
          }}
        >
          <label
            htmlFor="llave-de-la-pagina"
            className="block text-sm font-medium text-gray-900"
          >
            Conectar una página de Facebook
          </label>
          <p className="text-xs text-gray-500 mt-0.5 mb-2">
            Pega la llave de la página que entrega Meta. Si tiene un Instagram
            unido, se conecta también. Se guarda cifrada y no se vuelve a
            mostrar.
          </p>
          <div className="flex gap-2">
            <input
              id="llave-de-la-pagina"
              type="password"
              autoComplete="off"
              value={llave}
              onChange={(e) => setLlave(e.target.value)}
              className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
            />
            <button
              type="submit"
              disabled={llave.trim().length < 20 || conectar.isPending}
              className="px-4 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {conectar.isPending ? "Conectando…" : "Conectar"}
            </button>
          </div>
        </form>
        <ConectarWhatsapp alTerminar={refrescar} />
      </div>
    </Modal>
  );
}
