import { Check, CheckCheck } from "lucide-react";
import type { Mensaje } from "../../services/conversaciones.service";
import { horaDe } from "./conversaciones";

/** ✓ enviado, ✓✓ entregado, ✓✓ celeste leído, como en WhatsApp (doc 28 §68).
 *  Solo en lo que sale. Instagram no avisa la entrega: pasa de uno a leído. */
export default function Tickets({
  m,
  oscuro = false,
}: {
  readonly m: Mensaje;
  /** Sobre un globo oscuro. */
  readonly oscuro?: boolean;
}) {
  if (m.sentido !== "sale" || m.estado !== "enviado") return null;
  const dice = m.leido_en
    ? `Leído a las ${horaDe(m.leido_en)}`
    : m.entregado_en
      ? `Entregado a las ${horaDe(m.entregado_en)}`
      : "Enviado";
  const Icono = m.leido_en || m.entregado_en ? CheckCheck : Check;
  const color = m.leido_en ? (oscuro ? "text-sky-300" : "text-sky-600") : "";
  return (
    <span role="img" aria-label={dice} title={dice} className="inline-flex">
      <Icono className={`w-3.5 h-3.5 ${color}`} strokeWidth={2.5} />
    </span>
  );
}
