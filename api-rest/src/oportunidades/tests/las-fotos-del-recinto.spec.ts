import { PDFDocument } from 'pdf-lib';
import type { DocumentoDeEmpresa } from '../oferente/oferente.repository';
import { armarElSet, type DatosDelSet } from '../postulacion/el-set';
import { lasFotosDelRecinto } from '../postulacion/las-fotos';
import { pdfEnBlanco, unirPdf } from '../postulacion/unir-pdf';

// LAS FOTOS DEL RECINTO DE «MI EMPRESA» VAN SOLAS AL ZIP (decisión 143,
// 01-12). Felipe: "las subo como documentos y me las carga en el zip?".

const foto = (id: number, nombre: string): DocumentoDeEmpresa => ({
  id,
  tipo: 'fotos_recinto',
  nombre,
  ruta: `c1/oferente/documentos/${id}`,
  tipo_archivo: 'image/jpeg',
  bytes: 200_000,
  vence: null,
  datos: null,
  creado_en: '2026-12-01T12:00:00.000Z',
  quien: null,
});

const CARPETA = [foto(2, 'Salón Cúpula.jpg'), foto(1, 'Piscina.jpg')];

const datos = (extra: Partial<DatosDelSet> = {}): DatosDelSet => ({
  archivos: [],
  formularios: [],
  requisitos: [],
  carpeta: CARPETA,
  inicioDe: new Map(),
  ofertaLista: null,
  corte: '2026-12-01',
  ...extra,
});

describe('las fotos del recinto', () => {
  it('si las bases piden fotos, van las de «Mi empresa», en la técnica', () => {
    const set = armarElSet(
      datos({
        requisitos: [{ que: 'Fotografías del salón y de las áreas verdes' }],
      }),
    );
    // Decisión 152: un solo PDF, una foto por página, en orden.
    const fotos = set.piezas.filter(
      (p) => p.nombre === 'Fotos del recinto.pdf',
    );
    expect(fotos).toHaveLength(1);
    expect(fotos[0].ruta).toBe('');
    expect(fotos[0].carpetas).toEqual(['tecnica']);
    expect(fotos[0].aparteEn).toBe('Fotos del recinto');
    expect(fotos[0].adjuntos?.map((a) => a.nombre)).toEqual([
      'Piscina.jpg',
      'Salón Cúpula.jpg',
    ]);
  });

  it('el papel de las fotos ya no sale como «te falta subir»', () => {
    const set = armarElSet(
      datos({
        documentos: [
          {
            nombre: 'Fotos del recinto',
            parte: 'tecnica',
            cuando: 'con_la_oferta',
            carpeta: 'otro',
            obligatorio: true,
          },
        ],
      }),
    );
    expect(set.faltan.join(' ')).not.toContain('Fotos del recinto');
  });

  it('si las bases no piden fotos, no van', () => {
    expect(armarElSet(datos()).piezas).toEqual([]);
  });

  it('si ya subiste fotos en «Mi postulación», mandan esas', () => {
    expect(
      lasFotosDelRecinto({
        carpeta: CARPETA,
        requisitos: [{ que: 'Fotos del recinto' }],
        subidos: [{ nombre: 'salon.jpg' }],
      }),
    ).toEqual([]);
  });

  it('decisión 152: las fotos salen en un solo PDF, una por página; lo que no se puede pegar va aparte', async () => {
    // Un PNG de 1×1.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const unido = await unirPdf(await pdfEnBlanco(), [
      { nombre: 'Piscina.png', datos: png },
      { nombre: 'Salón.png', datos: png },
      { nombre: 'Terraza.heic', datos: Buffer.from('heic') },
    ]);
    expect(unido?.saltados).toEqual(['Terraza.heic']);
    const doc = await PDFDocument.load(unido!.datos);
    expect(doc.getPageCount()).toBe(2);
  });
});
