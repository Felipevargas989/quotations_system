import { mockPinoLogger } from '../../testing/mocks';
import { FacturacionClSimulado } from '../facturacion-cl/simulado';
import { NotasService } from '../notas/notas.service';

/** Lo que comparten las pruebas de las notas: la factura simulada N° 1 de
 *  CCU ($1.428.000) y el servicio armado con su repositorio en memoria. */

export const FACTURA_1 = {
  id: 10,
  company_id: 1,
  tipo: 33,
  ambiente: 'simulado',
  folio: 1,
  fecha_emision: '2026-11-04',
  estado: 'emitido',
  receptor: {
    rut: '90413000-1',
    razon_social: 'Compañía Cervecerías Unidas S.A.',
    giro: 'Elaboración de cervezas',
    direccion: 'Av. Vitacura 2670',
    comuna: 'Las Condes',
    ciudad: 'Santiago',
    correo: null,
  },
  detalle: [
    {
      descripcion: 'Paseo fin de año CCU, 400 personas',
      descripcionLarga: null,
      cantidad: 1,
      precio: 1200000,
    },
  ],
  referencias: [],
  neto: 1200000,
  exento: 0,
  iva: 228000,
  total: 1428000,
  quotation_id: 'ev-408',
  orden_de_compra_id: 1,
  porcentaje: 100,
  modifica_id: null,
  codigo_referencia: null,
  error: null,
  pdf_path: 'c1/x.pdf',
  creado_por: null,
  emitido_por: null,
  emitido_en: null,
  created_at: '2026-11-04T23:00:00Z',
  archivo_enviado: null,
  respuesta: null,
};

export const ADMIN = {
  id: 'u-felipe',
  company_id: 1,
  email: 'felipe@valledelsolquillon.cl',
  role: 'administrador',
} as never;

export const armar = ({
  documentos = [FACTURA_1] as Record<string, unknown>[],
  simulado = new FacturacionClSimulado({
    ultimoFolio: () => Promise.resolve(0),
  }),
  conexion = { de: () => simulado } as {
    de: (empresa: number, ambiente?: string) => unknown;
  },
} = {}) => {
  const filas = new Map<number, Record<string, unknown>>(
    documentos.map((d) => [d.id as number, { ...d }]),
  );
  let id = 100;
  const repo = {
    documento: jest
      .fn()
      .mockImplementation((i: number) => Promise.resolve(filas.get(i) ?? null)),
    cadenaDeLaEmpresa: jest
      .fn()
      .mockImplementation(() => Promise.resolve([...filas.values()])),
    ordenesDelEvento: jest
      .fn()
      .mockResolvedValue([{ id: 1, numero: '4500918822', total: 1428000 }]),
    delPeriodo: jest.fn().mockImplementation(() =>
      Promise.resolve(
        [...filas.values()].map((f) => ({
          ...f,
          cotizacion: { quotation_number: 408 },
          oc: { numero: '4500918822' },
        })),
      ),
    ),
    deLaListaPorIds: jest.fn().mockImplementation((_c: number, ids: number[]) =>
      Promise.resolve(
        ids
          .map((i) => filas.get(i))
          .filter(Boolean)
          .map((f) => ({ ...f, cotizacion: null, oc: null })),
      ),
    ),
    crear: jest.fn().mockImplementation((f: Record<string, unknown>) => {
      const fila = { id, ...f, folio: null, fecha_emision: null };
      filas.set(id++, fila);
      return Promise.resolve(fila);
    }),
    actualizar: jest
      .fn()
      .mockImplementation((i: number, _c: number, cambios: object) => {
        filas.set(i, { ...filas.get(i), ...cambios });
        return Promise.resolve(filas.get(i));
      }),
    guardarPdf: jest.fn().mockResolvedValue(undefined),
    agregarAlEvento: jest.fn().mockResolvedValue(undefined),
  };
  const boletas = {
    desamarrarDeLaBoleta: jest.fn().mockResolvedValue(undefined),
  };
  const bitacora = { crearComoBeliaAPedidoDe: jest.fn().mockResolvedValue({}) };
  const servicio = new NotasService(
    repo as never,
    boletas as never,
    conexion as never,
    bitacora as never,
    mockPinoLogger() as never,
    {
      empresaQueVende: jest.fn().mockResolvedValue({
        nombre: 'Valle del Sol Quillón SpA',
        rut: '77701305-K',
      }),
    } as never,
  );
  return { servicio, repo, boletas, bitacora, filas };
};
