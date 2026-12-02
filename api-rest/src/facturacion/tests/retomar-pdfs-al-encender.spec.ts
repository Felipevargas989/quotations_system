import { mockPinoLogger } from '../../testing/mocks';
import {
  intentosQueQuedan,
  REINTENTOS_DEL_PDF_MS,
} from '../facturas/copia-del-pdf';
import { RetomarPdfsAlEncender } from '../facturas/retomar-pdfs-al-encender';

/**
 * LA FACTURA INSISTE SOLA POR SU PDF (doc 19 §9.64; Felipe, 02-12-2026:
 * *"pide los 5, 15, 30, cada una hora, cada 12 horas, cada 24 horas, 36
 * horas"*). Cuando llega, queda en los Documentos de su evento. Si el motor
 * se reinicia, al encender retoma solo lo que sigue esperando.
 */

const MIN = 60_000;
const HORA = 60 * MIN;

/** Los momentos (desde la emisión) en que se pide el PDF. */
const momentos = () => {
  let a = 0;
  return REINTENTOS_DEL_PDF_MS.map((e) => (a += e));
};

describe('Cuándo se pide el PDF', () => {
  it('a los 5, 15 y 30 minutos, a la hora, y a las 12, 24 y 36 horas de emitida', () => {
    const m = momentos();
    for (const t of [
      5 * MIN,
      15 * MIN,
      30 * MIN,
      HORA,
      12 * HORA,
      24 * HORA,
      36 * HORA,
    ])
      expect(m).toContain(t);
    expect(m[m.length - 1]).toBe(36 * HORA);
  });

  it('los primeros segundos siguen igual que antes (casi siempre llega ahí)', () => {
    expect(REINTENTOS_DEL_PDF_MS.slice(0, 2)).toEqual([5_000, 5_000]);
  });

  it('al encender: uno al tiro y después los que faltan, a su hora', () => {
    // Emitida hace 2 horas: el próximo es a las 12 h (en 10 h), y siguen 24 h y 36 h.
    expect(intentosQueQuedan(2 * HORA)).toEqual([
      0,
      10 * HORA,
      12 * HORA,
      12 * HORA,
    ]);
  });

  it('pasadas las 36 horas ya no se retoma', () => {
    expect(intentosQueQuedan(36 * HORA + 1)).toEqual([]);
  });
});

describe('Al encender el motor', () => {
  const AHORA = new Date('2026-12-02T15:00:00Z').getTime();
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
    pdf_path: null,
    created_at: new Date(AHORA - 2 * HORA).toISOString(),
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const armar = (
    pendientes = [DOC],
    pdf: Buffer | null = Buffer.from('%PDF'),
  ) => {
    const repo = { esperandoPdf: jest.fn().mockResolvedValue(pendientes) };
    const documentos = {
      documento: jest.fn().mockResolvedValue(DOC),
      guardarPdf: jest.fn().mockResolvedValue(undefined),
      agregarAlEvento: jest.fn().mockResolvedValue(undefined),
      datosDelNombreDelPdf: jest.fn().mockResolvedValue(null),
      actualizar: jest
        .fn()
        .mockImplementation((_i: number, _c: number, c: object) =>
          Promise.resolve({ ...DOC, ...c }),
        ),
    };
    const obtenerPdf = jest.fn().mockResolvedValue(pdf);
    const de = jest.fn().mockReturnValue({ obtenerPdf });
    const pieza = new RetomarPdfsAlEncender(
      repo as never,
      documentos as never,
      { de } as never,
      mockPinoLogger() as never,
    );
    return { pieza, repo, documentos, obtenerPdf, de };
  };

  it('busca solo lo emitido en las últimas 36 horas que sigue sin PDF', async () => {
    const { pieza, repo } = armar([]);
    await pieza.retomar(AHORA);
    expect(repo.esperandoPdf).toHaveBeenCalledWith(
      new Date(AHORA - 36 * HORA).toISOString(),
    );
  });

  it('retoma la factura y, cuando llega el PDF, queda en los Documentos de su evento', async () => {
    const { pieza, documentos, obtenerPdf, de } = armar();
    expect(await pieza.retomar(AHORA)).toBe(1);
    expect(de).toHaveBeenCalledWith(1, 'produccion');
    await jest.advanceTimersByTimeAsync(1);
    expect(obtenerPdf).toHaveBeenCalledWith(33, 398);
    expect(documentos.agregarAlEvento).toHaveBeenCalledWith(
      'ev-407',
      'Factura N° 398 · $4.841.173',
      expect.stringMatching(/^c1\/event-documents\/ev-407\/facturas\//),
    );
  });

  it('si facturacion.cl todavía no lo tiene, vuelve a pedirlo a las 12 horas de emitida', async () => {
    const { pieza, obtenerPdf } = armar([DOC], null);
    await pieza.retomar(AHORA);
    await jest.advanceTimersByTimeAsync(1);
    expect(obtenerPdf).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(10 * HORA - 2);
    expect(obtenerPdf).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(2);
    expect(obtenerPdf).toHaveBeenCalledTimes(2);
  });

  it('sin conexión para ese ambiente, no hace nada', async () => {
    const { pieza, de, obtenerPdf } = armar();
    de.mockReturnValue(null);
    expect(await pieza.retomar(AHORA)).toBe(0);
    await jest.advanceTimersByTimeAsync(1);
    expect(obtenerPdf).not.toHaveBeenCalled();
  });
});
