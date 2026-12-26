import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import Interruptor from "../../components/Interruptor";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import {
  getAvisos,
  getMuestraDeAvisos,
  guardarAvisos,
  mandarAvisoAhora,
  type Avisos,
  type ConfigDeAvisos,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import {
  formatPhone,
  normalizePhone,
  PHONE_PLACEHOLDER,
  phoneProblem,
} from "../../utils/phone";
import { Funcion } from "./ConfigurarCanal";
import OtrosTelefonos from "./OtrosTelefonos";
import { cuandoCorto } from "./conversaciones";

const LLAVE = ["avisos-al-equipo"];
const horas = (desde: number, hasta: number) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => ({
    value: String(desde + i),
    label: `${desde + i}:00`,
  }));
const HORAS = horas(6, 12);
const HORAS_DE_LA_TARDE = horas(15, 21);
const CUALES = [
  [
    "dia",
    "Aviso del día",
    "Para todo el grupo: cabañas, eventos, tinajas y observaciones. Sin montos.",
  ],
  [
    "restaurante",
    "Restaurante",
    "En la tarde: cuántos desayunos y almuerzos hay mañana. Sin montos.",
  ],
  [
    "contingencias",
    "Contingencias",
    "En la mañana y en la tarde, para recepción: visitas, devoluciones y clientes molestos, de los chats y los correos. Sin montos.",
  ],
  [
    "pendientes",
    "Pendientes del equipo",
    "En la mañana y en la tarde, al día: chats por atender, cobros, cotizaciones, seguimientos y correos. Con montos.",
  ],
  [
    "chats",
    "Cada chat, al momento",
    "Un mensaje suelto apenas Bela pasa un chat. Apagado, igual van todos en Pendientes.",
  ],
] as const;

/** WhatsApp pone en negrita lo que va entre asteriscos. */
const conNegritas = (texto: string) =>
  texto
    .split(/(\*[^*\n]+\*)/)
    .map((t, i) =>
      /^\*[^*\n]+\*$/.test(t) ? <b key={i}>{t.slice(1, -1)}</b> : t,
    );

function Muestra({
  titulo,
  texto,
}: {
  readonly titulo: string;
  readonly texto: string;
}) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };
  return (
    <section aria-label={titulo} className="space-y-1">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-medium text-gray-700">{titulo}</h4>
        <button
          type="button"
          onClick={() => void copiar()}
          aria-label={`Copiar ${titulo}`}
          className="flex items-center gap-1 text-xs text-blue-700 hover:underline"
        >
          <Copy className="w-3.5 h-3.5" /> Copiar
        </button>
      </div>
      <p className="whitespace-pre-wrap break-words rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-gray-900">
        {conNegritas(texto)}
      </p>
    </section>
  );
}

function Configurar({ avisos: a }: { readonly avisos: Avisos }) {
  const qc = useQueryClient();
  const [telefono, setTelefono] = useState(formatPhone(a.telefono));
  const alDia = (nuevo: Avisos) => qc.setQueryData(LLAVE, nuevo);
  const guardar = useMutation({
    mutationFn: (cambios: Partial<ConfigDeAvisos>) =>
      guardarAvisos({
        canal_id: a.canal_id ?? 0,
        telefono: a.telefono,
        hora: a.hora,
        activo: a.activo,
        dia: a.dia,
        pendientes: a.pendientes,
        chats: a.chats,
        restaurante: a.restaurante,
        contingencias: a.contingencias,
        hora_restaurante: a.hora_restaurante,
        ...cambios,
      }),
    onSuccess: (nuevo) => {
      alDia(nuevo);
      setTelefono(formatPhone(nuevo.telefono));
      toast.success("Guardado");
    },
    onError: (e) => {
      setTelefono(formatPhone(a.telefono));
      toast.error(humanizeApiError(e, "No se pudo guardar"));
    },
  });
  const muestra = useMutation({
    mutationFn: getMuestraDeAvisos,
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo armar la muestra")),
  });
  const ahora = useMutation({
    mutationFn: mandarAvisoAhora,
    onSuccess: (nuevo) => {
      alDia(nuevo);
      toast.success("Enviado");
    },
    onError: (e) => {
      toast.error(humanizeApiError(e, "No se pudo enviar"));
      void qc.invalidateQueries({ queryKey: LLAVE });
    },
  });
  const problema = phoneProblem(telefono);
  const guardarTelefono = () => {
    const limpio = normalizePhone(telefono).replace(/\D/g, "");
    if (limpio && !problema && limpio !== a.telefono)
      guardar.mutate({ telefono: limpio });
  };
  const falta = a.telefono ? undefined : "Escribe primero el teléfono";
  const ocupado = guardar.isPending;

  return (
    <div className="space-y-5">
      <Funcion
        titulo="Avisos al equipo"
        detalle="Bela le escribe a un WhatsApp del equipo y desde ahí se reenvía."
        motivo={falta}
      >
        <Interruptor
          etiqueta="Avisos al equipo"
          prendido={a.activo}
          ocupado={ocupado}
          candado={!a.telefono}
          motivo={falta}
          onCambiar={(activo) => guardar.mutate({ activo })}
        />
      </Funcion>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]">
        <div>
          <label
            htmlFor="telefono-de-avisos"
            className="block text-sm font-medium text-gray-900"
          >
            WhatsApp que los recibe
          </label>
          <input
            id="telefono-de-avisos"
            type="tel"
            value={telefono}
            placeholder={PHONE_PLACEHOLDER}
            onChange={(e) => setTelefono(e.target.value)}
            onBlur={guardarTelefono}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="mt-1 w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
          {problema && <p className="text-xs text-red-700">{problema}</p>}
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-gray-900">En la mañana</p>
          <SelectWithSearch
            sinLimpiar
            tamano="sm"
            options={HORAS}
            value={String(a.hora)}
            onChange={(h) => {
              if (a.telefono) guardar.mutate({ hora: Number(h) });
              else toast.error("Escribe primero el teléfono");
            }}
          />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-gray-900">En la tarde</p>
          <SelectWithSearch
            sinLimpiar
            tamano="sm"
            options={HORAS_DE_LA_TARDE}
            value={String(a.hora_restaurante)}
            onChange={(h) => {
              if (a.telefono) guardar.mutate({ hora_restaurante: Number(h) });
              else toast.error("Escribe primero el teléfono");
            }}
          />
        </div>
      </div>
      {a.telefono && <OtrosTelefonos otros={a.otros ?? []} onCambio={alDia} />}
      {a.canales.length > 1 && (
        <div>
          <p className="mb-1 text-sm font-medium text-gray-900">
            Desde qué WhatsApp
          </p>
          <SelectWithSearch
            sinLimpiar
            tamano="sm"
            options={a.canales.map((c) => ({
              value: String(c.id),
              label: c.nombre,
            }))}
            value={String(a.canal_id ?? "")}
            onChange={(id) => {
              if (a.telefono) guardar.mutate({ canal_id: Number(id) });
              else toast.error("Escribe primero el teléfono");
            }}
          />
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-gray-200 p-3">
        {CUALES.map(([cual, titulo, detalle]) => (
          <Funcion key={cual} titulo={titulo} detalle={detalle}>
            <Interruptor
              etiqueta={titulo}
              prendido={a[cual]}
              ocupado={ocupado}
              candado={!a.telefono}
              motivo={falta}
              onCambiar={(v) => guardar.mutate({ [cual]: v })}
            />
          </Funcion>
        ))}
      </div>

      {a.activo && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">
          {a.abierta
            ? "Los avisos le llegan completos. Al final Bela pide un «ok»: con contestarlo cada día no se cortan."
            : "Falta un paso: desde ese teléfono, escríbele «aviso» a Bela. WhatsApp no deja que ella escriba primero."}
        </p>
      )}
      {a.ultimo?.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
          El último no salió ({cuandoCorto(a.ultimo.created_at)}):{" "}
          {a.ultimo.error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={muestra.isPending}
          onClick={() => muestra.mutate()}
          className="px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {muestra.isPending ? "Armando…" : "Ver muestra"}
        </button>
        {a.activo && (
          <button
            type="button"
            disabled={ahora.isPending}
            onClick={() => ahora.mutate()}
            className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            {ahora.isPending ? "Enviando…" : "Enviar ahora"}
          </button>
        )}
      </div>
      {muestra.data && (
        <div className="space-y-4">
          <Muestra titulo="Aviso del día" texto={muestra.data.dia} />
          <Muestra titulo="Restaurante" texto={muestra.data.restaurante} />
          <Muestra titulo="Contingencias" texto={muestra.data.contingencias} />
          <Muestra titulo="Pendientes" texto={muestra.data.pendientes} />
          <Muestra
            titulo={
              muestra.data.chat_de_ejemplo
                ? "Chat (ejemplo)"
                : "Chat por atender"
            }
            texto={muestra.data.chat}
          />
        </div>
      )}
    </div>
  );
}

/** Los avisos que BelIA le manda al equipo por WhatsApp (doc 28 §46). */
export default function AvisosAlEquipo() {
  const { data, isError } = useQuery({ queryKey: LLAVE, queryFn: getAvisos });
  if (isError)
    return (
      <p className="text-sm text-red-700">No se pudieron cargar los avisos.</p>
    );
  if (!data) return <p className="text-sm text-gray-600">Cargando…</p>;
  if (!data.canales.length)
    return (
      <p className="text-sm text-gray-700">
        Conecta primero el WhatsApp desde el que escribe Bela.
      </p>
    );
  return <Configurar avisos={data} />;
}
