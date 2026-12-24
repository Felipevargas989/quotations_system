import { ensenaABelia, sinLoReservado } from 'src/auth/permisos';
import { seccionDeLecciones, type Leccion } from 'src/cerebro/lecciones';
import { EnsenarService } from '../ensenar/ensenar.service';
import { USUARIO } from './piezas';

/**
 * ENSEÑAR A BELIA (doc 28 §43). Lo que no puede fallar: que lo haga otra
 * persona, y que lo que vale «solo esta vez» quede como regla.
 */
const REGLA = {
  id: 'r1',
  company_id: 1,
  tarea: 'atender',
  texto: 'La cabaña de 2 tiene frigobar.',
  motivo: '¿Hay frigobar?',
  estado: 'aprobada',
} as Leccion;
const DE_CORREOS = { ...REGLA, id: 'r2', tarea: 'escribir' } as Leccion;

const armar = () => {
  const lecciones = {
    vivas: jest.fn().mockResolvedValue([REGLA, DE_CORREOS]),
    una: jest.fn((_e: number, id: string) =>
      Promise.resolve([REGLA, DE_CORREOS].find((l) => l.id === id) ?? null),
    ),
    crear: jest.fn(),
    mover: jest.fn().mockResolvedValue(REGLA),
  };
  const sugerencias = { deNuevo: jest.fn().mockResolvedValue('nueva') };
  const guardadas = {
    noSupo: jest.fn().mockResolvedValue([{ id: 9, no_supo: '¿Hay sauna?' }]),
    noSupoVisto: jest.fn(),
    pendiente: jest.fn().mockResolvedValue({ id: 50, no_supo: '¿Hay sauna?' }),
  };
  const conversaciones = {
    canales: jest.fn().mockResolvedValue([{ id: 5 }]),
    exigir: jest
      .fn()
      .mockResolvedValue({ conversacion: 'chat', canal: 'canal' }),
  };
  const servicio = new EnsenarService(
    lecciones as never,
    sugerencias as never,
    guardadas as never,
    conversaciones as never,
  );
  return { servicio, lecciones, sugerencias, guardadas };
};

it('solo quien tiene el permiso, reservado al súper administrador', () => {
  const admin = { role: 'administrador' };
  expect(ensenaABelia(admin)).toBe(true);
  expect(ensenaABelia({ role: 'recepcion' })).toBe(false);
  const deOtro = sinLoReservado(
    ['conversaciones', 'belia_ensenar'],
    'felipe',
    'camila',
  );
  expect(ensenaABelia({ ...admin, permisos: deOtro })).toBe(false);
});

it('BelIA la lee al atender clientes, y no al armar', () => {
  expect(seccionDeLecciones([REGLA, DE_CORREOS], 'atender')).toContain(
    'frigobar',
  );
  expect(seccionDeLecciones([REGLA], 'armar')).toBeNull();
});

it('muestra solo lo que llega a los clientes', async () => {
  const r = await armar().servicio.ver(USUARIO);
  expect(r.reglas.map((x) => x.id)).toEqual(['r1']);
  expect(r.preguntas).toHaveLength(1);
});

it('desde una pregunta: queda la regla y la pregunta sale', async () => {
  const { servicio, lecciones, guardadas } = armar();
  await servicio.crear(USUARIO, ' No tenemos sauna. ', 9);
  expect(lecciones.crear).toHaveBeenCalledWith(
    expect.objectContaining({
      tarea: 'atender',
      estado: 'aprobada',
      texto: 'No tenemos sauna.',
      motivo: '¿Hay sauna?',
    }),
  );
  expect(guardadas.noSupoVisto).toHaveBeenCalledWith(1, 9);
  await expect(servicio.crear(USUARIO, 'Otra regla más', 99)).rejects.toThrow(
    'ya no está',
  );
});

it('cambiar una deja olvidada la de antes, y no toca las de otra tarea', async () => {
  const { servicio, lecciones } = armar();
  await servicio.cambiar(USUARIO, 'r1', 'Todas tienen frigobar.');
  expect(lecciones.mover).toHaveBeenCalledWith(
    1,
    'r1',
    'aprobada',
    expect.objectContaining({ estado: 'olvidada' }),
  );
  expect(lecciones.crear).toHaveBeenCalledTimes(1);
  await expect(
    servicio.cambiar(USUARIO, 'r2', 'Otra cosa así'),
  ).rejects.toThrow();
  expect(lecciones.crear).toHaveBeenCalledTimes(1);
});

it('en el chat: enseñar guarda la regla; solo esta vez, no', async () => {
  const { servicio, lecciones, sugerencias } = armar();
  const texto = 'No tenemos sauna.';
  await servicio.responderCon(USUARIO, 7, 50, { texto, guardar: false });
  expect(lecciones.crear).not.toHaveBeenCalled();
  expect(sugerencias.deNuevo).toHaveBeenLastCalledWith(
    1,
    'chat',
    'canal',
    expect.anything(),
    texto,
  );
  await servicio.responderCon(USUARIO, 7, 50, { texto, guardar: true });
  expect(lecciones.crear).toHaveBeenCalledTimes(1);
  expect(sugerencias.deNuevo).toHaveBeenLastCalledWith(
    1,
    'chat',
    'canal',
    expect.anything(),
    undefined,
  );
  await expect(
    servicio.responderCon(USUARIO, 7, 49, { texto, guardar: true }),
  ).rejects.toThrow('ya cambió');
});
