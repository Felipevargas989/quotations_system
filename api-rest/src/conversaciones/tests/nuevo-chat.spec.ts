import { ErrorDeMeta, MetaClient } from '../meta/meta.client';
import { NuevoChatService } from '../nuevo-chat/nuevo-chat.service';
import {
  llenar,
  numeroDeWhatsapp,
  PLANTILLAS_DE_CHAT,
} from '../nuevo-chat/plantillas';
import { SalidaDelChat } from '../salida.service';
import { USUARIO } from './piezas';

describe('el número y el texto', () => {
  it.each([
    ['9 1234 5678', '56912345678'],
    ['+56 9 1234 5678', '56912345678'],
    ['56912345678', '56912345678'],
    ['+54 9 11 1234 5678', '5491112345678'],
    ['1234 5678', null],
    ['+56 9 1234', null],
    ['', null],
  ])('%s', (escrito, queda) => {
    expect(numeroDeWhatsapp(escrito)).toBe(queda);
  });

  it('el nombre no puede meter otra variable', () => {
    const t = llenar(PLANTILLAS_DE_CHAT[0], '$& {{x}}', 'cabañas');
    expect(t).toContain('Hola $& {{x}}, te escribimos');
    expect(t).toContain('tu consulta sobre cabañas. ¿');
  });
});

describe('escribir primero', () => {
  const PRUEBA = {
    id: 1,
    company_id: 1,
    nombre: 'Ensayo',
    tipo: 'prueba',
    activo: true,
  };
  const WHATSAPP = {
    ...PRUEBA,
    id: 2,
    tipo: 'whatsapp',
    id_externo: '99',
    llave_cifrada: 'x',
    escribe_primero: true,
  };
  const PIDE = {
    canal: 2,
    telefono: '9 1234 5678',
    nombre: ' Ana ',
    plantilla: 'retomar_consulta',
    tema: 'cabañas\npara enero.',
  };
  const armar = (
    chat: object = {},
    ven: object[] = [PRUEBA, WHATSAPP],
    todos: object[] = [PRUEBA, WHATSAPP],
  ) => {
    const repo = {
      canales: jest.fn().mockResolvedValue(todos),
      abrirChat: jest.fn().mockResolvedValue(7),
      una: jest.fn().mockResolvedValue({
        id: 7,
        estado: 'persona',
        contacto_id_externo: '56912345678',
        ultimo_del_cliente_en: null,
        ultimo_mensaje_en: null,
        ...chat,
      }),
      anotarSalida: jest.fn().mockResolvedValue(50),
      marcarEnviado: jest.fn(),
      mensajes: jest.fn().mockResolvedValue([]),
      marcarFallo: jest.fn(),
      cambiar: jest.fn(),
      tomarSiEstaLibre: jest.fn(),
    };
    const meta = new MetaClient();
    const manda = jest
      .spyOn(meta, 'enviarPlantilla')
      .mockResolvedValue('wamid');
    const salida = new SalidaDelChat(
      {} as never,
      repo as never,
      meta,
      {} as never,
      {} as never,
    );
    jest.spyOn(salida, 'llaveDe').mockReturnValue('llave');
    const s = new NuevoChatService(
      repo as never,
      { canalesQueVe: () => Promise.resolve(ven) } as never,
      salida,
    );
    return { s, repo, manda };
  };

  it('manda la plantilla, guarda lo que lee el cliente y toma el chat', async () => {
    const { s, repo, manda } = armar();
    const r = await s.escribir(USUARIO, PIDE);
    expect(r).toMatchObject({ enviado: true, abierto: false, motivo: null });
    expect(manda).toHaveBeenCalledWith(
      'llave',
      '99',
      '56912345678',
      'retomar_consulta',
      ['Ana', 'cabañas para enero'],
    );
    expect(repo.anotarSalida.mock.calls[0]).toContain(
      'Hola Ana, te escribimos de Valle del Sol Quillón por tu consulta sobre cabañas para enero. ¿Te interesa todavía? Respóndenos por aquí y lo vemos.',
    );
    expect(repo.tomarSiEstaLibre).toHaveBeenCalled();
  });

  it('si escribió hace menos de 24 horas, no gasta una plantilla', async () => {
    const { s, manda, repo } = armar({
      ultimo_del_cliente_en: new Date(Date.now() - 3_600_000).toISOString(),
    });
    expect(await s.escribir(USUARIO, PIDE)).toMatchObject({
      enviado: false,
      abierto: true,
    });
    expect(manda).not.toHaveBeenCalled();
    expect(repo.anotarSalida).not.toHaveBeenCalled();
  });

  it('sin aprobar, lo dice y el chat queda a la vista', async () => {
    const { s, repo, manda } = armar();
    manda.mockRejectedValue(new ErrorDeMeta('otra cosa', 132001));
    const r = await s.escribir(USUARIO, PIDE);
    expect(r.enviado).toBe(false);
    expect(r.motivo).toContain('todavía no aprueba');
    expect(repo.cambiar).toHaveBeenCalledWith(
      7,
      1,
      expect.objectContaining({ ultimo_sentido: 'sale' }),
    );
    expect(repo.tomarSiEstaLibre).not.toHaveBeenCalled();
  });

  it('solo ofrece los que pueden escribir primero, sin el de ensayo', async () => {
    const { s } = armar({}, [
      PRUEBA,
      { ...WHATSAPP, id: 5, escribe_primero: false },
      WHATSAPP,
    ]);
    const { canales } = await s.opciones(USUARIO);
    expect(canales.map((c) => c.id)).toEqual([2]);
    await expect(s.escribir(USUARIO, { ...PIDE, canal: 5 })).rejects.toThrow(
      'ese número',
    );
  });

  it('sin un número prendido queda el ensayo, y ahí no sale nada', async () => {
    const apagado = [PRUEBA, { ...WHATSAPP, escribe_primero: false }];
    const { s, manda } = armar({}, apagado, apagado);
    expect((await s.opciones(USUARIO)).canales.map((c) => c.id)).toEqual([1]);
    const r = await s.escribir(USUARIO, { ...PIDE, canal: 1 });
    expect(r.enviado).toBe(true);
    expect(manda).not.toHaveBeenCalled();
  });

  it('un canal que no ve, un tema fuera de la lista o un teléfono malo, no', async () => {
    const { s, repo } = armar({}, [PRUEBA]);
    await expect(s.escribir(USUARIO, PIDE)).rejects.toThrow('ese número');
    await expect(
      s.escribir(USUARIO, { ...PIDE, plantilla: 'cotizacion_o_reserva' }),
    ).rejects.toThrow('temas');
    await expect(
      s.escribir(USUARIO, { ...PIDE, telefono: '123' }),
    ).rejects.toThrow('teléfono');
    expect(repo.abrirChat).not.toHaveBeenCalled();
  });
});
