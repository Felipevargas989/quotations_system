import { createClient } from '@supabase/supabase-js';
import {
  ConversacionesRepository,
  type Canal,
} from '../conversaciones.repository';
import { recibosDelAviso } from '../meta/recibos';
import { Recibos } from '../recibos';

const page = (evento: object, object = 'page') => ({
  object,
  entry: [
    {
      id: 'PAG',
      messaging: [
        {
          sender: { id: 'CLI' },
          recipient: { id: 'PAG' },
          timestamp: 1458668856463,
          ...evento,
        },
      ],
    },
  ],
});
const base = { cuenta: 'PAG', contacto: 'CLI', cuando: expect.any(String) };

describe('leer los recibos', () => {
  it('WhatsApp avisa por mensaje; la hora viene en segundos', () => {
    const statuses = [
      { id: 'a', status: 'sent', timestamp: '1750030073' },
      { id: 'b', status: 'delivered', timestamp: '1750030073' },
      { id: 'c', status: 'read', timestamp: '1750030073' },
      { id: 'd', status: 'failed', timestamp: '1750030073' },
    ];
    const metadata = { phone_number_id: 'NUM' };
    const r = recibosDelAviso({
      object: 'whatsapp_business_account',
      entry: [
        { changes: [{ field: 'messages', value: { metadata, statuses } }] },
      ],
    });
    const uno = {
      canal: 'whatsapp',
      cuenta: 'NUM',
      cuando: '2025-06-15T23:27:53.000Z',
    };
    expect(r).toEqual([
      { ...uno, id: 'b', leido: false },
      { ...uno, id: 'c', leido: true },
    ]);
  });

  it('Messenger avisa hasta una hora; Instagram, con el último mensaje', () => {
    const hasta = { fecha: '2016-03-22T17:47:36.253Z' };
    const watermark = 1458668856253;
    expect(recibosDelAviso(page({ read: { watermark } }))).toEqual([
      { ...base, canal: 'messenger', hasta, leido: true },
    ]);
    expect(
      recibosDelAviso(page({ delivery: { mids: ['m'], watermark } })),
    ).toEqual([{ ...base, canal: 'messenger', hasta, leido: false }]);
    expect(recibosDelAviso(page({ read: { mid: 'm9' } }, 'instagram'))).toEqual(
      [{ ...base, canal: 'instagram', hasta: { id: 'm9' }, leido: true }],
    );
  });

  it('un mensaje, lo que leemos nosotros y la basura no son recibos', () => {
    for (const x of [
      null,
      {},
      page({ message: { mid: 'a', text: 'Hola' } }),
      page({ sender: { id: 'PAG' }, read: { mid: 'm' } }, 'instagram'),
    ])
      expect(recibosDelAviso(x)).toEqual([]);
  });
});

describe('anotarlos', () => {
  const armar = (...estaba: boolean[]) => {
    const anotarRecibo = jest.fn();
    estaba.forEach((e) => anotarRecibo.mockResolvedValueOnce(e));
    const warn = jest.fn();
    const canalDe = jest.fn().mockResolvedValue({ id: 1, activo: true });
    const recibos = new Recibos(
      { canalDe, anotarRecibo } as never,
      { warn },
      { esElEquipo: jest.fn() },
      0,
    );
    return { recibos, anotarRecibo, canalDe, warn };
  };
  const [r] = recibosDelAviso(page({ read: { watermark: 1 } }));

  it('si el mensaje todavía no está, prueba una vez más', async () => {
    const { recibos, anotarRecibo } = armar(false, false);
    await recibos.anotar([r]);
    expect(anotarRecibo).toHaveBeenCalledTimes(2);
  });

  it('un error se anota y no corta los demás', async () => {
    const { recibos, anotarRecibo, warn } = armar();
    anotarRecibo.mockRejectedValueOnce(new Error('x'));
    anotarRecibo.mockResolvedValueOnce(true);
    await recibos.anotar([r, r]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(anotarRecibo).toHaveBeenCalledTimes(2);
  });
});

describe('en la base', () => {
  const CANAL = { id: 4, company_id: 1 } as Canal;
  /** El cliente de verdad, sin red: guarda lo que pide. */
  const armar = (filas: unknown[]) => {
    const pedidos: string[] = [];
    const client = createClient('https://x.supabase.co', 'k', {
      global: {
        fetch: (url: unknown, init?: RequestInit) => {
          const u = new URL(String(url));
          pedidos.push(
            `${init?.method} ${u.pathname.split('/').pop()} ${decodeURIComponent(u.search)} ${(init?.body as string | undefined) ?? ''}`,
          );
          return Promise.resolve(
            init?.method === 'GET'
              ? Response.json(filas)
              : new Response(null, { status: 204 }),
          );
        },
      },
    });
    return { repo: new ConversacionesRepository({ client } as never), pedidos };
  };
  const cuando = '2026-12-25T20:05:00.000Z';
  const SALE = 'company_id=eq.1&conversacion_id=eq.7&sentido=eq.sale';

  it('WhatsApp: solo ese mensaje, y leído es también entregado', async () => {
    const { repo, pedidos } = armar([{ conversacion_id: 7, enviado_en: 'E' }]);
    const r = { canal: 'whatsapp', cuenta: 'N', leido: true, cuando } as const;
    expect(await repo.anotarRecibo(CANAL, { ...r, id: 'w1' })).toBe(true);
    expect(pedidos.slice(1)).toEqual(
      ['entregado_en', 'leido_en'].map(
        (c) =>
          `PATCH mensajes_de_conversacion ?${SALE}&estado=eq.enviado&${c}=is.null&id_externo=eq.w1 {"${c}":"${cuando}"}`,
      ),
    );
  });

  it('Messenger: todo lo de esa persona hasta la hora', async () => {
    const { repo, pedidos } = armar([{ id: 7 }]);
    await repo.anotarRecibo(CANAL, {
      canal: 'messenger',
      cuenta: 'PAG',
      contacto: 'CLI',
      hasta: { fecha: cuando },
      leido: false,
      cuando,
    });
    expect(pedidos).toEqual([
      'GET conversaciones ?select=id&canal_id=eq.4&contacto_id_externo=eq.CLI&limit=1 ',
      `PATCH mensajes_de_conversacion ?${SALE}&estado=eq.enviado&entregado_en=is.null&enviado_en=lte.${cuando} {"entregado_en":"${cuando}"}`,
    ]);
  });

  it('si el mensaje no está, lo dice y no cambia nada', async () => {
    const { repo, pedidos } = armar([]);
    const r = {
      canal: 'instagram',
      cuenta: 'IG',
      leido: true,
      cuando,
    } as const;
    const hasta = { id: 'm9' };
    expect(await repo.anotarRecibo(CANAL, { ...r, contacto: 'C', hasta })).toBe(
      false,
    );
    expect(pedidos).toHaveLength(1);
  });
});
