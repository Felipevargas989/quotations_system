import { type PointerEvent, useEffect, useRef, useState } from "react";

// EL MENÚ SE REPLIEGA SOLO (28-12-2026, doc 29 §7). Felipe, con el menú fijo:
// *"siento que perdimos un poquito de espacio… ¿se podrá replegar solo? Y
// cuando acerco el mouse…"*. Se abre ENCIMA de la pantalla: si la empujara,
// las tablas saltarían cada vez que alguien pasa por ahí. Quien lo prefiera
// siempre abierto lo deja fijo, y su navegador lo recuerda.

const LLAVE = "eventia.menu.fijo";
/** Las pausas: que no salte al ir pasando, ni se cierre por un roce. */
export const PAUSA_AL_ENTRAR = 120;
export const PAUSA_AL_SALIR = 220;

const estabaFijo = () => {
  try {
    return localStorage.getItem(LLAVE) === "si";
  } catch {
    return false;
  }
};

export function useMenuQueSeRepliega() {
  const [fijo, setFijo] = useState(estabaFijo);
  const [asomado, setAsomado] = useState(false);
  const caja = useRef<HTMLElement>(null);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);

  const luego = (abierto: boolean, pausa: number) => {
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setAsomado(abierto), pausa);
  };
  const ya = (abierto: boolean) => {
    clearTimeout(reloj.current);
    setAsomado(abierto);
  };
  useEffect(() => () => clearTimeout(reloj.current), []);

  // Con el dedo no hay «alejar el mouse»: se cierra al tocar afuera.
  useEffect(() => {
    if (!asomado) return;
    const alTocar = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAsomado(false);
    };
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAsomado(false);
    };
    document.addEventListener("mousedown", alTocar);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alTocar);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [asomado]);

  return {
    fijo,
    /** Replegado: solo los íconos. */
    chico: !fijo && !asomado,
    /** Abierto por encima de la pantalla. */
    encima: !fijo && asomado,
    abrir: () => ya(true),
    replegar: () => ya(false),
    cambiarFijo: () => {
      setFijo(!fijo);
      // Al soltarlo queda abierto hasta que el mouse se vaya.
      ya(true);
      try {
        localStorage.setItem(LLAVE, fijo ? "no" : "si");
      } catch {
        // Sin memoria del navegador, dura hasta recargar.
      }
    },
    caja,
    alEntrar: (e: PointerEvent) => {
      if (e.pointerType === "mouse") luego(true, PAUSA_AL_ENTRAR);
    },
    alSalir: (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      // Con «Tu cuenta» abierta no se va: se cierra al pinchar afuera.
      if (caja.current?.querySelector('[aria-expanded="true"]')) return;
      luego(false, PAUSA_AL_SALIR);
    },
  };
}
