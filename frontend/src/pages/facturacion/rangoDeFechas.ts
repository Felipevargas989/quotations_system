/**
 * EL RANGO DE FECHAS DE LA LISTA (doc 19 §9.69, 09-12): «desde – hasta»,
 * recordado por usuario como el tipo. Sin nada guardado, el mes en curso,
 * que sigue al calendario: si las fechas vuelven a ser las del mes en curso
 * («Limpiar»), se olvida lo guardado. Los atajos salieron el mismo día
 * (Felipe: *"se agrandó mucho"*) y su código se borró (*"bórralo"*).
 */

export interface Rango {
  desde: string;
  hasta: string;
}

/** El mes de una fecha: del primero al último día (AAAA-MM-DD). */
export const delMes = (hoy: string): Rango => {
  const [a, m] = hoy.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mes = hoy.slice(0, 7);
  return {
    desde: `${mes}-01`,
    hasta: `${mes}-${String(ultimo).padStart(2, "0")}`,
  };
};

const esFecha = (x: unknown): x is string =>
  typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
const llave = (usuario: string) => `eventia_facturacion_rango:${usuario}`;

/** Las fechas guardadas del usuario; sin nada (o con algo roto), el mes
 *  en curso. */
export const rangoGuardado = (
  usuario: string | null | undefined,
  hoy: string,
): Rango => {
  const deFabrica = delMes(hoy);
  if (!usuario) return deFabrica;
  try {
    const crudo = localStorage.getItem(llave(usuario));
    if (crudo == null) return deFabrica;
    const v = JSON.parse(crudo) as Partial<Rango> | null;
    if (v && esFecha(v.desde) && esFecha(v.hasta) && v.desde <= v.hasta)
      return { desde: v.desde, hasta: v.hasta };
    return deFabrica;
  } catch {
    return deFabrica;
  }
};

/** Guarda las fechas; si son las del mes en curso, olvida lo guardado
 *  para que el mes siga al calendario. */
export const guardarRango = (
  usuario: string | null | undefined,
  r: Rango,
  hoy: string,
) => {
  if (!usuario) return;
  try {
    const mes = delMes(hoy);
    if (r.desde === mes.desde && r.hasta === mes.hasta)
      localStorage.removeItem(llave(usuario));
    else
      localStorage.setItem(
        llave(usuario),
        JSON.stringify({ desde: r.desde, hasta: r.hasta }),
      );
  } catch {
    /* sin almacenamiento: el mes en curso la próxima vez */
  }
};
