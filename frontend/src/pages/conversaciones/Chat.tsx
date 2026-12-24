import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, PenLine, StickyNote } from "lucide-react";
import MenuDeAcciones from "../../components/MenuDeAcciones";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  cambiarEstado,
  getChat,
  marcarLeida,
  posponer,
  type Canal,
  type Conversacion,
  type Mensaje,
  type MotivoDeCierre,
  type Nota,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import ACargo from "./ACargo";
import Archivo from "./Archivo";
import CajaDeNota from "./CajaDeNota";
import CajaDelCliente from "./CajaDelCliente";
import CajaDeRespuesta from "./CajaDeRespuesta";
import DeDonde from "./DeDonde";
import Posponer from "./Posponer";
import QuienAtiende from "./QuienAtiende";
import Cotizacion from "./Cotizacion";
import Reserva from "./Reserva";
import { mostrarLeido } from "./alInstante";
import { pasoDeLaReserva, sinAvisoAnterior } from "./reservas";
import { guardarBorrador, leerBorrador } from "./borradores";
import {
  MOTIVO_DE_CIERRE,
  conNotas,
  cuandoVuelve,
  esperaRespuesta,
  horaDe,
  horasParaResponder,
  nombreDe,
  notasALaVista,
  porDia,
  quienEscribio,
} from "./conversaciones";

const globo = (m: Mensaje) => {
  if (m.estado === "fallo") return "bg-red-50 border-red-200 text-red-900";
  if (m.sentido === "entra") return "bg-white border-gray-200 text-gray-900";
  if (m.autor === "belia")
    return "bg-violet-50 border-violet-200 text-violet-950";
  if (m.autor === "afuera")
    return "bg-slate-100 border-slate-200 text-gray-900";
  return "bg-blue-50 border-blue-200 text-blue-950";
};

function Globo({
  chat,
  m,
  contacto,
}: {
  readonly chat: number;
  readonly m: Mensaje;
  readonly contacto: string;
}) {
  return (
    <div
      className={`flex ${m.sentido === "entra" ? "justify-start" : "justify-end"}`}
    >
      <div
        className={`max-w-[80%] rounded-2xl border px-3 py-2 text-sm ${globo(m)}`}
      >
        <p className="text-[11px] text-gray-500 mb-0.5">
          {quienEscribio(m, contacto)} · {horaDe(m.enviado_en)}
          {m.estado === "enviando" && " · enviando…"}
        </p>
        {m.estado === "borrado" ? (
          <p className="italic text-gray-500">Mensaje borrado</p>
        ) : (
          <>
            {m.texto && (
              <p className="whitespace-pre-wrap break-words">{m.texto}</p>
            )}
            {m.adjuntos.map((a, i) => (
              <Archivo
                key={i}
                chat={chat}
                mensaje={m.id}
                cual={i}
                adjunto={a}
              />
            ))}
          </>
        )}
        {m.estado === "fallo" && (
          <p className="flex items-start gap-1 mt-1 text-xs text-red-700">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
            No salió. {m.error}
          </p>
        )}
      </div>
    </div>
  );
}

function NotaInterna({
  nota,
  anteriores,
  onVerlas,
}: {
  readonly nota: Nota;
  /** Cuántas de BelIA quedaron guardadas detrás de esta. */
  readonly anteriores: number;
  readonly onVerlas: () => void;
}) {
  return (
    <div className="mx-auto max-w-[90%] rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <p className="flex items-center gap-1 text-[11px] text-amber-800 mb-0.5">
        <StickyNote className="w-3 h-3 shrink-0" />
        Nota interna · {nota.autor_nombre ?? "Equipo"} ·{" "}
        {horaDe(nota.created_at)}
      </p>
      <p className="whitespace-pre-wrap break-words">{nota.texto}</p>
      {anteriores > 0 && (
        <button
          type="button"
          onClick={onVerlas}
          className="mt-1 text-xs text-amber-800 hover:underline"
        >
          {anteriores === 1
            ? "Ver la nota anterior"
            : `Ver las ${String(anteriores)} notas anteriores`}
        </button>
      )}
    </div>
  );
}

type Caja = "responder" | "nota" | "cliente";
const CAJAS: { id: Caja; nombre: string; color: string }[] = [
  {
    id: "responder",
    nombre: "Responder",
    color: "border-blue-600 text-blue-700",
  },
  {
    id: "nota",
    nombre: "Nota interna",
    color: "border-amber-600 text-amber-800",
  },
  // Solo en un canal de prueba.
  {
    id: "cliente",
    nombre: "Escribir como cliente",
    color: "border-violet-600 text-violet-700",
  },
];

/** El chat abierto: los mensajes y la caja para responder. */
export default function Chat({
  conversacion: deLaLista,
  canal,
  onVolver,
  onVerFicha,
}: {
  readonly conversacion: Conversacion;
  readonly canal: Canal | undefined;
  readonly onVolver: () => void;
  /** En pantallas donde la ficha no cabe al lado. */
  readonly onVerFicha: () => void;
}) {
  const qc = useQueryClient();
  const { id } = deLaLista;
  const fin = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const alFinal = useRef(true);
  const altoVisto = useRef(0);
  const { user, userRole } = useAuth();
  const quien = user?.id ?? "";
  const ensayo = canal?.tipo === "prueba" && userRole === "administrador";
  const [escribe, setEscribe] = useState<Caja>(
    ensayo && deLaLista.estado === "belia" ? "cliente" : "responder",
  );
  // Cada aviso escrito desde la reserva: la caja parte de nuevo con él.
  const [avisos, setAvisos] = useState(0);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["conversacion", id],
    queryFn: () => getChat(id),
    // En un ensayo se espera mirando la pantalla.
    refetchInterval: ensayo ? 2000 : 5000,
  });
  // Recién contestado puede ya no estar en la lista («Sin responder»): vale
  // lo que dice el chat.
  const conversacion = data?.conversacion ?? deLaLista;
  const sinLeer = conversacion.sin_leer;
  const contacto = nombreDe(conversacion);
  const cerrada = conversacion.estado === "cerrada";
  const mensajes = data?.mensajes ?? [];
  const ultimo = mensajes[mensajes.length - 1]?.id;
  const [todas, setTodas] = useState(false);
  const notas = data?.notas ?? [];
  const aLaVista = notasALaVista(notas);
  const reserva = data?.reserva ?? null;
  const cotizacion = data?.cotizacion ?? null;
  const ultimaNota = notas[notas.length - 1]?.id;

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "nearest" });
  }, [ultimo, ultimaNota, reserva?.id, reserva?.estado, cotizacion?.estado]);

  // Al aparecer la sugerencia el chat se achica: lo último (la reserva por
  // aprobar) tiene que seguir a la vista, salvo que se esté leyendo arriba.
  useEffect(() => {
    if (!lista.current) return;
    const caja = lista.current;
    const vigia = new ResizeObserver(() => {
      altoVisto.current = caja.clientHeight;
      if (alFinal.current) fin.current?.scrollIntoView({ block: "nearest" });
    });
    vigia.observe(caja);
    return () => vigia.disconnect();
  }, []);

  // Con el chat a la vista, lo que llega queda leído.
  useEffect(() => {
    if (!sinLeer || !ultimo) return;
    mostrarLeido(qc, id);
    // Si falla, la lectura siguiente lo trae sin leer y se intenta otra vez.
    marcarLeida(id)
      .then(() => qc.invalidateQueries({ queryKey: ["conversaciones"] }))
      .catch(() => undefined);
  }, [id, sinLeer, ultimo, qc]);

  const refrescar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["conversacion", id] }),
      qc.invalidateQueries({ queryKey: ["conversaciones"] }),
    ]);

  const estado = useMutation({
    mutationFn: (motivo?: MotivoDeCierre) => cambiarEstado(id, motivo),
    onSuccess: (_r, motivo) => {
      toast.success(motivo ? "Chat cerrado" : "Chat reabierto");
      onVolver();
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo cambiar")),
    onSettled: refrescar,
  });

  const dormir = useMutation({
    mutationFn: (hasta: string | null) => posponer(id, hasta),
    onSuccess: (_r, hasta) => {
      toast.success(
        hasta ? `Vuelve ${cuandoVuelve(hasta).toLowerCase()}` : "Listo",
      );
      if (hasta) onVolver();
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo posponer")),
    onSettled: refrescar,
  });

  const horas = horasParaResponder(conversacion.ultimo_del_cliente_en);

  return (
    <section className="flex flex-col min-h-0 h-full" aria-label="Chat">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-gray-200">
        <button
          type="button"
          onClick={onVolver}
          aria-label="Volver a la bandeja"
          className="lg:hidden p-1 rounded-lg text-gray-600 hover:bg-gray-100"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-semibold text-gray-900 truncate">{contacto}</h2>
        <span className="flex-1" />
        {cerrada ? (
          <button
            type="button"
            disabled={estado.isPending}
            onClick={() => estado.mutate(undefined)}
            className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 whitespace-nowrap disabled:opacity-50"
          >
            Reabrir
          </button>
        ) : (
          <MenuDeAcciones
            etiqueta="Cerrar chat: elige el motivo"
            desactivado={estado.isPending}
            boton="Cerrar chat"
            acciones={Object.entries(MOTIVO_DE_CIERRE).map(
              ([motivo, texto]) => ({
                texto,
                alElegir: () => estado.mutate(motivo as MotivoDeCierre),
              }),
            )}
          />
        )}
        {/* Al borde: en el celular su menú se abre hacia la izquierda. */}
        {!cerrada && (
          <Posponer
            conversacion={conversacion}
            ocupado={dormir.isPending}
            onElegir={(hasta) => dormir.mutate(hasta)}
          />
        )}
      </header>
      <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-200">
        {canal && <DeDonde canal={canal} />}
        <button
          type="button"
          onClick={onVerFicha}
          className="xl:hidden shrink-0 text-xs text-blue-700 hover:underline"
        >
          Ver ficha
        </button>
        <span className="flex-1" />
        <ACargo conversacion={conversacion} onCambio={refrescar} />
      </div>

      {data && !cerrada && (
        <QuienAtiende
          chat={id}
          belia={data.atiende_belia}
          sePuedeDejar={data.se_puede_dejar}
          onCambio={refrescar}
        />
      )}

      <div
        ref={lista}
        onScroll={({ currentTarget: c }) => {
          // Se achicó recién: esta medida ya no dice dónde estaba leyendo.
          if (c.clientHeight !== altoVisto.current) return;
          alFinal.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
        }}
        className="flex-1 min-h-0 overflow-y-auto bg-gray-50 px-4 py-3 space-y-3"
      >
        {isLoading && <p className="text-sm text-gray-500">Cargando…</p>}
        {isError && (
          <p className="text-sm text-red-700">
            No se pudo cargar el chat. Se vuelve a intentar solo.
          </p>
        )}
        {porDia(conNotas(mensajes, todas ? notas : aLaVista.notas)).map((g) => (
          <div key={g.mensajes[0].enviado_en} className="space-y-2">
            <p className="text-center text-xs text-gray-500">{g.dia}</p>
            {g.mensajes.map((m) =>
              "nota" in m ? (
                <NotaInterna
                  key={`nota-${String(m.nota.id)}`}
                  nota={m.nota}
                  anteriores={
                    !todas && m.nota === aLaVista.vigente
                      ? aLaVista.anteriores
                      : 0
                  }
                  onVerlas={() => setTodas(true)}
                />
              ) : (
                <Globo
                  key={m.mensaje.id}
                  chat={id}
                  m={m.mensaje}
                  contacto={contacto}
                />
              ),
            )}
          </div>
        ))}
        {data?.cierre && (
          <p className="text-center text-xs text-gray-500">
            Cerrado: {MOTIVO_DE_CIERRE[data.cierre.motivo]} ·{" "}
            {data.cierre.autor_nombre ?? "Equipo"}
          </p>
        )}
        {/* Entre los mensajes: para aprobarla hay que poder leer el chat. */}
        {reserva && (
          <Reserva
            chat={id}
            reserva={reserva}
            onCambio={refrescar}
            onAvisar={(t) => {
              const antes = sinAvisoAnterior(leerBorrador(quien, id));
              guardarBorrador(quien, id, antes ? `${antes}\n${t}` : t);
              setEscribe("responder");
              setAvisos((n) => n + 1);
            }}
          />
        )}
        {cotizacion && (
          <Cotizacion chat={id} cotizacion={cotizacion} onCambio={refrescar} />
        )}
        <div ref={fin} />
      </div>

      <p role="status" className="bg-violet-50 text-xs text-violet-800">
        {data?.escribe && (
          <span className="flex items-center gap-1.5 px-4 py-1.5">
            <PenLine className="w-3.5 h-3.5 shrink-0" />
            {data.escribe} está respondiendo
          </span>
        )}
      </p>

      <div
        role="tablist"
        aria-label="Qué escribir"
        className="flex gap-4 px-4 pt-2 border-t border-gray-200 text-sm"
      >
        {CAJAS.filter((c) => c.id !== "cliente" || ensayo).map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={escribe === c.id}
            onClick={() => setEscribe(c.id)}
            className={`pb-1.5 border-b-2 ${
              escribe === c.id
                ? `${c.color} font-medium`
                : "border-transparent text-gray-500 hover:text-gray-900"
            }`}
          >
            {c.nombre}
          </button>
        ))}
      </div>
      {escribe === "cliente" ? (
        <CajaDelCliente
          chat={id}
          atiendeBelia={data?.atiende_belia ?? false}
          esperando={mensajes[mensajes.length - 1]?.sentido === "entra"}
          onEnviado={refrescar}
        />
      ) : escribe === "nota" ? (
        <CajaDeNota chat={id} onGuardada={refrescar} />
      ) : (
        <CajaDeRespuesta
          key={avisos}
          chat={id}
          activo={Boolean(canal?.activo)}
          // Si contesta BelIA sola, no hay nada que sugerir.
          esperaRespuesta={
            cerrada || data?.atiende_belia ? null : esperaRespuesta(mensajes)
          }
          reserva={pasoDeLaReserva(data?.reserva)}
          onEnviado={refrescar}
          aviso={
            <span className={horas ? "text-gray-500" : "text-amber-700"}>
              {!canal?.activo
                ? "Este canal está desconectado: no se puede responder."
                : horas
                  ? `Quedan ${String(horas)} h para responder`
                  : "Pasaron las 24 horas: Meta puede no dejar que salga"}
            </span>
          }
        />
      )}
    </section>
  );
}
