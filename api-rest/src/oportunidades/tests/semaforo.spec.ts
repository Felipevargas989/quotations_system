import type { PinoLogger } from 'nestjs-pino';
import { instruccionesPara, LECTURA_ACTUAL } from '../lectura/lectura.service';
import type { OportunidadesRepository } from '../oportunidades.repository';
import {
  casosDe,
  guardarAprobadasDelSemaforo,
  leccionesDelSemaforo,
  leccionesValidas,
  lecturaActualDe,
  lunesDe,
  medirPorSemana,
  pedidoDeLaSemana,
} from '../semaforo/semaforo';
import type { SemaforoRepository } from '../semaforo/semaforo.repository';
import { SemaforoService } from '../semaforo/semaforo.service';

// EL SEMÁFORO QUE APRENDE (decisión 161; pasos 3 y 4 de la 113).

const fila = (
  oportunidad_id: number,
  decision: string,
  semaforo: string | null,
  creado_en: string,
) => ({ oportunidad_id, decision, semaforo, creado_en });

describe('Las semanas, en hora de Chile', () => {
  it('el lunes de la semana, aunque en UTC ya sea otro día', () => {
    // Domingo 06-12 a las 23:30 en Chile = lunes 07-12 02:30 UTC.
    expect(lunesDe(new Date('2026-12-07T02:30:00Z'))).toBe('2026-11-30');
    expect(lunesDe(new Date('2026-12-07T12:00:00Z'))).toBe('2026-12-07');
    expect(lunesDe(new Date('2026-12-05T15:00:00Z'))).toBe('2026-11-30');
  });
});

describe('Paso 4: la medición semanal', () => {
  const hoy = new Date('2026-12-05T15:00:00Z'); // sábado 05-12
  const filas = [
    // Semana del 30-11: 4 verdes tocadas, 3 descartadas.
    fila(1, 'descartada', 'verde', '2026-11-30T14:00:00Z'),
    fila(2, 'descartada', 'verde', '2026-12-01T14:00:00Z'),
    fila(3, 'descartada', 'verde', '2026-12-02T14:00:00Z'),
    fila(4, 'estudiada', 'verde', '2026-12-02T15:00:00Z'),
    fila(4, 'postulada', 'verde', '2026-12-03T15:00:00Z'),
    // Descartar, recuperar y descartar otra vez: un descarte.
    fila(5, 'descartada', 'amarillo', '2026-12-01T10:00:00Z'),
    fila(5, 'nueva', 'amarillo', '2026-12-01T11:00:00Z'),
    fila(5, 'descartada', 'amarillo', '2026-12-01T12:00:00Z'),
    fila(6, 'en_estudio', 'rojo', '2026-12-04T12:00:00Z'),
    // Sin color: no cuenta.
    fila(7, 'descartada', null, '2026-12-04T12:00:00Z'),
    // Semana del 23-11.
    fila(8, 'descartada', 'verde', '2026-11-24T12:00:00Z'),
    // Fuera de las 8 semanas.
    fila(9, 'descartada', 'verde', '2026-09-01T12:00:00Z'),
  ];

  it('cuenta por semana y color lo que se descarta, estudia y postula', () => {
    const [esta, anterior, ...resto] = medirPorSemana(filas, hoy, 8);
    expect(esta.desde).toBe('2026-11-30');
    expect(esta.hasta).toBe('2026-12-06');
    expect(esta.colores.verde).toEqual({
      descartadas: 3,
      estudiadas: 1,
      me_interesa: 0,
      postuladas: 1,
      ganadas: 0,
    });
    expect(esta.colores.amarillo.descartadas).toBe(1);
    expect(esta.colores.rojo.me_interesa).toBe(1);
    expect(esta.verdes_tocadas).toBe(4);
    expect(esta.verdes_descartadas).toBe(3);
    expect(anterior.desde).toBe('2026-11-23');
    expect(anterior.colores.verde.descartadas).toBe(1);
    expect(resto).toHaveLength(6);
    expect(
      resto.every((s) => s.verdes_tocadas === 0 && s.verdes_descartadas === 0),
    ).toBe(true);
  });

  it('fecha ocupada o no alcanzo: la verde se tocó, pero no cuenta como descartada (decisión 162)', () => {
    const conPorque = [
      {
        ...fila(1, 'descartada', 'verde', '2026-12-01T14:00:00Z'),
        motivo: 'fecha_ocupada',
      },
      {
        ...fila(2, 'descartada', 'verde', '2026-12-01T15:00:00Z'),
        motivo: 'no_alcanzo',
      },
      {
        ...fila(3, 'descartada', 'verde', '2026-12-01T16:00:00Z'),
        motivo: 'no_me_conviene',
      },
    ];
    const [esta] = medirPorSemana(conPorque, hoy, 1);
    expect(esta.colores.verde.descartadas).toBe(3);
    expect(esta.verdes_tocadas).toBe(3);
    expect(esta.verdes_descartadas).toBe(1);
  });
});

describe('Paso 3: lo que lee la IA', () => {
  const procesos = new Map([
    [
      'A-1',
      {
        tipo: 'compra_agil',
        nombre: 'Coffee break en oficinas',
        monto: 900000,
        comprador: 'Servicio de Salud, Chillán',
      },
    ],
  ]);
  const filas = [
    {
      ...fila(1, 'estudiada', 'verde', '2026-12-01T10:00:00Z'),
      codigo: 'A-1',
      razon: 'Coffee del rubro',
      motivo: null,
    },
    {
      ...fila(1, 'descartada', 'verde', '2026-12-01T11:00:00Z'),
      codigo: 'A-1',
      razon: 'Coffee del rubro',
      motivo: 'no_es_lo_mio',
    },
  ];

  it('junta las decisiones por oportunidad, en orden y con el porqué', () => {
    const [caso] = casosDe([...filas].reverse(), procesos);
    expect(caso).toMatchObject({
      codigo: 'A-1',
      tipo: 'compra_agil',
      semaforo: 'verde',
      camino: ['estudiada', 'descartada (no_es_lo_mio)'],
    });
    const pedido = pedidoDeLaSemana({
      casos: [caso],
      semanas: [],
      aprobadas: ['Regla vieja'],
      rechazadas: [],
      pendientes: ['Sin decidir'],
      montoMinimo: 700000,
    });
    expect(pedido).toContain('$700.000');
    expect(pedido).toContain('- Regla vieja');
    expect(pedido).toContain('- Sin decidir');
    expect(pedido).toContain(
      'A-1 | compra ágil | $900.000 | Servicio de Salud, Chillán | «Coffee break en oficinas» | IA: verde — Coffee del rubro | la empresa: estudiada → descartada (no_es_lo_mio)',
    );
  });

  it('con «Otro», el camino lleva lo que escribió la empresa (decisión 162)', () => {
    const [caso] = casosDe(
      [
        {
          ...fila(1, 'descartada', 'verde', '2026-12-01T11:00:00Z'),
          codigo: 'A-1',
          razon: 'Coffee del rubro',
          motivo: 'otro',
          motivo_detalle: 'Paga a 90 días',
        },
      ],
      procesos,
    );
    expect(caso.camino).toEqual(['descartada (otro: Paga a 90 días)']);
  });

  it('una lección sin casos reales suficientes no va; los códigos inventados se botan', () => {
    const codigos = new Set(['A-1', 'A-2', 'A-3']);
    expect(
      leccionesValidas(
        {
          lecciones: [
            {
              texto: 'Coffee en oficinas del comprador: amarillo',
              porque: 'De 3 verdes, descartaste 3',
              casos: ['A-1', 'A-2', 'X-9', 'A-2'],
              efecto: 'baja',
            },
            {
              texto: 'Otra',
              porque: 'Un solo caso',
              casos: ['A-3', 'X-1'],
              efecto: 'sube',
            },
            { texto: '', porque: 'x', casos: ['A-1', 'A-2'] },
          ],
        },
        codigos,
      ),
    ).toEqual([
      {
        texto: 'Coffee en oficinas del comprador: amarillo',
        porque: 'De 3 verdes, descartaste 3',
        casos: ['A-1', 'A-2'],
        efecto: 'baja',
      },
    ]);
    expect(leccionesValidas(null, codigos)).toEqual([]);
  });
});

describe('Las aprobadas cambian la lectura', () => {
  afterEach(() => guardarAprobadasDelSemaforo(new Map()));

  it('sin lecciones, se lee igual que antes', () => {
    expect(lecturaActualDe(1)).toBe(LECTURA_ACTUAL);
    const texto = instruccionesPara({
      nombre: 'VDS',
      perfil: 'Centro de eventos',
      paquetes: [],
      fijos: [],
      lecciones: leccionesDelSemaforo(1),
    });
    expect(texto).not.toContain('LECCIONES QUE APROBÓ LA EMPRESA');
  });

  it('con lecciones, van al final de las instrucciones y cambia la versión: lo abierto se relee', () => {
    guardarAprobadasDelSemaforo(
      new Map([
        [
          1,
          [
            { id: 9, texto: 'Segunda' },
            { id: 4, texto: 'Primera' },
          ],
        ],
      ]),
    );
    expect(leccionesDelSemaforo(1)).toEqual(['Primera', 'Segunda']);
    expect(leccionesDelSemaforo(2)).toEqual([]);
    expect(lecturaActualDe(1)).toBe(`${LECTURA_ACTUAL}, lecciones 4-9`);
    expect(lecturaActualDe(2)).toBe(LECTURA_ACTUAL);
    const texto = instruccionesPara({
      nombre: 'VDS',
      perfil: 'Centro de eventos',
      paquetes: [],
      fijos: [],
      lecciones: leccionesDelSemaforo(1),
    });
    expect(texto.trimEnd().endsWith('- Primera\n- Segunda')).toBe(true);
  });
});

describe('La pasada de la semana', () => {
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  } as unknown as PinoLogger;

  function armar(opciones: {
    corrida: number | null;
    filas?: unknown[];
    respuesta?: unknown;
  }) {
    const repo = {
      tomarCorrida: jest.fn().mockResolvedValue(opciones.corrida),
      decisionesDesde: jest.fn().mockResolvedValue(opciones.filas ?? []),
      lecciones: jest.fn().mockResolvedValue([
        { estado: 'aprobada', texto: 'Ya aprobada' },
        { estado: 'retirada', texto: 'Retirada' },
      ]),
      procesos: jest.fn().mockResolvedValue(new Map()),
      guardarPropuestas: jest.fn().mockResolvedValue(undefined),
      terminarCorrida: jest.fn().mockResolvedValue(undefined),
      aprobadasDeTodas: jest.fn().mockResolvedValue([]),
      decidir: jest.fn(),
    };
    const oportunidades = {
      configDe: jest.fn().mockResolvedValue({ monto_minimo: 700000 }),
      empresasConModulo: jest.fn().mockResolvedValue([{ id: 1 }]),
    };
    const parse = jest.fn().mockResolvedValue({
      parsed_output: opciones.respuesta ?? { lecciones: [] },
      usage: { input_tokens: 1000, output_tokens: 200 },
    });
    class DePrueba extends SemaforoService {
      protected cliente() {
        return { messages: { parse } } as never;
      }
    }
    const servicio = new DePrueba(
      repo as unknown as SemaforoRepository,
      oportunidades as unknown as OportunidadesRepository,
      logger,
    );
    return { servicio, repo, parse };
  }

  const dos = ['A-1', 'A-2'].map((codigo, i) => ({
    ...fila(i + 1, 'descartada', 'verde', '2026-12-01T10:00:00Z'),
    codigo,
    razon: 'del rubro',
    motivo: 'no_es_lo_mio',
  }));

  it('una por semana: si ya hubo, no llama a la IA', async () => {
    const { servicio, parse } = armar({ corrida: null });
    await expect(
      servicio.proponer(1, 'manual', new Date('2026-12-05T15:00:00Z')),
    ).resolves.toBeNull();
    expect(parse).not.toHaveBeenCalled();
  });

  it('sin decisiones no gasta IA', async () => {
    const { servicio, repo, parse } = armar({ corrida: 7 });
    await servicio.proponer(1, 'manual', new Date('2026-12-05T15:00:00Z'));
    expect(parse).not.toHaveBeenCalled();
    expect(repo.terminarCorrida).toHaveBeenCalledWith(1, 7, {
      estado: 'lista',
      decisiones: 0,
      propuestas: 0,
    });
  });

  it('lee con el cerebro común y guarda solo lo que se sostiene', async () => {
    const { servicio, repo, parse } = armar({
      corrida: 7,
      filas: dos,
      respuesta: {
        lecciones: [
          {
            texto: 'El coffee en oficinas del comprador va amarillo',
            porque: 'Descartaste 2 de 2',
            casos: ['A-1', 'A-2'],
            efecto: 'baja',
          },
        ],
      },
    });
    await servicio.proponer(1, 'reloj', new Date('2026-12-05T15:00:00Z'));
    const pedido = (parse.mock.calls as unknown[][])[0][0] as {
      system: string;
      messages: Array<{ content: string }>;
    };
    expect(pedido.system).toContain('LO QUE SABE TODA LA IA DE EVENTIA');
    expect(pedido.messages[0].content).toContain('- Ya aprobada');
    expect(pedido.messages[0].content).toContain('- Retirada');
    expect(repo.decisionesDesde).toHaveBeenCalledWith(
      1,
      '2026-10-12T04:00:00.000Z',
    );
    expect(repo.guardarPropuestas).toHaveBeenCalledWith(1, '2026-11-30', 7, [
      expect.objectContaining({ casos: ['A-1', 'A-2'] }),
    ]);
    expect(repo.terminarCorrida).toHaveBeenCalledWith(
      1,
      7,
      expect.objectContaining({
        estado: 'lista',
        decisiones: 2,
        propuestas: 1,
      }),
    );
  });

  it('si la IA falla, la pasada queda en error y se puede repetir', async () => {
    const { servicio, repo, parse } = armar({ corrida: 7, filas: dos });
    parse.mockRejectedValueOnce(new Error('sin cupo'));
    await expect(
      servicio.proponer(1, 'manual', new Date('2026-12-05T15:00:00Z')),
    ).rejects.toThrow('sin cupo');
    expect(repo.terminarCorrida).toHaveBeenCalledWith(1, 7, {
      estado: 'error',
      error: 'sin cupo',
    });
  });
});
