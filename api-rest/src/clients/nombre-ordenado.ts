// CÓMO QUEDA ESCRITO UN CLIENTE NUEVO (Felipe, 24-12-2026: «tiene que ser lo
// más homogénea posible para que la base de datos tenga algún sentido»). Una
// sola regla para todos los caminos: pantallas, formulario público, consultas
// y BelIA. Solo ordena lo escrito: no inventa ni borra datos. Lo que no
// reconoce queda como vino.

const ENLACES = new Set(
  'a al con da das de del do dos e el en la las los para por y'.split(' '),
);
const SIGLAS: Record<string, string> = {
  spa: 'SpA',
  ltda: 'Ltda.',
  'ltda.': 'Ltda.',
  sa: 'S.A.',
  's.a.': 'S.A.',
  eirl: 'EIRL',
  'e.i.r.l.': 'EIRL',
};
const ROMANO = /^(?:x{0,3}(?:i{2,3}|iv|vi{1,3}|ix)|x{2,3}i?)$/i;
const MAYUSCULA = /\p{Lu}/u;
const MINUSCULA = /\p{Ll}/u;

const sinAdornos = (t: string): string =>
  t
    .replace(/["“”«»„]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/^[\s,;-]+|[\s,;-]+$/g, '');

const conInicial = (p: string): string =>
  p.replace(
    /(^|[-/(])(\p{L})/gu,
    (_t, antes: string, l: string) => antes + l.toLocaleUpperCase('es'),
  );

const palabra = (p: string, i: number, todoMayuscula: boolean): string => {
  const chica = p.toLocaleLowerCase('es');
  if (i > 0 && ENLACES.has(chica)) return chica;
  if (i > 0 && SIGLAS[chica]) return SIGLAS[chica];
  if (i > 0 && ROMANO.test(p)) return p.toUpperCase();
  // Una sigla (CFT, YBG) no tiene vocales.
  if (todoMayuscula && /^[^\W\d_]+$/.test(p) && !/[aeiouáéíóúü]/i.test(p))
    return p;
  return conInicial(chica);
};

/** Todo en mayúsculas o todo en minúsculas pasa a «Juan Pablo Segundo». */
const conMayusculas = (t: string): string => {
  const grande = !MINUSCULA.test(t);
  if (!grande && MAYUSCULA.test(t)) return t;
  return t
    .split(' ')
    .map((p, i) => palabra(p, i, grande))
    .join(' ');
};

/** El nombre de una persona: «ana  MARÍA soto» → «Ana María Soto». */
export const ordenarPersona = (nombre: string): string =>
  sinAdornos(nombre)
    .split(' ')
    .map((p, i) => {
      // «McKay» o «DeLuca» se respetan: solo se tocan las parejas.
      const mezcla = MAYUSCULA.test(p) && MINUSCULA.test(p);
      if (mezcla || /^\p{L}\.$/u.test(p)) return p;
      return palabra(p, i, false);
    })
    .join(' ');

/** Una organización: una sola palabra corta en mayúsculas es una sigla. */
const ordenarOrganizacion = (nombre: string): string => {
  const t = sinAdornos(nombre);
  return !t.includes(' ') && t.length <= 6 && !MINUSCULA.test(t)
    ? t
    : conMayusculas(t);
};

const CLUB = 'Club de Adulto Mayor';
const MAYORES = String.raw`(?:de\s+|del\s+|de\s+los\s+)?adultos?\s+mayor(?:es)?|(?:de\s+)?personas\s+mayores`;
const CON_MAYORES = new RegExp(
  String.raw`^(?:c\.?a\.?m\.?|(?:(?:club|grupo|agrupaci[oó]n)\s+)?(?:${MAYORES}))(?=\s|$)`,
  'i',
);

/** «Grupo El Despertar» → «Club de Adulto Mayor El Despertar». Un taller, un
 *  comité o el nombre de una persona quedan como están. */
export const ordenarClub = (nombre: string, esGrupo = false): string => {
  const t = ordenarOrganizacion(nombre);
  const cabeza =
    CON_MAYORES.exec(t) ??
    (esGrupo
      ? /^(?:club|grupo|agrupaci[oó]n)(?=\s|$)/i
      : /^club(?=\s|$)/i
    ).exec(t);
  if (!cabeza) {
    const otra =
      /^(?:taller|comit[eé]|uni[oó]n|centro|junta|asociaci[oó]n|iglesia|parroquia|fundaci[oó]n|hogar|corporaci[oó]n)(?=\s|$)/i;
    return esGrupo && !otra.test(t) ? `${CLUB} ${t}` : t;
  }
  const resto = t.slice(cabeza[0].length).trim();
  // «Club de cueca», «Club Deportivo Alfa»: no es el nombre de un club de adulto mayor.
  if (
    !CON_MAYORES.test(t) &&
    /^(?:de|del|deportivo|social|cultural)(?=\s|$)/i.test(resto)
  )
    return t;
  if (!resto) return CLUB;
  // «El Roble» con mayúscula; «de Talcahuano» no.
  const propio = ordenarPersona(`x ${resto}`).slice(2);
  return `${CLUB} ${/^del?\s/.test(propio) ? propio : conInicial(propio)}`;
};

const esDeAdultoMayor = (tipo?: string | null): boolean =>
  /adultos?\s+mayor/i.test(tipo ?? '');

/** El nombre del cliente según su tipo. */
export const ordenarCliente = (
  nombre: string,
  tipo?: string | null,
  persona?: string | null,
): string => {
  const esPersona =
    /^particular/i.test((tipo ?? '').trim()) ||
    (!!persona?.trim() &&
      sinAdornos(persona).toLowerCase() === sinAdornos(nombre).toLowerCase());
  if (esDeAdultoMayor(tipo)) {
    const club = ordenarClub(nombre);
    if (club.startsWith(CLUB) || !esPersona) return club;
  }
  return esPersona ? ordenarPersona(nombre) : ordenarOrganizacion(nombre);
};

/** El que dio BelIA: un grupo que ella sabe que es un club. */
export const ordenarGrupo = (grupo: string, tipo: string): string =>
  esDeAdultoMayor(tipo) ? ordenarClub(grupo, true) : ordenarOrganizacion(grupo);

export const ordenarCorreo = (correo: string): string =>
  correo.trim().toLowerCase();

/** `+56XXXXXXXXX`, igual que `frontend/src/utils/phone.ts`: lo que no es
 *  chileno queda como se escribió. */
export const ordenarTelefono = (telefono: string): string => {
  const t = telefono.trim();
  const d = t.replace(/\D/g, '');
  if (d.length === 9) return `+56${d}`;
  if (d.length === 10 && d.startsWith('0')) return `+56${d.slice(1)}`;
  if (d.length === 11 && d.startsWith('56')) return `+${d}`;
  if (d.length === 13 && d.startsWith('0056')) return `+${d.slice(2)}`;
  if (d.length === 12 && d.startsWith('056')) return `+${d.slice(1)}`;
  return t;
};

/** La ficha entera. Solo toca los campos que vienen. */
export const ordenarFicha = <
  T extends {
    name: string;
    client_type?: string | null;
    contact_person?: string | null;
    email?: string | null;
    phone?: string | null;
    contact_email?: string | null;
    contact_phone?: string | null;
  },
>(
  f: T,
): T => ({
  ...f,
  // Si al ordenar no queda nada («""»), manda lo escrito.
  name: ordenarCliente(f.name, f.client_type, f.contact_person) || f.name,
  ...(f.contact_person && {
    contact_person: ordenarPersona(f.contact_person) || f.contact_person,
  }),
  ...(f.email && { email: ordenarCorreo(f.email) }),
  ...(f.phone && { phone: ordenarTelefono(f.phone) }),
  ...(f.contact_email && { contact_email: ordenarCorreo(f.contact_email) }),
  ...(f.contact_phone && { contact_phone: ordenarTelefono(f.contact_phone) }),
});
