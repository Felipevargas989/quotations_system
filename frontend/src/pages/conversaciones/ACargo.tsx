import { useMutation, useQuery } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import MenuDeAcciones from "../../components/MenuDeAcciones";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  asignar,
  getEquipo,
  type Conversacion,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

/** Quién lleva el chat, y a quién dejárselo: los que ven su canal. */
export default function ACargo({
  conversacion: c,
  onCambio,
}: {
  readonly conversacion: Conversacion;
  readonly onCambio: () => unknown;
}) {
  const { user } = useAuth();
  const { data: equipo = [] } = useQuery({
    queryKey: ["equipo-del-canal", c.canal_id],
    queryFn: () => getEquipo(c.id),
    staleTime: 60_000,
  });
  const dejar = useMutation({
    mutationFn: (persona: string | null) => asignar(c.id, persona),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo asignar")),
    onSettled: onCambio,
  });
  const yo = equipo.find((p) => p.id === user?.id);
  const otros = equipo.filter((p) => p !== yo);

  return (
    <MenuDeAcciones
      etiqueta="Cambiar quién está a cargo"
      desactivado={dejar.isPending || equipo.length === 0}
      boton={
        <>
          <UserRound className="w-4 h-4" />
          {c.asignada_a
            ? `A cargo: ${c.asignada_a === user?.id ? "tú" : (c.asignada_nombre ?? "alguien")}`
            : "Sin asignar"}
        </>
      }
      acciones={[...(yo ? [{ ...yo, nombre: "Yo me encargo" }] : []), ...otros]
        .filter((p) => p.id !== c.asignada_a)
        .map((p) => ({ texto: p.nombre, alElegir: () => dejar.mutate(p.id) }))
        .concat(
          c.asignada_a
            ? [
                {
                  texto: "Dejar sin asignar",
                  alElegir: () => dejar.mutate(null),
                },
              ]
            : [],
        )}
    />
  );
}
