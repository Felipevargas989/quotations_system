import type { PinoLogger } from 'nestjs-pino';
import type { SupabaseService } from 'src/supabase/supabase.service';
import { mockPinoLogger } from 'src/testing/mocks';
import type { ActasDeLaZonaService } from '../competencia/actas.service';
import type { OfertaLeida } from '../competencia/competencia';
import type { CompetenciaRepository } from '../competencia/competencia.repository';
import { CompetenciaService } from '../competencia/competencia.service';
import {
  desdeDiasAtras,
  type GanadaDelMercado,
  ofertaDelMercado,
  unirOfertas,
  variantesDelRut,
} from '../competencia/ganadas';
import { GanadasDelMercadoRepository } from '../competencia/ganadas-del-mercado.repository';
import type { RubroService } from '../competencia/rubro.service';
import type { OferenteRepository } from '../oferente/oferente.repository';
import type { OportunidadesRepository } from '../oportunidades.repository';

// Decisión 164 del doc 17: lo que ganó cada competidor, al día, desde el
// mercado de ChileCompra (licitaciones y compras ágiles), y los rivales de
// las compras ágiles en «Tus competidores». Los casos son los que Felipe
// preguntó el 11-12-2026: Sol de Quillón y BPM Eventos.

const VDS = '77701305-K';
const SOL = '77067895-1';
const BPM = '76430926-K';

const COMPRA = {
  codigo: '5040-282-COT26',
  tipo: 'compra_agil' as const,
  nombre: 'Malón de bienvenida',
  organismo_codigo: '5040',
  organismo: 'ILUSTRE MUNICIPALIDAD DE QUILLON',
  region: 'Región del Ñuble',
  comuna: 'Quillón',
  fecha_publicacion: '2026-11-24',
};

const GANADA: GanadaDelMercado = {
  codigo: '5040-282-COT26',
  tipo: 'compra_agil',
  fecha: '2026-11-28',
  nombre: 'Malón de bienvenida',
  organismo_codigo: '5040',
  organismo: 'ILUSTRE MUNICIPALIDAD DE QUILLON',
  comuna: 'Quillón',
  region: 'Región del Ñuble',
  monto: 1_400_000,
  oferentes: 2,
};

describe('El RUT como viene en los crudos', () => {
  it('con puntos, y la K mayúscula y minúscula', () => {
    expect(variantesDelRut('76430926-K')).toEqual([
      '76.430.926-K',
      '76430926-K',
      '76.430.926-k',
      '76430926-k',
    ]);
    expect(variantesDelRut('77.067.895-1')).toEqual([
      '77.067.895-1',
      '77067895-1',
    ]);
    expect(variantesDelRut('hola')).toEqual([]);
  });
});

describe('Una oferta del mercado con la forma del acta', () => {
  it('una compra ágil: lo cotizado, y ganó si la eligieron', () => {
    const o = ofertaDelMercado(
      {
        fuente: 'compra_agil',
        codigo: COMPRA.codigo,
        rut: '77.067.895-1',
        proveedor: ' SOL DE QUILLON ',
        monto: 1_400_000,
        elegida: true,
      },
      COMPRA,
    );
    expect(o).toMatchObject({
      rut: SOL,
      proveedor: 'SOL DE QUILLON',
      total_ofertado: 1_400_000,
      total_adjudicado: 1_400_000,
      adjudicada: true,
      lineas: 1,
      proceso: 'Malón de bienvenida',
      organismo: 'ILUSTRE MUNICIPALIDAD DE QUILLON',
      fecha: '2026-11-24',
    });
  });

  it('una licitación: lo ofertado, lo adjudicado solo si ganó, y sus líneas', () => {
    const perdida = ofertaDelMercado(
      {
        fuente: 'licitacion',
        codigo: '2762-22-LE26',
        rut: '76.430.926-k',
        proveedor: 'BPM EVENTOS SPA',
        monto_ofertado: 13_420_168,
        monto_adjudicado: 999,
        lineas_ofertadas: 2,
        gano: false,
      },
      undefined,
    );
    expect(perdida).toMatchObject({
      rut: BPM,
      total_ofertado: 13_420_168,
      total_adjudicado: 0,
      adjudicada: false,
      lineas: 2,
      proceso: null,
    });
  });

  it('sin repetir: si la misma licitación y RUT están en el acta, manda el acta', () => {
    const acta = { codigo: 'A', rut: SOL, detalle: 'del acta' } as OfertaLeida;
    const mercado = [
      { codigo: 'A', rut: '77.067.895-1', detalle: null },
      { codigo: 'B', rut: SOL, detalle: null },
    ] as OfertaLeida[];
    expect(unirOfertas([acta], mercado).map((o) => o.codigo)).toEqual([
      'A',
      'B',
    ]);
    expect(unirOfertas([acta], mercado)[0].detalle).toBe('del acta');
  });
});

/** Las ofertas de una compra ágil donde cotizaron Valle del Sol y Sol. */
const enLaCompraAgil = (): OfertaLeida[] =>
  [
    {
      fuente: 'compra_agil' as const,
      codigo: COMPRA.codigo,
      rut: '77.701.305-K',
      proveedor: 'VALLE DEL SOL QUILLON SPA',
      monto: 1_600_000,
      elegida: false,
    },
    {
      fuente: 'compra_agil' as const,
      codigo: COMPRA.codigo,
      rut: '77.067.895-1',
      proveedor: 'SOL DE QUILLON',
      monto: 1_400_000,
      elegida: true,
    },
  ].map((o) => ofertaDelMercado(o, COMPRA));

function armar() {
  const repo = {
    ofertasDe: jest.fn().mockResolvedValue([]),
    ofertasDeLicitaciones: jest.fn().mockResolvedValue([]),
    ofertasDeRuts: jest.fn().mockResolvedValue([]),
    marcas: jest.fn().mockResolvedValue([]),
    actasDe: jest.fn().mockResolvedValue(new Map()),
  };
  const oportunidades = {
    configDe: jest.fn().mockResolvedValue({ regiones: ['Ñuble'] }),
    procesosDeLaZona: jest.fn().mockResolvedValue([]),
  };
  const oferente = {
    oferente: jest.fn().mockResolvedValue({ rut: '77.701.305-K' }),
  };
  const actas = {
    estado: jest
      .fn()
      .mockResolvedValue({ leidas: 10, total: 10, leyendo: false }),
    leerSiHaceFalta: jest.fn(),
    estaLeyendo: jest.fn().mockReturnValue(false),
  };
  const ganadas = {
    ofertasConLaEmpresa: jest.fn().mockResolvedValue(enLaCompraAgil()),
    resumen: jest.fn((ruts: string[]) =>
      Promise.resolve(
        new Map(
          ruts.map((r) => [
            r,
            {
              ganadas_90_dias: 3,
              monto_90_dias: 17_232_920,
              ganadas: 33,
              monto: 90_000_000,
              ultima: GANADA,
            },
          ]),
        ),
      ),
    ),
    ultimas: jest
      .fn()
      .mockResolvedValue({ proveedor: 'SOL DE QUILLON', ganadas: [GANADA] }),
    hastaCuando: jest.fn().mockResolvedValue({
      licitaciones: '2026-12-10',
      compras_agiles: '2026-11-01',
    }),
  };
  const logger = mockPinoLogger();
  const servicio = new CompetenciaService(
    repo as unknown as CompetenciaRepository,
    oportunidades as unknown as OportunidadesRepository,
    oferente as unknown as OferenteRepository,
    actas as unknown as ActasDeLaZonaService,
    {} as RubroService,
    logger as unknown as PinoLogger,
    undefined,
    ganadas as unknown as GanadasDelMercadoRepository,
  );
  return { servicio, repo, ganadas, logger };
}

describe('Tus competidores, también de las compras ágiles', () => {
  it('quien cotizó donde cotizó la empresa compite con ella, aunque no haya acta, y trae lo que ganó', async () => {
    const { servicio, ganadas } = armar();
    const r = await servicio.estado(1);
    expect(ganadas.ofertasConLaEmpresa).toHaveBeenCalledWith(VDS);
    expect(r.competidores).toHaveLength(1);
    const sol = r.competidores[0];
    expect(sol).toMatchObject({
      rut: SOL,
      etiquetas: ['compitio'],
      encuentros: 1,
      te_gano: 1,
      ganaste: 0,
      // Una línea cada uno: se comparan los totales (12,5 % más barato).
      diferencia_de_precio: -12.5,
    });
    expect(sol.mercado?.ultima?.codigo).toBe('5040-282-COT26');
    expect(sol.mercado?.ganadas_90_dias).toBe(3);
    expect(ganadas.resumen).toHaveBeenCalledWith([SOL]);
    expect(r.hasta).toEqual({
      licitaciones: '2026-12-10',
      compras_agiles: '2026-11-01',
    });
  });
});

describe('La ficha, con lo que ha ganado', () => {
  it('sin actas pero con ganadas en el mercado tiene ficha: las últimas 30, el nombre y cuando compitió contigo en la compra ágil', async () => {
    const { servicio, ganadas } = armar();
    const ficha = await servicio.ficha(1, '77.067.895-1');
    expect(ganadas.ultimas).toHaveBeenCalledWith(SOL, 30);
    expect(ficha.nombre).toBe('SOL DE QUILLON');
    expect(ficha.ganadas?.ultimas).toEqual([GANADA]);
    expect(ficha.ganadas?.resumen?.ganadas).toBe(33);
    expect(ficha.ganadas?.hasta.compras_agiles).toBe('2026-11-01');
    expect(ficha.encuentros).toEqual([
      expect.objectContaining({
        codigo: '5040-282-COT26',
        su_oferta: 1_400_000,
        tu_oferta: 1_600_000,
        gano_el: true,
        ganaste: false,
      }),
    ]);
  });

  it('sin actas, sin cruces y sin nada ganado sigue siendo 404', async () => {
    const { servicio, ganadas } = armar();
    ganadas.ofertasConLaEmpresa.mockResolvedValue([]);
    ganadas.ultimas.mockResolvedValue({ proveedor: null, ganadas: [] });
    await expect(servicio.ficha(1, BPM)).rejects.toThrow(
      'No encontramos a ese proveedor',
    );
  });
});

describe('Si el mercado falla, Competidores no se cae (decisión 164)', () => {
  // Base lenta, PostgREST trabado o el motor sin la migración 242: la lista
  // y la ficha responden como antes de lo ganado, el error queda en el
  // registro y la respuesta lo dice (nunca como «no ganó nada»).
  const CORTE = { message: 'canceling statement due to statement timeout' };

  it('la lista: sin lo ganado ni hasta cuándo, con el aviso, y el error en el registro', async () => {
    const { servicio, ganadas, logger } = armar();
    ganadas.resumen.mockRejectedValue(CORTE);
    const r = await servicio.estado(1);
    expect(r.competidores).toHaveLength(1);
    expect(r.competidores[0].rut).toBe(SOL);
    expect(r.competidores[0]).not.toHaveProperty('mercado');
    expect(r.hasta).toBeUndefined();
    expect(r.ganadas_error).toBe(true);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: CORTE }),
      expect.stringContaining('lo ganado de los competidores'),
    );
  });

  it('la lista: si falla dónde compitió la empresa, queda lo de las actas, con el aviso', async () => {
    const { servicio, ganadas } = armar();
    ganadas.ofertasConLaEmpresa.mockRejectedValue(CORTE);
    const r = await servicio.estado(1);
    expect(r.competidores).toEqual([]);
    expect(r.ganadas_error).toBe(true);
  });

  it('la lista: sin falla no hay aviso', async () => {
    const { servicio } = armar();
    const r = await servicio.estado(1);
    expect(r).not.toHaveProperty('ganadas_error');
  });

  it('la ficha: sale sin «Lo que ha ganado» y con el aviso, y el error en el registro', async () => {
    const { servicio, ganadas, logger } = armar();
    ganadas.ultimas.mockRejectedValue(CORTE);
    const ficha = await servicio.ficha(1, SOL);
    expect(ficha.ganadas).toBeUndefined();
    expect(ficha.ganadas_error).toBe(true);
    expect(ficha.encuentros).toHaveLength(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: CORTE }),
      expect.stringContaining('lo ganado del competidor'),
    );
  });

  it('la ficha: si todo lo del mercado falla y no hay actas, es el 404 de antes y no un 500', async () => {
    const { servicio, ganadas } = armar();
    ganadas.ofertasConLaEmpresa.mockRejectedValue(CORTE);
    ganadas.hastaCuando.mockRejectedValue(CORTE);
    await expect(servicio.ficha(1, BPM)).rejects.toThrow(
      'No encontramos a ese proveedor',
    );
  });
});

describe('El repositorio de lo ganado', () => {
  type Llamada = { tabla: string; pasos: unknown[][] };
  const armarRepo = (datos: Record<string, unknown[]>, rpc: jest.Mock) => {
    const llamadas: Llamada[] = [];
    const from = jest.fn((tabla: string) => {
      const llamada: Llamada = { tabla, pasos: [] };
      llamadas.push(llamada);
      const cadena: Record<string, unknown> = {};
      for (const m of ['select', 'in', 'eq', 'order', 'limit']) {
        cadena[m] = (...args: unknown[]) => {
          llamada.pasos.push([m, ...args]);
          return cadena;
        };
      }
      cadena.then = (bien: (v: unknown) => unknown) =>
        Promise.resolve({ data: datos[tabla] ?? [], error: null }).then(bien);
      return cadena;
    });
    const repo = new GanadasDelMercadoRepository({
      client: { from, rpc },
    } as unknown as SupabaseService);
    return { repo, llamadas, from };
  };

  it('el resumen pide a la base los RUT limpios y los 90 días, junta la última y se recuerda diez minutos', async () => {
    const rpc = jest.fn((nombre: string) =>
      Promise.resolve({
        data:
          nombre === 'mercado_ganadas_resumen'
            ? [
                {
                  rut: SOL,
                  ganadas_desde: '3',
                  monto_desde: '17232920',
                  ganadas: '33',
                  monto: '90000000',
                },
              ]
            : [{ ...GANADA, rut: SOL, proveedor: 'SOL', monto: '1400000' }],
        error: null,
      }),
    );
    const { repo } = armarRepo({}, rpc);
    const r = await repo.resumen(['77.067.895-1']);
    expect(rpc).toHaveBeenCalledWith('mercado_ganadas_resumen', {
      p_ruts: [SOL],
      p_desde: desdeDiasAtras(90),
    });
    expect(rpc).toHaveBeenCalledWith('mercado_ganadas_de', {
      p_ruts: [SOL],
      p_por_rut: 1,
    });
    expect(r.get(SOL)).toEqual({
      ganadas_90_dias: 3,
      monto_90_dias: 17_232_920,
      ganadas: 33,
      monto: 90_000_000,
      ultima: GANADA,
    });
    await repo.resumen([SOL]);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('dónde ofertó la empresa: busca su RUT como viene en los crudos y trae a todos los de esas compras', async () => {
    const { repo, llamadas } = armarRepo(
      {
        mercado_ofertas: [],
        mercado_cotizaciones: [
          {
            codigo: COMPRA.codigo,
            rut: '77.067.895-1',
            proveedor: 'SOL',
            monto: 1_400_000,
            elegida: true,
          },
        ],
        mercado_compras: [COMPRA],
      },
      jest.fn(),
    );
    const ofertas = await repo.ofertasConLaEmpresa(VDS);
    const porRut = llamadas.find(
      (l) =>
        l.tabla === 'mercado_cotizaciones' &&
        l.pasos.some((p) => p[0] === 'in' && p[1] === 'rut'),
    );
    expect(porRut?.pasos).toContainEqual([
      'in',
      'rut',
      ['77.701.305-K', '77701305-K', '77.701.305-k', '77701305-k'],
    ]);
    expect(ofertas).toEqual([
      expect.objectContaining({
        codigo: COMPRA.codigo,
        rut: SOL,
        adjudicada: true,
        organismo: 'ILUSTRE MUNICIPALIDAD DE QUILLON',
      }),
    ]);
  });

  it('hasta cuándo: el día de la última carga de licitaciones y el último mes de compras ágiles', async () => {
    const { repo } = armarRepo(
      {
        mercado_cargas: [
          { mes: '2026-11-01', terminada_en: '2026-12-10T08:00:00Z' },
        ],
      },
      jest.fn(),
    );
    expect(await repo.hastaCuando()).toEqual({
      licitaciones: '2026-12-10',
      compras_agiles: '2026-11-01',
    });
  });
});
