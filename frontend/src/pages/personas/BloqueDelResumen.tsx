import type { ReactNode } from "react";
import {
  TEXTO_DE_SECCION,
  type ColorDeSeccion,
} from "../../components/grilla/coloresDeSeccion";
import TituloDeSeccion from "../../components/grilla/TituloDeSeccion";
import { pesos } from "./eventosDeLaSabana";

/** Un bloque del resumen con el color de su sección en la sábana y lo que
 *  cuesta ese día a la derecha. `entero`: al imprimir salta junto a la
 *  página siguiente si no cabe (Felipe, 05-12-2026: «que los bloques se
 *  muevan juntos»); con varios eventos, salta cada evento por su lado. */
export default function Bloque({
  titulo,
  color,
  costo,
  entero = false,
  children,
}: {
  readonly titulo: string;
  readonly color: ColorDeSeccion;
  readonly costo: number;
  readonly entero?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section data-bloque-hoja={entero ? "" : undefined}>
      <div className="mb-1.5" data-titulo-hoja>
        <TituloDeSeccion titulo={titulo} color={color} encabezado>
          <span
            data-dinero
            className={`text-sm font-semibold tabular-nums ${TEXTO_DE_SECCION[color]}`}
          >
            {costo > 0 ? pesos(costo) : "—"}
          </span>
        </TituloDeSeccion>
      </div>
      {children}
    </section>
  );
}
