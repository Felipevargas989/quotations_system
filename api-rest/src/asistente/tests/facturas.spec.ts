import { permisosDelCargo } from 'src/auth/permisos';
import type { FacturasDelEventoService } from 'src/facturacion/facturas/facturas-del-evento.service';
import {
  FacturasDelEventoService as Servicio,
  facturasVigentes,
  resumirDocumentos,
} from 'src/facturacion/facturas/facturas-del-evento.service';
import { QuotationStatus } from 'src/quotations/constants/constants';
import { mensajeDelSeguimiento } from 'src/quotations/seguimiento/contexto';
import type { SeguimientoConIAService } from 'src/quotations/seguimiento/seguimiento.service';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { herramientasPara } from '../herramientas';
import {
  ErrorDeHerramienta,
  type ContextoDeHerramienta,
} from '../herramientas/comun';
import { facturasDelEvento, puedeVerFacturas } from '../herramientas/facturas';
import { EnvioDesdeElChat } from '../propuestas/envio-desde-el-chat';
import type {
  Propuesta,
  PropuestasRepository,
} from '../propuestas/propuestas.repository';
import { huellaDe } from '../propuestas/reglas';
import { SeguimientoDesdeElChat } from '../propuestas/seguimiento-desde-el-chat';
import { cotizacion } from './datos-de-prueba';

// LAS FACTURAS DE UN EVENTO EN BELIA (doc 20 §21; Felipe, 01-12-2026).
// Solo lee, con la empresa de la sesión y el permiso de facturación del
// cargo; una factura anulada por su nota de crédito sale como anulada y no
// se adjunta a un correo.

const quien = (
  role = UserRole.OPERACIONES,
  o: { sin?: string[]; derechos?: string[]; empresa?: number } = {},
): User =>
  ({
    id: 'perfil-1',
    company_id: o.empresa ?? 1,
    role,
    full_name: 'Camila',
    derechos: o.derechos ?? ['base', 'post_venta', 'asistente', 'facturacion'],
    permisos: permisosDelCargo(role).filter((p) => !(o.sin ?? []).includes(p)),
  }) as unknown as User;

const fila = (o: Record<string, unknown>) => ({
  id: 1,
  company_id: 1,
  tipo: 33,
  ambiente: 'produccion',
  folio: 386,
  estado: 'emitido',
  total: 2_805_800,
  fecha_emision: '2026-11-08',
  modifica_id: null,
  codigo_referencia: null,
  orden_de_compra_id: null,
  pdf_path: null,
  ...o,
});

// La 377 se anuló con la NC 116; la 386 sigue vigente, contra la OC 4500.
const DOCUMENTOS = [
  fila({ id: 1, folio: 377, total: 2_805_780, pdf_path: 'c1/f/F377.pdf' }),
  fila({
    id: 2,
    tipo: 61,
    folio: 116,
    total: 2_805_780,
    modifica_id: 1,
    codigo_referencia: 1,
  }),
  fila({
    id: 3,
    folio: 386,
    orden_de_compra_id: 9,
    pdf_path: 'c1/f/F386.pdf',
  }),
  fila({ id: 4, folio: 390, estado: 'rechazado' }),
  fila({ id: 5, folio: 12, ambiente: 'simulado' }),
];

/** La base de mentira: contesta solo lo de la empresa que se le pide. */
const armarServicio = (deLaEmpresa = 1) => {
  const repo = {
    deCotizacion: jest.fn((_q: string, empresa: number) =>
      Promise.resolve(empresa === deLaEmpresa ? DOCUMENTOS : []),
    ),
    ordenesDelEvento: jest.fn((_q: string, empresa: number) =>
      Promise.resolve(
        empresa === deLaEmpresa ? [{ id: 9, numero: '4500123' }] : [],
      ),
    ),
  };
  const archivos = {
    descargar: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4 factura')),
  };
  const servicio = new Servicio(
    repo as never,
    { de: () => ({ ambiente: 'produccion' }) } as never,
    archivos as never,
    { setContext: jest.fn(), warn: jest.fn() } as never,
  );
  return { servicio, repo, archivos };
};

const contexto = (
  usuario: User,
  facturas: Pick<FacturasDelEventoService, 'delEvento'> | undefined,
  q: unknown = {
    id: 'q481',
    quotation_number: 481,
    quotation_status: QuotationStatus.REALIZADA,
    event_date: '2026-11-05T00:00:00+00:00',
    total_amount: 5_611_600,
    clients: { name: 'Santo Tomás', client_type: 'empresa' },
  },
) => {
  const repositorio = {
    cotizacionPorNumero: jest.fn((empresa: number) =>
      Promise.resolve(empresa === 1 ? q : null),
    ),
    cotizacionVista: jest.fn().mockResolvedValue(null),
  };
  return {
    ctx: {
      usuario,
      cotizacionAbierta: null,
      repositorio,
      facturas,
      tarjetas: [],
      hoy: '2026-12-01',
    } as unknown as ContextoDeHerramienta,
    repositorio,
  };
};

describe('lo facturado de un evento, con la cadena', () => {
  it('la factura anulada sale como anulada, por su nota de crédito, y no vale', () => {
    const { documentos, facturado } = resumirDocumentos(
      DOCUMENTOS.filter((d) => d.ambiente === 'produccion') as never,
      [{ id: 9, numero: '4500123' }],
    );
    // La rechazada no es un documento del evento.
    expect(documentos.map((d) => d.folio)).toEqual([377, 116, 386]);
    expect(documentos[0]).toMatchObject({
      nombre: 'Factura',
      estado: 'Anulada',
      detalle: 'Por NC 116',
      vale: 0,
    });
    expect(documentos[1]).toMatchObject({
      nombre: 'NC',
      que_hace: 'Anula la factura N° 377',
    });
    expect(documentos[2]).toMatchObject({
      estado: 'Vigente',
      oc: '4500123',
      vale: 2_805_800,
    });
    expect(facturado).toBe(2_805_800);
    expect(facturasVigentes(documentos).map((d) => d.folio)).toEqual([386]);
  });

  it('lee solo el ambiente donde se emite y siempre con la empresa pedida', async () => {
    const { servicio, repo } = armarServicio();
    const lo = await servicio.delEvento(1, 'q481');
    expect(lo.documentos.map((d) => d.folio)).toEqual([377, 116, 386]);
    expect(repo.deCotizacion).toHaveBeenCalledWith('q481', 1);
    expect(repo.ordenesDelEvento).toHaveBeenCalledWith('q481', 1);
  });

  it('fuera de producción muestra lo de ensayo y nunca lo real', async () => {
    const { servicio } = armarServicio();
    (
      servicio as unknown as { conexion: { de: () => { ambiente: string } } }
    ).conexion = { de: () => ({ ambiente: 'prueba' }) };
    const lo = await servicio.delEvento(1, 'q481');
    expect(lo.documentos.map((d) => d.folio)).toEqual([12]);
  });

  it('la factura vigente sin su copia se le pide a facturacion.cl y se adjunta (§24)', async () => {
    const sinCopia = DOCUMENTOS.map((d) =>
      d.id === 3 ? { ...d, pdf_path: null } : d,
    );
    const repo = {
      deCotizacion: jest.fn().mockResolvedValue(sinCopia),
      ordenesDelEvento: jest
        .fn()
        .mockResolvedValue([{ id: 9, numero: '4500123' }]),
      documento: jest.fn((id: number, empresa: number) =>
        Promise.resolve(
          empresa === 1 ? { ...sinCopia.find((d) => d.id === id) } : null,
        ),
      ),
      datosDelNombreDelPdf: jest.fn().mockResolvedValue(null),
      guardarPdf: jest.fn().mockResolvedValue(undefined),
      actualizar: jest.fn((id: number, _e: number, c: { pdf_path: string }) =>
        Promise.resolve({ ...sinCopia.find((d) => d.id === id), ...c }),
      ),
      agregarAlEvento: jest.fn().mockResolvedValue(undefined),
    };
    const obtenerPdf = jest.fn().mockResolvedValue(Buffer.from('%PDF nuevo'));
    const archivos = {
      descargar: jest.fn().mockResolvedValue(Buffer.from('%PDF nuevo')),
    };
    const servicio = new Servicio(
      repo as never,
      { de: () => ({ ambiente: 'produccion', obtenerPdf }) } as never,
      archivos as never,
      { setContext: jest.fn(), warn: jest.fn() } as never,
    );
    const r = await servicio.pdfsDeLasVigentes(1, 'q481', {
      cliente: 'Santo Tomás',
      cotizacion: 481,
    });
    expect(obtenerPdf).toHaveBeenCalledWith(33, 386);
    expect(repo.guardarPdf).toHaveBeenCalledWith(
      expect.stringMatching(/^c1\/event-documents\/q481\/facturas\//),
      expect.any(Buffer),
    );
    expect(r.pdfs.map((p) => p.folio)).toEqual([386]);
    expect(r.sin_pdf).toEqual([]);
  });

  it('si facturacion.cl todavía no lo tiene, vuelve sin PDF y no se inventa', async () => {
    const sinCopia = DOCUMENTOS.map((d) =>
      d.id === 3 ? { ...d, pdf_path: null } : d,
    );
    const repo = {
      deCotizacion: jest.fn().mockResolvedValue(sinCopia),
      ordenesDelEvento: jest.fn().mockResolvedValue([]),
      documento: jest.fn((id: number) =>
        Promise.resolve({ ...sinCopia.find((d) => d.id === id) }),
      ),
    };
    const archivos = { descargar: jest.fn() };
    const servicio = new Servicio(
      repo as never,
      {
        de: () => ({
          ambiente: 'produccion',
          obtenerPdf: jest.fn().mockResolvedValue(null),
        }),
      } as never,
      archivos as never,
      { setContext: jest.fn(), warn: jest.fn() } as never,
    );
    const r = await servicio.pdfsDeLasVigentes(1, 'q481', {
      cliente: null,
      cotizacion: 481,
    });
    expect(r).toMatchObject({ pdfs: [], sin_pdf: [386] });
    expect(archivos.descargar).not.toHaveBeenCalled();
  });

  it('otra empresa no ve nada de ese evento', async () => {
    const { servicio } = armarServicio();
    const lo = await servicio.delEvento(2, 'q481');
    expect(lo).toMatchObject({ documentos: [], facturado: 0 });
  });

  it('adjunta solo el PDF de las vigentes, y nunca una ruta de otra empresa', async () => {
    const { servicio, archivos } = armarServicio();
    const r = await servicio.pdfsDeLasVigentes(1, 'q481', {
      cliente: 'Santo Tomás',
      cotizacion: 481,
    });
    expect(archivos.descargar).toHaveBeenCalledTimes(1);
    expect(archivos.descargar).toHaveBeenCalledWith('c1/f/F386.pdf');
    expect(r.pdfs.map((p) => p.nombre)).toEqual([
      'F386_Santo Tomás_481_4500123.pdf',
    ]);
    expect(r.sin_pdf).toEqual([]);

    // La misma fila leída como empresa 7: su ruta no es de ella.
    const otra = armarServicio(7);
    const r7 = await otra.servicio.pdfsDeLasVigentes(7, 'q481', {
      cliente: null,
      cotizacion: 481,
    });
    expect(otra.archivos.descargar).not.toHaveBeenCalled();
    expect(r7).toMatchObject({ pdfs: [], sin_pdf: [386] });
  });
});

describe('facturas_del_evento: quién la tiene', () => {
  const nombres = (u: User) => herramientasPara(u).map((h) => h.nombre);

  it('operaciones y administración, con el derecho del plan', () => {
    expect(nombres(quien(UserRole.OPERACIONES))).toContain(
      'facturas_del_evento',
    );
    expect(nombres(quien(UserRole.ADMINISTRADOR))).toContain(
      'facturas_del_evento',
    );
  });

  it('sin permiso no la tiene: el vendedor, recepción, los interruptores apagados o el plan sin facturación', () => {
    expect(nombres(quien(UserRole.VENDEDOR))).not.toContain(
      'facturas_del_evento',
    );
    expect(nombres(quien(UserRole.RECEPCION))).not.toContain(
      'facturas_del_evento',
    );
    expect(
      nombres(
        quien(UserRole.OPERACIONES, {
          sin: ['facturacion_eventos', 'facturacion_documentos'],
        }),
      ),
    ).not.toContain('facturas_del_evento');
    expect(
      nombres(quien(UserRole.OPERACIONES, { derechos: ['base', 'asistente'] })),
    ).not.toContain('facturas_del_evento');
  });
});

describe('facturas_del_evento: lo que contesta', () => {
  it('folios y montos reales, con la anulada marcada y lo que queda por facturar', async () => {
    const { servicio } = armarServicio();
    const { ctx } = contexto(quien(), servicio);
    const r = (await facturasDelEvento.ejecutar({ numero: 481 }, ctx)) as {
      documentos: Array<Record<string, unknown>>;
    } & Record<string, unknown>;
    expect(r).toMatchObject({
      numero: 481,
      cliente: 'Santo Tomás',
      total_del_evento: '$5.611.600',
      facturado: '$2.805.800',
      por_facturar: '$2.805.800',
      facturas_vigentes: [386],
    });
    expect(r.documentos).toEqual([
      {
        documento: 'Factura N° 377',
        fecha: 'dom 08-11-2026',
        total: '$2.805.780',
        estado: 'Anulada',
        detalle: 'Por NC 116',
        tiene_pdf: true,
      },
      {
        documento: 'NC N° 116',
        fecha: 'dom 08-11-2026',
        total: '$2.805.780',
        estado: 'Vigente',
        que_hace: 'Anula la factura N° 377',
      },
      {
        documento: 'Factura N° 386',
        fecha: 'dom 08-11-2026',
        total: '$2.805.800',
        estado: 'Vigente',
        oc: '4500123',
        tiene_pdf: true,
      },
    ]);
  });

  it('aunque la IA la llame, sin permiso no ve nada: ni lee la base', async () => {
    const { servicio, repo } = armarServicio();
    const { ctx, repositorio } = contexto(quien(UserRole.VENDEDOR), servicio);
    await expect(
      facturasDelEvento.ejecutar({ numero: 481 }, ctx),
    ).rejects.toThrow(ErrorDeHerramienta);
    expect(repositorio.cotizacionPorNumero).not.toHaveBeenCalled();
    expect(repo.deCotizacion).not.toHaveBeenCalled();
  });

  it('quien es de otra empresa no encuentra el evento ni sus facturas', async () => {
    const { servicio, repo } = armarServicio();
    const { ctx, repositorio } = contexto(
      quien(UserRole.ADMINISTRADOR, { empresa: 2 }),
      servicio,
    );
    await expect(
      facturasDelEvento.ejecutar({ numero: 481 }, ctx),
    ).rejects.toThrow(/No hay ninguna cotización N° 481/);
    expect(repositorio.cotizacionPorNumero).toHaveBeenCalledWith(2, 481);
    expect(repo.deCotizacion).not.toHaveBeenCalled();
  });
});

describe('el correo al cliente con sus facturas adjuntas', () => {
  const q = cotizacion({
    id: 'q481',
    quotation_number: 481,
    quotation_status: QuotationStatus.REALIZADA,
    clients: { name: 'Santo Tomás', client_type: 'empresa' },
  });
  const armar = () => {
    const guardadas = {
      cotizacionParaCambiar: jest.fn().mockResolvedValue(q),
      descartarPendientes: jest.fn().mockResolvedValue(undefined),
      crearPropuesta: jest
        .fn()
        .mockImplementation((f: object) =>
          Promise.resolve({ ...f, id: 'p-1', vence_at: '2026-12-02' }),
        ),
    };
    const seguimiento = {
      generar: jest.fn().mockResolvedValue({
        quotation_number: 481,
        accion: 'borrador',
        motivo: null,
        buzon: 'contacto@valledelsolquillon.cl',
        adjuntos: 1,
      }),
    };
    const { servicio } = armarServicio();
    const chat = new SeguimientoDesdeElChat(
      guardadas as unknown as PropuestasRepository,
      {} as never,
      seguimiento as unknown as SeguimientoConIAService,
      servicio,
    );
    return { chat, guardadas, seguimiento };
  };

  it('la tarjeta dice qué factura lleva adjunta y guarda el pedido', async () => {
    const { chat, guardadas } = armar();
    const t = await chat.proponer(
      quien(),
      { numero: 481 },
      'que le mandamos sus facturas',
      true,
    );
    expect(t.avisos.join(' ')).toMatch(/factura N° 386 \(\$2\.805\.800\)/);
    expect(t.avisos.join(' ')).not.toMatch(/377/);
    const [f] = guardadas.crearPropuesta.mock.calls[0] as [
      { despues: unknown },
    ];
    expect(f.despues).toEqual({
      instruccion: 'que le mandamos sus facturas',
      adjuntar_facturas: true,
    });
  });

  it('sin permiso de facturación no se arma la tarjeta', async () => {
    const { chat, guardadas } = armar();
    await expect(
      chat.proponer(quien(UserRole.VENDEDOR), { numero: 481 }, 'x', true),
    ).rejects.toThrow(/no tiene permiso/);
    expect(guardadas.crearPropuesta).not.toHaveBeenCalled();
    expect(puedeVerFacturas(quien(UserRole.VENDEDOR))).toBe(false);
  });

  it('el «Sí» revisa el permiso de nuevo y le pasa al borrador los folios y el PDF', async () => {
    const { chat, seguimiento } = armar();
    const despues = { instruccion: 'que van', adjuntar_facturas: true };
    await expect(
      chat.dejar(quien(UserRole.VENDEDOR), q, despues),
    ).rejects.toThrow(/no tiene permiso/);
    expect(seguimiento.generar).not.toHaveBeenCalled();

    const r = await chat.dejar(quien(), q, despues);
    const [, , opciones] = seguimiento.generar.mock.calls[0] as [
      string,
      User,
      { facturas: { lineas: string[]; adjuntos: { name: string }[] } },
    ];
    expect(opciones.facturas.lineas).toEqual([
      'Factura N° 386, del 08-11-2026, por $2.805.800, orden de compra 4500123',
    ]);
    expect(opciones.facturas.adjuntos.map((a) => a.name)).toEqual([
      'F386_Santo Tomás_481_4500123.pdf',
    ]);
    expect(r.aviso).toMatch(/con 1 de 1 facturas adjuntas/);
  });

  it('el pedido a la IA nombra los folios', () => {
    const m = mensajeDelSeguimiento({
      numero: 481,
      estado: 'realizada',
      tipoEvento: 'Seminario',
      fecha: '2026-11-05',
      fin: '2026-11-05',
      personas: 80,
      ninos: 0,
      total: 5_611_600,
      enviada: null,
      cliente: 'Santo Tomás',
      tipoCliente: 'empresa',
      contacto: null,
      correo: 'compras@ejemplo.cl',
      observaciones: null,
      comentarioInterno: null,
      notas: [],
      hoy: '2026-12-01',
      modo: 'nuevo',
      buzon: 'contacto@valledelsolquillon.cl',
      hilo: [],
      instruccion: 'que le mandamos sus facturas',
      facturas: ['Factura N° 386, del 08-11-2026, por $2.805.800'],
    });
    expect(m).toContain('LAS FACTURAS DEL EVENTO');
    expect(m).toContain('- Factura N° 386, del 08-11-2026, por $2.805.800');
  });
});

describe('el correo a pedido que BelIA envía, con las facturas (doc 20 §22)', () => {
  const q = cotizacion({
    id: 'q481',
    quotation_number: 481,
    quotation_status: QuotationStatus.REALIZADA,
    clients: { name: 'Santo Tomás', client_type: 'empresa' },
  });
  const listo = {
    clase: 'respuesta',
    quotation_id: 'q481',
    numero: 481,
    cliente: 'Santo Tomás',
    para: 'ana@santotomas.cl',
    cc: [],
    para_real: null,
    buzon: 'contacto@valledelsolquillon.cl',
    en_hilo: false,
    asunto: 'Sus facturas',
    borrador_id: 'inm1',
    enlace: null,
    texto: 'Le enviamos…',
    resumen: 'le manda la factura N° 386',
    nota: '',
    total: '$5.611.600',
    costo_usd: 0.03,
  };
  const armar = () => {
    const guardadas = {
      cotizacionParaCambiar: jest.fn().mockResolvedValue(q),
      enviosPendientes: jest.fn().mockResolvedValue([]),
      descartarPendientes: jest.fn().mockResolvedValue(undefined),
      crearPropuesta: jest
        .fn()
        .mockImplementation((f: object) =>
          Promise.resolve({ ...f, id: 'p-1', vence_at: '2026-12-02' }),
        ),
    };
    const respuestas = {
      preparar: jest.fn(
        (
          _id: string,
          _u: User,
          _i: string,
          f: { rotulos: string[]; folios: number[] } | null,
        ) =>
          Promise.resolve({
            ...listo,
            adjuntos: f?.rotulos ?? [],
            folios: f?.folios ?? [],
          }),
      ),
      enviar: jest.fn().mockResolvedValue({ enviado_a: 'x', aviso: 'ok' }),
    };
    const { servicio, archivos } = armarServicio();
    const chat = new EnvioDesdeElChat(
      guardadas as unknown as PropuestasRepository,
      { botar: jest.fn() } as never,
      {} as never,
      {} as never,
      { setContext: jest.fn(), warn: jest.fn() } as never,
      respuestas as never,
      servicio,
    );
    return { chat, guardadas, respuestas, archivos };
  };
  const propuesta = (folios: number[]) =>
    ({
      id: 'p-1',
      huella_antes: huellaDe(q),
      despues: { ...listo, adjuntos: [], folios },
    }) as unknown as Propuesta;

  it('la tarjeta lleva el correo y la factura vigente como adjunto; la anulada no', async () => {
    const { chat, respuestas } = armar();
    const t = await chat.proponerRespuesta(
      quien(),
      { numero: 481 },
      'que van sus facturas',
      true,
    );
    expect(respuestas.preparar).toHaveBeenCalledWith(
      'q481',
      expect.anything(),
      'que van sus facturas',
      {
        lineas: [
          'Factura N° 386, del 08-11-2026, por $2.805.800, orden de compra 4500123',
        ],
        rotulos: ['Factura N° 386 ($2.805.800)'],
        folios: [386],
      },
      false,
    );
    expect(t).toMatchObject({
      tipo: 'envio',
      envio: { clase: 'respuesta', adjuntos: ['Factura N° 386 ($2.805.800)'] },
    });
  });

  it('quien vende manda un correo sin facturas, pero no puede adjuntarlas', async () => {
    const { chat, respuestas } = armar();
    const vendedor = quien(UserRole.VENDEDOR);
    await expect(
      chat.proponerRespuesta(vendedor, { numero: 481 }, 'x', true),
    ).rejects.toThrow(/no tiene permiso/);
    expect(respuestas.preparar).not.toHaveBeenCalled();
    await chat.proponerRespuesta(vendedor, { numero: 481 }, 'x', false);
    expect(respuestas.preparar).toHaveBeenCalledWith(
      'q481',
      vendedor,
      'x',
      null,
      false,
    );
  });

  it('con «en el hilo» lo pasa al servicio, y la tarjeta dice en qué hilo y buzón queda (doc 20 §27)', async () => {
    const { chat, respuestas } = armar();
    respuestas.preparar.mockResolvedValueOnce({
      ...listo,
      adjuntos: [],
      folios: [],
      buzon: 'felipe@valledelsolquillon.cl',
      en_hilo: true,
      hilo_del_cliente: true,
      asunto: 'Detalle PGP 2026 OT Caldera, hospedajes y colaciones',
    });
    const t = (await chat.proponerRespuesta(
      quien(),
      { numero: 481 },
      'que va la factura',
      false,
      true,
    )) as { envio: unknown; avisos: string[] };
    expect(respuestas.preparar).toHaveBeenCalledWith(
      'q481',
      expect.anything(),
      'que va la factura',
      null,
      true,
    );
    expect(t.envio).toMatchObject({
      desde: 'felipe@valledelsolquillon.cl',
      en_hilo: true,
      asunto: 'Detalle PGP 2026 OT Caldera, hospedajes y colaciones',
    });
    expect(t.avisos).toContain(
      'No hay hilo de esta cotización: va en el último hilo con el cliente, «Detalle PGP 2026 OT Caldera, hospedajes y colaciones», en felipe@valledelsolquillon.cl.',
    );
  });

  it('con «en el hilo» y ningún hilo con el cliente, la tarjeta avisa que va como correo nuevo', async () => {
    const { chat, respuestas } = armar();
    respuestas.preparar.mockResolvedValueOnce({
      ...listo,
      adjuntos: [],
      folios: [],
      sin_hilo_con_el_cliente: true,
    });
    const t = (await chat.proponerRespuesta(
      quien(),
      { numero: 481 },
      'x',
      false,
      true,
    )) as { avisos: string[] };
    expect(t.avisos).toContain(
      'No encontré un hilo con este cliente: va como correo nuevo.',
    );
  });

  it('el «Sí» revisa el permiso de nuevo y envía con el PDF de la factura', async () => {
    const { chat, respuestas } = armar();
    await expect(
      chat.enviar(quien(UserRole.VENDEDOR), propuesta([386]), q),
    ).rejects.toThrow(/no tiene permiso/);
    expect(respuestas.enviar).not.toHaveBeenCalled();

    await chat.enviar(quien(), propuesta([386]), q);
    const [, , adjuntos] = respuestas.enviar.mock.calls[0] as unknown as [
      unknown,
      unknown,
      { name: string; contentType: string }[],
    ];
    expect(adjuntos).toEqual([
      expect.objectContaining({
        name: 'F386_Santo Tomás_481_4500123.pdf',
        contentType: 'application/pdf',
      }),
    ]);
  });

  it('si las facturas vigentes cambiaron desde la tarjeta, no envía', async () => {
    const { chat, respuestas } = armar();
    await expect(chat.enviar(quien(), propuesta([377]), q)).rejects.toThrow(
      /cambiaron/,
    );
    expect(respuestas.enviar).not.toHaveBeenCalled();
  });

  it('una factura sin su PDF guardado no se envía: lo dice', async () => {
    const { chat, respuestas, archivos } = armar();
    archivos.descargar.mockRejectedValue(new Error('no está'));
    await expect(
      chat.proponerRespuesta(quien(), { numero: 481 }, 'x', true),
    ).rejects.toThrow(/no tiene PDF/);
    expect(respuestas.preparar).not.toHaveBeenCalled();
  });
});
