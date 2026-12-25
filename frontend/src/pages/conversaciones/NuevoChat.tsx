import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  escribirPrimero,
  getOpcionesDeNuevoChat,
  type Conversacion,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatPhone, normalizePhone } from "../../utils/phone";

/** A quién, cuando se abre desde un chat que pasó las 24 horas. */
export interface AQuien {
  canal: number;
  telefono: string;
  nombre: string;
}

const CAMPO =
  "mt-0.5 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm";
const opcion = (elegida: boolean) =>
  `rounded-lg border px-3 py-2 text-left text-sm ${
    elegida
      ? "border-blue-600 bg-blue-50 font-medium text-blue-800"
      : "border-gray-200 text-gray-700 hover:bg-gray-50"
  }`;

/** Elegir una entre pocas, todas a la vista. */
function Elegir<T extends string | number>({
  titulo,
  opciones,
  valor,
  onElegir,
}: {
  readonly titulo: string;
  readonly opciones: { valor: T; nombre: string }[];
  readonly valor: T | undefined;
  readonly onElegir: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={titulo}>
      <p className="mb-1 text-xs text-gray-700">{titulo}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {opciones.map((o) => (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={o.valor === valor}
            onClick={() => onElegir(o.valor)}
            className={opcion(o.valor === valor)}
          >
            {o.nombre}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Escribirle primero a alguien por WhatsApp, con una plantilla (doc 28 §63). */
export default function NuevoChat({
  para,
  onCerrar,
  onAbrir,
}: {
  readonly para?: AQuien;
  readonly onCerrar: () => void;
  readonly onAbrir: (c: Conversacion) => void;
}) {
  const qc = useQueryClient();
  const { data, isError } = useQuery({
    queryKey: ["nuevo-chat"],
    queryFn: getOpcionesDeNuevoChat,
    staleTime: 5 * 60_000,
  });
  const [canalElegido, setCanal] = useState(para?.canal);
  const [telefono, setTelefono] = useState(formatPhone(para?.telefono));
  const [nombre, setNombre] = useState(para?.nombre ?? "");
  const [cual, setCual] = useState<string>();
  const [tema, setTema] = useState("");

  const canales = data?.canales ?? [];
  const canal = canales.find((c) => c.id === canalElegido) ?? canales[0];
  const plantillas = data?.plantillas ?? [];
  const plantilla = plantillas.find((p) => p.id === cual) ?? plantillas[0];

  const enviar = useMutation({
    mutationFn: escribirPrimero,
    onSuccess: (r) => {
      if (r.motivo) toast.error(r.motivo);
      else {
        toast.success(
          r.abierto
            ? "Escribió hace menos de 24 horas: respóndele directo, sin plantilla"
            : "Mensaje enviado",
        );
        if (r.conversacion) onAbrir(r.conversacion);
        onCerrar();
      }
      return Promise.all([
        qc.invalidateQueries({ queryKey: ["conversaciones"] }),
        qc.invalidateQueries({
          queryKey: ["conversacion", r.conversacion?.id],
        }),
      ]);
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo enviar")),
  });

  const listo =
    canal &&
    plantilla &&
    normalizePhone(telefono).startsWith("+") &&
    nombre.trim() &&
    tema.trim() &&
    !enviar.isPending;

  return (
    <Modal
      titulo="Nuevo chat"
      subtitulo="Para escribirle por WhatsApp a alguien que no ha escrito en las últimas 24 horas."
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
          <button
            type="button"
            disabled={!listo}
            onClick={() =>
              canal &&
              plantilla &&
              enviar.mutate({
                canal: canal.id,
                telefono: normalizePhone(telefono),
                nombre,
                plantilla: plantilla.id,
                tema,
              })
            }
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {enviar.isPending ? "Enviando…" : "Enviar"}
          </button>
        </div>
      }
    >
      {isError ? (
        <p className="text-sm text-red-700">
          No se pudo cargar. Cierra y prueba otra vez.
        </p>
      ) : !data ? (
        <p className="text-sm text-gray-500">Cargando…</p>
      ) : !canal ? (
        <p className="text-sm text-gray-600">
          No hay un WhatsApp conectado desde donde escribir.
        </p>
      ) : (
        <div className="space-y-4">
          {canales.length > 1 ? (
            <Elegir
              titulo="Desde qué número"
              opciones={canales.map((c) => ({ valor: c.id, nombre: c.nombre }))}
              valor={canal.id}
              onElegir={setCanal}
            />
          ) : (
            <p className="text-sm text-gray-700">
              {canal.tipo === "prueba" ? (
                "Es un ensayo: no le llega a nadie."
              ) : (
                <>
                  Sale desde el{" "}
                  <span className="font-medium text-gray-900">
                    {canal.nombre}
                  </span>
                </>
              )}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-gray-700">
              Teléfono
              <input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                onBlur={() => setTelefono(formatPhone(telefono))}
                placeholder="+56 9 1234 5678"
                className={CAMPO}
              />
            </label>
            <label className="block text-xs text-gray-700">
              Nombre
              <input
                value={nombre}
                maxLength={60}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ana"
                className={CAMPO}
              />
            </label>
          </div>
          <Elegir
            titulo="Para qué"
            opciones={plantillas.map((p) => ({
              valor: p.id,
              nombre: p.titulo,
            }))}
            valor={plantilla?.id}
            onElegir={(id) => {
              setCual(id);
              setTema("");
            }}
          />
          {plantilla?.temas.length ? (
            <Elegir
              titulo="Sobre qué"
              opciones={plantilla.temas.map((t) => ({
                valor: t,
                nombre: t[0].toUpperCase() + t.slice(1),
              }))}
              valor={tema}
              onElegir={setTema}
            />
          ) : (
            <label className="block text-xs text-gray-700">
              Su consulta sobre…
              <input
                value={tema}
                maxLength={60}
                onChange={(e) => setTema(e.target.value)}
                placeholder="cabañas para enero"
                className={CAMPO}
              />
            </label>
          )}
          <div>
            <p className="mb-1 text-xs text-gray-700">Así le llega</p>
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-gray-900">
              {plantilla?.texto
                .replace("{{1}}", () => nombre.trim() || "…")
                .replace(
                  "{{2}}",
                  () => tema.trim().replace(/[.\s]+$/, "") || "…",
                )}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              WhatsApp cobra este mensaje. Cuando conteste, le puedes escribir
              libre por 24 horas.
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}
