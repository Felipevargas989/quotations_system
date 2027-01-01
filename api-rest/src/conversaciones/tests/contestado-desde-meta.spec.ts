import { ContestadoDesdeMeta, DESDE_META } from '../contestado-desde-meta';
import { salidasDeWhatsapp } from '../meta/whatsapp';
import { Recibos } from '../recibos';

const SEGUNDOS = 1_798_847_000;
const a = (s: number) => new Date((SEGUNDOS + s) * 1000).toISOString();
const aviso = (...statuses: object[]) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          field: 'messages',
          value: {
            metadata: { phone_number_id: 'NUM' },
            statuses: statuses.map((s) => ({
              id: 'w1',
              status: 'sent',
              timestamp: String(SEGUNDOS),
              recipient_id: '56911111111',
              ...s,
            })),
          },
        },
      ],
    },
  ],
});
const SALIDA = {
  cuenta: 'NUM',
  contacto: '56911111111',
  id: 'w1',
  enviadoEn: a(0),
};

describe('leer lo que salió', () => {
  it('a quién y cuándo, una vez por mensaje', () => {
    expect(
      salidasDeWhatsapp(
        aviso({}, { status: 'delivered' }, { status: 'read' }, { id: null }),
      ),
    ).toEqual([SALIDA]);
  });

  it('una plantilla no es alguien que contestó', () => {
    const de = (category: string) =>
      salidasDeWhatsapp(aviso({ pricing: { category } })).length;
    expect([de('service'), de('utility'), de('marketing')]).toEqual([1, 0, 0]);
    expect(salidasDeWhatsapp({ object: 'page' })).toEqual([]);
  });
});

const CANAL = { id: 4, company_id: 1, activo: true, tipo: 'whatsapp' };
const dijo = (segundos: number, mas: object = {}) => ({
  id: 9,
  id_externo: 'otro',
  sentido: 'entra',
  autor: 'cliente',
  autor_nombre: null,
  texto: 'Hola',
  adjuntos: [],
  estado: 'enviado',
  enviado_en: a(segundos),
  ...mas,
});
const armar = (mensajes: object[] | null, equipo = false) => {
  const repo = {
    canalDe: jest.fn().mockResolvedValue(CANAL),
    recientesDe: jest.fn().mockResolvedValue(mensajes && { id: 7, mensajes }),
    loQueSalio: jest.fn().mockResolvedValue(mensajes ?? []),
    recibir: jest.fn().mockResolvedValue({ conversacion_id: 7, nuevo: true }),
    cambiar: jest.fn(),
    corregir: jest.fn().mockResolvedValue(true),
    guardarAdjuntos: jest.fn(),
  };
  const warn = jest.fn();
  const esElEquipo = jest.fn().mockResolvedValue(equipo);
  const d = new ContestadoDesdeMeta(repo as never, { esElEquipo }, { warn }, 0);
  return { d, repo, warn };
};

describe('marcarlo en el chat', () => {
  it('lo que no conoce Eventia queda como contestado por el equipo', async () => {
    const { d, repo } = armar([dijo(-120)]);
    await d.marcar([SALIDA]);
    expect(repo.recibir).toHaveBeenCalledWith(
      CANAL,
      expect.objectContaining({
        id: 'w1',
        sentido: 'sale',
        texto: DESDE_META,
        enviadoEn: a(0),
      }),
    );
    expect(repo.cambiar).toHaveBeenCalledWith(7, 1, { espera_equipo_en: null });
  });

  const sale = { sentido: 'sale', autor: 'belia' };
  it.each<[string, object[] | null, boolean]>([
    ['ya está guardado', [dijo(0, { ...sale, id_externo: 'w1' })], false],
    [
      'Eventia lo mandó y se cortó',
      [dijo(-5, { ...sale, estado: 'fallo' })],
      false,
    ],
    [
      'es el texto que va antes de un PDF',
      [dijo(-5, { ...sale, adjuntos: [{ tipo: 'file' }] })],
      false,
    ],
    ['es un saludo automático', [dijo(-3)], false],
    ['no hay chat con esa persona', null, false],
    ['es un aviso para el equipo', [dijo(-120)], true],
  ])('no se marca si %s', async (_, mensajes, equipo) => {
    const { d, repo } = armar(mensajes, equipo);
    await d.marcar([SALIDA]);
    expect(repo.recibir).not.toHaveBeenCalled();
  });

  it('si Bela contestó recién, igual se marca lo de la persona', async () => {
    const { d, repo } = armar([dijo(-60), dijo(-20, sale)]);
    await d.marcar([SALIDA]);
    expect(repo.recibir).toHaveBeenCalledTimes(1);
  });

  it('un error se anota y no corta los demás', async () => {
    const { d, repo, warn } = armar([dijo(-120)]);
    repo.recientesDe.mockRejectedValueOnce(new Error('x'));
    await d.marcar([SALIDA, SALIDA]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(repo.recibir).toHaveBeenCalledTimes(1);
  });
});

describe('el texto del teléfono que llega después', () => {
  const eco = { ...SALIDA, sentido: 'sale', texto: 'Hola', adjuntos: [] };
  it('reemplaza la marca, y solo la marca', async () => {
    const marca = { sentido: 'sale', autor: 'afuera', id_externo: 'w1' };
    const con = armar([dijo(0, { ...marca, texto: DESDE_META })]);
    expect(await con.d.completar(CANAL as never, eco as never)).toBe(true);
    expect(con.repo.corregir).toHaveBeenCalledWith(CANAL, eco);
    const ya = armar([dijo(0, { ...marca, texto: 'Corregido' })]);
    expect(await ya.d.completar(CANAL as never, eco as never)).toBe(false);
    expect(ya.repo.corregir).not.toHaveBeenCalled();
  });
});

it('el aviso de Meta, tal como llega, termina en la marca', async () => {
  jest.useFakeTimers();
  const { repo, warn } = armar([dijo(-120)]);
  const recibos = new Recibos(
    repo as never,
    { warn },
    { esElEquipo: jest.fn() },
  );
  const listo = recibos.alLlegar(aviso({}));
  await jest.advanceTimersByTimeAsync(5_000);
  await listo;
  jest.useRealTimers();
  expect(repo.recibir).toHaveBeenCalledTimes(1);
  expect(warn).not.toHaveBeenCalled();
});
