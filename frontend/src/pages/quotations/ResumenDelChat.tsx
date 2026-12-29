import type { ChatDeLaCotizacion } from "../../services/chatsDeLaCotizacion.service";
import { CANAL, diaEnPalabras, horaDe } from "../conversaciones/conversaciones";

/** El canal, con quién, cuándo y lo último que se dijo. */
export default function ResumenDelChat({
  c,
}: {
  readonly c: ChatDeLaCotizacion;
}) {
  return (
    <>
      <span className="flex items-center gap-2">
        <span
          className={`shrink-0 whitespace-nowrap rounded-full border px-1.5 text-[11px] ${CANAL[c.canal].chip}`}
        >
          {CANAL[c.canal].nombre}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">
          {(c.canal === "correo" && c.asunto) || c.nombre || "Sin nombre"}
        </span>
        {c.ultimo_mensaje_en && (
          <span className="shrink-0 whitespace-nowrap text-xs text-gray-500">
            {diaEnPalabras(c.ultimo_mensaje_en)} {horaDe(c.ultimo_mensaje_en)}
          </span>
        )}
      </span>
      {c.ultimo_mensaje && (
        <span className="mt-1 line-clamp-2 text-sm text-gray-600">
          {c.ultimo_sentido === "sale" && "Nosotros: "}
          {c.ultimo_mensaje}
        </span>
      )}
    </>
  );
}
