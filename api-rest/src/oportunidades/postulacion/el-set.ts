import type { Origen } from '../adjuntos/adjuntos.repository';
import { sinExtension } from '../generacion/formularios';
import { NOMBRES_DE_DOCUMENTO } from '../oferente/nombres-de-documento';
import type { DocumentoDeEmpresa } from '../oferente/oferente.repository';
import { laCotizacionQueFalta } from './la-cotizacion-detallada';
import {
  type DocumentoDeLaSeccion4,
  fijaUnPlazo,
  type PedidoDeLaCarpeta,
  pedidosDeLaSeccion4,
} from './la-seccion-4';
import { lasFotosDelRecinto } from './las-fotos';
import { papelesSinFormato, sonFotos } from './los-papeles';
import {
  carpetaDeLaDeclaracion,
  cubierto,
  deLaOferta,
  deLaPropuesta,
  loQueFaltaDeLosPapeles,
} from './los-papeles-del-set';

// EL SET PARA MERCADO PÚBLICO (decisión 34 del doc 17, sprint I, 19-10).
// Felipe: "al momento de generar el set de documentos que tengo que subir
// al mercado público, debería descargarse y adjuntarse estos mismos
// documentos". Qué va en el ZIP, en qué carpeta y qué falta, SIN IA: se
// decide con lo que ya está (los archivos de «Mi postulación», el análisis
// de las bases y la carpeta de «Mi empresa»), para que salga igual cada vez.
//
// - De los anexos que hizo la IA, la última corrida, y de cada uno su
//   versión firmada si la hay. Van a la carpeta que dicen las bases
//   (`formularios[].se_entrega_en` del análisis); un Word con formularios
//   de dos partes va en las dos.
// - La propuesta técnica, la más nueva, en la técnica.
// - Lo que se subió a mano a «Mi postulación», todo.
// - De la carpeta de la empresa, solo lo que piden las bases (más es menos,
//   decisión 32), y no si las bases traen su formato como formulario.
// - Los respaldos de experiencia cuyo número aparece en los anexos o la
//   propuesta: los de la experiencia declarada (`conLosRespaldos`).
// - Los documentos generales para contratar (decisión 38, 19-10): e-RUT,
//   patente, no quiebra, estatutos y vigencia, en «4. Otros» cuando las
//   bases no los piden en otra parte.
// - Los respaldos de la patente (decisión 61, 20-10): el contrato de
//   arriendo o comodato de una patente de otro, y lo que lo valida, donde
//   va la patente y justo detrás.

export type Carpeta =
  | 'administrativa'
  | 'tecnica'
  | 'economica'
  | 'otros'
  | 'compra_agil';

/** Las tres partes donde el portal pide los anexos al ingresar la oferta,
 *  y una cuarta con lo general para contratar (Felipe, 19-10: "debería
 *  haber un cuarto que son otros... los generales de las licitaciones para
 *  contratar"). */
export const CARPETAS: Readonly<Record<Carpeta, string>> = {
  administrativa: '1. Administrativa',
  tecnica: '2. Técnica',
  economica: '3. Económica',
  otros: '4. Otros',
  // Decisión 118 (07-11): una compra ágil va en una sola carpeta.
  compra_agil: 'Compra ágil',
};

export type ArchivoDelSet = {
  id: number;
  nombre: string;
  ruta: string;
  bytes: number;
  seccion: 'bases' | 'postulacion';
  origen: Origen;
  viene_de: number | null;
  /** El trabajo de la IA que lo hizo (migración 129). */
  generacion_id: number | null;
  creado_en: string;
};

export type FormularioDeLasBases = {
  nombre: string;
  archivo: string;
  aplica: boolean;
  se_entrega_en: string;
};

export type DatosDelSet = {
  archivos: ArchivoDelSet[];
  formularios: FormularioDeLasBases[];
  requisitos: Array<{ que: string }>;
  /** El checklist de documentos del análisis (decisión 37), la sección 4
   *  «Lo que tienes que presentar»; un análisis anterior no lo trae. */
  documentos?: DocumentoDeLaSeccion4[];
  carpeta: DocumentoDeEmpresa[];
  /** Cuándo empezó cada trabajo de la IA, por su id. */
  inicioDe: ReadonlyMap<number, string>;
  /** Cuándo quedó lista la última oferta armada (decisión 33). */
  ofertaLista: string | null;
  /** El id de esa oferta: la cotización detallada se arma con ella
   *  (decisión 119) y, con otra más nueva, queda vieja. */
  ofertaId?: number | null;
  /** El precio de la última oferta armada y el de cada trabajo de anexos,
   *  por su id: lo firmado de la parte económica con otro precio se avisa
   *  (decisión 49). */
  precio?: number | null;
  precioDe?: ReadonlyMap<number, number | null>;
  /** Los respaldos de Post-venta que leyó la última corrida de los anexos
   *  (decisión 45): van igual que los de la carpeta, desde su evento. */
  postVenta?: Array<{
    numero: string;
    nombre: string;
    ruta: string;
    bytes: number;
  }>;
  /** AAAA-MM-DD: el cierre en Chile (o hoy), contra el que se vence. */
  corte: string;
  /** ¿Es una compra ágil? Entonces de «Mi empresa» va solo lo que piden
   *  las bases: sin «4. Otros» (decisión 118). */
  compraAgil?: boolean;
  /** El tipo de cada trabajo de la IA, por su id (decisión 119, parte 3b):
   *  la cotización y las declaraciones nacen de la oferta, y la propuesta
   *  de su trabajo, aunque lleven el nombre que les dan las bases. */
  tipoDe?: ReadonlyMap<number, string>;
};

/** Lo que el armado del ZIP sabe de una pieza sin leerla (decisión 159.1,
 *  02-12): cada aviso con su tipo, para que «Validar todo» no lo adivine
 *  por el texto. «con sus 10 respaldos adentro» es información: en la
 *  23433 salía como «Corregir» y bajaba a rojo el Formulario N°3. */
export type HechoDelArmado = {
  tipo:
    | 'sin_firma'
    | 'vencido'
    | 'otro_precio'
    | 'antes_de_la_oferta'
    /** Información, no un problema: nunca cambia el veredicto. */
    | 'respaldos_adentro';
  texto: string;
};

/** El `aviso` que se lee en «Ver qué lleva»: los hechos, en una línea. */
export const avisoDe = (
  hechos: ReadonlyArray<HechoDelArmado>,
): string | null =>
  hechos.length > 0 ? hechos.map((h) => h.texto).join(' · ') : null;

export type PiezaDelSet = {
  nombre: string;
  ruta: string;
  bytes: number;
  carpetas: Carpeta[];
  /** Una carpeta dentro de la carpeta (los respaldos van juntos). */
  subcarpeta?: string;
  que_es:
    | 'formulario'
    | 'propuesta'
    | 'cotizacion'
    /** Una declaración del motor en el formato de la casa (parte 3b). */
    | 'declaracion'
    | 'subido'
    | 'documento'
    | 'respaldo';
  /** Para leer («Ver qué lleva»): `avisoDe(hechos)`. «Validar todo» usa
   *  `hechos`, nunca este texto. */
  aviso: string | null;
  hechos?: HechoDelArmado[];
  /** El Word del que se lee el texto (los números de los respaldos): el
   *  firmado se sube en PDF, pero dice lo mismo que su Word. */
  texto?: { ruta: string; nombre: string };
  /** Los respaldos que van DENTRO de este PDF, detrás del anexo (19-10;
   *  Felipe: "un solo PDF, un solo documento con los respaldos"). */
  adjuntos?: Array<{ nombre: string; ruta: string; bytes: number }>;
  /** Decisión 152: la carpeta de lo que no se pudo pegar (por omisión,
   *  «Respaldos de experiencia»). Sin `ruta`, el PDF parte en blanco. */
  aparteEn?: string;
};

export type ElSet = { piezas: PiezaDelSet[]; faltan: string[] };

export const normalizar = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .trim();

/** «Anexo N°3», «Formulario 2», «ANEXO Nº 1»: su clase y su número. */
const numeroDe = (t: string): string | null => {
  const m = /\b(anexo|formulario|formato)\s*(?:n\s*[°º.o]*\s*)?(\d+)/.exec(
    normalizar(t),
  );
  return m ? `${m[1]} ${m[2]}` : null;
};

/** El nombre sin extensión, sin « - lleno» ni « - firmado» y sin signos. */
const nucleo = (t: string): string =>
  normalizar(sinExtension(t))
    .replace(/ - (lleno|firmado)$/, '')
    .replace(/[^a-z0-9°º ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** ¿Este archivo es ese formulario? Por su número si los dos lo tienen; si
 *  no, porque un nombre contiene al otro. */
export const mismoFormulario = (formulario: string, archivo: string) => {
  const a = numeroDe(formulario);
  const b = numeroDe(archivo);
  if (a && b) return a === b;
  const f = nucleo(formulario);
  const n = nucleo(archivo);
  return f.length >= 6 && n.length >= 6 && (n.includes(f) || f.includes(n));
};

const mismoArchivo = (a: string, b: string) =>
  a.trim() !== '' && nucleo(a) === nucleo(b);

/** El mismo documento con otro nombre: «d2_Declaracion_de_uso_de_patente»
 *  y «Declaración de uso de patente». */
const parecidos = (a: string, b: string) => {
  const x = nucleo(a);
  const y = nucleo(b);
  return x.length >= 6 && y.length >= 6 && (x.includes(y) || y.includes(x));
};

const carpetaDe = (seEntregaEn: string): Carpeta =>
  seEntregaEn === 'tecnica' || seEntregaEn === 'economica'
    ? seEntregaEn
    : 'administrativa';

/** Sin formulario que lo diga, la carpeta por el nombre. */
const carpetaPorNombre = (nombre: string): Carpeta => {
  const n = normalizar(nombre);
  if (/econom|precio|cotizacion/.test(n)) return 'economica';
  if (/tecnic|propuesta|experiencia/.test(n)) return 'tecnica';
  return 'administrativa';
};

const sinRepetir = <T>(xs: T[]): T[] => [...new Set(xs)];

const fechaCorta = (iso: string) =>
  iso.slice(0, 10).split('-').reverse().join('-');

/** Cómo se reconoce cada tipo de la carpeta de la empresa en lo que piden
 *  las bases (o en el nombre de un archivo). */
const PATRONES: Readonly<Record<string, RegExp>> = {
  patente: /patente/,
  inicio_actividades: /inicio de actividades|iniciacion de actividades/,
  programa_integridad: /programa de integridad/,
  f30: /\bf ?-?30\b|antecedentes laborales|obligaciones laborales/,
  vigencia:
    /certificado de vigencia|vigencia de la (sociedad|empresa|persona juridica)/,
  resolucion_sanitaria: /resolucion sanitaria|autorizacion sanitaria/,
  dj_trabajadores:
    /declaracion jurada (simple )?de (los )?trabajadores|nomina de (los )?trabajadores/,
  erut: /\be ?-?rut\b|rut electronico/,
  no_quiebra: /quiebra|procedimiento concursal|boletin concursal/,
  estatutos:
    /estatutos?\b|escritura de constitucion|constitucion de (la )?sociedad/,
  tgr: /tesoreria|\btgr\b|deuda fiscal|certificado de deuda/,
  dicom:
    /dicom|equifax|informe comercial|antecedentes comerciales|boletin comercial/,
};

/** El tipo de «Mi empresa» de lo que respalda una patente que no es
 *  propia (decisión 61): el contrato de arriendo o comodato, el dictamen. */
export const TIPO_RESPALDO_PATENTE = 'respaldo_patente';

const conSuPatron = (tipo: string): [tipo: string, patron: RegExp] => [
  tipo,
  PATRONES[tipo],
];

/** Lo que las bases piden de la carpeta de la empresa, por tipo: si lo
 *  piden, va en la administrativa (o falta). */
const LO_QUE_PIDEN: ReadonlyArray<[tipo: string, patron: RegExp]> = [
  'patente',
  'inicio_actividades',
  'programa_integridad',
  'f30',
  'vigencia',
  'resolucion_sanitaria',
  'dj_trabajadores',
].map(conSuPatron);

/** Lo general para contratar (decisión 38): en «4. Otros», salvo lo que
 *  las bases ya piden en la administrativa (la patente, la vigencia). El
 *  e-RUT, la no quiebra y los estatutos van siempre ahí: las bases suelen
 *  nombrarlos dentro de una declaración jurada, y pedirlos sería una falsa
 *  alarma. */
const GENERALES: ReadonlyArray<[tipo: string, patron: RegExp]> = [
  'erut',
  'patente',
  'no_quiebra',
  'estatutos',
  'vigencia',
].map(conSuPatron);

/** Un tipo de «Mi empresa» por el nombre de lo que piden las bases. */
const tipoPorElNombre = (nombre: string): string | null =>
  Object.entries(PATRONES).find(([, p]) => p.test(normalizar(nombre)))?.[0] ??
  null;

/** Lo que las bases piden de «Mi empresa» con la oferta: desde la decisión
 *  90, la sección 4 del análisis (`la-seccion-4.ts`). Un análisis de antes,
 *  sin ella, sigue con los nombres de los requisitos, en la administrativa. */
const loQuePidenDeLaCarpeta = (
  d: DatosDelSet,
  loPiden: (patron: RegExp) => boolean,
): PedidoDeLaCarpeta[] =>
  pedidosDeLaSeccion4(
    d.documentos ?? [],
    tipoPorElNombre,
    TIPO_RESPALDO_PATENTE,
  ) ??
  LO_QUE_PIDEN.filter(([, patron]) => loPiden(patron)).map(([tipo]) => ({
    tipo,
    carpeta: 'administrativa',
    condicion: '',
    obligatorio: true,
  }));

const PROPUESTA = /propuesta tecnica|oferta tecnica/;

const masNuevo = <T extends { creado_en: string }>(xs: T[]): T | undefined =>
  [...xs].sort((a, b) => b.creado_en.localeCompare(a.creado_en))[0];

/** De un archivo del comprador, la versión vigente de cada formulario: la
 *  más nueva de cada número, aunque vengan de corridas distintas («Volver a
 *  armar», decisión 49: lo firmado no se rehace). Un Word lleno entero (de
 *  antes, sin número) vale solo si es más nuevo que todos los separados. */
const vigentesDelArchivo = (
  grupo: ArchivoDelSet[],
  formularios: readonly FormularioDeLasBases[] = [],
): ArchivoDelSet[] => {
  const porNumero = new Map<string, ArchivoDelSet>();
  const enteros: ArchivoDelSet[] = [];
  for (const g of grupo) {
    // Sin número en el nombre («Formulario Técnico», «Formulario Oferta
    // Económica»), cada uno se reconoce por su formulario de las bases; un
    // firmado que no calza con ninguno va igual, por su nombre. Antes se
    // tomaban por un Word lleno entero y quedaba solo el más nuevo (01-12,
    // 4364-621-COT26: el ZIP dejó fuera el Técnico y la Oferta Económica
    // firmados). Lo firmado nunca se bota.
    const suFormulario = formularios.find((f) =>
      mismoFormulario(f.nombre, g.nombre),
    );
    const n =
      numeroDe(g.nombre) ??
      (suFormulario ? `formulario ${nucleo(suFormulario.nombre)}` : null) ??
      (g.origen === 'firmado' ? `firmado ${nucleo(g.nombre)}` : null);
    if (!n) {
      enteros.push(g);
      continue;
    }
    const antes = porNumero.get(n);
    if (!antes || g.creado_en > antes.creado_en) porNumero.set(n, g);
  }
  const separados = [...porNumero.values()].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
  );
  const entero = masNuevo(enteros);
  if (entero && separados.every((s) => s.creado_en < entero.creado_en)) {
    return [entero, ...separados.filter((s) => s.origen === 'firmado')];
  }
  return separados.length > 0 ? separados : entero ? [entero] : [];
};

/** Qué va y qué falta, sin los respaldos (esos necesitan leer los Word:
 *  `conLosRespaldos`). */
export function armarElSet(d: DatosDelSet): ElSet {
  const piezas: PiezaDelSet[] = [];
  const faltan: string[] = [];
  const formularios = d.formularios.filter((f) => f.aplica);
  const cubiertos = new Set<FormularioDeLasBases>();
  const bases = d.archivos.filter((a) => a.seccion === 'bases');
  const postulacion = d.archivos.filter((a) => a.seccion === 'postulacion');

  // De cada archivo del comprador, la versión vigente de cada formulario
  // (de un PDF salen varios Word en la misma corrida; desde la decisión 49
  // pueden venir de corridas distintas); la propuesta, la más nueva.
  // Desde la decisión 58 el Word firmado se borra: su PDF firmado queda
  // SOLO, con el archivo del comprador de su Word (o ninguno: la propuesta)
  // y la corrida que lo hizo, y cuenta como un documento de la IA firmado.
  const conWord = new Set(
    postulacion.filter((a) => a.origen !== 'firmado').map((a) => a.id),
  );
  const solo = (a: ArchivoDelSet) =>
    a.origen === 'firmado' && !conWord.has(a.viene_de ?? -1);
  const generados = postulacion.filter(
    (a) => a.origen === 'generado' || solo(a),
  );
  const firmadoDe = (id: number) =>
    masNuevo(
      postulacion.filter((a) => a.origen === 'firmado' && a.viene_de === id),
    );
  const grupos = new Map<string, ArchivoDelSet[]>();
  for (const g of generados) {
    // La cotización detallada del motor (decisión 119) va aparte: no es la
    // propuesta, aunque tampoco venga de un archivo del comprador. Desde la
    // parte 3b, cada declaración también, y todo se reconoce por su trabajo.
    const clave =
      g.viene_de !== null
        ? String(g.viene_de)
        : (deLaOferta(g, d.tipoDe) ??
          (!solo(g) ||
          deLaPropuesta(g, d.tipoDe) ||
          PROPUESTA.test(normalizar(g.nombre))
            ? 'propuesta'
            : `solo-${g.id}`));
    grupos.set(clave, [...(grupos.get(clave) ?? []), g]);
  }
  const sinFormato = papelesSinFormato({
    documentos: d.documentos ?? [],
    formularios: d.formularios,
  });
  // La propuesta técnica propia va siempre que exista, también junto al
  // formulario técnico del comprador: nunca se descarta ninguna de las dos
  // (01-12, Felipe, tras la 4364-621-COT26).
  for (const [clave, grupo] of grupos) {
    const ultimo = masNuevo(grupo) as ArchivoDelSet;
    const delMotor = clave === 'cotizacion' || clave.startsWith('declaracion-');
    const vigentes =
      clave === 'propuesta' ||
      delMotor ||
      clave.startsWith('solo-') ||
      ultimo.generacion_id === null
        ? [ultimo]
        : vigentesDelArchivo(grupo, formularios);
    for (const g of vigentes) {
      const firmado = g.origen === 'firmado' ? g : firmadoDe(g.id);
      const usado = firmado ?? g;
      const inicio = g.generacion_id ? d.inicioDe.get(g.generacion_id) : null;
      // Lo firmado no se rehace al volver a armar (decisión 49): no queda
      // viejo, salvo por el precio (abajo, con su carpeta).
      // La cotización detallada nace de su oferta: queda vieja solo si hay
      // otra oferta más nueva.
      const viejo =
        !firmado &&
        (delMotor
          ? Boolean(
              d.ofertaId && g.generacion_id && g.generacion_id !== d.ofertaId,
            )
          : Boolean(inicio && d.ofertaLista && inicio < d.ofertaLista));
      const hechos: HechoDelArmado[] = [];
      if (!firmado) hechos.push({ tipo: 'sin_firma', texto: 'sin firma' });
      if (viejo) {
        hechos.push({
          tipo: 'antes_de_la_oferta',
          texto: 'se hizo antes de la última oferta',
        });
      }
      if (!firmado) {
        faltan.push(
          `«${g.nombre}» va sin firma: usa «Firmar» si el formulario la pide.`,
        );
      }
      if (viejo) {
        faltan.push(
          `«${g.nombre}» se hizo antes de la última oferta: vuelve a generarlo.`,
        );
      }

      let carpetas: Carpeta[];
      if (clave === 'propuesta') {
        carpetas = ['tecnica'];
      } else if (clave === 'cotizacion') {
        carpetas = ['economica'];
      } else if (clave.startsWith('declaracion-')) {
        carpetas = [carpetaDeLaDeclaracion(g.nombre, sinFormato)];
      } else {
        const delComprador = bases.find((b) => b.id === g.viene_de);
        const suyos = delComprador
          ? formularios.filter((f) =>
              mismoArchivo(f.archivo, delComprador.nombre),
            )
          : [];
        // Sin su archivo del comprador (un firmado de un Word subido a
        // mano), el formulario se reconoce solo por su nombre.
        const porNombre = delComprador
          ? []
          : formularios.filter((f) => mismoFormulario(f.nombre, g.nombre));
        // Desde el 19-10 sale un Word por formulario (de un Word o de un
        // PDF del comprador): el suyo, por el nombre; si no se reconoce, se
        // le cree que trae todos. Un Word de antes, lleno entero, los trae
        // todos.
        const propios = suyos.filter((f) =>
          mismoFormulario(f.nombre, g.nombre),
        );
        const dePdf = /\.pdf$/i.test(delComprador?.nombre ?? '');
        const separado = dePdf || vigentes.length > 1;
        const cubre = !delComprador
          ? porNombre
          : separado && propios.length > 0
            ? propios
            : suyos;
        cubre.forEach((f) => cubiertos.add(f));
        carpetas = sinRepetir(cubre.map((f) => carpetaDe(f.se_entrega_en)));
        if (carpetas.length === 0) carpetas = [carpetaPorNombre(g.nombre)];
      }
      const suPrecio =
        g.generacion_id !== null ? d.precioDe?.get(g.generacion_id) : null;
      if (
        firmado &&
        carpetas.includes('economica') &&
        suPrecio &&
        d.precio &&
        suPrecio !== d.precio
      ) {
        hechos.push({ tipo: 'otro_precio', texto: 'firmado con otro precio' });
        faltan.push(
          `«${firmado.nombre}» está firmado con otro precio: bórralo y vuelve a armar la postulación.`,
        );
      }
      piezas.push({
        nombre: usado.nombre,
        ruta: usado.ruta,
        bytes: usado.bytes,
        carpetas,
        que_es:
          clave === 'propuesta'
            ? 'propuesta'
            : clave === 'cotizacion'
              ? 'cotizacion'
              : clave.startsWith('declaracion-')
                ? 'declaracion'
                : 'formulario',
        aviso: avisoDe(hechos),
        hechos,
        texto: { ruta: g.ruta, nombre: g.nombre },
      });
    }
  }

  const pedidos = d.requisitos.map((r) => normalizar(r.que));
  const loPiden = (patron: RegExp) => pedidos.some((p) => patron.test(p));
  const deLaCarpeta = loQuePidenDeLaCarpeta(d, loPiden);
  // Un formulario de «Mi empresa» que no trajo su formato (el «Anexo N°2
  // Programa de integridad» sin archivo) se cumple con lo de la carpeta.
  for (const p of sinFormato) {
    const tipo = p.quien || !p.formulario ? null : tipoPorElNombre(p.nombre);
    if (!tipo || deLaCarpeta.some((x) => x.tipo === tipo)) continue;
    deLaCarpeta.push({
      tipo,
      carpeta: p.parte === 'otra' ? 'otros' : p.parte,
      condicion: p.condicion,
      obligatorio: p.obligatorio,
    });
  }
  /** Ya va en otra parte del ZIP porque las bases lo piden. */
  const yaLoPiden = (tipo: string) => deLaCarpeta.some((x) => x.tipo === tipo);
  /** Un documento general que no va en otra parte: «4. Otros». */
  const generalNoPedido = (nombre: string) =>
    GENERALES.some(
      ([tipo, patron]) => patron.test(normalizar(nombre)) && !yaLoPiden(tipo),
    );

  // Lo subido a mano: todo (firmado, si se firmó aquí), en la carpeta de su
  // formulario si se reconoce.
  const subidos = postulacion.filter((a) => a.origen === 'subido');
  for (const s of subidos) {
    const suyos = formularios.filter((f) =>
      mismoFormulario(f.nombre, s.nombre),
    );
    suyos.forEach((f) => cubiertos.add(f));
    const carpetas = sinRepetir(suyos.map((f) => carpetaDe(f.se_entrega_en)));
    const usado = firmadoDe(s.id) ?? s;
    piezas.push({
      nombre: usado.nombre,
      ruta: usado.ruta,
      bytes: usado.bytes,
      carpetas:
        carpetas.length > 0
          ? carpetas
          : generalNoPedido(s.nombre)
            ? ['otros']
            : [carpetaPorNombre(s.nombre)],
      que_es: 'subido',
      aviso: null,
      texto: { ruta: s.ruta, nombre: s.nombre },
    });
  }

  // Las fotos del recinto de «Mi empresa», si las bases piden fotos
  // (decisión 143).
  const fotos = lasFotosDelRecinto({ ...d, subidos });
  piezas.push(...fotos);

  // Lo que las bases piden sin formato (decisión 119, parte 3b): lo cubre
  // la pieza que lo hace (la cotización, la propuesta o la declaración); lo
  // del portal y lo que no aplica no se sube.
  const papelesQueFaltan = sinFormato.filter(
    (p) =>
      p.quien &&
      p.obligatorio &&
      !cubierto(p, piezas) &&
      !(fotos.length > 0 && sonFotos(p.nombre)),
  );
  for (const f of formularios) {
    if (cubiertos.has(f)) continue;
    if (!(f.archivo ?? 'sí').trim()) {
      const papel = sinFormato.find(
        (p) => normalizar(p.nombre) === normalizar(f.nombre),
      );
      // Lo de «Mi empresa» lo dice su carpeta, abajo.
      if (papel && !papel.quien && tipoPorElNombre(papel.nombre)) continue;
      if (papel?.quien) continue;
    }
    faltan.push(
      (f.archivo ?? 'sí').trim()
        ? `Falta «${f.nombre}»: genéralo con «Generar anexos» o súbelo lleno a «Mi postulación».`
        : `Falta «${f.nombre}»: las bases no traen su formato; súbelo hecho a «Mi postulación».`,
    );
  }
  faltan.push(...loQueFaltaDeLosPapeles(papelesQueFaltan));

  // Un formulario sin su formato no lo llena nadie: no cuenta.
  const enUnFormulario = (patron: RegExp) =>
    formularios.some(
      (f) => (f.archivo ?? 'sí').trim() && patron.test(normalizar(f.nombre)),
    );
  if (
    !papelesQueFaltan.some((p) => p.quien?.quien === 'propuesta') &&
    pedidos.some((p) => PROPUESTA.test(p)) &&
    !enUnFormulario(PROPUESTA) &&
    !piezas.some(
      (p) =>
        p.que_es === 'propuesta' ||
        (p.que_es === 'subido' && /propuesta/.test(normalizar(p.nombre))),
    )
  ) {
    faltan.push(
      'Falta la propuesta técnica: créala con «Crear propuesta técnica».',
    );
  }
  // La cotización que piden las bases (decisión 119).
  const sinCotizacion = laCotizacionQueFalta(
    d.documentos ?? [],
    piezas,
    d.formularios,
  );
  if (sinCotizacion) faltan.push(sinCotizacion);

  // De la carpeta de la empresa, lo que piden las bases y nada más.
  for (const { tipo, carpeta, condicion, obligatorio } of deLaCarpeta) {
    const patron = PATRONES[tipo];
    if (patron && enUnFormulario(patron)) continue;
    if (patron && subidos.some((s) => patron.test(normalizar(s.nombre)))) {
      continue;
    }
    const nombre = NOMBRES_DE_DOCUMENTO[tipo] ?? tipo;
    const doc = masNuevo(d.carpeta.filter((x) => x.tipo === tipo));
    if (!doc) {
      if (obligatorio) {
        faltan.push(
          `Las bases piden «${nombre}» y no está en tu carpeta: súbelo en «Mi empresa».`,
        );
      }
      continue;
    }
    // Si las bases fijan un plazo desde la emisión, manda ese plazo y no la
    // fecha que anotó la empresa: lo revisa «Validar todo» con la fecha del
    // documento (decisión 90).
    const vencido =
      !fijaUnPlazo(condicion) && Boolean(doc.vence && doc.vence < d.corte);
    if (vencido) {
      faltan.push(
        `«${nombre}» venció el ${fechaCorta(doc.vence as string)}: súbelo renovado en «Mi empresa».`,
      );
    }
    piezas.push({
      nombre: doc.nombre,
      ruta: doc.ruta,
      bytes: doc.bytes,
      carpetas: [carpeta],
      que_es: 'documento',
      aviso: vencido ? `vencido el ${fechaCorta(doc.vence as string)}` : null,
      hechos: vencido
        ? [
            {
              tipo: 'vencido',
              texto: `vencido el ${fechaCorta(doc.vence as string)}`,
            },
          ]
        : [],
    });
  }

  // Lo general para contratar que las bases no piden en otra parte, en
  // «4. Otros» (decisión 38). Lo que no está en la carpeta se dice una vez.
  // Lo que falta se avisa solo si las bases lo nombran, en sus requisitos
  // o en su checklist (Felipe, 19-10: "los estatutos parece que no los
  // piden... la escritura tampoco").
  const nombrados = [
    ...pedidos,
    ...(d.documentos ?? []).map((x) => normalizar(x.nombre)),
  ];
  const sinSubir: string[] = [];
  // Decisión 118 (07-11): en una compra ágil, solo lo que piden las bases.
  // Felipe, con la 2705-1740-COT26, que pedía solo la cotización detallada y
  // llevaba siete documentos de «Mi empresa» en «4. Otros»: "solo trajera lo
  // que piden las bases... la declaración de uso de patentes solamente
  // cuando piden patentes... hay que responder lo justo y necesario, nada
  // más". Sin la patente en el set, sus respaldos tampoco van (abajo).
  const generales = d.compraAgil ? [] : GENERALES;
  for (const [tipo, patron] of generales) {
    if (yaLoPiden(tipo) || enUnFormulario(patron)) continue;
    if (subidos.some((s) => patron.test(normalizar(s.nombre)))) continue;
    const nombre = NOMBRES_DE_DOCUMENTO[tipo] ?? tipo;
    const doc = masNuevo(d.carpeta.filter((x) => x.tipo === tipo));
    if (!doc) {
      if (nombrados.some((t) => patron.test(t))) sinSubir.push(`«${nombre}»`);
      continue;
    }
    const vencido = Boolean(doc.vence && doc.vence < d.corte);
    if (vencido) {
      faltan.push(
        `«${nombre}» venció el ${fechaCorta(doc.vence as string)}: súbelo renovado en «Mi empresa».`,
      );
    }
    piezas.push({
      nombre: doc.nombre,
      ruta: doc.ruta,
      bytes: doc.bytes,
      carpetas: ['otros'],
      que_es: 'documento',
      aviso: vencido ? `vencido el ${fechaCorta(doc.vence as string)}` : null,
      hechos: vencido
        ? [
            {
              tipo: 'vencido',
              texto: `vencido el ${fechaCorta(doc.vence as string)}`,
            },
          ]
        : [],
    });
  }
  if (sinSubir.length > 0) {
    faltan.push(
      `Para contratar te pueden pedir ${sinSubir.join(', ')}: súbelos en «Mi empresa» y van en «4. Otros».`,
    );
  }

  // Los respaldos de la patente (decisión 61, 20-10; Felipe: "acabo de
  // subir el contrato de arriendo de patente, ¿puedes dejar por defecto que
  // siempre me lo pase en el zip?"). Donde va la patente (de la carpeta o
  // subida a mano), van ellos, justo detrás: una patente a nombre de otro,
  // sola, es la que Quillón dejó fuera en 2025. Sin patente en el set, no
  // van; lo ya subido a mano con el mismo nombre no se repite.
  const respaldosDeLaPatente = d.carpeta.filter(
    (x) => x.tipo === TIPO_RESPALDO_PATENTE,
  );
  const patentes = new Set(
    d.carpeta.filter((x) => x.tipo === 'patente').map((x) => x.ruta),
  );
  const esLaPatente = (p: PiezaDelSet) =>
    (p.que_es === 'documento' && patentes.has(p.ruta)) ||
    (p.que_es === 'subido' && PATRONES.patente.test(normalizar(p.nombre)));
  const ultima = piezas.findLastIndex(esLaPatente);
  if (respaldosDeLaPatente.length > 0 && ultima >= 0) {
    const carpetas = sinRepetir(
      piezas.filter(esLaPatente).flatMap((p) => p.carpetas),
    );
    const subidosEnElSet = piezas.filter((p) => p.que_es === 'subido');
    const detras: PiezaDelSet[] = [];
    for (const r of respaldosDeLaPatente) {
      if (subidosEnElSet.some((s) => parecidos(s.nombre, r.nombre))) continue;
      const vencido = Boolean(r.vence && r.vence < d.corte);
      if (vencido) {
        faltan.push(
          `«${r.nombre}» venció el ${fechaCorta(r.vence as string)}: súbelo renovado en «Mi empresa».`,
        );
      }
      detras.push({
        nombre: r.nombre,
        ruta: r.ruta,
        bytes: r.bytes,
        carpetas,
        que_es: 'documento',
        aviso: vencido ? `vencido el ${fechaCorta(r.vence as string)}` : null,
        hechos: vencido
          ? [
              {
                tipo: 'vencido',
                texto: `vencido el ${fechaCorta(r.vence as string)}`,
              },
            ]
          : [],
      });
    }
    piezas.splice(ultima + 1, 0, ...detras);
  }

  return { piezas, faltan };
}

/** Dónde va cada pieza dentro del ZIP (una ruta por carpeta), sin nombres
 *  repetidos en una misma carpeta. */
/** Cuántos archivos lleva el ZIP, como los sube la empresa al portal
 *  (02-12, Felipe: "poner 15 documentos"): los respaldos van dentro del PDF
 *  de su anexo y no se cuentan aparte; un anexo que va en dos carpetas, dos
 *  veces. Es la misma cuenta de `rutasEnElZip`, una ruta por archivo. */
export const archivosEnElZip = (
  piezas: ReadonlyArray<Pick<PiezaDelSet, 'carpetas'>>,
): number => piezas.reduce((n, p) => n + p.carpetas.length, 0);

export function rutasEnElZip(piezas: PiezaDelSet[]): string[][] {
  const usadas = new Set<string>();
  return piezas.map((p) =>
    p.carpetas.map((c) => {
      const base = [CARPETAS[c], p.subcarpeta].filter(Boolean).join('/');
      const nombre = p.nombre.replace(/[\\/]/g, '-');
      let ruta = `${base}/${nombre}`;
      for (let i = 2; usadas.has(ruta.toLowerCase()); i++) {
        ruta = `${base}/${sinExtension(nombre)} (${i})${nombre.slice(sinExtension(nombre).length)}`;
      }
      usadas.add(ruta.toLowerCase());
      return ruta;
    }),
  );
}
