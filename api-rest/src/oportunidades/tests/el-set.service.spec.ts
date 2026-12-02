import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PinoLogger } from 'nestjs-pino';
import { PDFDocument } from 'pdf-lib';
import { mockPinoLogger } from 'src/testing/mocks';
import type { AnalisisRepository } from '../analisis/analisis.repository';
import { archivoDelZip, nombresDelZip } from '../analisis/docx';
import type { OferenteRepository } from '../oferente/oferente.repository';
import { ElSetService } from '../postulacion/el-set.service';
import type { PostulacionRepository } from '../postulacion/postulacion.repository';
import { wordCon } from './zip-de-prueba';

// «Descargar para Mercado Público» (decisión 34): junta lo de «Mi
// postulación», el análisis y la carpeta, baja los archivos y arma el ZIP.

const ANEXOS = wordCon([
  'Formulario N°3 - Experiencia',
  'Municipalidad de Quillón | N° 4352-103-SE23 | 2023',
]);

function armar() {
  const repo = {
    oportunidad: jest.fn().mockResolvedValue({
      id: 40,
      codigo: '1532886-5-LE26',
      estado: 'en_preparacion',
      proceso: {
        nombre: 'Día del Funcionario',
        organismo: 'I MUNICIPALIDAD DE QUILLON',
        fecha_cierre: '2026-10-19T18:01:00.000Z',
      },
    }),
    archivosDelSet: jest.fn().mockResolvedValue([
      {
        id: 6,
        nombre: 'Formularios_Anexos.docx',
        ruta: 'c1/bases/6',
        bytes: 900,
        seccion: 'bases',
        origen: 'subido',
        viene_de: null,
        generacion_id: null,
        creado_en: '2026-10-18T12:00:00.000Z',
      },
      {
        id: 12,
        nombre: 'Formularios_Anexos - lleno.docx',
        ruta: 'c1/postulacion/12',
        bytes: ANEXOS.length,
        seccion: 'postulacion',
        origen: 'generado',
        viene_de: 6,
        generacion_id: 3,
        creado_en: '2026-10-19T12:00:00.000Z',
      },
    ]),
    trabajosDeLaIA: jest.fn().mockResolvedValue([]),
  };
  const analisis = {
    ultimo: jest.fn().mockResolvedValue({
      estado: 'listo',
      resultado: {
        formularios: [
          {
            nombre: 'Formulario N°1 - Identificación del oferente',
            archivo: 'Formularios_Anexos.docx',
            aplica: true,
            se_entrega_en: 'administrativa',
          },
          {
            nombre: 'Formulario N°3 - Experiencia',
            archivo: 'Formularios_Anexos.docx',
            aplica: true,
            se_entrega_en: 'tecnica',
          },
        ],
        requisitos: [{ que: 'Experiencia en eventos municipales' }],
      },
    }),
    descargar: jest.fn((ruta: string) =>
      Promise.resolve(
        ruta === 'c1/postulacion/12' ? ANEXOS : Buffer.from(`pdf ${ruta}`),
      ),
    ),
  };
  const oferente = {
    documentos: jest.fn().mockResolvedValue([
      {
        id: 5,
        tipo: 'respaldo_experiencia',
        nombre: 'OC 4352-103-SE23.pdf',
        ruta: 'c1/oferente/5',
        tipo_archivo: 'application/pdf',
        bytes: 3000,
        vence: null,
        datos: { numero: '4352-103-SE23', fuente: 'mercado_publico' },
        creado_en: '2026-10-19T10:00:00.000Z',
        quien: null,
      },
    ]),
  };
  const servicio = new ElSetService(
    repo as unknown as PostulacionRepository,
    analisis as unknown as AnalisisRepository,
    oferente as unknown as OferenteRepository,
    mockPinoLogger() as unknown as PinoLogger,
  );
  return { repo, analisis, oferente, servicio };
}

describe('ElSetService', () => {
  it('revisar: dice qué va, en qué carpeta del ZIP, y qué falta', async () => {
    const { servicio } = armar();
    const set = await servicio.revisar(1, 40);
    expect(set.piezas).toEqual([
      {
        nombre: 'Formularios_Anexos - lleno.docx',
        carpetas: ['1. Administrativa', '2. Técnica'],
        que_es: 'formulario',
        aviso: 'sin firma',
      },
      {
        nombre: 'OC 4352-103-SE23.pdf',
        carpetas: ['2. Técnica/Respaldos de experiencia'],
        que_es: 'respaldo',
        aviso: null,
      },
    ]);
    expect(set.faltan).toEqual([
      '«Formularios_Anexos - lleno.docx» va sin firma: usa «Firmar» si el formulario la pide.',
      // Lo general que no está en la carpeta no se avisa si las bases no lo
      // nombran (decisión 38, 19-10).
    ]);
    expect(set.bytes).toBe(ANEXOS.length * 2 + 3000);
    // 02-12, «N documentos»: el anexo va en dos carpetas (dos archivos) y
    // el respaldo suelto en una; los mismos que baja el ZIP.
    expect(set.archivos).toBe(3);
  });

  it('revisar: una compra ágil va en una sola carpeta, «Compra ágil», y sin lo general de «Mi empresa» (decisión 118)', async () => {
    const { repo, oferente, servicio } = armar();
    repo.oportunidad.mockResolvedValue({
      id: 11072,
      codigo: '2705-1740-COT26',
      estado: 'en_estudio',
      proceso: {
        nombre: 'Arriendo de salón con alimentación',
        organismo: 'UNIVERSIDAD DEL BIO BIO',
        fecha_cierre: '2026-11-07T15:00:00.000Z',
        tipo: 'compra_agil',
      },
    });
    oferente.documentos.mockResolvedValue([
      {
        id: 7,
        tipo: 'erut',
        nombre: 'E-rut Quillon.pdf',
        ruta: 'c1/oferente/7',
        tipo_archivo: 'application/pdf',
        bytes: 3000,
        vence: null,
        datos: null,
        creado_en: '2026-10-19T10:00:00.000Z',
        quien: null,
      },
    ]);
    const set = await servicio.revisar(1, 11072);
    expect(set.piezas).toEqual([
      {
        nombre: 'Formularios_Anexos - lleno.docx',
        carpetas: ['Compra ágil'],
        que_es: 'formulario',
        aviso: 'sin firma',
      },
    ]);
  });

  it('zip: arma el ZIP con cada archivo en su carpeta, bajando cada uno una vez', async () => {
    const { servicio, analisis } = armar();
    const { nombre, datos } = await servicio.zip(1, 40);
    expect(nombre).toBe('Postulación 1532886-5-LE26.zip');
    expect(nombresDelZip(datos)).toEqual([
      '1. Administrativa/Formularios_Anexos - lleno.docx',
      '2. Técnica/Formularios_Anexos - lleno.docx',
      '2. Técnica/Respaldos de experiencia/OC 4352-103-SE23.pdf',
    ]);
    expect(
      archivoDelZip(
        datos,
        '2. Técnica/Respaldos de experiencia/OC 4352-103-SE23.pdf',
      )?.toString(),
    ).toBe('pdf c1/oferente/5');
    expect(analisis.descargar).toHaveBeenCalledTimes(2);
  });

  it('zip: el anexo firmado en PDF lleva su respaldo adentro, en un solo archivo (19-10)', async () => {
    const pdf = async (paginas: number) => {
      const doc = await PDFDocument.create();
      for (let i = 0; i < paginas; i++) doc.addPage();
      return Buffer.from(await doc.save());
    };
    const anexoFirmado = await pdf(2);
    const respaldo = await pdf(1);
    const { servicio, repo, analisis } = armar();
    repo.archivosDelSet.mockResolvedValue([
      ...((await repo.archivosDelSet()) as unknown[]),
      {
        id: 14,
        nombre: 'Formularios_Anexos - firmado.pdf',
        ruta: 'c1/postulacion/14',
        bytes: anexoFirmado.length,
        seccion: 'postulacion',
        origen: 'firmado',
        viene_de: 12,
        generacion_id: null,
        creado_en: '2026-10-19T12:30:00.000Z',
      },
    ]);
    analisis.descargar.mockImplementation((ruta: string) =>
      Promise.resolve(
        ruta === 'c1/postulacion/12'
          ? ANEXOS
          : ruta === 'c1/postulacion/14'
            ? anexoFirmado
            : respaldo,
      ),
    );
    const { datos } = await servicio.zip(1, 40);
    expect(nombresDelZip(datos)).toEqual([
      '1. Administrativa/Formularios_Anexos - firmado.pdf',
      '2. Técnica/Formularios_Anexos - firmado.pdf',
    ]);
    const unido = archivoDelZip(
      datos,
      '2. Técnica/Formularios_Anexos - firmado.pdf',
    );
    expect((await PDFDocument.load(unido as Buffer)).getPageCount()).toBe(3);
  });

  it('zip: sin el Word (decisión 58), los respaldos se buscan en el texto que quedó guardado al firmar', async () => {
    const pdf = async (paginas: number) => {
      const doc = await PDFDocument.create();
      for (let i = 0; i < paginas; i++) doc.addPage();
      return Buffer.from(await doc.save());
    };
    const anexoFirmado = await pdf(2);
    const respaldo = await pdf(1);
    const { servicio, repo, analisis } = armar();
    repo.archivosDelSet.mockResolvedValue([
      ((await repo.archivosDelSet()) as unknown[])[0],
      {
        id: 14,
        nombre: 'Formularios_Anexos - firmado.pdf',
        ruta: 'c1/postulacion/14',
        bytes: anexoFirmado.length,
        seccion: 'postulacion',
        origen: 'firmado',
        viene_de: 6,
        generacion_id: 3,
        creado_en: '2026-10-19T12:30:00.000Z',
      },
    ]);
    repo.trabajosDeLaIA.mockResolvedValue([
      {
        id: 15,
        tipo: 'firma',
        estado: 'listo',
        creado_en: '2026-10-19T12:20:00.000Z',
        terminado_en: '2026-10-19T12:30:00.000Z',
        parametros: null,
        textos: {
          'c1/postulacion/14': 'Formulario N°3 | N° 4352-103-SE23 | 2023',
        },
      },
    ]);
    analisis.descargar.mockImplementation((ruta: string) =>
      Promise.resolve(ruta === 'c1/postulacion/14' ? anexoFirmado : respaldo),
    );
    const { datos } = await servicio.zip(1, 40);
    const unido = archivoDelZip(
      datos,
      '2. Técnica/Formularios_Anexos - firmado.pdf',
    );
    expect((await PDFDocument.load(unido as Buffer)).getPageCount()).toBe(3);
  });

  it('zip: si un archivo no baja, sigue con los demás y lo anota adentro', async () => {
    const { servicio, analisis } = armar();
    analisis.descargar.mockImplementation((ruta: string) =>
      ruta === 'c1/oferente/5'
        ? Promise.reject(new Error('Object not found'))
        : Promise.resolve(ANEXOS),
    );
    const { datos } = await servicio.zip(1, 40);
    const nombres = nombresDelZip(datos) ?? [];
    expect(nombres).toContain('No se pudo bajar.txt');
    expect(nombres.join(' ')).not.toContain('OC 4352');
  });

  it('sin el análisis de las bases listo, no hay set', async () => {
    const { servicio, analisis } = armar();
    analisis.ultimo.mockResolvedValue({ estado: 'procesando' });
    await expect(servicio.revisar(1, 40)).rejects.toThrow(
      new BadRequestException(
        'Las bases se están analizando: espera a que termine.',
      ),
    );
    analisis.ultimo.mockResolvedValue(null);
    await expect(servicio.zip(1, 40)).rejects.toThrow(
      'Primero analiza las bases: de ahí sale qué va en cada carpeta.',
    );
  });

  it('una oportunidad de otra empresa no existe', async () => {
    const { servicio, repo } = armar();
    repo.oportunidad.mockResolvedValue(null);
    await expect(servicio.zip(2, 40)).rejects.toBeInstanceOf(NotFoundException);
  });
});
