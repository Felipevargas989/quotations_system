import { BuzonDeOutlook } from '../correo/buzon-outlook';
import { carpetaDe, type Cerrado } from '../correo/carpeta';
import { CorreoDelChat } from '../correo/correo-del-chat.service';
import type { CorreoLeido } from '../correo/correo-leido';
import { textoDelHtml } from '../correo/limpiar';
import { armarMime } from '../correo/mime';
import { CorreoParaLaRutina } from '../correo/para-la-rutina';
import type { Canal } from '../tipos';

// Lo que va alrededor de contestar un correo: las tablas, la copia, la
// carpeta al cerrar y lo que sabe la rutina (doc 28 §78).

const RESERVAS = 'reservas@valledelsolquillon.cl';

const correo = (c: Partial<CorreoLeido> = {}): CorreoLeido => ({
  id: 'c1',
  hilo: 'h1',
  de: 'ana@gmail.com',
  nombre: 'Ana Pérez',
  responderA: null,
  para: [RESERVAS],
  asunto: 'Cabaña para enero',
  texto: 'Hola, quisiera una cabaña para 4 personas.',
  cabeceras: {},
  archivos: [],
  fecha: new Date().toISOString(),
  sentido: 'entra',
  ...c,
});

const CANAL = {
  id: 9,
  company_id: 1,
  tipo: 'correo',
  id_externo: RESERVAS,
  activo: true,
} as Canal;

describe('las tablas de un correo', () => {
  it('una fila corta va en una línea', () => {
    expect(
      textoDelHtml(
        '<table><tr><td><p>Hola, Ana:</p><table><tr><th>Cabaña</th><th>Total</th></tr><tr><td>Con desayuno</td><td>$364.000</td></tr></table><p>Saludos</p></td></tr></table>',
      ).replace(/\n+/g, '\n'),
    ).toBe('Hola, Ana:\nCabaña · Total\nCon desayuno · $364.000\nSaludos');
  });

  it('la que ordena la página no pega un texto con otro', () => {
    const largo = 'Escribimos para coordinar la visita del grupo '.repeat(3);
    expect(
      textoDelHtml(`<table><tr><td>${largo}</td><td>Ana</td></tr></table>`),
    ).toBe(`${largo.trim()}\nAna`);
  });
});

describe('a quién más se le contesta', () => {
  const s = new CorreoDelChat({} as never, {} as never, {} as never);
  const EVA = 'eva@empresa.cl';

  it('los de afuera en copia, sin los nuestros ni las máquinas', () => {
    expect(
      s.aQuienMas(
        correo({
          de: EVA,
          para: [RESERVAS, 'jefe@empresa.cl'],
          copia: [
            'Rrhh@Empresa.cl',
            'camila@valledelsolquillon.cl',
            'no-reply@empresa.cl',
            EVA,
          ],
        }),
        EVA,
      ),
    ).toEqual(['jefe@empresa.cl', 'rrhh@empresa.cl']);
  });

  it('quien cotiza en varios complejos no los mete en la respuesta', () => {
    expect(
      s.aQuienMas(
        correo({ para: [RESERVAS, 'ventas@otro.cl'] }),
        'ana@gmail.com',
      ),
    ).toEqual([]);
  });

  it('un formulario no lleva copia', () => {
    expect(
      s.aQuienMas(
        correo({ de: 'contacto@devacaschile.com', copia: ['x@y.cl'] }),
        'ana@gmail.com',
      ),
    ).toEqual([]);
  });

  it('en Gmail sale en el encabezado', () => {
    const mime = (copia: string[]) =>
      armarMime({
        de: 'casa@gmail.com',
        para: EVA,
        copia,
        asunto: 'Re: x',
        html: '',
        imagenes: [],
      }).toString();
    expect(mime(['a@b.cl', 'c@d.cl'])).toContain('\r\nCc: a@b.cl, c@d.cl\r\n');
    expect(mime([])).not.toContain('Cc:');
  });
});

describe('a qué carpeta va el correo de un chat cerrado', () => {
  const GMAIL = 'complejovalledelsol@gmail.com';
  const cerrado = (c: Partial<Cerrado> = {}): Cerrado => ({
    persona: 'ana@gmail.com',
    asunto: 'Consulta',
    texto: '¿Tienen cabaña para 4?',
    motivo: 'consulta',
    tipoDeCliente: null,
    reservo: false,
    ...c,
  });

  it.each([
    ['una cabaña', RESERVAS, {}, 'Cabañas atendidas'],
    ['una cabaña en Gmail', GMAIL, {}, '1. Cabañas/Consultas'],
    [
      'la que reservó',
      GMAIL,
      { reservo: true },
      '1. Cabañas/Reservas confirmadas',
    ],
    [
      'una empresa',
      GMAIL,
      { persona: 'eva@empresa.cl', texto: 'Paseo para 40' },
      '2. Eventos/Empresas y paseos',
    ],
    [
      'un matrimonio',
      'recepcion@valledelsolquillon.cl',
      { asunto: 'Matrimonio en marzo' },
      'Matrimonios',
    ],
    // En reservas@ las empresas se quedan a la vista.
    ['una empresa en reservas@', RESERVAS, { persona: 'e@empresa.cl' }, null],
    ['lo que no se entiende', GMAIL, { texto: 'Hola' }, null],
    [
      'reservar en el restaurante no es una cabaña',
      'contacto@valledelsolquillon.cl',
      { asunto: 'Solicitud de reserva restaurante', texto: 'Somos 20' },
      null,
    ],
  ])('%s', (_, buzon, c, carpeta) => {
    expect(carpetaDe(buzon, cerrado(c))).toBe(carpeta);
  });

  const outlook = (o: {
    bandera?: string;
    suyos?: string;
    esta?: string;
    escribe?: boolean;
  }) => {
    const pedidos: { metodo: string; url: string; cuerpo?: string }[] = [];
    const pedir = jest.fn((url: string, init: RequestInit) => {
      const u = decodeURIComponent(url);
      pedidos.push({
        metodo: init.method ?? 'GET',
        url: u,
        cuerpo: init.body as string | undefined,
      });
      const r = u.includes('login.microsoftonline')
        ? { access_token: 't', expires_in: 3600 }
        : u.includes('mailFolders/inbox?')
          ? { id: 'bandeja' }
          : u.includes('mailFolders/clientes/childFolders')
            ? { value: [{ id: 'ccu', displayName: 'CCU' }] }
            : u.includes('childFolders')
              ? {
                  value: [
                    { id: 'cab', displayName: 'Cabañas' },
                    {
                      id: 'clientes',
                      displayName: 'Clientes',
                      childFolderCount: 1,
                    },
                  ],
                }
              : u.includes('conversationId')
                ? {
                    value: [
                      {
                        id: 'm1',
                        parentFolderId: o.esta ?? 'bandeja',
                        flag: { flagStatus: o.bandera ?? 'notFlagged' },
                      },
                      { id: 'm2', parentFolderId: 'enviados' },
                    ],
                  }
                : u.includes('from/emailAddress')
                  ? { value: [{ id: 'x', parentFolderId: o.suyos ?? 'z' }] }
                  : {};
      return Promise.resolve(new Response(JSON.stringify(r)));
    });
    const buzon = new BuzonDeOutlook(
      'contacto@valledelsolquillon.cl',
      o.escribe ?? true,
      pedir as never,
    );
    return {
      buzon,
      movidos: () => pedidos.filter((p) => /\/move$/.test(p.url)),
    };
  };
  beforeAll(() => (process.env.MS_CLIENT_SECRET = 'x'));
  afterAll(() => delete process.env.MS_CLIENT_SECRET);

  it('Outlook mueve solo lo que sigue en la bandeja', async () => {
    const { buzon, movidos } = outlook({});
    expect(await buzon.guardar('h1', 'ana@gmail.com', 'Cabañas')).toBe(
      'Cabañas',
    );
    expect(movidos()).toHaveLength(1);
    expect(movidos()[0].url).toContain('/messages/m1/move');
    expect(movidos()[0].cuerpo).toBe('{"destinationId":"cab"}');
  });

  it('manda la carpeta donde ya están los de esa persona', async () => {
    const { buzon } = outlook({ suyos: 'ccu' });
    expect(await buzon.guardar('h1', 'e@ccu.cl', 'Clientes atendidos')).toBe(
      'Clientes/CCU',
    );
  });

  it('si alguien ya lo guardó, dice dónde está', async () => {
    const { buzon, movidos } = outlook({ esta: 'ccu', bandera: 'flagged' });
    expect(await buzon.guardar('h1', 'e@ccu.cl', 'Cabañas')).toBe(
      'Clientes/CCU',
    );
    expect(movidos()).toHaveLength(0);
  });

  it('con bandera, sin carpeta o en el laboratorio no mueve nada', async () => {
    const roja = outlook({ bandera: 'flagged' });
    expect(await roja.buzon.guardar('h1', 'a@b.cl', 'Cabañas')).toBeNull();
    const sin = outlook({});
    expect(await sin.buzon.guardar('h1', 'a@b.cl', 'No existe')).toBeNull();
    const lab = outlook({ escribe: false });
    expect(await lab.buzon.guardar('h1', 'a@b.cl', 'Cabañas')).toBe('Cabañas');
    for (const x of [roja, sin, lab]) expect(x.movidos()).toHaveLength(0);
  });
});

describe('lo que sabe la rutina de correo', () => {
  it('qué hilos no tocar y los dudosos, sin los del buzón de Camila', async () => {
    const canal = (c: Partial<Canal>) => ({ ...CANAL, ...c });
    const s = new CorreoParaLaRutina(
      {
        hilosDe: (c: Canal) => Promise.resolve([`hilo-${String(c.id)}`]),
        loQueNoEntro: (c: Canal) =>
          Promise.resolve([
            { id: 1, clase: 'duda', de: `duda-${String(c.id)}` },
            { id: 2, clase: 'aviso', de: 'banco' },
          ]),
      } as never,
      {
        canales: () =>
          Promise.resolve([
            canal({ id: 1, solo_para: null }),
            canal({ id: 2, solo_para: ['felipe'] }),
            canal({ id: 3, solo_para: ['camila'], personal: true }),
            canal({ id: 4, tipo: 'whatsapp', solo_para: null }),
          ]),
      } as never,
    );
    const { atendidos, dudosos } = await s.hoy(1);
    // El 2 está a prueba: solo lo ve quien lo conectó.
    expect(atendidos.flatMap((a) => a.hilos)).toEqual(['hilo-1', 'hilo-3']);
    expect(dudosos.map((d) => d.de)).toEqual(['duda-1', 'duda-2']);
  });
});
