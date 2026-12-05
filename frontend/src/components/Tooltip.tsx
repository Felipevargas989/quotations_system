import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * EL DETALLE SIN ABANDONAR LA TABLA.
 *
 * Nace de la nómina consolidada: una cifra junta siete días de
 * restaurante y dos eventos, y al pagar en el banco hay que poder
 * responder "¿por qué $500.000?" sin salir de la pantalla (Felipe,
 * 16-08: "pasar el mouse por el dinero y que el hover me muestre a qué
 * corresponde").
 *
 * Es solo lectura y se abre con CSS —nada de estado ni de posición
 * calculada—, así que no compite con los paneles de la casa
 * (SelectWithSearch y compañía), que sí eligen valores.
 *
 * Se abre hacia arriba y se centra sobre lo que explica. Al vivir en un
 * contenedor con overflow puede quedar cortado: por eso el disparador
 * también lleva `title`, que el navegador muestra igual. Con `titulo`
 * vacío no se pone: en el panel de caja salían LOS DOS letreros a la
 * vez (Felipe, 31-08).
 *
 * `direccion="abajo"` lo abre hacia abajo: para las filas pegadas al
 * techo de su contenedor, donde hacia arriba se corta.
 *
 * `flotante` (04-12-2026, la sábana de Planificación): el globo se
 * dibuja fuera de la tabla, sobre toda la página, así que ningún
 * contenedor con desplazamiento lo corta. Se abre hacia arriba si hay
 * lugar y si no hacia abajo, se cierra al desplazar y no lleva `title`
 * (no hace falta el respaldo del navegador, y salían los dos letreros).
 */
export default function Tooltip({
  contenido,
  titulo,
  children,
  lado = "centro",
  direccion = "arriba",
  ancho = "normal",
  flotante = false,
  bloque = false,
}: {
  /** Lo que se muestra al pasar el mouse. */
  readonly contenido: ReactNode;
  /** El mismo detalle en texto plano: teclado, lectores y desbordes. */
  readonly titulo: string;
  readonly children: ReactNode;
  /** Hacia dónde crece. En la última columna de una tabla se abre
   *  hacia la izquierda: centrado se salía por el borde y el contenedor
   *  lo cortaba (Felipe, 17-08). */
  readonly lado?: "centro" | "izquierda" | "derecha";
  /** "abajo" para filas pegadas al techo del contenedor. */
  readonly direccion?: "arriba" | "abajo";
  /** "amplio" cuando las líneas llevan nombre + monto: con el ancho
   *  normal un nombre largo desbordaba y su monto invadía el borde
   *  (Felipe, 31-08: "el segundo monto se ve descuadrado"). */
  readonly ancho?: "normal" | "amplio";
  /** Fuera de la tabla, sobre la página: no lo corta ningún contenedor. */
  readonly flotante?: boolean;
  /** El disparador ocupa todo el ancho (ej: la casilla de una grilla). */
  readonly bloque?: boolean;
}) {
  const anchoMax = ancho === "amplio" ? "max-w-md" : "max-w-xs";
  const envoltura = bloque ? "flex w-full" : "inline-flex";
  const globo = `pointer-events-none w-max ${anchoMax} rounded-lg bg-gray-900 px-2.5 py-1.5 text-left text-xs font-normal leading-relaxed text-white shadow-lg`;

  if (flotante)
    return (
      <Flotante
        contenido={contenido}
        titulo={titulo}
        lado={lado}
        // En medio de un texto va «inline»: con inline-flex el pedazo
        // entero saltaba a la línea siguiente (el nombre del evento en la
        // sábana, 04-12-2026).
        envoltura={bloque ? envoltura : "inline"}
        globo={globo}
      >
        {children}
      </Flotante>
    );

  const posicion =
    lado === "izquierda"
      ? "right-0"
      : lado === "derecha"
        ? "left-0"
        : "left-1/2 -translate-x-1/2";
  const vertical =
    direccion === "abajo" ? "top-full mt-1.5" : "bottom-full mb-1.5";
  return (
    <span className={`group relative ${envoltura}`} title={titulo || undefined}>
      {children}
      <span
        role="tooltip"
        className={`invisible absolute z-30 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 ${globo} ${vertical} ${posicion}`}
      >
        {contenido}
      </span>
    </span>
  );
}

/** Lugar que necesita el globo sobre el disparador para abrirse hacia
 *  arriba; con menos, se abre hacia abajo. */
const ALTO_PARA_ARRIBA = 160;
/** La mitad del globo más ancho («amplio», 28rem): más cerca del borde
 *  que esto, el globo centrado se saldría de la pantalla. */
const MEDIO_GLOBO = 230;

function Flotante({
  contenido,
  titulo,
  lado,
  envoltura,
  globo,
  children,
}: {
  readonly contenido: ReactNode;
  readonly titulo: string;
  readonly lado: "centro" | "izquierda" | "derecha";
  readonly envoltura: string;
  readonly globo: string;
  readonly children: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [donde, setDonde] = useState<{
    x: number;
    y: number;
    arriba: boolean;
    hacia: "centro" | "izquierda" | "derecha";
  } | null>(null);

  // Al desplazar la página o la grilla, el globo quedaría en el aire.
  useEffect(() => {
    if (!donde) return;
    const cerrar = () => setDonde(null);
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    return () => {
      window.removeEventListener("scroll", cerrar, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [donde]);

  const abrir = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const arriba = r.top >= ALTO_PARA_ARRIBA;
    // Centrado, pero cerca de un borde de la pantalla se apoya en ese
    // borde para no salirse (las últimas columnas de la sábana).
    const centro = r.left + r.width / 2;
    const hacia =
      lado !== "centro"
        ? lado
        : centro > window.innerWidth - MEDIO_GLOBO
          ? "izquierda"
          : centro < MEDIO_GLOBO
            ? "derecha"
            : "centro";
    const x =
      hacia === "derecha" ? r.left : hacia === "izquierda" ? r.right : centro;
    setDonde({ x, y: arriba ? r.top - 6 : r.bottom + 6, arriba, hacia });
  };

  const corrimientoX = !donde
    ? "-50%"
    : donde.hacia === "derecha"
      ? "0"
      : donde.hacia === "izquierda"
        ? "-100%"
        : "-50%";

  return (
    <span
      ref={ref}
      // `relative`: el texto para lectores (sr-only) queda dentro y no
      // alarga la página (medido en el lab: sumaba 288 px de más).
      className={`relative ${envoltura}`}
      onMouseEnter={abrir}
      onMouseLeave={() => setDonde(null)}
      onFocus={abrir}
      onBlur={() => setDonde(null)}
    >
      {children}
      {titulo && <span className="sr-only">{titulo}</span>}
      {donde &&
        createPortal(
          <span
            role="tooltip"
            className={`fixed z-50 ${globo}`}
            style={{
              left: donde.x,
              top: donde.y,
              transform: `translate(${corrimientoX}, ${donde.arriba ? "-100%" : "0"})`,
            }}
          >
            {contenido}
          </span>,
          document.body,
        )}
    </span>
  );
}
