import type { SupabaseService } from 'src/supabase/supabase.service';
import { mockPinoLogger } from '../../testing/mocks';
import type { FacturacionCl } from '../facturacion-cl/facturacion-cl';
import {
  guardarCopiaDelPdf,
  guardarCopiaDelPdfAlEmitir,
  REINTENTOS_DEL_PDF_MS,
} from '../facturas/copia-del-pdf';
import {
  DocumentosTributariosRepository as Repositorio,
  type DocumentosTributariosRepository,
  type DocumentoTributario,
} from '../facturas/documentos-tributarios.repository';

// EL PDF SE PIDE SOLO (doc 19 §9.33; Felipe, 08-11: *"el PDF lo dejaría
// automático"*). En producción, facturacion.cl lo tiene un rato después de
// emitir (la factura N° 381 no lo tenía al emitirse y sí dos minutos
// después): si no llega al emitir, se vuelve a pedir por detrás.

const PDF = Buffer.from('%PDF-1.4 prueba', 'latin1');

const DOC = {
  id: 1,
  tipo: 33,
  folio: 381,
  estado: 'emitido',
  ambiente: 'produccion',
  pdf_path: null,
} as unknown as DocumentoTributario;

const armar = (pdfs: (Buffer | null)[], enLaBase = DOC) => {
  const obtenerPdf = jest.fn();
  for (const p of pdfs) obtenerPdf.mockResolvedValueOnce(p);
  obtenerPdf.mockResolvedValue(null);
  const conexion = { obtenerPdf } as unknown as FacturacionCl;
  const repo = {
    documento: jest.fn().mockResolvedValue(enLaBase),
    guardarPdf: jest.fn().mockResolvedValue(undefined),
    actualizar: jest
      .fn()
      .mockImplementation((_id: number, _c: number, cambios: object) =>
        Promise.resolve({ ...DOC, ...cambios }),
      ),
    agregarAlEvento: jest.fn().mockResolvedValue(undefined),
  } as unknown as DocumentosTributariosRepository;
  const registro = { info: jest.fn(), warn: jest.fn() };
  return { conexion, repo, registro, obtenerPdf };
};

/** Deja correr el reloj y las promesas que quedan pendientes. */
const avanzar = async (ms: number) => {
  await jest.advanceTimersByTimeAsync(ms);
};

describe('El PDF al emitir', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('si llega al emitir, queda guardado y no se vuelve a pedir', async () => {
    const { conexion, repo, registro, obtenerPdf } = armar([PDF]);
    const r = await guardarCopiaDelPdfAlEmitir(
      repo,
      conexion,
      DOC,
      1,
      null,
      registro,
    );
    expect(r.pdf_path).toBe('c1/documentos-tributarios/F381.pdf');
    await avanzar(REINTENTOS_DEL_PDF_MS.reduce((a, b) => a + b, 0));
    expect(obtenerPdf).toHaveBeenCalledTimes(1);
  });

  it('si no llega, se vuelve a pedir solo hasta que llega', async () => {
    const { conexion, repo, registro, obtenerPdf } = armar([null, null, PDF]);
    const r = await guardarCopiaDelPdfAlEmitir(
      repo,
      conexion,
      DOC,
      1,
      null,
      registro,
    );
    // Quien emite no espera: sale sin PDF.
    expect(r.pdf_path).toBeNull();
    await avanzar(REINTENTOS_DEL_PDF_MS[0]);
    expect(obtenerPdf).toHaveBeenCalledTimes(2);
    await avanzar(REINTENTOS_DEL_PDF_MS[1]);
    expect(obtenerPdf).toHaveBeenCalledTimes(3);
    expect(repo.actualizar).toHaveBeenCalledWith(1, 1, {
      pdf_path: 'c1/documentos-tributarios/F381.pdf',
    });
    expect(registro.info).toHaveBeenCalledWith(
      'PDF del documento 381: llegó en el intento 3',
    );
    // Llegó: no se pide más.
    await avanzar(REINTENTOS_DEL_PDF_MS.reduce((a, b) => a + b, 0));
    expect(obtenerPdf).toHaveBeenCalledTimes(3);
  });

  it('si alguien ya lo trajo, no se pide de nuevo', async () => {
    const { conexion, repo, registro, obtenerPdf } = armar([null], {
      ...DOC,
      pdf_path: 'c1/documentos-tributarios/F381.pdf',
    });
    await guardarCopiaDelPdfAlEmitir(repo, conexion, DOC, 1, null, registro);
    await avanzar(REINTENTOS_DEL_PDF_MS.reduce((a, b) => a + b, 0));
    expect(obtenerPdf).toHaveBeenCalledTimes(1);
  });

  it('si nunca llega, lo dice en el registro y se baja al descargarlo', async () => {
    const { conexion, repo, registro, obtenerPdf } = armar([]);
    await guardarCopiaDelPdfAlEmitir(repo, conexion, DOC, 1, null, registro);
    await avanzar(REINTENTOS_DEL_PDF_MS.reduce((a, b) => a + b, 0) + 1);
    expect(obtenerPdf).toHaveBeenCalledTimes(REINTENTOS_DEL_PDF_MS.length + 1);
    expect(registro.warn).toHaveBeenCalledWith(
      `PDF del documento 381: no llegó en ${REINTENTOS_DEL_PDF_MS.length} intentos; se baja al descargarlo`,
    );
  });
});

// La factura N° 421 (14-12-2026): el reintento y «Ver» pidieron el PDF casi
// a la vez y quedó dos veces en los Documentos del evento.
describe('El PDF queda una sola vez en el evento', () => {
  it('dos que lo piden a la vez lo traen y lo anotan una vez', async () => {
    const { conexion, repo, obtenerPdf } = armar([PDF, PDF]);
    const [a, b] = await Promise.all([
      guardarCopiaDelPdf(repo, conexion, DOC, 1, 'ev-429'),
      guardarCopiaDelPdf(repo, conexion, DOC, 1, 'ev-429'),
    ]);
    expect(a.pdf_path).toBe('c1/event-documents/ev-429/facturas/F381.pdf');
    expect(b.pdf_path).toBe(a.pdf_path);
    expect(obtenerPdf).toHaveBeenCalledTimes(1);
    expect(repo.agregarAlEvento).toHaveBeenCalledTimes(1);
  });

  it('si el primero falla, el siguiente puede volver a pedirlo', async () => {
    const { conexion, repo, obtenerPdf } = armar([]);
    obtenerPdf.mockReset();
    obtenerPdf.mockRejectedValueOnce(new Error('sin respuesta'));
    obtenerPdf.mockResolvedValueOnce(PDF);
    await expect(
      guardarCopiaDelPdf(repo, conexion, DOC, 1, 'ev-429'),
    ).rejects.toThrow('sin respuesta');
    const r = await guardarCopiaDelPdf(repo, conexion, DOC, 1, 'ev-429');
    expect(r.pdf_path).not.toBeNull();
  });

  const repoReal = (yaAnotado: { id: number }[]) => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    const consulta = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({ data: yaAnotado, error: null }),
      insert,
    };
    const supabase = { client: { from: () => consulta } };
    const repo = new Repositorio(
      supabase as unknown as SupabaseService,
      mockPinoLogger(),
    );
    return { repo, insert };
  };

  it('el mismo archivo no se anota dos veces', async () => {
    const { repo, insert } = repoReal([{ id: 499 }]);
    await repo.agregarAlEvento('ev-429', 'Factura N° 421', 'c1/F421.pdf');
    expect(insert).not.toHaveBeenCalled();
  });

  it('el que no está se anota', async () => {
    const { repo, insert } = repoReal([]);
    await repo.agregarAlEvento('ev-429', 'Factura N° 421', 'c1/F421.pdf');
    expect(insert).toHaveBeenCalledTimes(1);
  });
});
