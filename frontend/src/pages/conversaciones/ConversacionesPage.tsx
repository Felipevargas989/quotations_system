import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlarmClock,
  ArrowDownUp,
  ChevronDown,
  GraduationCap,
  MessageSquarePlus,
  MessagesSquare,
  Search,
  Settings2,
  Sparkles,
  UserRound,
} from "lucide-react";
import MenuDeAcciones from "../../components/MenuDeAcciones";
import Modal from "../../components/Modal";
import SelectorDeFiltro from "../../components/selects/SelectorDeFiltro";
import { useAuth } from "../../contexts/AuthContext";
import {
  abrirEnsayo,
  getBandeja,
  getChat,
  getEquipoDeLaBandeja,
  type ACargoDe,
  type Canal,
  type Conversacion,
  type Etiqueta,
  type Orden,
  type TipoDeCanal,
  type Vista,
} from "../../services/conversaciones.service";
import { toast } from "../../components/toast/Toast";
import { humanizeApiError } from "../../utils/apiErrors";
import { matchesSearch } from "../../utils/searchMatch";
import Canales from "./Canales";
import Chat from "./Chat";
import EnsenarABelia from "./EnsenarABelia";
import DeDonde from "./DeDonde";
import Etiquetas from "./Etiquetas";
import Ficha from "./Ficha";
import NuevoChat, { type AQuien } from "./NuevoChat";
import { adelantarChat } from "./alInstante";
import { leerBorrador } from "./borradores";
import {
  CANAL,
  ETIQUETA,
  cuandoCorto,
  cuandoVuelve,
  iniciales,
  nombreDe,
  postergacion,
} from "./conversaciones";

/**
 * CONVERSACIONES (doc 28, sprint 1, 21-12-2026): los mensajes de Messenger
 * e Instagram en una sola bandeja, con tres columnas: los chats, el chat
 * abierto y la ficha. Responde una persona; BelIA llega en el sprint 5.
 */

const VISTAS: { id: Vista; nombre: string; vacia: string }[] = [
  { id: "abiertas", nombre: "Abiertas", vacia: "No hay chats abiertos." },
  {
    id: "para_el_equipo",
    nombre: "Por atender",
    vacia: "No hay chats por atender.",
  },
  {
    id: "pospuestas",
    nombre: "Pospuestas",
    vacia: "No hay chats pospuestos.",
  },
  { id: "cerradas", nombre: "Cerradas", vacia: "No hay chats cerrados." },
  { id: "todas", nombre: "Todas", vacia: "Todavía no hay chats." },
];

const DE_QUIEN: { id: ACargoDe; nombre: string }[] = [
  { id: "todos", nombre: "Todos" },
  { id: "mias", nombre: "Mías" },
  { id: "belia", nombre: "Bela" },
];

function Fila({
  c,
  canal,
  abierta,
  borrador,
  onAcercarse,
  onAbrir,
}: {
  readonly c: Conversacion;
  readonly canal: Canal | undefined;
  readonly abierta: boolean;
  /** Lo escrito a medias, si hay. */
  readonly borrador: string;
  readonly onAcercarse: () => void;
  readonly onAbrir: () => void;
}) {
  const espera = postergacion(c);
  return (
    <button
      type="button"
      onClick={onAbrir}
      onPointerEnter={onAcercarse}
      onFocus={onAcercarse}
      aria-current={abierta || undefined}
      className={`w-full text-left px-3 py-2.5 border-b border-b-gray-100 border-l-4 ${
        c.espera_equipo ? "border-l-amber-400" : "border-l-transparent"
      } ${abierta ? "bg-blue-50" : "hover:bg-gray-50"}`}
    >
      <span className="flex items-center gap-2">
        <span
          className={`truncate text-sm text-gray-900 ${c.sin_leer ? "font-bold" : "font-medium"}`}
        >
          {nombreDe(c)}
        </span>
        <span className="flex-1" />
        <span className="text-xs text-gray-500 whitespace-nowrap tabular-nums">
          {cuandoCorto(c.ultimo_mensaje_en)}
        </span>
      </span>
      {c.asunto && (
        <span
          className={`block truncate text-xs text-gray-900 mt-0.5 ${c.sin_leer ? "font-semibold" : ""}`}
        >
          {c.asunto}
        </span>
      )}
      <span className="flex items-center gap-2 mt-1">
        <span
          className={`truncate text-xs ${c.sin_leer ? "text-gray-900" : "text-gray-500"}`}
        >
          {borrador ? (
            <>
              <span className="text-red-700">Borrador: </span>
              {borrador}
            </>
          ) : (
            <>
              {c.ultimo_sentido === "sale" && "Nosotros: "}
              {c.ultimo_mensaje}
            </>
          )}
        </span>
        <span className="flex-1" />
        {c.sin_leer > 0 && (
          <span
            className="min-w-5 px-1.5 text-center text-xs font-bold rounded-full bg-emerald-600 text-white"
            aria-label={`${String(c.sin_leer)} sin leer`}
          >
            {c.sin_leer}
          </span>
        )}
      </span>
      <span className="flex items-center gap-2 mt-1">
        {canal && <DeDonde canal={canal} />}
        <span className="flex-1" />
        {c.espera_equipo ? (
          <span className="flex shrink-0 animate-vibrar-cada-tanto items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 text-[11px] font-medium text-amber-800 motion-reduce:animate-none">
            <UserRound aria-hidden="true" className="h-3 w-3 shrink-0" />
            <span className="max-w-24 truncate">
              {c.asignada_nombre
                ? `Para ${c.asignada_nombre.trim().split(/\s+/)[0]}`
                : "Sin asignar"}
            </span>
          </span>
        ) : c.asignada_nombre ? (
          <span
            title={`A cargo: ${c.asignada_nombre}`}
            className="text-[11px] px-1.5 rounded-full bg-slate-100 text-slate-700 whitespace-nowrap"
          >
            {iniciales(c.asignada_nombre)}
          </span>
        ) : null}
      </span>
      <Etiquetas etiquetas={c.etiquetas} />
      {espera && c.pospuesta_hasta && (
        <span
          className={`flex items-center gap-1 mt-1 text-xs ${espera === "recordatorio" ? "font-medium text-amber-700" : "text-gray-500"}`}
        >
          <AlarmClock className="w-3.5 h-3.5" />
          {espera === "recordatorio"
            ? "Recordatorio"
            : `Vuelve ${cuandoVuelve(c.pospuesta_hasta).toLowerCase()}`}
        </span>
      )}
    </button>
  );
}

export default function ConversacionesPage() {
  const { user, permisos } = useAuth();
  const qc = useQueryClient();
  const [vista, setVista] = useState<Vista>("abiertas");
  const [orden, setOrden] = useState<Orden>("nuevas");
  const [de, setDe] = useState<ACargoDe>("todos");
  const [tipo, setTipo] = useState<TipoDeCanal | null>(null);
  const [etiqueta, setEtiqueta] = useState<Etiqueta | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [abierta, setAbierta] = useState<Conversacion | null>(null);
  const [verCanales, setVerCanales] = useState(false);
  const [verEnsenar, setVerEnsenar] = useState(false);
  const [verFicha, setVerFicha] = useState(false);
  /** El chat donde abrieron la reserva desde la ficha (doc 28 §80). */
  const [conReserva, setConReserva] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState<{ para?: AQuien } | null>(null);

  const { data, isLoading, isError, isPlaceholderData } = useQuery({
    queryKey: ["conversaciones", vista, orden, de, etiqueta],
    queryFn: () => getBandeja(vista, orden, de, etiqueta),
    refetchInterval: 10_000,
    // Al cambiar de filtro queda la lista de antes, no una en blanco.
    placeholderData: keepPreviousData,
  });
  // Desde una cotización se llega con el chat elegido (doc 28 §90).
  const [parametros, setParametros] = useSearchParams();
  const pedido = Number(parametros.get("chat")) || null;
  useEffect(() => {
    if (!pedido) return;
    setParametros({}, { replace: true });
    getChat(pedido).then(
      (r) => setAbierta(r.conversacion),
      (e: unknown) => toast.error(humanizeApiError(e, "No se pudo abrir")),
    );
  }, [pedido, setParametros]);
  const { data: equipo } = useQuery({
    queryKey: ["equipo-de-la-bandeja"],
    queryFn: getEquipoDeLaBandeja,
    staleTime: 10 * 60_000,
  });
  const deQuien = [
    ...DE_QUIEN,
    ...(equipo ?? [])
      .filter((p) => p.id !== user?.id)
      .map((p) => ({ id: p.id, nombre: p.nombre })),
  ];
  const canales = useMemo(() => data?.canales ?? [], [data]);
  const conversaciones = useMemo(() => data?.conversaciones ?? [], [data]);
  const canalDe = (c: Conversacion) => canales.find((k) => k.id === c.canal_id);
  const tipos = [...new Set(canales.map((c) => c.tipo))];

  const visibles = conversaciones.filter(
    (c) =>
      (!tipo || canalDe(c)?.tipo === tipo) &&
      matchesSearch(busqueda, nombreDe(c), c.ultimo_mensaje),
  );
  const ensayar = useMutation({
    mutationFn: abrirEnsayo,
    onSuccess: (nuevo) => {
      setAbierta(nuevo);
      return qc.invalidateQueries({ queryKey: ["conversaciones"] });
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo abrir")),
  });
  // Al contestarlo sale de «Por atender», pero sigue abierto en pantalla.
  const actual =
    conversaciones.find((c) => c.id === abierta?.id) ?? abierta ?? undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-900">Comunicaciones</h1>
        <span className="flex-1" />
        {/* Mientras carga ya está: si no, al actualizar aparece de golpe y
            corre a los demás botones. */}
        {(isLoading ||
          canales.some(
            (c) => c.activo && (c.escribe_primero || c.tipo === "prueba"),
          )) && (
          <button
            type="button"
            onClick={() => setNuevo({})}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <MessageSquarePlus className="w-4 h-4" /> Nuevo chat
          </button>
        )}
        {permisos.includes("belia_ensenar") && (
          <MenuDeAcciones
            etiqueta="Bela"
            tono="morado"
            desactivado={ensayar.isPending}
            boton={
              <>
                <Sparkles className="w-4 h-4" /> Bela
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            }
            acciones={[
              {
                texto: "Ensayar",
                detalle: "Le escribes como cliente",
                icono: <Sparkles className="w-4 h-4 text-violet-700" />,
                alElegir: () => ensayar.mutate(),
              },
              {
                texto: "Enseñar",
                detalle: "Lo que debe saber",
                icono: <GraduationCap className="w-4 h-4 text-violet-700" />,
                alElegir: () => setVerEnsenar(true),
              },
            ]}
          />
        )}
        {permisos.includes("conversaciones_canales") && (
          <button
            type="button"
            onClick={() => setVerCanales(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
          >
            <Settings2 className="w-4 h-4" /> Canales
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_18rem] bg-white rounded-xl border border-gray-200 overflow-hidden h-[calc(100vh-13.5rem)] lg:h-[calc(100vh-10rem)] min-h-[26rem]">
        <section
          className={`flex-col min-h-0 lg:border-r border-gray-200 ${actual ? "hidden lg:flex" : "flex"}`}
          aria-label="Bandeja"
        >
          <div className="p-3 space-y-2 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar…"
                  aria-label="Buscar conversación"
                  className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setOrden(orden === "nuevas" ? "antiguas" : "nuevas")
                }
                title="Cambiar el orden"
                className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap hover:text-gray-900"
              >
                <ArrowDownUp className="w-3.5 h-3.5" />
                {orden === "nuevas" ? "Nuevas primero" : "Antiguas primero"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <SelectorDeFiltro
                titulo="Estado"
                opciones={VISTAS.map((v) => ({
                  valor: v.id,
                  nombre: v.nombre,
                  cantidad:
                    v.id === "para_el_equipo"
                      ? data?.para_el_equipo
                      : undefined,
                }))}
                valor={vista}
                sinFiltrar="abiertas"
                aviso={
                  data?.para_el_equipo
                    ? {
                        cantidad: data.para_el_equipo,
                        texto: `${String(data.para_el_equipo)} por atender`,
                      }
                    : undefined
                }
                onElegir={(v) => {
                  setVista(v);
                  setAbierta(null);
                }}
              />
              <SelectorDeFiltro
                titulo="A cargo"
                opciones={deQuien.map((d) => ({
                  valor: d.id,
                  nombre: d.nombre,
                  cantidad: d.id === "belia" ? data?.de_belia : undefined,
                }))}
                valor={de}
                sinFiltrar="todos"
                onElegir={(d) => {
                  setDe(d);
                  setAbierta(null);
                }}
              />
              {tipos.length > 1 && (
                <SelectorDeFiltro<TipoDeCanal | "todos">
                  titulo="Canal"
                  opciones={[
                    { valor: "todos", nombre: "Todos" },
                    ...tipos.map((t) => ({
                      valor: t,
                      nombre: CANAL[t].nombre,
                      punto: CANAL[t].punto,
                    })),
                  ]}
                  valor={tipo ?? "todos"}
                  sinFiltrar="todos"
                  onElegir={(t) => setTipo(t === "todos" ? null : t)}
                />
              )}
              <SelectorDeFiltro<Etiqueta | "todas">
                titulo="Etiqueta"
                opciones={[
                  { valor: "todas", nombre: "Todas" },
                  ...(Object.keys(ETIQUETA) as Etiqueta[]).map((e) => ({
                    valor: e,
                    nombre: ETIQUETA[e].nombre,
                    punto: ETIQUETA[e].punto,
                  })),
                ]}
                valor={etiqueta ?? "todas"}
                sinFiltrar="todas"
                onElegir={(e) => {
                  setEtiqueta(e === "todas" ? null : e);
                  // Quien reservó suele estar en un chat ya cerrado.
                  if (e !== "todas" && vista === "abiertas") setVista("todas");
                  setAbierta(null);
                }}
                haciaLaIzquierda={tipos.length > 1}
              />
            </div>
          </div>
          <div
            aria-busy={isPlaceholderData}
            className={`flex-1 min-h-0 overflow-y-auto ${isPlaceholderData ? "opacity-50" : ""}`}
          >
            {visibles.map((c) => (
              <Fila
                key={c.id}
                c={c}
                canal={canalDe(c)}
                abierta={c.id === abierta?.id}
                borrador={
                  c.id === abierta?.id ? "" : leerBorrador(user?.id ?? "", c.id)
                }
                onAcercarse={() => adelantarChat(qc, c.id)}
                onAbrir={() => setAbierta(c)}
              />
            ))}
            {visibles.length === 0 && (
              <p className="p-4 text-sm text-gray-500">
                {isLoading
                  ? "Cargando…"
                  : isError
                    ? "No se pudo cargar la bandeja. Se vuelve a intentar sola."
                    : conversaciones.length
                      ? "Nada calza con la búsqueda."
                      : etiqueta
                        ? "No hay chats con esa etiqueta aquí."
                        : canales.some((c) => c.activo)
                          ? de === "todos"
                            ? VISTAS.find((v) => v.id === vista)?.vacia
                            : de === "mias"
                              ? "No tienes chats a cargo aquí."
                              : de === "belia"
                                ? "Bela no está atendiendo chats aquí."
                                : "No tiene chats a cargo aquí."
                          : "No hay canales conectados que puedas ver."}
              </p>
            )}
          </div>
        </section>

        {actual ? (
          <>
            <Chat
              key={actual.id}
              conversacion={actual}
              canal={canalDe(actual)}
              // Si ya se abrió otro mientras se guardaba, ese queda.
              onVolver={() =>
                setAbierta((a) => (a?.id === actual.id ? null : a))
              }
              onVerFicha={() => setVerFicha(true)}
              onPlantilla={(para) => setNuevo({ para })}
              reservaAbierta={conReserva === actual.id}
              onCerrarReserva={() => setConReserva(null)}
            />
            <div className="hidden xl:block border-l border-gray-200 overflow-y-auto">
              <Ficha
                c={actual}
                canales={canales}
                onAbrir={setAbierta}
                reservaAbierta={conReserva === actual.id}
                onVerReserva={() =>
                  setConReserva((v) => (v === actual.id ? null : actual.id))
                }
              />
            </div>
          </>
        ) : (
          <div className="hidden lg:flex xl:col-span-2 flex-col items-center justify-center gap-2 bg-gray-50 text-sm text-gray-500">
            <MessagesSquare className="w-8 h-8 text-gray-400" />
            Elige un chat para leerlo y responder
          </div>
        )}
      </div>

      {verFicha && actual && (
        <Modal
          titulo="Ficha"
          ancho="max-w-md"
          onCerrar={() => setVerFicha(false)}
        >
          <Ficha
            c={actual}
            canales={canales}
            onAbrir={(c) => {
              setAbierta(c);
              setVerFicha(false);
            }}
            reservaAbierta={conReserva === actual.id}
            onVerReserva={() => {
              setConReserva(actual.id);
              setVerFicha(false);
            }}
          />
        </Modal>
      )}
      {nuevo && (
        <NuevoChat
          para={nuevo.para}
          onCerrar={() => setNuevo(null)}
          onAbrir={setAbierta}
        />
      )}
      {verEnsenar && <EnsenarABelia onCerrar={() => setVerEnsenar(false)} />}
      {verCanales && (
        <Canales canales={canales} onCerrar={() => setVerCanales(false)} />
      )}
    </div>
  );
}
