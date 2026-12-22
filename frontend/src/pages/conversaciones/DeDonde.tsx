import type { Canal } from "../../services/conversaciones.service";
import { CANAL } from "./conversaciones";

/** De dónde viene el chat: el canal y a cuál de nuestras cuentas escribió. */
export default function DeDonde({ canal }: { readonly canal: Canal }) {
  return (
    <span
      className="flex min-w-0 items-center gap-1.5"
      title={`Escribió a ${canal.nombre} por ${CANAL[canal.tipo].nombre}`}
    >
      <span
        className={`text-[11px] px-1.5 rounded-full border whitespace-nowrap ${CANAL[canal.tipo].chip}`}
      >
        {CANAL[canal.tipo].nombre}
      </span>
      <span className="truncate text-xs text-gray-500">{canal.nombre}</span>
    </span>
  );
}
