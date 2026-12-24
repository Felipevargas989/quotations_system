import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import { conectarCanal } from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

/** Conectar una página de Facebook y su Instagram. */
export default function ConectarPagina({
  alTerminar,
}: {
  readonly alTerminar: () => void;
}) {
  const [llave, setLlave] = useState("");
  const conectar = useMutation({
    mutationFn: () => conectarCanal(llave),
    onSuccess: () => {
      setLlave("");
      toast.success("Página conectada");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo conectar")),
    onSettled: alTerminar,
  });
  return (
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
        Conectar Messenger e Instagram
      </label>
      <p className="text-xs text-gray-500 mt-0.5 mb-2">
        Pega la llave del usuario del sistema de Meta, o la de la página. Si
        tiene un Instagram unido, se conecta también. Se guarda cifrada y no se
        vuelve a mostrar.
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
  );
}
