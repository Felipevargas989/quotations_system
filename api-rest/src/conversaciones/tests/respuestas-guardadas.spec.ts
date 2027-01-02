import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import { enPartes } from '../meta/en-partes';
import { MetaClient } from '../meta/meta.client';
import { RespuestasGuardadas } from '../respuestas-guardadas.service';
import { USUARIO } from './piezas';

/**
 * LAS RESPUESTAS GUARDADAS CON SU PDF (doc 28 §41). Lo que no puede fallar:
 * mandar un archivo de otra empresa, que cualquiera cambie lo que BelIA manda
 * sola, y repetirle el mismo folleto al cliente.
 */
const PDF = { nombre: 'Full day.pdf', ruta: 'c1/respuestas-guardadas/a.pdf' };
const ADULTOS = {
  id: 4,
  atajo: 'adultos',
  texto: 'El día completo vale $34.300.',
  pdf: PDF,
  belia: true,
  cuando: 'Un club pregunta por venir por el día',
};
const VENDEDOR = { ...USUARIO, role: 'vendedor' } as User;

const armar = (hay: object[] = [ADULTOS]) => {
  const repo = {
    respuestas: jest.fn().mockResolvedValue(hay),
    guardarRespuesta: jest.fn().mockResolvedValue(true),
    borrarRespuesta: jest.fn(),
    mensajes: jest.fn().mockResolvedValue([
      { sentido: 'entra', estado: 'recibido', texto: 'tengo $20.000' },
      {
        sentido: 'sale',
        estado: 'enviado',
        texto: 'Son $34.300. La piscina, $10.000.',
      },
    ]),
    bajarPdf: jest.fn().mockResolvedValue(Buffer.from('%PDF')),
  };
  const storage = { remove: jest.fn().mockResolvedValue({ deleted: true }) };
  const servicio = new RespuestasGuardadas(
    repo as never,
    storage as never,
    mockPinoLogger() as never,
  );
  return { servicio, repo, storage };
};
const UNA = { atajo: 'hola', texto: 'Hola' };

describe('guardar una respuesta', () => {
  it('en la empresa, con el atajo sin barra', async () => {
    const { servicio, repo } = armar([]);
    await servicio.guardar(VENDEDOR, {
      atajo: ' /cómo  llegar ',
      texto: ' Los Guindos 467 ',
    });
    expect(repo.guardarRespuesta).toHaveBeenCalledWith(1, {
      id: undefined,
      atajo: 'cómo llegar',
      texto: 'Los Guindos 467',
      belia: false,
      cuando: null,
      pdf: null,
      quien: 'Persona de Prueba',
    });
  });

  it('ni vacías, ni repetidas, ni una que ya no existe', async () => {
    const { servicio, repo } = armar();
    await expect(
      servicio.guardar(USUARIO, { atajo: '/', texto: 'x' }),
    ).rejects.toThrow('nombre');
    await expect(servicio.guardar(USUARIO, UNA, 9)).rejects.toThrow(
      'no existe',
    );
    expect(repo.guardarRespuesta).not.toHaveBeenCalled();
    repo.guardarRespuesta.mockResolvedValueOnce(false);
    await expect(servicio.guardar(USUARIO, UNA)).rejects.toThrow('Ya hay');
  });

  it.each([
    'c2/respuestas-guardadas/a.pdf',
    'c1/payment-receipts/a.pdf',
    'c1/respuestas-guardadas/../payment-receipts/a.pdf',
  ])('un PDF que no es suyo no entra: %s', async (ruta) => {
    const { servicio, repo } = armar();
    await expect(
      servicio.guardar(USUARIO, { ...UNA, pdf: { nombre: 'a.pdf', ruta } }),
    ).rejects.toThrow('no es de esta empresa');
    expect(repo.guardarRespuesta).not.toHaveBeenCalled();
  });

  it('un PDF con dos puntos seguidos en el nombre sí entra', async () => {
    const { servicio, repo } = armar();
    const ruta = 'c1/respuestas-guardadas/2027_Tarifas_p.m..pdf';
    await servicio.guardar(USUARIO, { ...UNA, pdf: { nombre: 'a.pdf', ruta } });
    expect(repo.guardarRespuesta).toHaveBeenCalled();
  });

  it('lo que usa Bela lo cambia solo el administrador', async () => {
    const { servicio, repo } = armar();
    await expect(
      servicio.guardar(VENDEDOR, { ...UNA, belia: true, cuando: 'x' }),
    ).rejects.toThrow('administrador');
    await expect(servicio.guardar(VENDEDOR, UNA, 4)).rejects.toThrow(
      'administrador',
    );
    await expect(servicio.borrar(VENDEDOR, 4)).rejects.toThrow('administrador');
    expect(repo.borrarRespuesta).not.toHaveBeenCalled();
  });

  it('para Bela hay que decir cuándo', async () => {
    const { servicio } = armar();
    await expect(
      servicio.guardar(USUARIO, { ...UNA, belia: true, cuando: '  ' }),
    ).rejects.toThrow('cuándo');
  });

  it('lo que no viene queda igual, y el PDF cambiado se borra', async () => {
    const { servicio, repo, storage } = armar();
    await servicio.guardar(USUARIO, UNA, 4);
    expect(repo.guardarRespuesta).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({
        belia: true,
        cuando: ADULTOS.cuando,
        pdf: PDF,
      }),
    );
    expect(storage.remove).not.toHaveBeenCalled();
    await servicio.guardar(USUARIO, { ...UNA, pdf: null }, 4);
    expect(storage.remove).toHaveBeenCalledWith(PDF.ruta, 1);
  });
});

describe('las que puede usar Bela', () => {
  const salio = (titulo: string, estado = 'enviado') =>
    [
      { sentido: 'sale', estado, adjuntos: [{ tipo: 'file', titulo }] },
    ] as never;

  it('solo las prendidas, y con PDF solo donde se mandan', async () => {
    const { servicio } = armar([ADULTOS, { ...ADULTOS, id: 5, belia: false }]);
    expect(await servicio.paraBelia(1, [])).toEqual([
      { ...ADULTOS, ya_salio: false },
    ]);
  });

  it('sabe si el PDF ya salió, y no cuenta el que falló', async () => {
    const { servicio } = armar();
    expect(await servicio.paraBelia(1, salio(PDF.nombre))).toMatchObject([
      { id: 4, ya_salio: true },
    ]);
    expect(
      await servicio.paraBelia(1, salio(PDF.nombre, 'fallo')),
    ).toMatchObject([{ ya_salio: false }]);
  });
});

it('recuerda el valor aprobado que ya se le dijo', async () => {
  expect(await armar().servicio.valoresDichos(1, 7)).toEqual([34300]);
});

describe('el PDF por Messenger', () => {
  const armarMeta = (falla?: string) => {
    const pedir = jest.fn((_l: string, ruta: string, cuerpo?: unknown) => {
      const c = cuerpo as { message?: { attachment?: object } };
      const que = ruta.includes('message_attachments')
        ? 'subir'
        : c.message?.attachment
          ? 'archivo'
          : 'texto';
      orden.push(que);
      return falla === que
        ? Promise.resolve({})
        : Promise.resolve({ attachment_id: 'A1', message_id: 'm1' });
    });
    const orden: string[] = [];
    const meta = new MetaClient();
    (meta as unknown as { pedir: unknown }).pedir = pedir;
    return { meta, orden, pedir };
  };
  const doc = { nombre: 'a.pdf', contenido: Buffer.from('%PDF') };

  it('se sube, sale el texto y después el archivo', async () => {
    const { meta, orden } = armarMeta();
    expect(await meta.enviarConArchivo('l', 'P', 'C', doc, 'Hola')).toBe('m1');
    expect(orden).toEqual(['subir', 'texto', 'archivo']);
  });

  it('si Meta no recibe el archivo, el texto no sale solo', async () => {
    const { meta, orden } = armarMeta('subir');
    await expect(
      meta.enviarConArchivo('l', 'P', 'C', doc, 'Hola'),
    ).rejects.toThrow('no recibió');
    expect(orden).toEqual(['subir']);
  });

  it('una foto va como foto, y puede ir sin texto (§87)', async () => {
    const { meta, orden, pedir } = armarMeta();
    const foto = { ...doc, nombre: 'a.jpg', mime: 'image/jpeg' as const };
    expect(await meta.enviarConArchivo('l', 'P', 'C', foto, '')).toBe('m1');
    expect(orden).toEqual(['subir', 'archivo']);
    expect(pedir.mock.calls[1][2]).toMatchObject({
      message: { attachment: { type: 'image' } },
    });
  });

  it('por Instagram se sube para Instagram', async () => {
    const { meta, orden, pedir } = armarMeta();
    await meta.enviarConArchivo('l', 'P', 'C', doc, 'Hola', 'instagram');
    expect(orden).toEqual(['subir', 'texto', 'archivo']);
    expect(pedir.mock.calls[0][1]).toBe(
      '/P/message_attachments?platform=instagram',
    );
  });

  it('un texto largo sale en partes por Instagram, y entero por Messenger', async () => {
    const { meta, orden } = armarMeta();
    const largo = 'La cabaña está lista. '.repeat(80).trim();
    await meta.enviar('l', 'P', 'C', largo);
    expect(orden).toEqual(['texto']);
    await meta.enviar('l', 'P', 'C', largo, 'instagram');
    expect(orden).toEqual(['texto', 'texto', 'texto']);
  });
});

describe('partir un texto largo', () => {
  it('corta entre párrafos o frases, sin perder nada ni pasarse', () => {
    const texto = `${'ñandú '.repeat(100).trim()}.\n\n${'Sí, claro. '.repeat(90).trim()}`;
    const partes = enPartes(texto, 1000);
    expect(partes[0].endsWith('ñandú.')).toBe(true);
    expect(partes[1].endsWith('claro.')).toBe(true);
    for (const p of partes)
      expect(Buffer.byteLength(p)).toBeLessThanOrEqual(1000);
    expect(partes.join(' ').replace(/\s+/g, ' ')).toBe(
      texto.replace(/\s+/g, ' '),
    );
  });

  it('lo corto queda igual y un link enorme no lo cuelga', () => {
    expect(enPartes('Hola 💛', 1000)).toEqual(['Hola 💛']);
    expect(enPartes('💛'.repeat(400), 1000).join('')).toBe('💛'.repeat(400));
  });
});
