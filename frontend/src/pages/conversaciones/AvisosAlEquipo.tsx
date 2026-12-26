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
import { Funcion } from "./ConfigurarCanal";
import QuienesLosReciben from "./QuienesLosReciben";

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
  const alDia = (nuevo: Avisos) => qc.setQueryData(LLAVE, nuevo);
  const guardar = useMutation({
    mutationFn: (cambios: Partial<ConfigDeAvisos>) =>
      guardarAvisos({
        canal_id: a.canal_id ?? 0,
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
      toast.success("Guardado");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo guardar")),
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
  const nadie = !a.telefonos.length;
  const falta = nadie ? "Agrega primero a quién le llegan" : undefined;
  const ocupado = guardar.isPending;

  return (
    <div className="space-y-5">
      <Funcion
        titulo="Avisos al equipo"
        detalle="Bela le manda los mismos avisos a cada persona de la lista."
        motivo={falta}
      >
        <Interruptor
          etiqueta="Avisos al equipo"
          prendido={a.activo}
          ocupado={ocupado}
          candado={nadie}
          motivo={falta}
          onCambiar={(activo) => guardar.mutate({ activo })}
        />
      </Funcion>

      <QuienesLosReciben telefonos={a.telefonos} onCambio={alDia} />

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-[8rem_8rem]">
        <div>
          <p className="mb-1 text-sm font-medium text-gray-900">En la mañana</p>
          <SelectWithSearch
            sinLimpiar
            tamano="sm"
            options={HORAS}
            value={String(a.hora)}
            onChange={(h) => guardar.mutate({ hora: Number(h) })}
          />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-gray-900">En la tarde</p>
          <SelectWithSearch
            sinLimpiar
            tamano="sm"
            options={HORAS_DE_LA_TARDE}
            value={String(a.hora_restaurante)}
            onChange={(h) => guardar.mutate({ hora_restaurante: Number(h) })}
          />
        </div>
      </div>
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
            onChange={(id) => guardar.mutate({ canal_id: Number(id) })}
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
              candado={nadie}
              motivo={falta}
              onCambiar={(v) => guardar.mutate({ [cual]: v })}
            />
          </Funcion>
        ))}
      </div>

      {a.activo && !nadie && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">
          Cada persona le escribe «aviso» a Bela la primera vez, y después le
          contesta «ok» una vez al día. Sin eso, WhatsApp no la deja escribir.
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
