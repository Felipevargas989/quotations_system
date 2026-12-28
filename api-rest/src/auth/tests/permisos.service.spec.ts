import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  cachePermisos,
  olvidarDueno,
  olvidarPermisos,
  olvidarTiposDeCliente,
} from 'src/cache/memoria';
import { UserRole } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import { claveDeTipo, type FilaDePermiso } from '../permisos';
import { PermisosService } from '../permisos.service';

// LOS PERMISOS POR CARGO DE CADA EMPRESA (doc 22 §4, 05-11-2026): leer,
// cambiar, volver a lo de fábrica y la pantalla.
const EMPRESA = 7;
const TODOS_LOS_DERECHOS = [
  'base',
  'consultas',
  'asistente',
  'calendario',
  'post_venta',
  'logistica',
  'personal',
  'marketing',
  'oportunidades',
  'encuestas',
] as never;

// Los tipos de cliente de la empresa (doc 22 §9), en su orden.
const TIPOS = [
  { id: 2, name: 'Particulares', es_particular: true },
  { id: 4, name: 'Empresas', es_particular: false },
  { id: 7, name: 'Club Adulto Mayor', es_particular: false },
];

const EQUIPO = [
  { user_id: 'auth-felipe', full_name: 'Felipe', role: 'administrador' },
  { user_id: 'auth-camila', full_name: 'Camila', role: 'administrador' },
  { user_id: 'auth-ope', full_name: 'Operaciones', role: 'operaciones' },
];

const armar = (
  filas: FilaDePermiso[] = [],
  opciones: {
    ultimo?: unknown;
    errorAlLeer?: unknown;
    /** El súper administrador de la empresa (doc 22 §10). */
    dueno?: string | null;
    /** El canal 3 de Conversaciones: para quiénes es privado. */
    soloPara?: string[] | null;
    tipo?: string;
  } = {},
) => {
  const rpc = jest.fn().mockResolvedValue({ error: null });
  // Una copia en cada lectura, como la base: la memoria no puede ver los
  // cambios por tener el mismo arreglo.
  const leer = jest.fn(() =>
    Promise.resolve(
      opciones.errorAlLeer
        ? { data: null, error: opciones.errorAlLeer }
        : { data: [...filas], error: null },
    ),
  );
  const leerTipos = jest.fn(() =>
    Promise.resolve({ data: TIPOS.map((t) => ({ ...t })), error: null }),
  );
  const from = jest.fn((tabla: string) =>
    tabla === 'permisos_por_cargo'
      ? { select: () => ({ eq: leer }) }
      : tabla === 'companies'
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: { dueno_user_id: opciones.dueno ?? null },
                    error: null,
                  }),
              }),
            }),
          }
        : tabla === 'user_profiles'
          ? {
              select: () => ({
                eq: () => ({
                  order: () => Promise.resolve({ data: EQUIPO, error: null }),
                  eq: () => ({
                    maybeSingle: () =>
                      Promise.resolve({
                        data: { full_name: 'Felipe Vargas' },
                        error: null,
                      }),
                  }),
                }),
              }),
            }
          : tabla === 'canales_de_conversacion'
            ? {
                select: () => ({
                  eq: () => ({
                    order: () =>
                      Promise.resolve({
                        data: [
                          {
                            id: 3,
                            tipo: opciones.tipo ?? 'messenger',
                            nombre: 'Página',
                            solo_para: opciones.soloPara ?? null,
                          },
                        ],
                        error: null,
                      }),
                  }),
                }),
              }
            : tabla === 'client_types'
              ? {
                  select: () => ({
                    eq: () => ({ order: () => ({ order: leerTipos }) }),
                  }),
                }
              : {
                  select: () => ({
                    eq: () => ({
                      order: () => ({
                        limit: () => ({
                          maybeSingle: () =>
                            Promise.resolve({
                              data: opciones.ultimo ?? null,
                              error: null,
                            }),
                        }),
                      }),
                    }),
                  }),
                },
  );
  const service = new PermisosService(
    { client: { from, rpc } } as never,
    mockPinoLogger() as never,
  );
  return { service, rpc, leer, leerTipos };
};

const quien = {
  id: 'auth-felipe',
  company_id: EMPRESA,
  full_name: 'Felipe',
  derechos: TODOS_LOS_DERECHOS,
};

describe('PermisosService', () => {
  beforeEach(() => {
    olvidarPermisos(EMPRESA);
    olvidarTiposDeCliente(EMPRESA);
    olvidarDueno(EMPRESA);
  });

  // EL SÚPER ADMINISTRADOR (doc 22 §10, 01-12-2026).
  describe('lo reservado al súper administrador', () => {
    const A = UserRole.ADMINISTRADOR;

    it('sin súper administrador, productos y precios es del cargo, como siempre', async () => {
      const { service } = armar();
      const permisos = await service.delUsuario(EMPRESA, A, 'auth-camila');
      expect(permisos).toContain('catalogo_productos');
      expect(permisos).toContain('catalogo');
    });

    it('con súper administrador, solo él tiene productos y precios', async () => {
      const { service } = armar([], { dueno: 'auth-felipe' });
      const deFelipe = await service.delUsuario(EMPRESA, A, 'auth-felipe');
      const deCamila = await service.delUsuario(EMPRESA, A, 'auth-camila');
      expect(deFelipe).toContain('catalogo_productos');
      expect(deCamila).not.toContain('catalogo_productos');
      // «Ya está facturado» (doc 19 §9.65, 02-12): también solo de él.
      expect(deFelipe).toContain('facturacion_ya_facturado');
      expect(deCamila).not.toContain('facturacion_ya_facturado');
      expect(deFelipe).toContain('contabilidad');
      expect(deCamila).not.toContain('contabilidad');
      // Las recetas y los costos siguen siendo de la administradora, y
      // facturar eventos también.
      expect(deCamila).toContain('catalogo');
      expect(deCamila).toContain('facturacion_eventos');
      // Y nada más cambia.
      const reservados = [
        'conversaciones_canales',
        'belia_ensenar',
        'catalogo_productos',
        'facturacion_ya_facturado',
        'contabilidad',
      ];
      expect(deCamila).toEqual(deFelipe.filter((p) => !reservados.includes(p)));
    });

    it('la pantalla lo muestra con candado y con su nombre', async () => {
      const { service } = armar([], { dueno: 'auth-felipe' });
      const pantalla = await service.pantalla(
        EMPRESA,
        TODOS_LOS_DERECHOS,
        'auth-felipe',
      );
      expect(pantalla.superAdministrador).toBe('Felipe Vargas');
      expect(
        pantalla.permisos.find((p) => p.clave === 'catalogo_productos')
          ?.candado,
      ).toBe('dueno');
      expect(
        pantalla.permisos.find((p) => p.clave === 'catalogo')?.candado,
      ).toBeNull();
    });

    it('con súper administrador no se reparte por cargo', async () => {
      const { service, rpc } = armar([], { dueno: 'auth-felipe' });
      await expect(
        service.cambiar(
          quien,
          UserRole.OPERACIONES,
          'catalogo_productos',
          true,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  it('la lista del cargo se lee una vez y queda en la memoria', async () => {
    const { service, leer } = armar([
      { cargo: 'recepcion', permiso: 'cotizaciones', prendido: false },
    ]);
    expect(await service.delCargo(EMPRESA, 'recepcion')).not.toContain(
      'cotizaciones',
    );
    await service.delCargo(EMPRESA, 'vendedor');
    expect(leer).toHaveBeenCalledTimes(1);
  });

  it('si la base no responde, lo de fábrica, sin recordarlo', async () => {
    const { service, leer } = armar([], { errorAlLeer: { message: 'caída' } });
    expect(await service.delCargo(EMPRESA, 'operaciones')).toContain(
      'postventa',
    );
    expect(cachePermisos.get(String(EMPRESA))).toBeUndefined();
    await service.delCargo(EMPRESA, 'operaciones');
    expect(leer).toHaveBeenCalledTimes(2);
  });

  it('la pantalla: candado fijo, candado del plan apagado de verdad, y lo de fábrica', async () => {
    const { service } = armar([
      { cargo: 'vendedor', permiso: 'postventa', prendido: true },
    ]);
    const p = await service.pantalla(
      EMPRESA,
      ['base', 'asistente'] as never,
      'auth-felipe',
    );
    const fila = (clave: string) => p.permisos.find((x) => x.clave === clave)!;
    expect(fila('usuarios').candado).toBe('fijo');
    expect(fila('usuarios').celdas.administrador).toEqual({
      prendido: true,
      fabrica: true,
    });
    // Sin el derecho de Post-Venta: con candado y apagado, aunque esté
    // guardado prendido.
    expect(fila('postventa').candado).toBe('plan');
    expect(fila('postventa').celdas.vendedor.prendido).toBe(false);
    expect(fila('postventa').celdas.operaciones.prendido).toBe(false);
    expect(fila('cotizaciones').candado).toBeNull();
    expect(p.deFabrica).toBe(false);
  });

  it('cambiar: guarda el cambio con lo de fábrica, lo anota y rige al instante', async () => {
    const guardadas: FilaDePermiso[] = [];
    const { service, rpc } = armar(guardadas);
    rpc.mockImplementation(() => {
      guardadas.push({
        cargo: 'recepcion',
        permiso: 'cotizaciones',
        prendido: false,
      });
      return Promise.resolve({ error: null });
    });
    // La memoria, con lo de antes.
    expect(await service.delCargo(EMPRESA, 'recepcion')).toContain(
      'cotizaciones',
    );
    await service.cambiar(quien, UserRole.RECEPCION, 'cotizaciones', false);
    expect(rpc).toHaveBeenCalledWith('permisos_por_cargo_cambiar', {
      p_company_id: EMPRESA,
      p_cargo: 'recepcion',
      p_permiso: 'cotizaciones',
      p_prendido: false,
      p_de_fabrica: true,
      p_usuario_id: 'auth-felipe',
      p_usuario_nombre: 'Felipe',
    });
    // Rige al instante: la próxima petición ya lo ve.
    expect(await service.delCargo(EMPRESA, 'recepcion')).not.toContain(
      'cotizaciones',
    );
  });

  it('cambiar a como ya estaba no anota nada', async () => {
    const { service, rpc } = armar();
    await service.cambiar(quien, UserRole.RECEPCION, 'cotizaciones', true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('Mi empresa y Usuarios no se tocan', async () => {
    const { service, rpc } = armar();
    await expect(
      service.cambiar(quien, UserRole.ADMINISTRADOR, 'usuarios', false),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.cambiar(quien, UserRole.VENDEDOR, 'mi_empresa', true),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('lo que el plan no trae no se prende (SIN_DERECHO), pero se puede apagar', async () => {
    const { service, rpc } = armar();
    const sinPostVenta = { ...quien, derechos: ['base'] as never };
    const error = await service
      .cambiar(sinPostVenta, UserRole.VENDEDOR, 'postventa', true)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({
      codigo: 'SIN_DERECHO',
    });
    await service.cambiar(
      sinPostVenta,
      UserRole.OPERACIONES,
      'postventa',
      false,
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('volver a lo de fábrica borra lo apartado y lo anota; si no hay nada, no anota', async () => {
    const con = armar([
      { cargo: 'recepcion', permiso: 'cotizaciones', prendido: false },
    ]);
    await con.service.volverAFabrica(quien);
    expect(con.rpc).toHaveBeenCalledWith('permisos_por_cargo_a_fabrica', {
      p_company_id: EMPRESA,
      p_usuario_id: 'auth-felipe',
      p_usuario_nombre: 'Felipe',
    });
    const sin = armar();
    await sin.service.volverAFabrica(quien);
    expect(sin.rpc).not.toHaveBeenCalled();
  });

  it('el último cambio viaja a la pantalla', async () => {
    const { service } = armar([], {
      ultimo: {
        usuario_nombre: 'Felipe',
        creado_en: '2026-11-05T21:30:00Z',
        accion: 'cambio',
        cargo: 'recepcion',
        permiso: 'cotizaciones',
        prendido: false,
      },
    });
    const p = await service.pantalla(
      EMPRESA,
      TODOS_LOS_DERECHOS,
      'auth-felipe',
    );
    expect(p.ultimoCambio).toEqual({
      quien: 'Felipe',
      cuando: '2026-11-05T21:30:00Z',
      accion: 'cambio',
      cargo: 'recepcion',
      permiso: 'cotizaciones',
      prendido: false,
    });
    expect(p.deFabrica).toBe(true);
  });

  // LOS TIPOS DE CLIENTE DE CADA CARGO (doc 22 §9).
  it('la pantalla trae los tipos: de fábrica, recepción solo los particulares', async () => {
    const { service } = armar();
    const p = await service.pantalla(
      EMPRESA,
      TODOS_LOS_DERECHOS,
      'auth-felipe',
    );
    expect(p.tipos.map((t) => t.nombre)).toEqual([
      'Particulares',
      'Empresas',
      'Club Adulto Mayor',
    ]);
    expect(p.tipos[0].celdas.recepcion).toEqual({
      prendido: true,
      fabrica: true,
    });
    expect(p.tipos[1].celdas.recepcion).toEqual({
      prendido: false,
      fabrica: false,
    });
    expect(p.tipos[1].celdas.vendedor).toEqual({
      prendido: true,
      fabrica: true,
    });
    expect(p.deFabrica).toBe(true);
  });

  it('cambiarTipo: guarda el tipo por su id con lo de fábrica y rige al instante', async () => {
    const guardadas: FilaDePermiso[] = [];
    const { service, rpc } = armar(guardadas);
    rpc.mockImplementation(() => {
      guardadas.push({
        cargo: 'recepcion',
        permiso: claveDeTipo(7),
        prendido: true,
      });
      return Promise.resolve({ error: null });
    });
    expect(await service.nombresDeSusTipos(EMPRESA, 'recepcion')).toEqual([
      'Particulares',
    ]);
    const p = await service.cambiarTipo(quien, UserRole.RECEPCION, 7, true);
    expect(rpc).toHaveBeenCalledWith('permisos_por_cargo_cambiar', {
      p_company_id: EMPRESA,
      p_cargo: 'recepcion',
      p_permiso: 'tipo_cliente:7',
      p_prendido: true,
      p_de_fabrica: false,
      p_usuario_id: 'auth-felipe',
      p_usuario_nombre: 'Felipe',
    });
    expect(p.tipos[2].celdas.recepcion.prendido).toBe(true);
    expect(p.deFabrica).toBe(false);
    expect(await service.nombresDeSusTipos(EMPRESA, 'recepcion')).toEqual([
      'Particulares',
      'Club Adulto Mayor',
    ]);
    // Ya estaba así: no anota nada.
    rpc.mockClear();
    await service.cambiarTipo(quien, UserRole.RECEPCION, 7, true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('un tipo que no es de la empresa no se cambia', async () => {
    const { service, rpc } = armar();
    await expect(
      service.cambiarTipo(quien, UserRole.VENDEDOR, 99, false),
    ).rejects.toThrow(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('vendedor para arriba de fábrica trabaja todos, sin leer los tipos', async () => {
    const { service, leerTipos } = armar();
    expect(await service.tiposDelCargo(EMPRESA, 'vendedor')).toBeNull();
    expect(
      await service.nombresDeSusTipos(EMPRESA, 'administrador'),
    ).toBeNull();
    expect(leerTipos).not.toHaveBeenCalled();
    // Recepción sí: los particulares, y los tipos quedan en la memoria.
    expect(await service.nombresDeSusTipos(EMPRESA, 'recepcion')).toEqual([
      'Particulares',
    ]);
    await service.tiposDelCargo(EMPRESA, 'recepcion');
    expect(leerTipos).toHaveBeenCalledTimes(1);
  });

  it('un vendedor con «Empresas» apagado trabaja los demás', async () => {
    const { service } = armar([
      { cargo: 'vendedor', permiso: claveDeTipo(4), prendido: false },
    ]);
    expect(await service.nombresDeSusTipos(EMPRESA, 'vendedor')).toEqual([
      'Particulares',
      'Club Adulto Mayor',
    ]);
    expect(await service.tiposDelCargo(EMPRESA, 'operaciones')).toBeNull();
  });

  // QUIÉN VE CADA CANAL (doc 28 §14, 22-12-2026).
  describe('los canales de Conversaciones', () => {
    const conModulo = {
      ...quien,
      derechos: [
        ...(TODOS_LOS_DERECHOS as unknown as string[]),
        'conversaciones',
      ] as never,
    };
    const camila = { ...conModulo, id: 'auth-camila', full_name: 'Camila' };
    const canal = { id: 3, solo_para: null };
    const como = (id: string, role: UserRole) => ({
      id,
      company_id: EMPRESA,
      role,
    });

    it('sin el módulo, la pantalla no los lee', async () => {
      const { service } = armar();
      const p = await service.pantalla(EMPRESA, TODOS_LOS_DERECHOS, quien.id);
      expect(p.canales).toEqual([]);
    });

    it('de fábrica, prendidos', async () => {
      const { service } = armar();
      const p = await service.pantalla(EMPRESA, conModulo.derechos, quien.id);
      expect(p.canales[0].celdas.recepcion).toEqual({
        prendido: true,
        fabrica: true,
      });
      expect(p.deFabrica).toBe(true);
    });

    it('apagar un cargo se guarda como un permiso más y rige al instante', async () => {
      const filas: FilaDePermiso[] = [];
      const { service, rpc } = armar(filas);
      const recepcion = como('r', UserRole.RECEPCION);
      expect(await service.canalesQueVe(recepcion, [canal])).toHaveLength(1);
      rpc.mockImplementation(() => {
        filas.push({ cargo: 'recepcion', permiso: 'canal:3', prendido: false });
        return Promise.resolve({ error: null });
      });
      await service.cambiarCanal(conModulo, UserRole.RECEPCION, 3, false);
      expect(rpc).toHaveBeenCalledWith(
        'permisos_por_cargo_cambiar',
        expect.objectContaining({ p_permiso: 'canal:3', p_de_fabrica: true }),
      );
      expect(await service.canalesQueVe(recepcion, [canal])).toEqual([]);
    });

    it('recién conectado sale apagado, y el primer interruptor abre solo ese cargo', async () => {
      const { service, rpc } = armar([], { soloPara: ['auth-felipe'] });
      const p = await service.pantalla(EMPRESA, conModulo.derechos, quien.id);
      expect(p.canales[0]).toMatchObject({ sinAbrir: true });
      expect(Object.values(p.canales[0].celdas).some((c) => c.prendido)).toBe(
        false,
      );
      expect(p.deFabrica).toBe(true);

      await expect(
        service.cambiarCanal(camila, UserRole.RECEPCION, 3, true),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await service.cambiarCanal(conModulo, UserRole.RECEPCION, 3, false);
      expect(rpc).not.toHaveBeenCalled();

      await service.cambiarCanal(conModulo, UserRole.RECEPCION, 3, true);
      const pasos = (
        rpc.mock.calls as [string, { p_cargo?: string; p_prendido?: boolean }][]
      ).map(([f, a]) =>
        f === 'canal_privado_cambiar' ? 'abre' : `${a.p_cargo}:${a.p_prendido}`,
      );
      // Los demás se apagan antes de abrirlo.
      expect(pasos.slice(0, 3).sort()).toEqual([
        'administrador:false',
        'operaciones:false',
        'vendedor:false',
      ]);
      expect(pasos.slice(3)).toEqual(['abre', 'recepcion:true']);
    });

    it('si apagar a los demás falla, no se abre', async () => {
      const { service, rpc } = armar([], { soloPara: ['auth-felipe'] });
      rpc.mockResolvedValue({ error: new Error('caída') });
      await expect(
        service.cambiarCanal(conModulo, UserRole.RECEPCION, 3, true),
      ).rejects.toThrow('caída');
      expect(rpc).not.toHaveBeenCalledWith(
        'canal_privado_cambiar',
        expect.anything(),
      );
    });

    it('los ensayos con Bela no salen ni se abren', async () => {
      const { service, rpc } = armar([], {
        soloPara: ['auth-felipe'],
        tipo: 'prueba',
      });
      const p = await service.pantalla(EMPRESA, conModulo.derechos, quien.id);
      expect(p.canales).toEqual([]);
      await expect(
        service.cambiarCanal(conModulo, UserRole.RECEPCION, 3, true),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('el súper administrador los ve todos, aunque apague su cargo', async () => {
      olvidarDueno(EMPRESA);
      const { service } = armar(
        [{ cargo: 'administrador', permiso: 'canal:3', prendido: false }],
        { dueno: 'auth-felipe' },
      );
      const ve = async (id: string) =>
        (await service.canalesQueVe(como(id, UserRole.ADMINISTRADOR), [canal]))
          .length;
      expect(await ve('auth-felipe')).toBe(1);
      expect(await ve('auth-camila')).toBe(0);
      expect(
        (await service.quienesVenElCanal(EMPRESA, canal)).map((p) => p.nombre),
      ).toEqual(['Felipe']);
      olvidarDueno(EMPRESA);
    });

    it('un buzón personal lo ve solo su dueño, ni el súper administrador', async () => {
      const suyo = { id: 3, solo_para: ['auth-camila'], personal: true };
      const { service } = armar([], { dueno: 'auth-felipe' });
      const ve = async (id: string) =>
        (await service.canalesQueVe(como(id, UserRole.ADMINISTRADOR), [suyo]))
          .length;
      expect(await ve('auth-camila')).toBe(1);
      expect(await ve('auth-felipe')).toBe(0);
      olvidarDueno(EMPRESA);
    });

    it('con súper administrador, solo esa persona decide quién ve cada canal', async () => {
      for (const soloPara of [null, ['auth-camila']]) {
        olvidarDueno(EMPRESA);
        const { service, rpc } = armar([], { soloPara, dueno: 'auth-felipe' });
        const editable = async (id: string) =>
          (await service.pantalla(EMPRESA, conModulo.derechos, id)).canales[0]
            .editable;
        expect(await editable('auth-camila')).toBe(false);
        expect(await editable('auth-felipe')).toBe(true);
        await expect(
          service.cambiarCanal(camila, UserRole.RECEPCION, 3, false),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(rpc).not.toHaveBeenCalled();
      }
    });

    it('un canal ajeno no se cambia', async () => {
      const { service, rpc } = armar();
      await expect(
        service.cambiarCanal(conModulo, UserRole.RECEPCION, 99, true),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('a quiénes se les puede dejar un chat: los que ven su canal', async () => {
      const { service } = armar();
      const nombres = async (solo_para: string[] | null) =>
        (await service.quienesVenElCanal(EMPRESA, { id: 3, solo_para })).map(
          (p) => p.nombre,
        );
      expect(await nombres(null)).toEqual(['Felipe', 'Camila']);
      expect(await nombres(['auth-camila', 'auth-ope'])).toEqual(['Camila']);
    });

    it('si los permisos no se pueden leer, no se muestra nada', async () => {
      const { service } = armar([], { errorAlLeer: { message: 'caída' } });
      await expect(
        service.canalesQueVe(como('r', UserRole.RECEPCION), [canal]),
      ).rejects.toBeTruthy();
    });
  });
});
