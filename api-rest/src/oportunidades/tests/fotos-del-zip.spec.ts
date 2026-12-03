import { armarFotos, MAX_BYTES_DE_IMAGEN } from '../analisis/comun';
import {
  type ArchivoParaValidar,
  loQueCabe,
} from '../analisis/el-zip-para-validar';

// DECISIÓN 159.2 DEL DOC 17 (02-12). Felipe: "el validador tiene que
// validar el ZIP, por lo que yo voy a subir". En la 3904-1133-COT26 las 12
// fotos del recinto no se abrían y la IA las juzgaba por sus nombres.

const archivo = (
  nombre: string,
  bytes = 400_000,
  que_es: ArchivoParaValidar['que_es'] = 'respaldo',
): ArchivoParaValidar => ({
  nombre,
  ruta: `c1/${nombre}`,
  bytes,
  donde: 'Compra ágil, dentro de «Fotos del recinto.pdf»',
  que_es,
  titulo: `Compra ágil / Fotos del recinto.pdf / respaldo: ${nombre}`,
});

describe('decisión 159.2: las fotos del ZIP se miran', () => {
  it('JPG, PNG y WEBP se leen; HEIC y las de más de 5 MB, no, con su motivo', () => {
    const { leibles, noLeidos } = loQueCabe([
      archivo('01 Salón.jpg'),
      archivo('02 Terraza.png'),
      archivo('03 Piscina.webp'),
      archivo('04 Cabaña.heic'),
      archivo('05 Grande.jpg', MAX_BYTES_DE_IMAGEN + 1),
    ]);
    expect(leibles.map((a) => a.nombre)).toEqual([
      '01 Salón.jpg',
      '02 Terraza.png',
      '03 Piscina.webp',
    ]);
    expect(noLeidos).toEqual([
      {
        nombre: '04 Cabaña.heic',
        motivo: 'es una foto HEIC: la IA no la abre; súbela en JPG',
      },
      {
        nombre: '05 Grande.jpg',
        motivo: 'la foto pesa más de 5 MB: súbela más liviana',
      },
    ]);
  });

  it('las fotos y los PDF comparten el tope de 22 MB del pedido', () => {
    const { noLeidos } = loQueCabe([
      archivo('Bases.pdf', 20 * 1024 * 1024, 'subido'),
      archivo('01 Salón.jpg', 3 * 1024 * 1024),
    ]);
    expect(noLeidos).toEqual([
      {
        nombre: '01 Salón.jpg',
        motivo: 'no cupo: los PDF y las fotos del ZIP pasan de 22 MB juntos',
      },
    ]);
  });

  it('cada foto va a la IA como imagen, con su título delante', async () => {
    const descargar = jest.fn((ruta: string) =>
      Promise.resolve(Buffer.from(`foto ${ruta}`)),
    );
    const { bloques, sinAbrir } = await armarFotos(
      [archivo('01 Salón.jpg')],
      descargar,
    );
    expect(sinAbrir).toEqual([]);
    expect(bloques).toEqual([
      {
        type: 'text',
        text: 'Foto: Compra ágil / Fotos del recinto.pdf / respaldo: 01 Salón.jpg',
      },
      {
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/jpeg',
          data: Buffer.from('foto c1/01 Salón.jpg').toString('base64'),
        },
      },
    ]);
  });
});
