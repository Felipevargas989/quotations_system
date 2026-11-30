// LO CORTO DE LA HOJA IMPRESA DEL DÍA (Felipe, 29-11-2026: «persona,
// deja un nombre y un apellido… cargo, deja una abreviatura; veamos si
// queda en una fila así»). Solo para el papel: la pantalla sigue con el
// nombre y el cargo completos.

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

const CONOCIDAS: Record<string, string> = {
  administrador: "Adm.",
  administradora: "Adm.",
  "personal aseo": "Aseo",
  "personal de aseo": "Aseo",
  mantencion: "Mant.",
  recepcion: "Recep.",
  "guardia nocturno": "Guardia N.",
  "monitor actividad": "Monitor",
  salvavidas: "Salvav.",
  desconches: "Desc.",
};

const sinTildes = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** El cargo abreviado: los conocidos por su nombre de siempre; los demás,
 *  su primera palabra (sin «Personal») si es corta, o sus 4 primeras
 *  letras con punto. «Cocina», «Garzón» y «Guardia» quedan igual. */
export function cargoCorto(cargo: string): string {
  const conocido = CONOCIDAS[sinTildes(cargo)];
  if (conocido) return conocido;
  const palabras = cargo.trim().split(/\s+/).filter(Boolean);
  const primera =
    palabras[0]?.toLowerCase() === "personal" && palabras[1]
      ? palabras[1]
      : (palabras[0] ?? cargo);
  const limpia = primera.charAt(0).toUpperCase() + primera.slice(1);
  return limpia.length <= 7 ? limpia : `${limpia.slice(0, 4)}.`;
}
