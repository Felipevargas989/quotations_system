import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  PenLine,
  Sparkles,
  StickyNote,
} from "lucide-react";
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
import Archivo from "./Archivo";
import CajaDeNota from "./CajaDeNota";
import CajaDelCliente from "./CajaDelCliente";
import CajaDeRespuesta from "./CajaDeRespuesta";
import CorreoCompleto from "./CorreoCompleto";
import type { AQuien } from "./NuevoChat";
import DeDonde from "./DeDonde";
import Posponer from "./Posponer";
import QuienAtiende from "./QuienAtiende";
import { LoPendiente } from "./Responsable";
import Cotizacion from "./Cotizacion";
import Reserva from "./Reserva";
import Tickets from "./Tickets";
import { mostrarLeido } from "./alInstante";
import { linkMandado, pasoDeLaReserva, porDecidir } from "./reservas";
import {
  CANAL,
  dondeQuedo,
  MOTIVO_DE_CIERRE,
  conNotas,
  cuandoVuelve,
  esDeMeta,
  esperaRespuesta,
  horaDe,
  horasParaResponder,
  iniciales,
  nombreDe,
  notasALaVista,
  porDia,
  quienEscribio,
  telefonoDe,
} from "./conversaciones";

/** Un color por quien escribe: cliente blanco, BelIA morado, equipo azul y lo
 *  automático de Meta gris punteado. */
const globo = (m: Mensaje) => {
  if (m.estado === "fallo")
    return {
      caja: "bg-red-50 border-red-200 text-red-900",
      dato: "text-red-700",
    };
  if (m.sentido === "entra")
    return {
      caja: "bg-white border-gray-200 text-gray-900",
      dato: "text-gray-500",
    };
  if (m.autor === "belia")
    return {
      caja: "bg-violet-100 border-violet-100 text-violet-950",
      dato: "text-violet-700",
    };
  if (esDeMeta(m))
    return {
      caja: "bg-gray-100 border-dashed border-gray-400 text-gray-700",
      dato: "text-gray-600",
    };
  return {
    caja: "bg-blue-700 border-blue-700 text-white",
    dato: "text-blue-100",
    oscuro: true,
  };
};

function Globo({
  chat,
  m,
  contacto,
  correo,
}: {
  readonly chat: number;
  readonly m: Mensaje;
  readonly contacto: string;
  readonly correo: boolean;
}) {
  const { caja, dato, oscuro } = globo(m);
  const entra = m.sentido === "entra";
  const Icono = m.autor === "belia" ? Sparkles : esDeMeta(m) ? Bot : null;
  return (
    <div className={`flex ${entra ? "justify-start" : "justify-end"}`}>
      <div
        className={`max-w-[80%] rounded-2xl border px-3 py-2 text-sm ${caja}`}
      >
        {/* El del cliente no lo repite: ya está arriba y a la izquierda. */}
        <p
          className={
            entra
              ? "sr-only"
              : `flex items-center gap-1 text-[11px] font-medium mb-0.5 ${dato}`
          }
        >
          {Icono && <Icono className="w-3 h-3 shrink-0" />}
          {quienEscribio(m, contacto)}
        </p>
        {m.estado === "borrado" ? (
          <p className={`italic ${dato}`}>Mensaje borrado</p>
        ) : (
          <>
            {m.texto && (
              <p className="whitespace-pre-wrap break-words">{m.texto}</p>
            )}
            {m.adjuntos.map((a, i) =>
              // Messenger mandaba el sticker también como foto (doc 28 §66).
              a.tipo === "image" &&
              m.adjuntos.some((x) => x.tipo === "sticker") ? null : (
                <Archivo
                  key={i}
                  chat={chat}
                  mensaje={m.id}
                  cual={i}
                  adjunto={a}
                  claro={oscuro}
                />
              ),
            )}
            {correo && (entra || m.autor === "afuera") && (
              <CorreoCompleto chat={chat} mensaje={m.id} claro={oscuro} />
            )}
          </>
        )}
        {m.estado === "fallo" && (
          <p className="flex items-start gap-1 mt-1 text-xs text-red-700">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
            No salió. {m.error}
          </p>
        )}
        <p
          className={`flex items-center gap-1 mt-0.5 text-[11px] tabular-nums ${dato} ${entra ? "" : "justify-end"}`}
        >
          {m.estado === "enviando" && "Enviando… "}
          {horaDe(m.enviado_en)}
          <Tickets m={m} oscuro={oscuro} />
        </p>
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

type Caja = "responder" | "nota";
const CAJAS: { id: Caja; nombre: string; color: string }[] = [
  {
    id: "responder",
    nombre: "Responder",
    color: "bg-blue-100 text-blue-800",
  },
  {
    id: "nota",
    nombre: "Nota interna",
    color: "bg-amber-100 text-amber-900",
  },
];

/** El chat abierto: los mensajes y la caja para responder. */
export default function Chat({
  conversacion: deLaLista,
  canal,
  onVolver,
  onVerFicha,
  onPlantilla,
  reservaAbierta,
  onCerrarReserva,
}: {
  readonly conversacion: Conversacion;
  readonly canal: Canal | undefined;
  readonly onVolver: () => void;
  /** En pantallas donde la ficha no cabe al lado. */
  readonly onVerFicha: () => void;
  /** Escribirle con una plantilla: pasaron las 24 horas (doc 28 §63). */
  readonly onPlantilla: (para: AQuien) => void;
  /** La abrieron desde la ficha (doc 28 §80). */
  readonly reservaAbierta: boolean;
  readonly onCerrarReserva: () => void;
}) {
  const qc = useQueryClient();
  const { id } = deLaLista;
  const fin = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const alFinal = useRef(true);
  const altoVisto = useRef(0);
  const { permisos } = useAuth();
  // En un ensayo siempre se escribe como el cliente: una sola caja (doc 28 §67).
  const ensayo = canal?.tipo === "prueba" && permisos.includes("belia_ensenar");
  const [escribe, setEscribe] = useState<Caja>("responder");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["conversacion", id],
    queryFn: () => getChat(id),
    // En un ensayo se espera mirando la pantalla.
    refetchInterval: ensayo ? 2000 : 5000,
  });
  // Recién contestado puede ya no estar en la lista («Por atender»): vale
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
  const decidir = !!reserva && porDecidir(reserva, mensajes);
  const cotizacion = data?.cotizacion ?? null;
  const ultimaNota = notas[notas.length - 1]?.id;

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "nearest" });
  }, [
    ultimo,
    ultimaNota,
    reserva?.id,
    reserva?.estado,
    decidir,
    reservaAbierta,
    cotizacion?.estado,
  ]);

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
      qc.invalidateQueries({ queryKey: ["cliente-del-chat", id] }),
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

  const correo = canal?.tipo === "correo";
  const conCopia = correo ? (conversacion.copia ?? []).join(", ") : "";
  const horas = horasParaResponder(conversacion.ultimo_del_cliente_en);
  const telefono = telefonoDe(conversacion, canal?.tipo);
  const conPlantilla =
    canal?.activo && horas === 0 && telefono
      ? {
          canal: canal.id,
          telefono,
          nombre: conversacion.contacto_nombre ?? "",
        }
      : null;
  const plazo = !canal?.activo
    ? { texto: "Canal desconectado", color: "bg-red-100 text-red-800" }
    : horas === 0
      ? { texto: "Pasaron las 24 h", color: "bg-red-100 text-red-800" }
      : {
          texto: `Quedan ${String(horas)} h`,
          color:
            horas <= 4
              ? "bg-amber-100 text-amber-800"
              : "bg-green-100 text-green-800",
        };

  return (
    <section className="flex flex-col min-h-0 h-full" aria-label="Chat">
      <header className="flex items-center gap-2 px-2 sm:px-4 py-3 border-b border-gray-200">
        <button
          type="button"
          onClick={onVolver}
          aria-label="Volver a la bandeja"
          className="lg:hidden p-1 rounded-lg text-gray-600 hover:bg-gray-100"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <span
          aria-hidden="true"
          className={`hidden sm:flex w-10 h-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${canal ? CANAL[canal.tipo].avatar : "bg-gray-100 text-gray-700"}`}
        >
          {iniciales(contacto)}
        </span>
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-gray-900 truncate leading-tight">
            {contacto}
          </h2>
          {conversacion.asunto && (
            <p
              title={conversacion.asunto}
              className="truncate text-xs text-gray-900"
            >
              {conversacion.asunto}
            </p>
          )}
          <div className="flex min-w-0 items-center gap-2 mt-0.5 overflow-hidden">
            {canal && <DeDonde canal={canal} />}
            <button
              type="button"
              onClick={onVerFicha}
              className="xl:hidden shrink-0 text-xs text-blue-700 hover:underline"
            >
              Ver ficha
            </button>
          </div>
        </div>
        {data && (
          <QuienAtiende
            conversacion={conversacion}
            belia={data.atiende_belia && !cerrada}
            sePuedeDejar={data.se_puede_dejar}
            onCambio={refrescar}
          />
        )}
        {!cerrada && (
          <Posponer
            conversacion={conversacion}
            sinPlazo={correo}
            ocupado={dormir.isPending}
            onElegir={(hasta) => dormir.mutate(hasta)}
          />
        )}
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
            tono="verde"
            boton={
              <>
                <Check className="w-4 h-4" />
                <span className="hidden sm:inline">Cerrar</span>
              </>
            }
            acciones={Object.entries(MOTIVO_DE_CIERRE).map(
              ([motivo, texto]) => ({
                texto,
                alElegir: () => estado.mutate(motivo as MotivoDeCierre),
              }),
            )}
          />
        )}
      </header>
      {!cerrada && <LoPendiente c={conversacion} enElChat />}
      <div
        ref={lista}
        onScroll={({ currentTarget: c }) => {
          // Se achicó recién: esta medida ya no dice dónde estaba leyendo.
          if (c.clientHeight !== altoVisto.current) return;
          alFinal.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
        }}
        className="relative flex-1 min-h-0 overflow-y-auto bg-gray-50 px-4 py-3 space-y-3"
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
                  correo={correo}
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
        {correo && cerrada && (
          <p className="text-center text-xs text-gray-500">
            {dondeQuedo(conversacion.carpeta)}
          </p>
        )}
        {/* Entre los mensajes: para aprobarla hay que poder leer el chat. Sin
            nada que decidir, está al lado, en la ficha (doc 28 §80). */}
        {reserva && (reservaAbierta || decidir) && (
          <Reserva
            chat={id}
            reserva={reserva}
            mandado={linkMandado(reserva, mensajes)}
            lateMandado={!!reserva.late && linkMandado(reserva.late, mensajes)}
            onCambio={refrescar}
            onCerrar={decidir ? undefined : onCerrarReserva}
          />
        )}
        {/* La enviada ya está al lado, en la ficha (doc 28 §53). */}
        {cotizacion && cotizacion.estado !== "enviada" && (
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

      {!ensayo && (
        <div className="flex flex-wrap items-center gap-2 px-3 pt-2 border-t border-gray-200 text-sm">
          <div role="tablist" aria-label="Qué escribir" className="flex gap-1">
            {CAJAS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={escribe === c.id}
                onClick={() => setEscribe(c.id)}
                className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
                  escribe === c.id
                    ? `${c.color} font-medium`
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {c.nombre}
              </button>
            ))}
          </div>
          {escribe === "responder" && conCopia && (
            <span
              title={conCopia}
              className="min-w-0 truncate text-xs text-gray-600"
            >
              Con copia a {conCopia}
            </span>
          )}
          <span className="flex-1" />
          {escribe === "responder" && conPlantilla && (
            <button
              type="button"
              onClick={() => onPlantilla(conPlantilla)}
              className="px-2 py-0.5 text-xs font-medium rounded-lg whitespace-nowrap bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Usar plantilla
            </button>
          )}
          {/* Un correo se puede contestar cuando sea. */}
          {escribe === "responder" && !(correo && canal.activo) && (
            <span
              title={
                canal?.activo && horas === 0
                  ? "Meta puede no dejar que salga la respuesta"
                  : undefined
              }
              className={`px-2 py-0.5 text-xs font-medium rounded-lg whitespace-nowrap ${plazo.color}`}
            >
              {plazo.texto}
            </span>
          )}
        </div>
      )}
      {ensayo ? (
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
          chat={id}
          activo={Boolean(canal?.activo)}
          correo={correo}
          // Si contesta BelIA sola, no hay nada que sugerir.
          esperaRespuesta={
            cerrada || data?.atiende_belia ? null : esperaRespuesta(mensajes)
          }
          reserva={pasoDeLaReserva(data?.reserva)}
          onEnviado={refrescar}
        />
      )}
    </section>
  );
}
