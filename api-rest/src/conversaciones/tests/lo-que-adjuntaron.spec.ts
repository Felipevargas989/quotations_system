import { PDFDocument } from 'pdf-lib';
import type { Mensaje } from '../conversaciones.repository';
import {
  conSusArchivos,
  cualesLeer,
  leerArchivos,
  loPrivadoQueSale,
} from '../sugerencias/lo-que-adjuntaron';
import { conversacionParaBelia } from '../sugerencias/lo-que-sugiere';

/** LO QUE LEE BELA DEL CHAT (doc 28 §89): que siga el hilo sin gastar de más
 *  ni contarle al cliente lo que es de la casa. */
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const m = (
  ruta: string | null,
  o: Partial<Mensaje> = {},
  tipo = 'image',
): Mensaje => ({
  id: 1,
  sentido: 'sale',
  autor: 'persona',
  autor_nombre: 'Felipe',
  texto: null,
  adjuntos: [{ tipo, url: null, ruta }] as Mensaje['adjuntos'],
  estado: 'enviado',
  error: null,
  enviado_en: '2026-12-26T22:32:37Z',
  ...o,
});
const pdf = async (paginas: number) => {
  const d = await PDFDocument.create();
  for (let i = 0; i < paginas; i++) d.addPage();
  return Buffer.from(await d.save());
};

describe('cuáles lee', () => {
  it('los 3 últimos del cliente o de una persona', () => {
    expect(cualesLeer(['a', 'b', 'c', 'd'].map((r) => m(r)))).toEqual([
      'b',
      'c',
      'd',
    ]);
  });

  it.each([
    ['lo que mandó Bela', m('a', { autor: 'belia' })],
    ['lo que no salió', m('a', { estado: 'fallo' })],
    ['un sticker', m('a', {}, 'sticker')],
    ['lo que no se copió', m(null)],
  ])('no lee %s', (_que, uno) => {
    expect(cualesLeer([uno])).toEqual([]);
  });

  it('ni lo de hace mucho', () => {
    const nuevos = Array.from({ length: 20 }, () => m(null));
    expect(cualesLeer([m('vieja'), ...nuevos])).toEqual([]);
  });
});

describe('cómo los lee', () => {
  it('la foto y el PDF corto van; el largo, el pesado y el que no se abre no', async () => {
    const de: Record<string, Buffer> = {
      foto: JPG,
      corto: await pdf(2),
    };
    const bajar = (r: string) =>
      de[r] ? Promise.resolve(de[r]) : Promise.reject(new Error('no está'));
    const si = await leerArchivos([m('foto'), m('corto'), m('nada')], bajar);
    expect(si.map((a) => [a.ruta, a.bloque.type])).toEqual([
      ['foto', 'image'],
      ['corto', 'document'],
    ]);
    const largo = await pdf(6);
    const pesada = Buffer.concat([JPG, Buffer.alloc(4 * 1024 * 1024)]);
    for (const b of [largo, pesada, Buffer.from('hola')])
      expect(await leerArchivos([m('x')], () => Promise.resolve(b))).toEqual(
        [],
      );
  });

  it('el mensaje dice qué número es, y el que no va queda sin número', async () => {
    const mensajes = [m('vieja'), m('foto')];
    const leidos = await leerArchivos(mensajes, (r) =>
      r === 'foto' ? Promise.resolve(JPG) : Promise.reject(new Error('no')),
    );
    const texto = conversacionParaBelia(
      mensajes,
      {},
      undefined,
      leidos.map((a) => a.ruta),
    );
    expect(texto).toContain('[mandó: foto]');
    expect(texto).toContain('[mandó: foto, archivo 1]');
    expect(conSusArchivos(texto, leidos)).toHaveLength(3);
    expect(conSusArchivos(texto, [])).toBe(texto);
  });
});

describe('lo de la casa no sale', () => {
  const NOTA =
    'Se le devolvió la plata porque Camila borró la reserva por error';
  it.each([
    ['copia la nota', 'Camila borró la reserva por error, disculpe.', []],
    [
      'la copia larga',
      'Se le devolvio la plata porque Camila borró la reserva.',
      ['repite una nota interna'],
    ],
    ['un RUT', 'Va a la cuenta de 12.345.678-5.', ['lleva un RUT']],
    ['normal', 'Qué bueno que ya le llegó. Gracias por avisarnos.', []],
  ])('%s', (_que, texto, avisos) => {
    expect(loPrivadoQueSale(texto, [NOTA], 'lo que sabe')).toEqual(avisos);
  });
});
