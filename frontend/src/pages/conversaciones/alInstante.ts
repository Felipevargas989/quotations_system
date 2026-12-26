import type { QueryClient } from "@tanstack/react-query";
import {
  getChat,
  type Conversacion,
  type Mensaje,
} from "../../services/conversaciones.service";
import { esFoto } from "./conversaciones";

// LO QUE SE VE ANTES DE QUE RESPONDA EL MOTOR (doc 28 §18.1): cada ida y
// vuelta demora, y la pantalla no la espera. El motor confirma detrás: si algo
// no resultó, lo que él diga reemplaza lo de aquí.

type ElChat = Awaited<ReturnType<typeof getChat>>;
type LaBandeja = { conversaciones: Conversacion[] };

const llave = (id: number) => ["conversacion", id];

/** Se pide al acercar el cursor: al hacer clic ya está. */
export const adelantarChat = (qc: QueryClient, id: number) =>
  void qc.prefetchQuery({ queryKey: llave(id), queryFn: () => getChat(id) });

/** El mensaje aparece al tocar «Enviar», como «enviando…». */
export async function mostrarEnviando(
  qc: QueryClient,
  id: number,
  texto: string,
  autor: string | null,
  archivo?: string,
) {
  // Una lectura que venía de antes lo borraría.
  await qc.cancelQueries({ queryKey: llave(id) });
  const mensaje: Mensaje = {
    id: -Date.now(),
    sentido: "sale",
    autor: "persona",
    autor_nombre: autor,
    texto,
    adjuntos: archivo
      ? [
          {
            tipo: esFoto(archivo) ? "image" : "file",
            titulo: archivo,
            se_abre: false,
          },
        ]
      : [],
    estado: "enviando",
    error: null,
    enviado_en: new Date().toISOString(),
  };
  qc.setQueryData<ElChat>(
    llave(id),
    (c) => c && { ...c, mensajes: [...c.mensajes, mensaje] },
  );
}

/** El número verde se va al abrir el chat. */
export function mostrarLeido(qc: QueryClient, id: number) {
  qc.setQueryData<ElChat>(
    llave(id),
    (c) => c && { ...c, conversacion: { ...c.conversacion, sin_leer: 0 } },
  );
  qc.setQueriesData<LaBandeja>(
    {
      // El número del menú comparte la llave, pero no trae chats.
      predicate: (q) =>
        q.queryKey[0] === "conversaciones" && q.queryKey[1] !== "sin-responder",
    },
    (b) =>
      b && {
        ...b,
        conversaciones: b.conversaciones.map((c) =>
          c.id === id ? { ...c, sin_leer: 0 } : c,
        ),
      },
  );
}
