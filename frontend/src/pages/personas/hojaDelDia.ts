// LO CORTO DE LA HOJA IMPRESA DEL DÍA (Felipe, 29-11-2026: «persona,
// deja un nombre y un apellido… cargo, deja una abreviatura; veamos si
// queda en una fila así»). Desde el 05-12-2026 el nombre corto va también
// en la pantalla. El cargo abreviado salió el 10-12-2026: el plan va por
// cargo y el cargo es el título de su grupo (doc 10 §25).

/** Un nombre y un apellido. En Chile lo común es nombre + dos apellidos:
 *  «Hernan Vargas Carreño» → «Hernan Vargas». Con cuatro palabras se
 *  asume dos nombres + dos apellidos: «Ana Luisa Fuentes Pérez» → «Ana
 *  Fuentes». Con dos o menos, queda igual. */
export function nombreCorto(nombre: string): string {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  if (p.length >= 4) return `${p[0]} ${p[2]}`;
  if (p.length === 3) return `${p[0]} ${p[1]}`;
  return p.join(" ");
}
