import type { ReactNode } from "react";
import { diaMes, nombreDeLaCabana } from "./rotuloDeCabana";
import { CELDA, DosLineas } from "./TablaDePendientes";

// LAS COLUMNAS DE LOS TRES BLOQUES DE CABAÑAS (doc 26 §7.1 y §7.4; Felipe,
// 16 y 17-12-2026): cabaña y fechas, huésped y código, de qué OTA viene, el
// monto, el estado y la acción. Iguales y con el mismo ancho en los tres y
// para todos los cargos, para que cada cosa esté siempre en el mismo lugar.
// Nada se parte en dos líneas.

export function TablaDeCabanas({
  titulo,
  children,
}: {
  /** De qué es la tabla, para el lector de pantalla. */
  readonly titulo: string;
  readonly children: ReactNode;
}) {
  return (
    <table
      aria-label={titulo}
      className="w-full min-w-[58rem] table-fixed text-sm"
    >
      <colgroup>
        <col className="w-10" />
        <col className="w-36" />
        <col />
        <col className="w-32" />
        <col className="w-44" />
        <col className="w-36" />
        <col className="w-48" />
      </colgroup>
      <thead className="sr-only">
        <tr>
          <th>Marcar</th>
          <th>Cabaña</th>
          <th>Huésped</th>
          <th>Desde</th>
          <th>Monto</th>
          <th>Estado</th>
          <th>Acción</th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function FilaDeCabana({
  reserva: r,
  fondo = "bg-white",
  casilla = null,
  correo,
  bajoElCanal = null,
  fechas,
  monto,
  detalle,
  estado,
  accion = null,
  onClick,
}: {
  readonly reserva: {
    readonly codigo: string | null;
    readonly cabana: string | null;
    readonly numero: string | null;
    readonly huesped: string | null;
    readonly llegada: string | null;
    readonly salida: string | null;
    readonly canal_nombre?: string | null;
  };
  readonly fondo?: string;
  readonly casilla?: ReactNode;
  /** El correo o el teléfono, al lado del código. */
  readonly correo?: string | null;
  /** Bajo la OTA: si llegó, o si viene de otro día. */
  readonly bajoElCanal?: ReactNode;
  /** En vez de la estadía: cuándo se pidió lo que no es de una reserva. */
  readonly fechas?: string;
  readonly monto: string;
  readonly detalle?: string | null;
  /** El chip, siempre en su columna. */
  readonly estado: ReactNode;
  readonly accion?: ReactNode;
  /** Pinchar la fila (fuera de sus botones) la marca. */
  readonly onClick?: () => void;
}) {
  const abajo = [r.codigo, correo].filter(Boolean).join(" · ");
  return (
    <tr
      onClick={(ev) => {
        if ((ev.target as HTMLElement).closest("a, button, input, label"))
          return;
        onClick?.();
      }}
      className={`border-t border-gray-100 ${fondo} ${onClick ? "cursor-pointer hover:bg-blue-50/60" : ""}`}
    >
      <td className={`${CELDA} pl-4`}>{casilla}</td>
      <td className={CELDA}>
        <DosLineas
          arriba={nombreDeLaCabana(r)}
          claseArriba="font-medium text-gray-900"
          tituloArriba={r.cabana ?? undefined}
          abajo={fechas ?? `${diaMes(r.llegada)} al ${diaMes(r.salida)}`}
        />
      </td>
      <td className={CELDA}>
        <DosLineas
          arriba={r.huesped ?? "—"}
          tituloArriba={r.huesped ?? undefined}
          abajo={abajo}
          tituloAbajo={abajo}
        />
      </td>
      <td className={CELDA}>
        <DosLineas
          arriba={
            r.canal_nombre ?? <span className="text-gray-400">Sin definir</span>
          }
          abajo={bajoElCanal}
        />
      </td>
      <td className={`${CELDA} text-right`}>
        <DosLineas
          arriba={monto}
          claseArriba="font-semibold text-gray-900"
          abajo={detalle}
          tituloAbajo={detalle ?? undefined}
        />
      </td>
      <td className={CELDA}>{estado}</td>
      <td className={`${CELDA} pr-4 text-right`}>{accion}</td>
    </tr>
  );
}
