import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { mockPinoLogger } from '../../testing/mocks';
import { loQueSeEmite } from '../solicitudes/al-aprobar';
import {
  AprobarSolicitudDto,
  RechazarSolicitudDto,
} from '../solicitudes/solicitudes.dto';
import type { Solicitud } from '../solicitudes/solicitudes.repository';
import {
  MINUTOS_DE_SOLICITUD_REPETIDA,
  SolicitudesService,
  sonRepetidas,
} from '../solicitudes/solicitudes.service';

/**
 * LAS SOLICITUDES DE RECEPCIÓN (doc 19 §9.45). Felipe, 09-11: recepción
 * deja de emitir al SII; manda una solicitud y la emite quien tiene
 * «Aprobar y emitir solicitudes», que revisa que nada se boletee dos veces.
 */

const RECEPCION = {
  id: 'u-recepcion',
  company_id: 1,
  role: 'recepcion',
  full_name: 'Recepción',
} as never;
const OPER = {
  id: 'u-camila',
  company_id: 1,
  role: 'operaciones',
  full_name: 'Camila Carvajal',
} as never;

const TARIFARIO = [
  {
    id: 2,
    nombre: 'Tinaja',
    precio: 30000,
    unidad: 'unidad',
    activo: true,
  },
];

const armar = (opciones: { turno?: { id: number } | null } = {}) => {
  const filas = new Map<number, Solicitud>();
  let siguiente = 1;
  const repo = {
    crear: jest.fn().mockImplementation((f: Partial<Solicitud>) => {
      const s = {
        ...f,
        id: siguiente++,
        estado: 'pendiente',
        created_at: '2026-11-09T15:00:00Z',
        resuelta_por: null,
        resuelta_por_nombre: null,
        resuelta_en: null,
        motivo_rechazo: null,
        error: null,
        documento_id: null,
        documento: null,
      } as Solicitud;
      filas.set(s.id, s);
      return Promise.resolve(s);
    }),
    una: jest.fn((_c: number, id: number) =>
      Promise.resolve(filas.get(id) ?? null),
    ),
    lista: jest.fn(() => Promise.resolve([...filas.values()].reverse())),
    tomar: jest.fn(
      (_c: number, id: number, quien: { resuelta_por_nombre: string }) => {
        const s = filas.get(id);
        if (!s || s.estado !== 'pendiente') return Promise.resolve(null);
        Object.assign(s, { estado: 'emitiendo', ...quien });
        return Promise.resolve(s);
      },
    ),
    aprobar: jest.fn((_c: number, id: number, documentoId: number) => {
      Object.assign(filas.get(id) as Solicitud, {
        estado: 'aprobada',
        documento_id: documentoId,
        documento: { folio: 45010, estado: 'emitido', pdf_path: 'x.pdf' },
      });
      return Promise.resolve();
    }),
    devolver: jest.fn((_c: number, id: number, motivo: string) => {
      Object.assign(filas.get(id) as Solicitud, {
        estado: 'pendiente',
        error: motivo,
      });
      return Promise.resolve();
    }),
    anotarError: jest.fn(() => Promise.resolve()),
    cambiarMedio: jest.fn(
      (_c: number, _t: number, id: number, medio: string) => {
        const x = filas.get(id) as Solicitud;
        const antes = x.medio_de_pago;
        x.medio_de_pago = medio;
        return Promise.resolve({ medio_antes: antes });
      },
    ),
    rechazar: jest.fn(
      (_c: number, id: number, r: { motivo_rechazo: string | null }) => {
        const s = filas.get(id);
        if (!s || s.estado !== 'pendiente') return Promise.resolve(null);
        Object.assign(s, { estado: 'rechazada', ...r });
        return Promise.resolve(s);
      },
    ),
  };
  const boletas = {
    tarifario: jest.fn().mockResolvedValue(TARIFARIO),
    emitirSolicitada: jest.fn().mockResolvedValue({
      documento: {
        id: 900,
        tipo: 39,
        folio: 45010,
        estado: 'emitido',
        total: 60000,
        ambiente: 'produccion',
        pdf_path: 'x.pdf',
      },
      aviso: null,
    }),
  };
  const facturas = {
    revisadaParaSolicitar: jest.fn(),
    emitirPedida: jest.fn(),
  };
  const caja = {
    anotarCorreccion: jest.fn(() => Promise.resolve()),
    turnoAbierto: jest
      .fn()
      .mockResolvedValue(
        opciones.turno === undefined
          ? { id: 7, abierta_en: '2026-11-09T12:00:00Z' }
          : opciones.turno,
      ),
  };
  const conexion = { procesar: jest.fn(), ambiente: 'produccion' };
  const servicio = new SolicitudesService(
    repo as never,
    boletas as never,
    facturas as never,
    caja as never,
    { de: () => conexion } as never,
    mockPinoLogger() as never,
  );
  return { servicio, repo, boletas, facturas, caja, conexion, filas };
};

const BOLETA = {
  lineas: [{ tarifario_id: 2, cantidad: 2 }],
  cabana: 'Cabaña 4',
  correo: 'huesped@correo.cl',
  medio_de_pago: 'efectivo' as const,
};

describe('Recepción manda la solicitud (§9.45)', () => {
  it('la boleta queda guardada con todo para emitirla, en el turno abierto, sin ir a facturacion.cl', async () => {
    const { servicio, repo, conexion } = armar();
    const v = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 39,
        total: 60000,
        medio_de_pago: 'efectivo',
        correo: 'huesped@correo.cl',
        imprimir: false,
        para: 'Cabaña 4',
        turno_de_caja_id: 7,
        solicitada_por_nombre: 'Recepción',
        solicitada_por_cargo: 'recepcion',
        detalle: [
          expect.objectContaining({
            tarifario_id: 2,
            cantidad: 2,
            precio: 30000,
            descripcion: 'Cabaña 4 · Tinaja',
          }),
        ],
      }),
    );
    expect(conexion.procesar).not.toHaveBeenCalled();
    expect(v).toMatchObject({ estado: 'pendiente', total: 60000 });
  });

  it('sin caja abierta no se manda, y los otros cargos emiten directo', async () => {
    const cerrada = armar({ turno: null });
    await expect(
      cerrada.servicio.solicitarBoleta(RECEPCION, BOLETA),
    ).rejects.toThrow('La caja de recepción está cerrada');
    const { servicio, repo } = armar();
    await expect(servicio.solicitarBoleta(OPER, BOLETA)).rejects.toThrow(
      'tu cargo emite directo',
    );
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('la factura va como solicitud, con su medio de pago', async () => {
    const { servicio, facturas, repo } = armar();
    facturas.revisadaParaSolicitar.mockResolvedValue({
      pedida: {
        forma_de_pago: 1,
        medio_de_pago: 'debito',
        receptor: { rut: '76123456-0', razon_social: 'Empresa SpA' },
      },
      revision: {
        ok: true,
        montos: { total: 119000 },
        lineas: [{ descripcion: 'Tinaja', cantidad: 1, precio: 100000 }],
        faltan: [],
        problemas: [],
      },
    });
    const v = await servicio.solicitarFactura(RECEPCION, {
      forma_de_pago: 1,
    } as never);
    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 33,
        total: 119000,
        medio_de_pago: 'debito',
        para: 'Empresa SpA',
      }),
    );
    // La factura guarda el neto: la pantalla la ve con IVA.
    expect(v.lineas[0].monto).toBe(119000);
  });

  it('§9.46: la venta no depende del documento. La factura con crédito a 30 días va igual: con su medio de pago, en el turno, y su documento sale en ese turno', async () => {
    const { servicio, facturas, repo } = armar();
    const A_30_DIAS = {
      pedida: {
        forma_de_pago: 2,
        plazo_dias: 30,
        medio_de_pago: 'debito',
        receptor: { rut: '76123456-0', razon_social: 'Empresa SpA' },
      },
      revision: {
        ok: true,
        montos: { total: 119000 },
        lineas: [{ descripcion: 'Tinaja', cantidad: 1, precio: 100000 }],
        faltan: [],
        problemas: [],
      },
    };
    facturas.revisadaParaSolicitar.mockResolvedValue(A_30_DIAS);
    const v = await servicio.solicitarFactura(RECEPCION, {
      forma_de_pago: 2,
    } as never);
    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 33,
        total: 119000,
        medio_de_pago: 'debito',
        turno_de_caja_id: 7,
      }),
    );
    facturas.emitirPedida.mockResolvedValue({
      id: 902,
      tipo: 33,
      folio: 396,
      estado: 'emitido',
      total: 119000,
    });
    await servicio.aprobar(OPER, v.id);
    expect(facturas.emitirPedida).toHaveBeenCalledWith(
      OPER,
      expect.objectContaining({ forma_de_pago: 2, medio_de_pago: 'debito' }),
      7,
    );
    // Sin el medio de pago no se manda: sin él la venta no entra a la caja.
    facturas.revisadaParaSolicitar.mockResolvedValue({
      ...A_30_DIAS,
      pedida: { ...A_30_DIAS.pedida, medio_de_pago: null },
    });
    repo.crear.mockClear();
    await expect(
      servicio.solicitarFactura(RECEPCION, { forma_de_pago: 2 } as never),
    ).rejects.toThrow('Falta el medio de pago');
    expect(repo.crear).not.toHaveBeenCalled();
    // Sin la caja abierta tampoco: es el mismo proceso.
    const cerrada = armar({ turno: null });
    cerrada.facturas.revisadaParaSolicitar.mockResolvedValue(A_30_DIAS);
    await expect(
      cerrada.servicio.solicitarFactura(RECEPCION, {
        forma_de_pago: 2,
      } as never),
    ).rejects.toThrow('La caja de recepción está cerrada');
    expect(cerrada.repo.crear).not.toHaveBeenCalled();
  });
});

describe('Aprobar y emitir, o rechazar (§9.45)', () => {
  it('aprobar emite con lo guardado y su turno, y una segunda vez no la emite de nuevo', async () => {
    const { servicio, boletas } = armar();
    const s = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    const r = await servicio.aprobar(OPER, s.id);
    expect(boletas.emitirSolicitada).toHaveBeenCalledWith(
      OPER,
      expect.objectContaining({
        turnoDeCajaId: 7,
        medioDePago: 'efectivo',
        correo: 'huesped@correo.cl',
        cabana: 'Cabaña 4',
      }),
    );
    expect(r.solicitud).toMatchObject({
      estado: 'aprobada',
      resuelta_por_nombre: 'Camila Carvajal',
    });
    expect(r.documento).toMatchObject({ folio: 45010 });
    await expect(servicio.aprobar(OPER, s.id)).rejects.toThrow(
      ConflictException,
    );
    expect(boletas.emitirSolicitada).toHaveBeenCalledTimes(1);
  });

  it('si no salió, vuelve a esperar con el porqué; si no se sabe, queda emitiendo', async () => {
    const { servicio, boletas, repo, filas } = armar();
    const s = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    boletas.emitirSolicitada.mockRejectedValueOnce(
      new BadRequestException('facturacion.cl no aceptó la boleta: X'),
    );
    await expect(servicio.aprobar(OPER, s.id)).rejects.toThrow('X');
    expect(filas.get(s.id)).toMatchObject({ estado: 'pendiente' });
    boletas.emitirSolicitada.mockRejectedValueOnce(
      new InternalServerErrorException('salió, pero Eventia no la pudo anotar'),
    );
    await expect(servicio.aprobar(OPER, s.id)).rejects.toThrow(
      'no la pudo anotar',
    );
    expect(repo.anotarError).toHaveBeenCalled();
    expect(filas.get(s.id)).toMatchObject({ estado: 'emitiendo' });
    await expect(servicio.aprobar(OPER, s.id)).rejects.toThrow(
      'ya se está emitiendo',
    );
  });

  it('la factura aprobada sale con su pedido, el medio que quedó y su turno', async () => {
    const { servicio, facturas, filas } = armar();
    facturas.revisadaParaSolicitar.mockResolvedValue({
      pedida: {
        forma_de_pago: 1,
        medio_de_pago: 'debito',
        receptor: { rut: '76123456-0', razon_social: 'Empresa SpA' },
      },
      revision: {
        ok: true,
        montos: { total: 119000 },
        lineas: [],
        faltan: [],
        problemas: [],
      },
    });
    const s = await servicio.solicitarFactura(RECEPCION, {
      forma_de_pago: 1,
    } as never);
    // La revisión de la caja lo corrigió a crédito.
    (filas.get(s.id) as Solicitud).medio_de_pago = 'credito';
    facturas.emitirPedida.mockResolvedValue({
      id: 901,
      tipo: 33,
      folio: 395,
      estado: 'emitido',
      total: 119000,
    });
    await servicio.aprobar(OPER, s.id);
    expect(facturas.emitirPedida).toHaveBeenCalledWith(
      OPER,
      expect.objectContaining({ medio_de_pago: 'credito' }),
      7,
    );
  });

  it('la rechazada nunca va al SII, y lo resuelto no se resuelve de nuevo', async () => {
    const { servicio, boletas } = armar();
    const s = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    const r = await servicio.rechazar(OPER, s.id, { motivo: 'Ya boleteada' });
    expect(r).toMatchObject({
      estado: 'rechazada',
      motivo_rechazo: 'Ya boleteada',
    });
    await expect(servicio.aprobar(OPER, s.id)).rejects.toThrow('ya se rechazó');
    expect(boletas.emitirSolicitada).not.toHaveBeenCalled();
  });

  it('la lista avisa dos idénticas pedidas con 10 minutos o menos (§9.82)', async () => {
    const { servicio } = armar();
    const a = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    const b = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    const l = await servicio.lista(OPER);
    expect(l.pendientes).toBe(2);
    expect(l.solicitudes.find((s) => s.id === b.id)?.igual_a).toBe(a.id);
  });

  it('§9.82: el mismo monto y medio en el día ya no avisa: hace falta lo mismo, en 10 minutos', () => {
    expect(MINUTOS_DE_SOLICITUD_REPETIDA).toBe(10);
    const base = {
      id: 1,
      tipo: 39,
      total: 15000,
      medio_de_pago: 'efectivo',
      created_at: '2026-12-10T15:00:00Z',
      detalle: [{ descripcion: 'Ticket diario', cantidad: 1, precio: 15000 }],
    } as unknown as Solicitud;
    const otra = (cambio: Partial<Solicitud>) =>
      ({ ...base, id: 2, ...cambio }) as Solicitud;
    // Idéntica a los 10 minutos: avisa.
    expect(
      sonRepetidas(base, otra({ created_at: '2026-12-10T15:10:00Z' })),
    ).toBe(true);
    // A los 11 minutos, otra entrada del día: no avisa.
    expect(
      sonRepetidas(base, otra({ created_at: '2026-12-10T15:11:00Z' })),
    ).toBe(false);
    // Mismo total y medio, pero otras líneas: no avisa.
    expect(
      sonRepetidas(
        base,
        otra({
          detalle: [
            { descripcion: 'Tinaja', cantidad: 1, precio: 15000 },
          ] as Solicitud['detalle'],
        }),
      ),
    ).toBe(false);
    // Otro medio: no avisa.
    expect(sonRepetidas(base, otra({ medio_de_pago: 'debito' }))).toBe(false);
  });

  it('«Resueltas» cuenta el día en que se resolvió, no el del pedido (08-12-2026)', async () => {
    const { servicio, repo } = armar();
    await servicio.lista(OPER);
    expect(repo.lista).toHaveBeenLastCalledWith(
      OPER.company_id,
      expect.any(String),
      'resuelta_en',
    );
  });

  it('el motivo del rechazo cabe en 300', async () => {
    const malo = plainToInstance(RechazarSolicitudDto, {
      motivo: 'x'.repeat(301),
    });
    expect(await validate(malo)).toHaveLength(1);
    expect(
      await validate(plainToInstance(RechazarSolicitudDto, {})),
    ).toHaveLength(0);
  });
});

describe('Al aprobar, otro documento u otro medio (§9.81)', () => {
  const RECEPTOR = { rut: '76.123.456-7', razon_social: 'Viajes SpA' };

  it('la boleta pedida sale como factura por transferencia: mismas líneas y total, el medio queda anotado y la solicitud dice lo que pidió', async () => {
    const { servicio, facturas, boletas, caja, filas } = armar();
    facturas.emitirPedida.mockResolvedValue({
      id: 901,
      tipo: 33,
      folio: 512,
      estado: 'emitido',
      total: 60000,
      ambiente: 'produccion',
    });
    const s = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    await servicio.aprobar(OPER, s.id, {
      tipo: 33,
      medio_de_pago: 'transferencia',
      receptor: RECEPTOR,
    });
    expect(boletas.emitirSolicitada).not.toHaveBeenCalled();
    const [, pedido, turno] = facturas.emitirPedida.mock.calls[0] as [
      unknown,
      { lineas: { tarifario_id?: unknown }[]; aloha_reserva_id?: unknown },
      number,
    ];
    expect(turno).toBe(7);
    expect(pedido).toMatchObject({
      tipo: 33,
      medio_de_pago: 'transferencia',
      forma_de_pago: 1,
      referencias: [],
      receptor: { ...RECEPTOR, correo: 'huesped@correo.cl' },
    });
    expect(pedido.lineas).toEqual([
      expect.objectContaining({ cantidad: 2, precio: 30000 }),
    ]);
    expect(pedido.lineas[0].tarifario_id).toBeUndefined();
    expect(pedido.aloha_reserva_id).toBeUndefined();
    expect(caja.anotarCorreccion).toHaveBeenCalledWith(
      expect.objectContaining({
        solicitud_id: s.id,
        medio_antes: 'efectivo',
        medio_despues: 'transferencia',
        corregido_por_nombre: 'Camila Carvajal',
      }),
    );
    expect(filas.get(s.id)).toMatchObject({
      tipo: 39,
      estado: 'aprobada',
      medio_de_pago: 'transferencia',
    });
  });

  it('a factura sin RUT no sale: vuelve a esperar con el porqué', async () => {
    const { servicio, facturas, filas } = armar();
    const s = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    await expect(servicio.aprobar(OPER, s.id, { tipo: 33 })).rejects.toThrow(
      'faltan el RUT',
    );
    expect(facturas.emitirPedida).not.toHaveBeenCalled();
    expect(filas.get(s.id)).toMatchObject({ estado: 'pendiente' });
  });

  it('sin cambios sale tal cual; con otro medio, la boleta lo lleva y no se anota si es el mismo', async () => {
    const { servicio, boletas, caja } = armar();
    const s = await servicio.solicitarBoleta(RECEPCION, BOLETA);
    await servicio.aprobar(OPER, s.id, { medio_de_pago: 'efectivo' });
    expect(boletas.emitirSolicitada).toHaveBeenCalledWith(
      OPER,
      expect.objectContaining({ medioDePago: 'efectivo' }),
    );
    expect(caja.anotarCorreccion).not.toHaveBeenCalled();
  });

  it('la factura pasa a boleta sin el receptor; con descuento o referencias, no', () => {
    const factura = {
      tipo: 33,
      medio_de_pago: 'debito',
      pedido: {
        tipo: 33,
        orden_de_compra_id: null,
        receptor: { ...RECEPTOR, correo: 'pago@viajes.cl' },
        lineas: [
          {
            descripcion: 'Tinaja',
            descripcion_larga: null,
            cantidad: 1,
            precio: 30000,
          },
        ],
        referencias: [],
        pedir_siempre: [],
        aloha_reserva_id: 'r-1',
      },
    };
    expect(loQueSeEmite(factura, { tipo: 39 })).toEqual({
      tipo: 39,
      medio: 'debito',
      boleta: {
        lineas: [
          expect.objectContaining({
            descripcion: 'Tinaja',
            cantidad: 1,
            precio: 30000,
          }),
        ],
        correo: 'pago@viajes.cl',
        cabana: null,
      },
    });
    // La factura que sigue factura no lleva la marca de la reserva.
    const igual = loQueSeEmite(factura);
    expect(igual.tipo === 33 && igual.factura.aloha_reserva_id).toBeUndefined();
    const conDescuento = structuredClone(factura);
    (conDescuento.pedido.lineas[0] as { descuento?: number }).descuento = 10;
    expect(() => loQueSeEmite(conDescuento, { tipo: 39 })).toThrow(
      'descuentos',
    );
    const conOc = structuredClone(factura);
    (conOc.pedido.referencias as unknown[]).push({ tipo: '801', folio: '45' });
    expect(() => loQueSeEmite(conOc, { tipo: 39 })).toThrow('referencias');
  });

  it('el pedido de aprobar se valida: tipo y medio conocidos, vacío vale', async () => {
    expect(
      await validate(plainToInstance(AprobarSolicitudDto, {})),
    ).toHaveLength(0);
    expect(
      await validate(plainToInstance(AprobarSolicitudDto, { tipo: 61 })),
    ).not.toHaveLength(0);
    expect(
      await validate(
        plainToInstance(AprobarSolicitudDto, { medio_de_pago: 'cheque' }),
      ),
    ).not.toHaveLength(0);
  });
});
