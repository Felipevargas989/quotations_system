import { createHash } from 'crypto';
import { archivoDelZip, nombresDelZip, textoDeDocx } from '../analisis/docx';

// LO QUE ENTREGA LA IA SE REVISA ANTES DE GUARDARSE (doc 17, sprint 3, paso
// 4): que sea un Word que se abre; el firmado, además, con el MISMO texto
// que el que se firmó y una imagen más (la firma). Desde el 19-10 la firma
// también entrega el PDF de cada documento (Felipe: "tiene que ser un solo
// documento tipo PDF, cosa que yo lo pueda descargar y subir"): se guarda
// solo si su Word firmado pasó la revisión, y el Word queda sin guardar.
// Aparte del servicio, que está en el tope de 800 líneas del portero.

/** Sin espacios: lo que importa es que no cambie ni una letra. */
const letras = (docx: Buffer): string | null =>
  textoDeDocx(docx)?.replace(/\s+/g, '') ?? null;

/** Las imágenes del Word, por su contenido (para decir cuál falta). */
const imagenes = (docx: Buffer): string[] =>
  (nombresDelZip(docx) ?? [])
    .filter((n) => n.startsWith('word/media/'))
    .map((n) =>
      createHash('sha1')
        .update(archivoDelZip(docx, n) ?? n)
        .digest('hex'),
    );

/** ¿El Word tiene dónde firmar? Sin IA: la palabra «firma» o «firmas» en
 *  su texto (no «firmado» ni «firmar», que salen en cualquier formulario).
 *  Decisión 160: si la dice, la IA no puede darlo por «sin lugar de
 *  firma». */
export const diceFirma = (docx: Buffer): boolean =>
  /\bfirmas?\b/i.test(textoDeDocx(docx) ?? '');

/** Por qué no trae la firma, en palabras (decisión 160, la 24557: tres
 *  «no trae la firma» seguidos en la ficha técnica). La regla es la misma
 *  de siempre (una imagen más que el original); esto solo dice qué pasó. */
const sinLaFirma = (antes: string[], hecho: string[]): string => {
  const nuevas = hecho.filter((h) => !antes.includes(h)).length;
  const perdidas = antes.filter((a) => !hecho.includes(a)).length;
  return nuevas > 0 && perdidas > 0
    ? 'la IA puso la firma en lugar de otra imagen del documento (el logo o un sello): vuelve a firmarlo'
    : 'la IA no le puso la imagen de la firma: vuelve a firmarlo';
};

/** Por qué no se guarda lo que entregó la IA; null = se guarda. */
export const problemaDelDocumento = (
  hecho: Buffer,
  antes?: Buffer,
): string | null => {
  const texto = letras(hecho);
  if (texto === null) return 'no es un Word que se pueda abrir';
  if (!antes) return null;
  if (texto !== letras(antes)) {
    return 'la IA cambió el texto además de firmar: se descartó';
  }
  const deAntes = imagenes(antes);
  const deAhora = imagenes(hecho);
  if (deAhora.length <= deAntes.length) return sinLaFirma(deAntes, deAhora);
  return null;
};

/** ¿Es un PDF? Lo convierte el taller desde el Word ya revisado. */
export const esPdf = (datos: Buffer): boolean =>
  datos.subarray(0, 5).toString('latin1') === '%PDF-';

/** Lo que se revisa de cada cosa que entrega la IA. `siPasa`: el PDF de un
 *  Word firmado se guarda solo si ese Word pasó la revisión. */
export const problemaDeLaSalida = (
  salida: { siPasa?: string; sinLugarDeFirma?: true },
  hecho: Buffer,
  antes: Buffer | undefined,
  pasaron: ReadonlySet<string>,
): string | null => {
  if (salida.sinLugarDeFirma) {
    if (!antes) return 'no se encontró el Word que se iba a firmar';
    if (diceFirma(antes)) {
      return 'la IA dice que no tiene dónde firmar, pero el formulario dice «firma»: ábrelo, revisa dónde va la firma y vuelve a firmarlo';
    }
    return esPdf(hecho) ? null : 'no es un PDF que se pueda abrir';
  }
  if (salida.siPasa === undefined) return problemaDelDocumento(hecho, antes);
  if (!pasaron.has(salida.siPasa)) {
    return 'su Word firmado no pasó la revisión: se descartó';
  }
  return esPdf(hecho) ? null : 'no es un PDF que se pueda abrir';
};

/** Por qué un trabajo terminó sin ningún documento, en palabras y con el
 *  paso que sigue (decisión 160: «mira el detalle» no llevaba a ninguna
 *  parte, porque la pantalla no muestra el detalle de un trabajo en error,
 *  y «La IA no entregó ningún documento» no decía qué hacer). */
export const porQueNoEntrego = (
  motivo: string | null,
  descartados: ReadonlyArray<{ nombre: string; motivo: string }>,
  noEntregados: ReadonlyArray<string> = [],
): string => {
  if (descartados.length > 0) {
    return descartados.map((d) => `«${d.nombre}»: ${d.motivo}.`).join(' ');
  }
  if (motivo === 'max_tokens' || motivo === 'pause_turn') {
    return 'El trabajo era muy largo y la IA no alcanzó a terminar: vuelve a intentar con menos documentos.';
  }
  if (motivo === 'refusal') return 'La IA no quiso hacer este trabajo.';
  if (noEntregados.length > 0) {
    return `La IA no entregó ${noEntregados.map((n) => `«${n}»`).join(', ')} y no dijo por qué: vuelve a intentarlo.`;
  }
  return 'La IA no entregó ningún documento: vuelve a intentarlo.';
};

/** Lo que se revisa de todo lo que entregó la IA (salió del servicio, que
 *  está en el tope de 800 líneas). De cada documento que se firma pueden
 *  venir su firmado (Word y PDF) o, si el formulario no tiene dónde
 *  firmar, su PDF «sin firma» (decisión 160): uno u otro, nunca los dos.
 *  El PDF de un Word firmado que no pasó no se anota aparte (lo dice su
 *  Word), y el nombre que se muestra es el del documento. */
export const revisarLasSalidas = <
  S extends {
    enElTaller: string;
    nombre: string;
    comparaCon?: string;
    siPasa?: string;
    sinLugarDeFirma?: true;
    enVezDe?: string;
    soloRevisar?: true;
  },
>(
  salidas: S[],
  entregados: ReadonlyArray<{ nombre: string; datos: Buffer }>,
  bajados: ReadonlyMap<string, Buffer>,
) => {
  const pasan: Array<{ salida: S; datos: Buffer }> = [];
  const descartados: Array<{ nombre: string; motivo: string }> = [];
  const noEntregados: string[] = [];
  const pasaron = new Set<string>();
  const llego = (n: string | undefined) =>
    n !== undefined && entregados.some((a) => a.nombre === n);
  for (const s of salidas) {
    const hecho = entregados.find((a) => a.nombre === s.enElTaller);
    if (s.enVezDe !== undefined) {
      // El PDF sin firma cuenta solo si su firmado no llegó o no pasó.
      if (!hecho || pasaron.has(s.enVezDe)) continue;
    } else if (s.siPasa !== undefined) {
      // El PDF de un Word que no pasó o no llegó: ya lo dice su Word.
      if (!pasaron.has(s.siPasa)) continue;
    }
    if (!hecho) {
      const enVez = salidas.find((o) => o.enVezDe === s.enElTaller);
      if (!llego(enVez?.enElTaller)) noEntregados.push(s.nombre);
      continue;
    }
    const problema = problemaDeLaSalida(
      s,
      hecho.datos,
      s.comparaCon ? bajados.get(s.comparaCon) : undefined,
      pasaron,
    );
    if (problema) {
      descartados.push({
        nombre: nombreDelDocumento(s.nombre),
        motivo: problema,
      });
      continue;
    }
    pasaron.add(s.enElTaller);
    pasan.push({ salida: s, datos: hecho.datos });
  }
  return { pasan, descartados, noEntregados };
};

/** «Ficha técnica - firmado.docx» → «Ficha técnica»: el documento, no el
 *  archivo que hizo la IA. */
const nombreDelDocumento = (nombre: string): string =>
  nombre.replace(/ - (firmado|sin firma)\.(docx|pdf)$/i, '');

/** Lo que se espera de la firma: de cada Word, su Word firmado (solo se
 *  revisa: que no cambió el texto y trae la firma) y su PDF, que es lo que
 *  se guarda y se sube a Mercado Público; o, si no tiene dónde firmar, su
 *  PDF sin firma (decisión 160). */
export const salidasDeLaFirma = (
  documentos: Array<{
    adjunto: { id: number; nombre: string };
    enElTaller: string;
  }>,
) =>
  documentos.flatMap((d) => {
    const base = d.adjunto.nombre
      .replace(/\.docx$/i, '')
      .replace(/ - lleno$/i, '');
    const word = `firmado_${d.adjunto.id}.docx`;
    return [
      {
        enElTaller: word,
        nombre: `${base} - firmado.docx`,
        origen: 'firmado' as const,
        viene_de: d.adjunto.id,
        comparaCon: d.enElTaller,
        soloRevisar: true as const,
      },
      {
        enElTaller: `firmado_${d.adjunto.id}.pdf`,
        nombre: `${base} - firmado.pdf`,
        origen: 'firmado' as const,
        viene_de: d.adjunto.id,
        siPasa: word,
      },
      // Decisión 160: el formulario que no tiene dónde firmar queda listo
      // igual, en PDF tal cual, con «sin firma: el formulario no la pide».
      {
        enElTaller: `sinfirma_${d.adjunto.id}.pdf`,
        nombre: `${base} - sin firma.pdf`,
        origen: 'firmado' as const,
        viene_de: d.adjunto.id,
        comparaCon: d.enElTaller,
        sinLugarDeFirma: true as const,
        enVezDe: word,
      },
    ];
  });
