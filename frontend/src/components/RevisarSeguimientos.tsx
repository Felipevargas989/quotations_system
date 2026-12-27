import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Clock, Phone, Send } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  enviarPorCorreo,
  enviarPorWhatsapp,
  escribirSeguimiento,
  type FilaDeSeguimiento,
} from "../services/revisarSeguimientos.service";
import { humanizeApiError } from "../utils/apiErrors";
import { rutaDelChat } from "../utils/rutaDelChat";
import Modal from "./Modal";
import Encabezado from "./seguimientos/Encabezado";
import LlamarODarDeBaja from "./seguimientos/LlamarODarDeBaja";
import PorEnviar, { type EstadoDelEnvio } from "./seguimientos/PorEnviar";
import { toast } from "./toast/Toast";

/** Cuántos escribe Bela a la vez: cada uno tarda cerca de medio minuto. */
const A_LA_VEZ = 3;

function Grupo({
  titulo,
  icono,
  color,
  children,
}: {
  readonly titulo: string;
  readonly icono: ReactNode;
  readonly color: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3
        className={`flex items-center gap-1.5 text-sm font-semibold ${color}`}
      >
        {icono}
        {titulo}
      </h3>
      {children}
    </section>
  );
}

/**
 * «GENERAR SEGUIMIENTOS» (doc 28 §91; Felipe, 27-12-2026): qué se le escribe
 * a cada uno, con su hilo, y se envía desde aquí. Quien no responde se llama o
 * se da de baja, y quien no sale dice por qué.
 */
export default function RevisarSeguimientos({
  filas: alAbrir,
  onCerrar,
}: {
  readonly filas: FilaDeSeguimiento[];
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  // Las de cuando se abrió: lo enviado sigue a la vista con su resultado.
  const [filas] = useState(alAbrir);
  const [sinMarcar, setSinMarcar] = useState<Set<string>>(new Set());
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [envios, setEnvios] = useState<Record<string, EstadoDelEnvio>>({});
  const [enviando, setEnviando] = useState(false);
  const [turno, setTurno] = useState(A_LA_VEZ);
  // Lo enviado se olvida al cerrar: antes, Bela lo escribiría otra vez.
  const enviados = useRef<string[]>([]);
  useEffect(() => {
    const ids = enviados.current;
    return () => {
      for (const id of ids)
        qc.removeQueries({ queryKey: ["seguimiento-escrito", id] });
    };
  }, [qc]);

  const deCorreo = filas.filter((f) => f.via === "correo");
  const escritos = useQueries({
    queries: deCorreo.map((f, i) => ({
      queryKey: ["seguimiento-escrito", f.id],
      queryFn: () => escribirSeguimiento(f.id),
      enabled: i < turno,
      // Se paga por escribirlo: al cerrar y abrir sigue ahí un rato.
      staleTime: Infinity,
      gcTime: 10 * 60_000,
      retry: false,
      refetchOnWindowFocus: false,
    })),
  });
  const listos = escritos.filter((e) => e.isSuccess || e.isError).length;
  useEffect(() => setTurno(listos + A_LA_VEZ), [listos]);

  const escritoDe = (id: string) =>
    escritos[deCorreo.findIndex((f) => f.id === id)];
  // Bela leyó el hilo y a algunas les toca otra cosa.
  const repartidas = filas.map((f) => {
    const e = escritoDe(f.id)?.data;
    return e?.motivo ? { ...f, grupo: e.grupo, motivo: e.motivo } : f;
  });
  const enviar = repartidas.filter((f) => f.grupo === "enviar");
  const llamar = repartidas.filter((f) => f.grupo === "llamar");
  const todaviaNo = repartidas.filter((f) => f.grupo === "todavia_no");
  const textoDe = (id: string) =>
    textos[id] ?? escritoDe(id)?.data?.correo?.texto ?? "";
  const salen = enviar.filter(
    (f) =>
      !sinMarcar.has(f.id) &&
      envios[f.id]?.paso !== "listo" &&
      (f.via === "whatsapp" ||
        (!escritoDe(f.id)?.isFetching && textoDe(f.id).trim() !== "")),
  );

  const uno = async (f: FilaDeSeguimiento): Promise<EstadoDelEnvio> => {
    if (f.via === "whatsapp") {
      const r = await enviarPorWhatsapp(f.id);
      return r.accion === "enviado"
        ? { paso: "listo", texto: "Enviado por WhatsApp.", chat: r.chat }
        : { paso: "error", texto: `No salió: ${r.motivo ?? "ya conversan."}` };
    }
    const correo = escritoDe(f.id)?.data?.correo;
    if (!correo) return { paso: "error", texto: "Falta escribirlo." };
    const r = await enviarPorCorreo(f.id, { ...correo, texto: textoDe(f.id) });
    return {
      paso: "listo",
      texto:
        r.accion === "enviado"
          ? `Enviado a ${r.para}.`
          : `Quedó de borrador en ${r.buzon.split("@")[0]}@: lo envía su dueño.`,
      chat: r.chat,
    };
  };

  const enviarTodos = async () => {
    setEnviando(true);
    let bien = 0;
    // De a uno: así cada respuesta queda al lado de su cotización.
    for (const f of salen) {
      setEnvios((p) => ({ ...p, [f.id]: { paso: "enviando" } }));
      const r = await uno(f).catch(
        (e: unknown): EstadoDelEnvio => ({
          paso: "error",
          texto: humanizeApiError(e, "No se pudo enviar."),
        }),
      );
      if (r.paso === "listo") {
        bien++;
        enviados.current.push(f.id);
      }
      setEnvios((p) => ({ ...p, [f.id]: r }));
      void qc.invalidateQueries({ queryKey: ["seguimientos", f.id] });
    }
    for (const queryKey of [
      ["seguimiento-ia", "lista"],
      ["seguimientos", "map"],
      ["conversaciones"],
    ])
      void qc.invalidateQueries({ queryKey });
    setEnviando(false);
    const texto = `Seguimientos listos: ${String(bien)} de ${String(salen.length)}.`;
    if (bien === salen.length) toast.success(texto);
    else toast.warn(texto);
  };
  const cerrar = () => {
    if (!enviando) onCerrar();
  };

  return (
    <Modal
      titulo="Revisar seguimientos"
      ancho="max-w-3xl"
      onCerrar={cerrar}
      pie={
        <>
          <button
            type="button"
            onClick={cerrar}
            disabled={enviando}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cerrar
          </button>
          {enviar.length > 0 && (
            <button
              type="button"
              onClick={() => void enviarTodos()}
              disabled={enviando || salen.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send size={15} aria-hidden />
              {enviando
                ? "Enviando…"
                : `Enviar${salen.length ? ` ${String(salen.length)}` : ""}`}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {filas.length === 0 && (
          <p className="text-sm text-gray-600">
            Hoy no hay seguimientos por hacer.
          </p>
        )}
        {enviar.length > 0 && (
          <Grupo
            titulo="Se envían ahora"
            icono={<Send size={15} aria-hidden />}
            color="text-emerald-700"
          >
            {enviar.map((f) => (
              <PorEnviar
                key={f.id}
                fila={f}
                escrito={escritoDe(f.id)}
                marcado={!sinMarcar.has(f.id)}
                onMarcar={(si) =>
                  setSinMarcar((p) => {
                    const n = new Set(p);
                    if (si) n.delete(f.id);
                    else n.add(f.id);
                    return n;
                  })
                }
                texto={textoDe(f.id)}
                onTexto={(t) => setTextos((p) => ({ ...p, [f.id]: t }))}
                estado={envios[f.id]}
              />
            ))}
          </Grupo>
        )}
        {llamar.length > 0 && (
          <Grupo
            titulo="No responden: llamar o dar de baja"
            icono={<Phone size={15} aria-hidden />}
            color="text-red-700"
          >
            {llamar.map((f) => (
              <LlamarODarDeBaja key={f.id} fila={f} />
            ))}
          </Grupo>
        )}
        {todaviaNo.length > 0 && (
          <Grupo
            titulo="Todavía no"
            icono={<Clock size={15} aria-hidden />}
            color="text-amber-700"
          >
            <div className="space-y-2 rounded-xl border border-gray-200 p-3">
              {todaviaNo.map((f) => (
                <Encabezado key={f.id} fila={f}>
                  <span className="text-xs text-gray-600">{f.motivo}</span>
                  {f.chat && (
                    <Link
                      to={rutaDelChat(f.chat)}
                      target="_blank"
                      className="text-xs font-semibold text-blue-700 hover:underline"
                    >
                      Ver el chat
                    </Link>
                  )}
                </Encabezado>
              ))}
            </div>
          </Grupo>
        )}
      </div>
    </Modal>
  );
}
