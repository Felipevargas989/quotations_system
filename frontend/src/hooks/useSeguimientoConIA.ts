import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "../components/toast/Toast";
import {
  generarSeguimiento,
  getSeguimientosPendientes,
  revisarSeguimientos,
} from "../services/quotations.service";
import {
  enviarSeguimientoPorWhatsapp,
  getPendientesPorWhatsapp,
  revisarLosDeWhatsapp,
} from "../services/seguimientoPorWhatsapp.service";
import { useAuth } from "../contexts/AuthContext";
import { tieneDerecho } from "../constants/permissions";
import { humanizeApiError } from "../utils/apiErrors";

// «✉ GENERAR SEGUIMIENTO» Y «✉ GENERAR SEGUIMIENTOS» (Felipe, 17-10-2026;
// doc 18). El motor escribe el seguimiento con IA y lo deja de BORRADOR en
// el hilo del cliente en Outlook (o en un correo nuevo); nunca envía. Va de
// a uno, también en el general: la cuenta de Anthropic es la misma de
// «Crear con IA» y del radar. Lo que salió queda listado con su enlace a
// Outlook, y lo que se saltó, con el motivo.
//
// Y al abrir la lista (doc 18 §9, Felipe 17-10): el motor mira en Outlook si
// los borradores que esperan ya salieron. Si salieron, anota el envío con
// el próximo contacto y la cotización sale sola de la lista; mientras
// esperan, la tarjeta muestra el aviso «Borrador en Outlook». Sin IA, y como
// mucho una vez cada 5 minutos.
//
// Primero el correo; si el próximo contacto es por WhatsApp, o el cliente no
// tiene correo, sale por WhatsApp (doc 28 §90, Felipe 27-12-2026). Ese no
// queda de borrador: se envía, y por eso la pregunta los nombra.

export type Seguimiento = { id: string; numero: number };

export type ResultadoDeSeguimiento = {
  id: string;
  numero: number;
  accion: "borrador" | "enviado" | "saltada" | "error";
  /** En palabras de la casa: dónde quedó y con qué ángulo, o por qué no. */
  detalle: string;
  enlace: string | null;
  /** El chat de Comunicaciones, si salió por WhatsApp. */
  chat?: number | null;
};

/** Tope de «Generar seguimientos» por vez (el de la skill de correos). */
export const TOPE_POR_VEZ = 20;

/** El mismo freno del motor: Outlook se mira como mucho cada 5 minutos. */
const REVISAR_CADA_MS = 5 * 60_000;

/** Las dos listas de lo que pide seguimiento. */
const LISTAS = [
  ["seguimiento-ia", "pendientes"],
  ["seguimiento-ia", "por-whatsapp"],
];

/** "contacto@" de "contacto@valledelsolquillon.cl". */
const buzonCorto = (buzon: string | null) =>
  buzon ? `${buzon.split("@")[0]}@` : "Outlook";

export function useSeguimientoConIA({
  conLista = false,
}: { readonly conLista?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { company, permisos } = useAuth();
  const conWhatsapp =
    conLista &&
    permisos.includes("conversaciones") &&
    tieneDerecho(company, "conversaciones");
  const porWhatsappQuery = useQuery({
    queryKey: ["seguimiento-ia", "por-whatsapp"],
    enabled: conWhatsapp,
    staleTime: 60_000,
    queryFn: getPendientesPorWhatsapp,
  });
  const revisionDeWhatsapp = useQuery({
    queryKey: ["seguimiento-ia", "revision-whatsapp"],
    enabled: conWhatsapp,
    staleTime: REVISAR_CADA_MS,
    retry: false,
    queryFn: revisarLosDeWhatsapp,
  });
  const pendientesQuery = useQuery({
    queryKey: ["seguimiento-ia", "pendientes"],
    enabled: conLista,
    staleTime: 60_000,
    queryFn: getSeguimientosPendientes,
  });
  const revision = useQuery({
    queryKey: ["seguimiento-ia", "revision"],
    enabled: conLista,
    staleTime: REVISAR_CADA_MS,
    retry: false,
    queryFn: revisarSeguimientos,
  });
  // Si algún borrador salió o se descartó: su bitácora, el semáforo y la
  // lista se vuelven a leer.
  const deOutlook = revision.data?.cambiaron;
  const deWhatsapp = revisionDeWhatsapp.data?.cambiaron;
  useEffect(() => {
    const cambiaron = [...(deOutlook ?? []), ...(deWhatsapp ?? [])];
    if (!cambiaron.length) return;
    void Promise.all([
      ...LISTAS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      queryClient.invalidateQueries({ queryKey: ["seguimientos", "map"] }),
      ...cambiaron.map((id) =>
        queryClient.invalidateQueries({ queryKey: ["seguimientos", id] }),
      ),
    ]);
  }, [deOutlook, deWhatsapp, queryClient]);
  // La que no tiene correo sale en las dos listas: va por WhatsApp.
  const porWhatsapp = porWhatsappQuery.data ?? [];
  const pendientes = [
    ...porWhatsapp,
    ...(pendientesQuery.data ?? []).filter(
      (p) => !porWhatsapp.some((w) => w.id === p.id),
    ),
  ].sort((a, b) => b.dias_vencido - a.dias_vencido);
  /** Por dónde le toca, o null si hoy no pide seguimiento. */
  const viaDe = (id: string): "correo" | "whatsapp" | null =>
    porWhatsapp.some((w) => w.id === id)
      ? "whatsapp"
      : pendientes.some((p) => p.id === id)
        ? "correo"
        : null;
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [lote, setLote] = useState<{ hecho: number; total: number } | null>(
    null,
  );
  const [resultados, setResultados] = useState<ResultadoDeSeguimiento[]>([]);

  // La línea nueva de la bitácora y el semáforo del tablero.
  const refrescar = (id: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["seguimientos", id] }),
      queryClient.invalidateQueries({ queryKey: ["seguimientos", "map"] }),
      ...LISTAS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    ]);

  const una = async ({
    id,
    numero,
  }: Seguimiento): Promise<ResultadoDeSeguimiento> => {
    setTrabajando(id);
    let resultado: ResultadoDeSeguimiento;
    try {
      if (viaDe(id) === "whatsapp") {
        const r = await enviarSeguimientoPorWhatsapp(id, { tanda: true });
        resultado = {
          id,
          numero,
          accion: r.accion === "enviado" ? "enviado" : "saltada",
          detalle:
            r.accion === "enviado"
              ? "enviado por WhatsApp"
              : r.accion === "abierto"
                ? "escribió hace menos de 24 horas: respóndele en su chat."
                : (r.motivo ?? "no se envió."),
          enlace: null,
          chat: r.chat,
        };
        setResultados((p) => [resultado, ...p.filter((x) => x.id !== id)]);
        return resultado;
      }
      const r = await generarSeguimiento(id);
      resultado =
        r.accion === "borrador"
          ? {
              id,
              numero: r.quotation_number,
              accion: "borrador",
              detalle: `borrador listo en ${buzonCorto(r.buzon)}${r.angulo ? `: ${r.angulo}` : ""}`,
              enlace: r.enlace,
            }
          : {
              id,
              numero: r.quotation_number,
              accion: "saltada",
              detalle: r.motivo || "no se escribió.",
              enlace: null,
            };
    } catch (e) {
      resultado = {
        id,
        numero,
        accion: "error",
        detalle: humanizeApiError(e, "No se pudo generar el seguimiento."),
        enlace: null,
      };
    } finally {
      setTrabajando(null);
    }
    setResultados((p) => [resultado, ...p.filter((x) => x.id !== id)]);
    return resultado;
  };

  const generar = async (s: Seguimiento) => {
    const r = await una(s);
    await refrescar(s.id);
    if (r.accion === "borrador") {
      toast.success(
        `N° ${r.numero}: ${r.detalle}. Revísalo en Outlook y envíalo desde ahí.`,
      );
    } else if (r.accion === "enviado") {
      toast.success(`N° ${r.numero}: ${r.detalle}.`);
    } else if (r.accion === "saltada") {
      toast.warn(`N° ${r.numero}: no se escribió, ${r.detalle}`);
    } else {
      toast.error(`N° ${r.numero}: ${r.detalle}`);
    }
    return r;
  };

  const generarTodos = async (lista: Seguimiento[]) => {
    const tanda = lista.slice(0, TOPE_POR_VEZ);
    if (tanda.length === 0) return;
    setLote({ hecho: 0, total: tanda.length });
    let borradores = 0;
    let enviados = 0;
    for (const [i, s] of tanda.entries()) {
      const { accion } = await una(s);
      if (accion === "borrador") borradores++;
      if (accion === "enviado") enviados++;
      setLote({ hecho: i + 1, total: tanda.length });
      await refrescar(s.id);
    }
    setLote(null);
    const texto = `Seguimientos: ${[
      enviados && `${enviados} por WhatsApp`,
      (borradores || !enviados) && `${borradores} en borrador`,
    ]
      .filter(Boolean)
      .join(" y ")}, de ${tanda.length}.`;
    if (borradores + enviados === tanda.length) toast.success(texto);
    else
      toast.warn(`${texto} Los que no salieron quedan listados con su motivo.`);
  };

  return {
    pendientes,
    viaDe,
    /** El borrador de la IA que espera en Outlook, si hay uno. */
    borradorDe: (id: string) =>
      pendientes.find((p) => p.id === id)?.borrador ?? null,
    trabajando,
    lote,
    resultados,
    ocupado: trabajando !== null || lote !== null,
    resultadoDe: (id: string) => resultados.find((r) => r.id === id) ?? null,
    generar,
    generarTodos,
    limpiar: () => setResultados([]),
  };
}
