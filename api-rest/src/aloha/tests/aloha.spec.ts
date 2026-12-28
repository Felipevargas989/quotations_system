import { createHmac } from 'crypto';
import type { AvisoParaGuardar } from '../aloha.repository';
import { AlohaService, limpiarSecreto, tipoDelEvento } from '../aloha.service';
import { cabecerasDeHospitality, verificarFirmaAloha } from '../firma';

/**
 * LOS AVISOS DE ALOHA (doc 26 §3, 30-11-2026).
 *
 * La firma es la puerta: si deja pasar un aviso falso, mañana alguien
 * inventa pagos que piden boleta; si rechaza uno bueno, el huésped que
 * pagó no aparece. Las pruebas cubren los dos lados, más el cuerpo con
 * tildes y eñes (los nombres de los huéspedes), que es donde fallan las
 * firmas hechas sobre el JSON reinterpretado.
 */

const SECRETO = 'whsec_de_prueba';
const AHORA = 1_764_500_000;

const firmar = (ts: string, cuerpo: Buffer, secreto = SECRETO) =>
  'sha256=' +
  createHmac('sha256', secreto).update(`${ts}.`).update(cuerpo).digest('hex');

// Un cuerpo como lo serializa PHP: la eñe y la barra escapadas.
const CUERPO = Buffer.from(
  '{"event":"booking.checked_in","data":{"guest":"Mu\\u00f1oz","url":"https:\\/\\/x"}}',
  'utf8',
);

describe('la firma de los avisos de Aloha', () => {
  it('acepta un aviso bien firmado', () => {
    const ts = String(AHORA);
    expect(
      verificarFirmaAloha(
        SECRETO,
        CUERPO,
        { firma: firmar(ts, CUERPO), timestamp: ts },
        AHORA,
      ),
    ).toBe(true);
  });

  it('firma los bytes crudos: el mismo JSON vuelto a serializar NO calza', () => {
    const ts = String(AHORA);
    const reserializado = Buffer.from(
      JSON.stringify(JSON.parse(CUERPO.toString('utf8'))),
      'utf8',
    );
    expect(reserializado.equals(CUERPO)).toBe(false);
    expect(
      verificarFirmaAloha(
        SECRETO,
        reserializado,
        { firma: firmar(ts, CUERPO), timestamp: ts },
        AHORA,
      ),
    ).toBe(false);
  });

  it('rechaza otro secreto, otro cuerpo o la hora cambiada', () => {
    const ts = String(AHORA);
    const buena = firmar(ts, CUERPO);
    expect(
      verificarFirmaAloha(
        'otro',
        CUERPO,
        { firma: buena, timestamp: ts },
        AHORA,
      ),
    ).toBe(false);
    expect(
      verificarFirmaAloha(
        SECRETO,
        Buffer.from('{"event":"booking.payment_registered"}'),
        { firma: buena, timestamp: ts },
        AHORA,
      ),
    ).toBe(false);
    expect(
      verificarFirmaAloha(
        SECRETO,
        CUERPO,
        { firma: buena, timestamp: String(AHORA + 1) },
        AHORA,
      ),
    ).toBe(false);
  });

  it('rechaza un aviso de hace más de 5 minutos o del futuro', () => {
    for (const ts of [String(AHORA - 301), String(AHORA + 301)]) {
      expect(
        verificarFirmaAloha(
          SECRETO,
          CUERPO,
          { firma: firmar(ts, CUERPO), timestamp: ts },
          AHORA,
        ),
      ).toBe(false);
    }
  });

  it('rechaza sin firma, sin hora, con hora rara o sin secreto', () => {
    const ts = String(AHORA);
    const buena = firmar(ts, CUERPO);
    expect(verificarFirmaAloha(SECRETO, CUERPO, { timestamp: ts }, AHORA)).toBe(
      false,
    );
    expect(verificarFirmaAloha(SECRETO, CUERPO, { firma: buena }, AHORA)).toBe(
      false,
    );
    expect(
      verificarFirmaAloha(
        SECRETO,
        CUERPO,
        { firma: buena, timestamp: '17645e5' },
        AHORA,
      ),
    ).toBe(false);
    expect(
      verificarFirmaAloha('', CUERPO, { firma: buena, timestamp: ts }, AHORA),
    ).toBe(false);
  });
});

describe('la firma de Hospitality (Aloha-Signature)', () => {
  it('lee t y v1 y los deja como la firma de siempre', () => {
    expect(cabecerasDeHospitality('t=1796066743,v1=abcd')).toEqual({
      timestamp: '1796066743',
      firma: 'sha256=abcd',
    });
    expect(cabecerasDeHospitality(undefined)).toEqual({});
    expect(cabecerasDeHospitality('v1=abcd')).toEqual({});
  });

  it('un aviso firmado como Hospitality queda válido y con su id', async () => {
    const guardados: AvisoParaGuardar[] = [];
    const servicio = new AlohaService(
      {
        get: (k: string) =>
          ({ ALOHA_EMPRESA: '1', ALOHA_WEBHOOK_SECRET: SECRETO })[k],
      } as never,
      {
        guardar: (a: AvisoParaGuardar) => {
          guardados.push(a);
          return Promise.resolve(true);
        },
      } as never,
      { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() } as never,
    );
    const ts = String(Math.floor(Date.now() / 1000));
    const v1 = firmar(ts, CUERPO).slice('sha256='.length);
    const r = await servicio.recibir(CUERPO, {
      'aloha-signature': `t=${ts},v1=${v1}`,
      'aloha-webhook-id': 'afe88715-8b04-4427-8673-be95535ae239',
    });
    expect(r).toEqual({ estado: 'guardado', firma: 'valida' });
    expect(guardados[0].avisoId).toBe('afe88715-8b04-4427-8673-be95535ae239');
  });
});

describe('el secreto pegado en Railway', () => {
  it('quita espacios, saltos de línea y comillas', () => {
    expect(limpiarSecreto('  whsec_abc\n')).toBe('whsec_abc');
    expect(limpiarSecreto('"whsec_abc"')).toBe('whsec_abc');
    expect(limpiarSecreto(" 'whsec_abc' ")).toBe('whsec_abc');
    expect(limpiarSecreto(undefined)).toBe('');
  });
});

describe('el nombre del evento', () => {
  it('lo lee arriba del cuerpo si viene', () => {
    expect(tipoDelEvento('{"event":"booking.checked_in"}')).toBe(
      'booking.checked_in',
    );
    expect(tipoDelEvento('{"type":"booking.refunded"}')).toBe(
      'booking.refunded',
    );
  });
  it('sin nombre o sin JSON, queda vacío', () => {
    expect(tipoDelEvento('{"data":{}}')).toBeNull();
    expect(tipoDelEvento('no es json')).toBeNull();
  });
});

describe('recibir un aviso', () => {
  const armar = (variables: Record<string, string | undefined>) => {
    const guardados: AvisoParaGuardar[] = [];
    let repetir = false;
    const repo = {
      guardar: jest.fn((a: AvisoParaGuardar) => {
        guardados.push(a);
        return Promise.resolve(!repetir);
      }),
    };
    const config = { get: (k: string) => variables[k] };
    const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
    const servicio = new AlohaService(
      config as never,
      repo as never,
      logger as never,
    );
    return {
      servicio,
      repo,
      guardados,
      repetirLaProxima: () => (repetir = true),
    };
  };

  const ahora = () => String(Math.floor(Date.now() / 1000));

  it('sin ALOHA_EMPRESA la puerta está apagada y no guarda nada', async () => {
    const { servicio, repo } = armar({ ALOHA_WEBHOOK_SECRET: SECRETO });
    await expect(servicio.recibir(CUERPO, {})).resolves.toEqual({
      estado: 'apagado',
    });
    expect(repo.guardar).not.toHaveBeenCalled();
  });

  it('guarda el aviso válido con su empresa, su id, su evento y el cuerpo tal cual', async () => {
    const { servicio, guardados } = armar({
      ALOHA_EMPRESA: '1',
      ALOHA_WEBHOOK_SECRET: SECRETO,
    });
    const ts = ahora();
    const r = await servicio.recibir(CUERPO, {
      'x-webhook-id': 'b6f1c0de-0000-4000-8000-000000000001',
      'x-webhook-timestamp': ts,
      'x-webhook-signature': firmar(ts, CUERPO),
      'x-webhook-retry': '2',
      'user-agent': 'AlohaPay-Webhooks/1.0',
      'aloha-otra-cosa': 'se guarda',
      authorization: 'no se guarda',
    });
    expect(r).toEqual({ estado: 'guardado', firma: 'valida' });
    expect(guardados[0]).toMatchObject({
      companyId: 1,
      avisoId: 'b6f1c0de-0000-4000-8000-000000000001',
      evento: 'booking.checked_in',
      firma: 'valida',
      intento: 2,
      cuerpo: CUERPO.toString('utf8'),
    });
    expect(guardados[0].cabeceras).not.toHaveProperty('authorization');
    expect(guardados[0].cabeceras['aloha-otra-cosa']).toBe('se guarda');
  });

  it('una firma que no calza queda guardada como inválida', async () => {
    const { servicio, guardados } = armar({
      ALOHA_EMPRESA: '1',
      ALOHA_WEBHOOK_SECRET: SECRETO,
    });
    const ts = ahora();
    const r = await servicio.recibir(CUERPO, {
      'x-webhook-timestamp': ts,
      'x-webhook-signature': firmar(ts, CUERPO, 'otro'),
    });
    expect(r).toEqual({ estado: 'guardado', firma: 'invalida' });
    expect(guardados[0].firma).toBe('invalida');
  });

  it.each([
    ['bien firmado, avisa al chat', SECRETO, 1],
    ['mal firmado, a nadie', 'otro', 0],
  ])('%s', async (_que, secreto, veces) => {
    const { servicio } = armar({
      ALOHA_EMPRESA: '1',
      ALOHA_WEBHOOK_SECRET: SECRETO,
    });
    servicio.alMoverse = jest.fn().mockResolvedValue(undefined);
    const id = '01a2a8cb-df1e-7394-97df-497205c07cd4';
    const pago = Buffer.from(
      JSON.stringify({
        type: 'booking.payment_registered',
        data: { object: 'booking', id },
      }),
    );
    const ts = ahora();
    await servicio.recibir(pago, {
      'x-webhook-timestamp': ts,
      'x-webhook-signature': firmar(ts, pago, secreto),
    });
    expect(servicio.alMoverse).toHaveBeenCalledTimes(veces);
    if (veces) expect(servicio.alMoverse).toHaveBeenCalledWith(1, id);
  });

  it.each([
    ['booking.payment_registered', SECRETO, 1],
    ['booking.payment_reverted', SECRETO, 1],
    ['booking.checked_in', SECRETO, 0],
    ['booking.payment_registered', 'otro', 0],
  ])(
    'doc 26 §7.5: %s le toca a la caja, si viene bien firmado',
    async (type, secreto, veces) => {
      const { servicio } = armar({
        ALOHA_EMPRESA: '1',
        ALOHA_WEBHOOK_SECRET: SECRETO,
      });
      servicio.alPagar = jest.fn().mockResolvedValue(0);
      const cuerpo = Buffer.from(JSON.stringify({ type }));
      const ts = ahora();
      await servicio.recibir(cuerpo, {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': firmar(ts, cuerpo, secreto),
      });
      expect(servicio.alPagar).toHaveBeenCalledTimes(veces);
    },
  );

  it('sin secreto guarda el aviso como sin_secreto', async () => {
    const { servicio, guardados } = armar({ ALOHA_EMPRESA: '1' });
    const r = await servicio.recibir(CUERPO, {});
    expect(r).toEqual({ estado: 'guardado', firma: 'sin_secreto' });
    expect(guardados[0].firma).toBe('sin_secreto');
  });

  it('un aviso válido repetido no se guarda dos veces', async () => {
    const { servicio, repetirLaProxima } = armar({
      ALOHA_EMPRESA: '1',
      ALOHA_WEBHOOK_SECRET: SECRETO,
    });
    repetirLaProxima();
    const ts = ahora();
    await expect(
      servicio.recibir(CUERPO, {
        'x-webhook-id': 'x',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': firmar(ts, CUERPO),
      }),
    ).resolves.toEqual({ estado: 'repetido' });
  });

  it('corta un cuerpo gigante', async () => {
    const { servicio, guardados } = armar({ ALOHA_EMPRESA: '1' });
    await servicio.recibir(Buffer.alloc(200 * 1024, 'a'), {});
    expect(guardados[0].cuerpo.length).toBe(64 * 1024);
  });
});
