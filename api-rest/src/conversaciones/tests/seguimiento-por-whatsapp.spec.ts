import { sumarDias } from 'src/quotations/generar/fechas';
import { fechaEnChile } from 'src/quotations/seguimiento/elegibles';
import {
  mensajeDe,
  NO_SIGUE,
  notaDeEnviado,
  notaDeNoLlego,
  repartir,
  yaSeLeEnvio,
  type LoQueSeSabe,
} from '../seguimiento/reglas';
import { SeguimientoPorWhatsappService } from '../seguimiento/seguimiento-por-whatsapp.service';
import type {
  CotizacionParaEscribir,
  NotaDeUna,
} from '../seguimiento/seguimiento.repository';
import { USUARIO } from './piezas';

const HOY = '2026-12-27';
const Q: CotizacionParaEscribir = {
  id: 'q1',
  quotation_number: 862,
  quotation_status: 'enviada',
  created_at: '2026-12-01T12:00:00Z',
  sent_at: '2026-12-01T12:00:00Z',
  event_type: 'Paseo',
  event_date: '2099-01-17T00:00:00+00:00',
  event_end_date: null,
  people_count: 37,
  client_id: 'c1',
  client_contact_id: 5,
  contact_name: null,
  clients: {
    name: 'Empresa de Prueba',
    email: 'ana@example.com',
    phone: '42 258 1234',
    client_contacts: [
      { id: 5, name: 'Ana María Soto', email: null, phone: '9 1234 5678' },
    ],
  },
};
const nota = (n: Partial<NotaDeUna> = {}): NotaDeUna => ({
  id: 9,
  quotation_id: 'q1',
  created_at: '2026-12-10T12:00:00Z',
  tipo: 'whatsapp',
  note: 'Escribirle',
  next_contact_date: '2026-12-20',
  next_contact_done_at: null,
  ...n,
});
const SIN_CORREO = { ...Q, clients: { ...Q.clients!, email: null } };
const SOLO_FIJO = {
  ...Q,
  clients: { ...Q.clients!, client_contacts: [] },
};

describe('en qué grupo va cada una', () => {
  const va = (
    q: CotizacionParaEscribir,
    notas: NotaDeUna[],
    mas: Partial<LoQueSeSabe> = {},
  ) =>
    repartir(q, {
      notas,
      hoy: HOY,
      conTope: false,
      borradorEn: null,
      escribio: null,
      hayWhatsapp: true,
      ...mas,
    });
  const hechos = (...dias: string[]) =>
    dias.map((d) =>
      nota({ created_at: `${d}T12:00:00Z`, note: 'Se realiza seguimiento.' }),
    );

  it('con correo, siempre correo, aunque la nota diga WhatsApp', () =>
    expect(va(Q, [nota()])).toMatchObject({ grupo: 'enviar', via: 'correo' }));
  it('sin correo, WhatsApp', () =>
    expect(va(SIN_CORREO, [nota({ tipo: 'correo' })])).toMatchObject({
      grupo: 'enviar',
      via: 'whatsapp',
    }));
  it('sin correo ni celular, se dice', () =>
    expect(
      va({ ...SOLO_FIJO, clients: { ...SOLO_FIJO.clients, email: null } }, [
        nota(),
      ])?.motivo,
    ).toBe('Falta un correo o un celular'));
  it('con tres sin respuesta, se llama o se da de baja', () =>
    expect(
      va(Q, hechos('2026-11-30', '2026-12-08', '2026-12-15')),
    ).toMatchObject({
      grupo: 'llamar',
      van: 3,
      motivo: 'Lleva 3 seguimientos y no responde',
    }));
  it('una llamada vencida se llama', () =>
    expect(va(Q, [nota({ tipo: 'llamada' })])?.motivo).toBe(
      'Tocaba llamar el 20-12',
    ));
  it('si se le escribió hace menos de una semana, se espera', () =>
    expect(va(Q, hechos('2026-12-25'))).toMatchObject({
      grupo: 'todavia_no',
      motivo: 'Se le escribió el 25-12: desde el 01-01',
    }));
  it('la 815: su evento es mañana, no se espera', () =>
    expect(
      va({ ...Q, event_date: '2026-12-28' }, hechos('2026-12-25')),
    ).toMatchObject({
      grupo: 'llamar',
      motivo: 'Se le escribió el 25-12 y su evento es el 28-12',
    }));
  it('sin correo y con el WhatsApp sin contestar, se llama', () =>
    expect(
      va(SIN_CORREO, [
        nota({ created_at: '2026-12-10T12:00:00Z', note: notaDeEnviado('x') }),
      ]),
    ).toMatchObject({ grupo: 'llamar' }));
  it('si escribió esta semana, se sigue en su chat', () =>
    expect(
      va(Q, hechos('2026-11-30', '2026-12-08', '2026-12-15'), {
        escribio: { en: '2026-12-26T12:00:00Z', chat: 44, por: 'messenger' },
      }),
    ).toMatchObject({ grupo: 'todavia_no', chat: 44 }));
  const hablo = (
    por: 'whatsapp' | 'messenger',
    en = '2026-12-05T12:00:00Z',
  ) => ({
    escribio: { en, chat: 44, por },
  });
  it('habló por WhatsApp: por ahí, aunque tenga correo', () =>
    expect(va(Q, [nota()], hablo('whatsapp'))).toMatchObject({
      via: 'whatsapp',
      porque: 'habló por WhatsApp',
    }));
  it('habló por WhatsApp y no contestó el seguimiento: sigue el correo', () =>
    expect(
      va(Q, [nota({ note: notaDeEnviado('x') })], hablo('whatsapp')),
    ).toMatchObject({ grupo: 'enviar', via: 'correo' }));
  it('habló por Messenger: correo, y si no hay, WhatsApp', () => {
    expect(va(Q, [nota()], hablo('messenger'))?.via).toBe('correo');
    expect(va(SIN_CORREO, [nota()], hablo('messenger'))?.via).toBe('whatsapp');
  });
  it('sin fecha anotada, a los 7 días de lo último', () => {
    const sin = (dia: string) =>
      nota({
        created_at: `${dia}T12:00:00Z`,
        note: 'x',
        next_contact_date: null,
      });
    expect(va(Q, [])?.grupo).toBe('enviar');
    expect(va(Q, [sin('2026-12-19')])?.grupo).toBe('enviar');
    expect(va(Q, [sin('2026-12-20')])).toBeNull();
  });
  it('si dijo que no sigue, se da de baja sin esperar', () =>
    expect(
      va(
        Q,
        [
          nota({
            created_at: '2026-12-26T18:00:00Z',
            tipo: 'llamada',
            note: `${NO_SIGUE}, por Messenger.`,
            next_contact_date: '2026-12-25',
          }),
        ],
        hablo('messenger', '2026-12-26T12:00:00Z'),
      ),
    ).toMatchObject({
      grupo: 'llamar',
      motivo: 'Dijo que no sigue: dala de baja',
    }));
  it('un tope, un borrador o un cambio pedido frenan', () => {
    expect(va(Q, [nota()], { conTope: true })?.grupo).toBe('todavia_no');
    expect(va(Q, [nota()], { borradorEn: 'contacto@x.cl' })?.motivo).toContain(
      'contacto@',
    );
    expect(
      va(Q, [nota({ note: 'Cliente pide modificar la cotización' })])?.motivo,
    ).toContain('cambio');
  });
  it('sin vencer, con el evento pasado o ya aceptada, no aparece', () => {
    expect(va(Q, [nota({ next_contact_date: HOY })])).toBeNull();
    expect(va({ ...Q, event_date: '2026-12-17' }, [nota()])).toBeNull();
    expect(va({ ...Q, quotation_status: 'aceptada' }, [nota()])).toBeNull();
  });
});

describe('el mensaje', () => {
  it('nombra la cotización y su fecha', () => {
    expect(mensajeDe(Q, HOY)).toMatchObject({
      plantilla: 'retomar_consulta',
      texto:
        'Hola Ana, te escribimos de Valle del Sol Quillón por tu consulta sobre la cotización N° 862 para el 17 de enero. ¿Te interesa todavía? Respóndenos por aquí y lo vemos.',
    });
  });
  it('a una aceptada no le pregunta si le interesa', () => {
    const m = mensajeDe({ ...Q, quotation_status: 'aceptada' }, HOY);
    expect(m.plantilla).toBe('cotizacion_o_reserva');
    expect(m.texto).not.toContain('interesa');
  });
});

describe('uno solo', () => {
  const enviado = nota({
    created_at: '2026-12-26T12:00:00Z',
    note: `A pedido de Ana: ${notaDeEnviado('8585').replace('S', 's')}`,
  });
  it('lo reconoce en la bitácora', () => {
    expect(yaSeLeEnvio([nota()])).toBeNull();
    expect(yaSeLeEnvio([enviado, nota()])).toBe(enviado.created_at);
  });
  it('si no llegó, no cuenta', () => {
    const fallo = nota({
      created_at: '2026-12-26T12:05:00Z',
      note: notaDeNoLlego('sin WhatsApp.'),
    });
    expect(yaSeLeEnvio([fallo, enviado])).toBeNull();
  });
});

describe('enviar', () => {
  const armar = (
    o: {
      notas?: NotaDeUna[];
      escribir?: object;
      chats?: object[];
      belia?: string;
      fallidos?: object[];
    } = {},
  ) => {
    const repo = {
      cotizacion: () => Promise.resolve(Q),
      porNumero: () => Promise.resolve(Q),
      notas: jest.fn().mockResolvedValue(o.notas ?? [nota()]),
      chats: () => Promise.resolve(o.chats ?? []),
      fallidos: () => Promise.resolve(o.fallidos ?? []),
    };
    const chats = {
      canales: () =>
        Promise.resolve([{ id: 4, activo: true, belia: o.belia ?? 'sola' }]),
      anotar: jest.fn(),
      cambiar: jest.fn(),
    };
    const nuevo = {
      opciones: () =>
        Promise.resolve({
          canales: [{ id: 4, nombre: '8585', tipo: 'whatsapp' }],
        }),
      escribir: jest.fn().mockResolvedValue({
        conversacion: { id: 7 },
        enviado: true,
        abierto: false,
        motivo: null,
        ...o.escribir,
      }),
    };
    const bitacora = {
      crearComoBeliaAPedidoDe: jest.fn(),
      crearComoBelia: jest.fn(),
      update: jest.fn(),
    };
    const s = new SeguimientoPorWhatsappService(
      repo as never,
      chats as never,
      nuevo as never,
      bitacora as never,
      {
        exigirElTipo: () => Promise.resolve(),
        tiposDelCargo: () => Promise.resolve(null),
      } as never,
      { setContext: jest.fn(), error: jest.fn() } as never,
    );
    return { s, chats, nuevo, bitacora };
  };

  it('sale, se anota, cierra el compromiso y queda con Bela', async () => {
    const { s, chats, bitacora } = armar();
    expect(await s.enviar(USUARIO, 'q1')).toMatchObject({
      accion: 'enviado',
      chat: 7,
    });
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledWith(
      USUARIO,
      expect.objectContaining({
        // Tiene correo: si no contesta, sigue por ahí. Su evento está lejos.
        tipo: 'correo',
        next_contact_date: sumarDias(fechaEnChile(), 21),
      }),
    );
    expect(bitacora.update.mock.calls[0]).toContain(9);
    expect(chats.cambiar).toHaveBeenCalledWith(
      7,
      1,
      expect.objectContaining({ client_id: 'c1', estado: 'belia' }),
    );
  });

  it('si el chat era de alguien, sigue siendo suyo', async () => {
    const { s, chats } = armar({
      chats: [{ id: 7, canal_id: 4, asignada_a: 'u9' }],
    });
    await s.enviar(USUARIO, 'q1');
    expect(chats.cambiar).toHaveBeenCalledWith(7, 1, { client_id: 'c1' });
  });

  it('donde Bela solo sugiere, queda con la persona', async () => {
    const { s, chats } = armar({ belia: 'sugiere' });
    await s.enviar(USUARIO, 'q1');
    expect(chats.cambiar).toHaveBeenCalledWith(7, 1, { client_id: 'c1' });
  });

  it('no se le escribe dos veces, salvo que alguien lo pida', async () => {
    const { s, nuevo } = armar({ notas: [nota({ note: notaDeEnviado('x') })] });
    expect((await s.enviar(USUARIO, 'q1')).accion).toBe('saltada');
    expect(nuevo.escribir).not.toHaveBeenCalled();
    await s.enviar(USUARIO, 'q1', { otra_vez: true });
    expect(nuevo.escribir).toHaveBeenCalledTimes(1);
  });

  it('dos clics a la vez mandan uno', async () => {
    const { s, nuevo } = armar();
    await Promise.all([s.enviar(USUARIO, 'q1'), s.enviar(USUARIO, 'q1')]);
    expect(nuevo.escribir).toHaveBeenCalledTimes(1);
  });

  it('si no salió, no se anota como enviado', async () => {
    const { s, bitacora } = armar({
      escribir: { enviado: false, motivo: 'Falta la tarjeta.' },
    });
    expect(await s.enviar(USUARIO, 'q1')).toMatchObject({
      accion: 'saltada',
      motivo: 'Falta la tarjeta.',
    });
    expect(bitacora.crearComoBeliaAPedidoDe).not.toHaveBeenCalled();
  });

  it('con la ventana abierta no gasta ni anota', async () => {
    const { s, bitacora } = armar({
      escribir: { enviado: false, abierto: true },
    });
    expect((await s.enviar(USUARIO, 'q1')).accion).toBe('abierto');
    expect(bitacora.crearComoBeliaAPedidoDe).not.toHaveBeenCalled();
  });

  it('si no llegó, vuelve a pedir contacto por correo', async () => {
    const cuando = '2026-12-26T12:00:00Z';
    const { s, bitacora } = armar({
      notas: [nota({ note: notaDeEnviado('x'), created_at: cuando })],
      fallidos: [
        {
          texto: 'por tu consulta sobre la cotización N° 862 para',
          error: 'No tiene WhatsApp.',
          created_at: cuando,
        },
      ],
    });
    expect(await s.revisar(USUARIO)).toEqual({ cambiaron: ['q1'] });
    expect(bitacora.crearComoBelia).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ tipo: 'correo' }),
    );
  });

  it('el que falló al tiro no se anota otra vez', async () => {
    const { s } = armar({
      fallidos: [
        {
          texto: 'la cotización N° 862 ',
          error: null,
          created_at: '2026-12-26T12:00:00Z',
        },
      ],
    });
    expect(await s.revisar(USUARIO)).toEqual({ cambiaron: [] });
  });
});
