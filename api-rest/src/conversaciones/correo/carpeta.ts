import type { CorreoLeido } from './correo-leido';

// A QUÉ CARPETA VA EL CORREO DE UN CHAT CERRADO (doc 28 §78). Solo a una que
// ya existe en el buzón: si no hay dónde, se queda en la bandeja. Nunca a
// «Archivo» ni a eliminados.

export type Tema =
  | 'cabana'
  | 'empresa'
  | 'institucion'
  | 'matrimonio'
  | 'celebracion'
  | 'spam';

const CASA = '@valledelsolquillon.cl';
/** Las del protocolo de correo de cada buzón (Felipe, 18 y 26-12-2026). En
 *  reservas@ las empresas se quedan siempre en la bandeja. */
const CARPETAS: Record<string, Partial<Record<Tema, string>>> = {
  [`reservas${CASA}`]: { cabana: 'Cabañas atendidas' },
  [`contacto${CASA}`]: {
    cabana: 'Cabañas',
    empresa: 'Clientes atendidos',
    institucion: 'Clientes atendidos',
    matrimonio: 'Evento particular',
    celebracion: 'Evento particular',
  },
  [`recepcion${CASA}`]: {
    cabana: 'Cabañas',
    empresa: 'Paseos y eventos',
    institucion: 'Paseos y eventos',
    matrimonio: 'Matrimonios',
    celebracion: 'Paseos y eventos',
  },
  [`camila${CASA}`]: {
    empresa: 'Eventos empresas',
    institucion: 'Paseos de curso',
  },
  'complejovalledelsol@gmail.com': {
    cabana: '1. Cabañas/Consultas',
    empresa: '2. Eventos/Empresas y paseos',
    institucion: '2. Eventos/Colegios e instituciones',
    matrimonio: '2. Eventos/Matrimonios',
    celebracion: '2. Eventos/Empresas y paseos',
    spam: '8. Avisos y publicidad/Publicidad',
  },
};
/** Otras donde la persona puede tener ya sus correos. */
const DE_SUS_CLIENTES: Record<string, string[]> = {
  [`contacto${CASA}`]: ['Abuelitos'],
  [`recepcion${CASA}`]: ['Joker', 'Agencias de turismo'],
  [`camila${CASA}`]: ['Graduaciones', 'Tour Operador'],
};
const CONFIRMADAS = '1. Cabañas/Reservas confirmadas';

const INSTITUCION =
  /colegio|liceo|escuela|licenciatura|graduaci[oó]n|paseo de curso|alumnos|universidad|municipal/i;
const MATRIMONIO = /matrimonio|\bboda\b|\bnovi[oa]s\b/i;
const CELEBRACION = /cumplea[nñ]os|bautizo|aniversario|celebraci[oó]n/i;
const EMPRESA =
  /empresa|jornada|capacitaci[oó]n|seminario|paseo|fin de a[nñ]o|orden de compra/i;
const CABANA = /caba[nñ]a|alojamiento|hosped|\d noches?\b|check-?in/i;
const LIBRES =
  /@(gmail|hotmail|outlook|yahoo|icloud|live|aol|gmx|proton(mail)?|mail)\./i;

/** Lo que se sabe de un chat cerrado para guardar su correo. */
export interface Cerrado {
  persona: string;
  asunto: string;
  /** Lo que escribió el cliente. */
  texto: string;
  motivo: string;
  tipoDeCliente: string | null;
  reservo: boolean;
}

/** `null`: no se entiende de qué era. */
export const temaDe = (c: Cerrado): Tema | null => {
  if (c.motivo === 'spam') return 'spam';
  if (c.reservo) return 'cabana';
  // El asunto dice más que el resto: ahí se mira primero.
  for (const t of [c.asunto, c.texto]) {
    if (MATRIMONIO.test(t)) return 'matrimonio';
    if (INSTITUCION.test(t)) return 'institucion';
    if (CELEBRACION.test(t)) return 'celebracion';
    if (CABANA.test(t) && LIBRES.test(c.persona)) return 'cabana';
    if (EMPRESA.test(t)) return 'empresa';
  }
  const tipo = c.tipoDeCliente ?? '';
  if (/colegio|universidad/i.test(tipo)) return 'institucion';
  if (tipo && !/particular|persona/i.test(tipo)) return 'empresa';
  if (!LIBRES.test(c.persona)) return 'empresa';
  return CABANA.test(`${c.asunto} ${c.texto}`) ? 'cabana' : null;
};

export const carpetaDe = (buzon: string, c: Cerrado): string | null => {
  const tema = temaDe(c);
  if (!tema) return null;
  if (tema === 'cabana' && c.reservo && buzon.endsWith('@gmail.com'))
    return CONFIRMADAS;
  return CARPETAS[buzon]?.[tema] ?? null;
};

/** Donde ya hay correos de esa persona, si es una carpeta de tema. Los
 *  clientes grandes de contacto@ tienen la suya en «Clientes». */
export const esDeTema = (buzon: string, carpeta: string): boolean =>
  Object.values(CARPETAS[buzon] ?? {}).includes(carpeta) ||
  !!DE_SUS_CLIENTES[buzon]?.includes(carpeta) ||
  (buzon === `contacto${CASA}` && carpeta.startsWith('Clientes/'));

/** A quién más se le contesta: los de afuera que iban en copia. Los que
 *  recibieron el mismo correo solo cuentan si son de la misma empresa: quien
 *  cotiza escribe a varios complejos a la vez. */
export const copiaDe = (
  c: CorreoLeido,
  para: string,
  deLaCasa: (d: string) => boolean,
  maquina: (d: string) => boolean,
): string[] => {
  const dominio = para.split('@')[1] ?? '';
  const colega = (d: string) => !LIBRES.test(d) && d.endsWith(`@${dominio}`);
  const juntos = [
    ...c.para.filter((d) => c.sentido === 'sale' || colega(d)),
    ...(c.copia ?? []),
    // Escribió otro del mismo hilo: tampoco se lo deja afuera.
    ...(c.sentido === 'entra' && !c.responderA ? [c.de] : []),
  ].map((d) => d.trim().toLowerCase());
  return [...new Set(juntos)].filter(
    (d) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d) &&
      d !== para.trim().toLowerCase() &&
      !deLaCasa(d) &&
      !maquina(d),
  );
};
