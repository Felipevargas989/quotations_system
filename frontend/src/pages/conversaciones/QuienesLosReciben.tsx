import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  agregarTelefonoDeAvisos,
  quitarTelefonoDeAvisos,
  type Avisos,
  type TelefonoDeAvisos,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import {
  formatPhone,
  normalizePhone,
  PHONE_PLACEHOLDER,
  phoneProblem,
} from "../../utils/phone";

const CAMPO =
  "mt-1 w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm";

/** Quienes reciben los avisos del equipo, todos iguales (doc 28 §81). Cada
 *  quien abre sus 24 horas escribiéndole a Bela. */
export default function QuienesLosReciben({
  telefonos,
  onCambio,
}: {
  readonly telefonos: TelefonoDeAvisos[];
  readonly onCambio: (nuevo: Avisos) => void;
}) {
  const [agregando, setAgregando] = useState(false);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [quita, setQuita] = useState<number | null>(null);
  const agregar = useMutation({
    mutationFn: () =>
      agregarTelefonoDeAvisos({
        nombre: nombre.trim(),
        telefono: normalizePhone(telefono).replace(/\D/g, ""),
      }),
    onSuccess: (nuevo) => {
      onCambio(nuevo);
      setAgregando(false);
      setNombre("");
      setTelefono("");
      toast.success("Agregado");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo agregar")),
  });
  const quitar = useMutation({
    mutationFn: (id: number) => quitarTelefonoDeAvisos(id),
    onSuccess: onCambio,
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo quitar")),
    onSettled: () => setQuita(null),
  });
  const problema = phoneProblem(telefono);
  const falta = !nombre.trim() || !telefono.trim() || !!problema;

  return (
    <section aria-label="Quiénes los reciben" className="space-y-2">
      {telefonos.length > 0 && (
        <>
          <h4 className="text-sm font-medium text-gray-900">
            Quiénes los reciben
          </h4>
          <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100 text-sm">
            {telefonos.map((o) => (
              <li key={o.id} className="px-3 py-2 space-y-1">
                <span className="flex items-center gap-2">
                  <span className="font-medium text-gray-900 truncate">
                    {o.nombre}
                  </span>
                  <span className="text-gray-600 whitespace-nowrap">
                    {formatPhone(o.telefono)}
                  </span>
                  <span className="flex-1" />
                  <span
                    title={
                      o.abierta
                        ? "Le llegan completos"
                        : "Desde ese teléfono hay que escribirle «aviso» a Bela"
                    }
                    className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${
                      o.abierta
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {o.abierta ? "Al día" : "Falta su «aviso»"}
                  </span>
                  <button
                    type="button"
                    aria-label={`Quitar a ${o.nombre}`}
                    title="Quitar"
                    onClick={() => setQuita(o.id)}
                    className="p-1 rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
                {o.ultimo?.error && (
                  <p className="text-xs text-red-700">
                    El último no salió: {o.ultimo.error}
                  </p>
                )}
                {quita === o.id && (
                  <ConfirmInline
                    question={`¿Dejar de mandarle los avisos a ${o.nombre}?`}
                    yesLabel="Sí, quitar"
                    busy={quitar.isPending}
                    onYes={() => quitar.mutate(o.id)}
                    onNo={() => setQuita(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {agregando ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!falta) agregar.mutate();
          }}
          className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <label className="block text-sm font-medium text-gray-900">
            Nombre
            <input
              autoFocus
              value={nombre}
              maxLength={60}
              onChange={(e) => setNombre(e.target.value)}
              className={CAMPO}
            />
          </label>
          <div>
            <label className="block text-sm font-medium text-gray-900">
              Su WhatsApp
              <input
                type="tel"
                value={telefono}
                placeholder={PHONE_PLACEHOLDER}
                onChange={(e) => setTelefono(e.target.value)}
                className={CAMPO}
              />
            </label>
            {telefono && problema && (
              <p className="text-xs text-red-700">{problema}</p>
            )}
          </div>
          <div className="flex gap-2 sm:mt-6">
            <button
              type="submit"
              disabled={falta || agregar.isPending}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              Agregar
            </button>
            <button
              type="button"
              onClick={() => setAgregando(false)}
              className="px-2 py-1.5 text-sm text-gray-600 hover:underline"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAgregando(true)}
          className="flex items-center gap-1 text-sm text-blue-700 hover:underline"
        >
          <Plus className="w-4 h-4" />{" "}
          {telefonos.length
            ? "Agregar a otra persona"
            : "Agregar a una persona"}
        </button>
      )}
    </section>
  );
}
