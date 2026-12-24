import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import { conectarWhatsapp } from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

const CAMPOS = [
  ["numero", "Identificador del número", "text"],
  ["cuenta", "Identificador de la cuenta", "text"],
  ["llave", "Llave", "password"],
] as const;
const VACIO = { numero: "", cuenta: "", llave: "" };

/** Conectar un número de WhatsApp de la API oficial (doc 28 §27). */
export default function ConectarWhatsapp({
  alTerminar,
}: {
  readonly alTerminar: () => void;
}) {
  const [datos, setDatos] = useState(VACIO);
  const conectar = useMutation({
    mutationFn: () => conectarWhatsapp(datos),
    onSuccess: () => {
      setDatos(VACIO);
      toast.success("WhatsApp conectado");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo conectar")),
    onSettled: alTerminar,
  });
  const listo =
    /^\d{6,20}$/.test(datos.numero.trim()) &&
    /^\d{6,20}$/.test(datos.cuenta.trim()) &&
    datos.llave.trim().length >= 20;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        conectar.mutate();
      }}
    >
      <p className="text-sm font-medium text-gray-900">Conectar un WhatsApp</p>
      <p className="text-xs text-gray-500 mt-0.5 mb-2">
        Los dos identificadores y la llave están en la aplicación de Meta, en
        WhatsApp. El número sigue funcionando donde ya está conectado.
      </p>
      <div className="space-y-2">
        {CAMPOS.map(([cual, nombre, tipo]) => (
          <label key={cual} className="block text-xs text-gray-700">
            {nombre}
            <input
              type={tipo}
              inputMode={tipo === "text" ? "numeric" : undefined}
              autoComplete="off"
              value={datos[cual]}
              onChange={(e) => setDatos({ ...datos, [cual]: e.target.value })}
              className="mt-0.5 w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
            />
          </label>
        ))}
        <button
          type="submit"
          disabled={!listo || conectar.isPending}
          className="px-4 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {conectar.isPending ? "Conectando…" : "Conectar WhatsApp"}
        </button>
      </div>
    </form>
  );
}
