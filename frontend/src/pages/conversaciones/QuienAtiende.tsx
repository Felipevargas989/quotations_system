import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, Sparkles, UserRound, UserRoundX } from "lucide-react";
import MenuDeAcciones, {
  type AccionDelMenu,
} from "../../components/MenuDeAcciones";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  asignar,
  getEquipo,
  quienAtiende,
  type Conversacion,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

const ICONO = "w-4 h-4 shrink-0";

/** Quién lleva el chat, BelIA o una persona, y a quién pasárselo: un solo
 *  botón (doc 28 §50). Las personas son las que ven su canal. */
export default function QuienAtiende({
  conversacion: c,
  belia,
  sePuedeDejar,
  onCambio,
}: {
  readonly conversacion: Conversacion;
  /** Ahora contesta BelIA sola. */
  readonly belia: boolean;
  readonly sePuedeDejar: boolean;
  readonly onCambio: () => unknown;
}) {
  const { user } = useAuth();
  const { data: equipo = [] } = useQuery({
    queryKey: ["equipo-del-canal", c.canal_id],
    queryFn: () => getEquipo(c.id),
    staleTime: 60_000,
  });
  const cambiar = useMutation({
    mutationFn: (paso: () => Promise<unknown>) => paso(),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo cambiar")),
    onSettled: onCambio,
  });
  const cerrada = c.estado === "cerrada";
  const esMio = !belia && c.asignada_a === user?.id;
  const libre = !belia && !c.asignada_a;
  const nombre = belia
    ? "Bela"
    : esMio
      ? "Tú"
      : libre
        ? "Sin asignar"
        : (c.asignada_nombre ?? "Alguien");

  const responde = esMio
    ? "Respondes tú"
    : libre
      ? nombre
      : `Responde ${nombre}`;

  const pasarA = (persona: string | null) => () =>
    cambiar.mutate(() => asignar(c.id, persona));
  const acciones: AccionDelMenu[] = [];
  if (!cerrada && (belia || sePuedeDejar))
    acciones.push({
      texto: belia ? "Bela" : "Que siga Bela",
      icono: <Sparkles className={`${ICONO} text-violet-700`} />,
      actual: belia,
      alElegir: () => cambiar.mutate(() => quienAtiende(c.id, "belia")),
    });
  const estoy = equipo.some((p) => p.id === user?.id);
  if (esMio || estoy || (belia && !cerrada))
    acciones.push({
      texto: esMio ? "Lo llevas tú" : "Lo tomo yo",
      icono: <UserRound className={`${ICONO} text-blue-700`} />,
      actual: esMio,
      alElegir: () =>
        cambiar.mutate(() =>
          // Si ya es de alguien, «tomarlo» tiene que cambiarlo de manos.
          (belia && !c.asignada_a) || !estoy
            ? quienAtiende(c.id, "persona")
            : asignar(c.id, user?.id ?? null),
        ),
    });
  for (const p of equipo.filter((p) => p.id !== user?.id)) {
    const suyo = !belia && c.asignada_a === p.id;
    acciones.push({
      texto: suyo ? `Lo lleva ${p.nombre}` : `Pasarlo a ${p.nombre}`,
      icono: <UserRound className={`${ICONO} text-gray-500`} />,
      actual: suyo,
      alElegir: pasarA(p.id),
    });
  }
  if (!belia && c.asignada_a)
    acciones.push({
      texto: "Dejar sin asignar",
      icono: <UserRoundX className={`${ICONO} text-gray-500`} />,
      alElegir: pasarA(null),
    });

  const Icono = belia ? Sparkles : UserRound;
  return (
    <MenuDeAcciones
      etiqueta={`Quién atiende: ${nombre}. Cambiar`}
      desactivado={cambiar.isPending}
      tono={belia ? "morado" : libre ? "gris" : "azul"}
      boton={
        <>
          <Icono className={ICONO} />
          {/* En el celular lo dicen el color y el ícono. */}
          <span className="hidden sm:inline max-w-44 truncate">{responde}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </>
      }
      acciones={acciones}
    />
  );
}
