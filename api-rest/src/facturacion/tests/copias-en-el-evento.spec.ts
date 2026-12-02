import { mockPinoLogger } from '../../testing/mocks';
import { CopiasEnElEventoService } from '../facturas/copias-en-el-evento.service';

/**
 * TODA FACTURA DE UN EVENTO QUEDA EN EL EVENTO (doc 19 §9.64; Felipe,
 * 02-12-2026). El repaso de cada hora completa lo que falta: el PDF que
 * facturacion.cl no alcanzó a entregar al emitir (las 398 a 401 de la #407),
 * el que tiene PDF pero no estaba anotado, y el que perdió su archivo.
 */

const DOC = {
  id: 54,
  company_id: 1,
  tipo: 33,
  ambiente: 'produccion',
  folio: 398,
  estado: 'emitido',
  referencias: [],
  total: 4841173,
  quotation_id: 'ev-407',
  pdf_path: null as string | null,
  created_at: '2026-11-27T03:26:28Z',
};

const armar = ({
  faltan = [DOC] as (typeof DOC)[],
  existe = true,
  pdf = Buffer.from('%PDF') as Buffer | null,
} = {}) => {
  const repo = {
    queFaltanEnSuEvento: jest.fn().mockResolvedValue(faltan),
    existeElPdf: jest.fn().mockResolvedValue(existe),
    olvidarElPdf: jest.fn().mockResolvedValue(undefined),
  };
  const documentos = {
    agregarAlEvento: jest.fn().mockResolvedValue(undefined),
    guardarPdf: jest.fn().mockResolvedValue(undefined),
    datosDelNombreDelPdf: jest.fn().mockResolvedValue({
      receptor: { razon_social: 'Transportes CCU Limitada' },
      cotizacion: { quotation_number: 407, cliente: { name: 'CCU' } },
      oc: { numero: '4505522493' },
    }),
    actualizar: jest
      .fn()
      .mockImplementation((_id: number, _c: number, c: object) =>
        Promise.resolve({ ...DOC, ...c }),
      ),
  };
  const obtenerPdf = jest.fn().mockResolvedValue(pdf);
  const de = jest.fn().mockReturnValue({ obtenerPdf });
  const servicio = new CopiasEnElEventoService(
    repo as never,
    documentos as never,
    { de } as never,
    mockPinoLogger() as never,
  );
  return { servicio, repo, documentos, obtenerPdf, de };
};

describe('El repaso de las copias en el evento', () => {
  it('sin PDF: se lo pide a facturacion.cl y lo deja en Documentos → Facturas del evento', async () => {
    const { servicio, documentos, obtenerPdf, de } = armar();
    const r = await servicio.repasar(new Date('2026-12-02T15:00:00Z'));
    expect(de).toHaveBeenCalledWith(1, 'produccion');
    expect(obtenerPdf).toHaveBeenCalledWith(33, 398);
    expect(documentos.guardarPdf).toHaveBeenCalledWith(
      expect.stringMatching(/^c1\/event-documents\/ev-407\/facturas\/F398_/),
      expect.any(Buffer),
    );
    expect(documentos.agregarAlEvento).toHaveBeenCalledWith(
      'ev-407',
      'Factura N° 398 · $4.841.173',
      expect.stringMatching(/F398_/),
    );
    expect(r).toEqual({ revisados: 1, completados: 1 });
  });

  it('mira solo los últimos 60 días', async () => {
    const { servicio, repo } = armar({ faltan: [] });
    await servicio.repasar(new Date('2026-12-02T15:00:00Z'));
    expect(repo.queFaltanEnSuEvento).toHaveBeenCalledWith(
      '2026-10-03T15:00:00.000Z',
    );
  });

  it('con PDF que sigue en el balde pero fuera del evento: solo se anota, sin pedir nada', async () => {
    const ruta = 'c1/event-documents/ev-481/facturas/F377_X.pdf';
    const { servicio, documentos, obtenerPdf } = armar({
      faltan: [
        {
          ...DOC,
          folio: 377,
          total: 2805780,
          quotation_id: 'ev-481',
          pdf_path: ruta,
        },
      ],
    });
    await servicio.repasar();
    expect(obtenerPdf).not.toHaveBeenCalled();
    expect(documentos.agregarAlEvento).toHaveBeenCalledWith(
      'ev-481',
      'Factura N° 377 · $2.805.780',
      ruta,
    );
  });

  it('si el archivo ya no está (se quitó de Documentos), se olvida la ruta y se trae de nuevo', async () => {
    const ruta = 'c1/event-documents/ev-478/facturas/F394_X.pdf';
    const { servicio, repo, obtenerPdf, documentos } = armar({
      existe: false,
      faltan: [
        { ...DOC, id: 43, folio: 394, quotation_id: 'ev-478', pdf_path: ruta },
      ],
    });
    await servicio.repasar();
    expect(repo.olvidarElPdf).toHaveBeenCalledWith(43, 1, ruta);
    expect(obtenerPdf).toHaveBeenCalledWith(33, 394);
    expect(documentos.agregarAlEvento).toHaveBeenCalledTimes(1);
  });

  it('si facturacion.cl todavía no lo tiene, no anota nada y vuelve a intentar en la próxima hora', async () => {
    const { servicio, documentos } = armar({ pdf: null });
    const r = await servicio.repasar();
    expect(documentos.agregarAlEvento).not.toHaveBeenCalled();
    expect(r).toEqual({ revisados: 1, completados: 0 });
  });

  it('un tropiezo con un documento no frena a los demás', async () => {
    const { servicio, documentos } = armar({
      faltan: [DOC, { ...DOC, id: 55, folio: 399, total: 267412 }],
    });
    documentos.guardarPdf.mockRejectedValueOnce(new Error('balde caído'));
    const r = await servicio.repasar();
    expect(r).toEqual({ revisados: 2, completados: 1 });
  });

  it('sin conexión para ese ambiente (otro que el de este motor), no hace nada', async () => {
    const { servicio, de, obtenerPdf } = armar();
    de.mockReturnValue(null);
    const r = await servicio.repasar();
    expect(obtenerPdf).not.toHaveBeenCalled();
    expect(r.completados).toBe(0);
  });
});
