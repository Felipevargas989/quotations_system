import { ConflictException, ForbiddenException } from '@nestjs/common';
import 'reflect-metadata';
import { PERMISO_KEY } from '../../auth/permiso.decorator';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { mockPinoLogger } from '../../testing/mocks';
import { UserRole } from '../../users/entities/user.entity';
import { hojaDeLaNotaDeVenta } from '../notas-de-venta/hoja-de-la-nota-de-venta';
import { NotasDeVentaController } from '../notas-de-venta/notas-de-venta.controller';
import {
  diaSiguiente,
  NotasDeVentaRepository,
} from '../notas-de-venta/notas-de-venta.repository';
import {
  NO_VUELVE_EVENTO,
  NO_VUELVE_RESERVA,
  NotasDeVentaService,
} from '../notas-de-venta/notas-de-venta.service';
import { armar, EVENTO, OC } from './armar-facturas';

/**
 * LAS NOTAS DE VENTA (doc 19 §9.84; Felipe, 11-12-2026, maqueta 2
 * aprobada): lo marcado «No emitir» en Eventos, Cabañas o Recepción se ve
 * en «Emitidos» como una nota de venta, con su PDF sin folio, sin neto ni
 * IVA, y «✓ Emitir» la devuelve a su lista. No crea ningún documento
 * tributario ni le pregunta nada a facturacion.cl.
 */

const EMISOR = {
  razon_social: 'Valle del Sol Quillon SPA',
  rut: '77701305K',
  giro: 'Actividades de Hoteleria',
  direccion: 'Los Guindos 467',
  comuna: 'Quillón',
  region: 'Región de Ñuble',
  telefono: null,
  correo: null,
  sitio_web: null,
  logo_url: null,
};

const MARCADO = {
  quotation_id: 'ev-423',
  numero: 423,
  fecha: '2026-08-11',
  tipoDeEvento: 'Estadía y Alimentación',
  total: EVENTO.total,
  cliente: 'JOKER SERVICIOS SPA',
  marcado_por: 'Felipe Vargas',
  marcado_en: '2026-12-01T12:00:00Z',
};

const RESERVA = {
  reserva_id: 'r-1',
  codigo: 'AB12',
  cabana: 'Cabaña 4',
  numero: '4',
  huesped: 'Ana Pérez',
  llegada: '2026-12-05',
  salida: '2026-12-07',
  noches: 2,
  adultos: 4,
  monto: 168000,
  marcado_por: 'Camila',
  marcado_en: '2026-12-08T10:00:00Z',
};

const SOLICITUD = {
  id: 31,
  tipo: 39,
  pedido: {},
  detalle: [{ descripcion: 'Pulsera piscina', cantidad: 3, precio: 5000 }],
  total: 15000,
  medio_de_pago: 'debito',
  para: null,
  created_at: '2026-12-09T15:00:00Z',
  solicitada_por_nombre: 'Rosa',
  aloha_reserva_id: null as string | null,
  marcado_por: 'Camila',
  marcado_en: '2026-12-09T16:00:00Z',
};

const armarNotas = ({ emitido = 0 } = {}) => {
  const base = armar();
  const repo = {
    eventos: jest.fn().mockResolvedValue([MARCADO]),
    reservas: jest.fn().mockResolvedValue([RESERVA]),
    solicitudes: jest.fn().mockResolvedValue([SOLICITUD]),
    devolverReserva: jest.fn().mockResolvedValue(true),
    devolverSolicitud: jest.fn().mockResolvedValue(true),
  };
  const documentos = {
    emitidoDeLosEventos: jest.fn().mockResolvedValue(
      emitido
        ? [
            {
              id: 1,
              tipo: 33,
              folio: 400,
              estado: 'emitido',
              total: emitido,
              fecha_emision: '2026-08-20',
              modifica_id: null,
              codigo_referencia: null,
              orden_de_compra_id: null,
              quotation_id: 'ev-423',
            },
          ]
        : [],
    ),
    ordenesDelEvento: jest.fn().mockResolvedValue([OC]),
    ordenesDeLosEventos: jest
      .fn()
      .mockResolvedValue(new Map([['ev-423', [{ numero: OC.numero }]]])),
  };
  // `contexto` lee lo facturado del evento: lo mismo que la cadena.
  base.repo.facturado.mockResolvedValue({ total: emitido, porOC: new Map() });
  const emisor = {
    emisor: jest.fn().mockResolvedValue(EMISOR),
    logoComoDato: jest.fn().mockResolvedValue(null),
  };
  let html = '';
  const impresora = {
    imprimir: jest.fn().mockImplementation((h: string) => {
      html = h;
      return Promise.resolve(Buffer.from('%PDF-nota'));
    }),
  };
  const servicio = new NotasDeVentaService(
    repo as never,
    documentos as never,
    { de: () => ({ ambiente: 'simulado' }) } as never,
    base.servicio,
    emisor as never,
    impresora as never,
    mockPinoLogger() as never,
  );
  return { servicio, repo, base, impresora, html: () => html };
};

const usuario = (role: UserRole) =>
  ({ id: 'u1', company_id: 1, role, full_name: 'Felipe' }) as never;

describe('Las notas de venta', () => {
  // §9.84: «hoy» fijo, para las ventanas de «Por facturar» (90 días) y
  // «Por boletear» (60 días).
  beforeEach(() =>
    jest.useFakeTimers({
      now: new Date('2026-12-11T15:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'queueMicrotask'],
    }),
  );
  afterEach(() => jest.useRealTimers());

  it('juntan lo marcado de los tres orígenes, con lo que quedaba por emitir', async () => {
    const { servicio, repo } = armarNotas({ emitido: 1440000 });
    const lista = await servicio.lista(1, '2026-08-01', '2026-12-31');

    expect(repo.eventos).toHaveBeenCalledWith(1, '2026-08-01', '2026-12-31');
    expect(lista.map((n) => [n.origen, n.total])).toEqual([
      ['recepcion', 15000],
      ['cabanas', 168000],
      ['eventos', 2000000],
    ]);
    expect(lista[2]).toMatchObject({
      id: 'ev-423',
      fecha: '2026-08-11',
      que: 'Evento #423 · Estadía y Alimentación',
      marcado_por: 'Felipe Vargas',
      titulo: 'Nota de venta · #423',
      detalle: `Estadía y Alimentación · OC ${OC.numero}`,
    });
    expect(lista[1]).toMatchObject({
      titulo: 'Nota de venta · Cabaña 4',
      detalle: '2 noches · reserva AB12',
    });
    expect(lista[0]).toMatchObject({
      titulo: 'Nota de venta · Recepción',
      detalle: 'boleta · Pulsera piscina',
    });
    expect(lista[1].que).toBe('Cabaña 4 · reserva AB12');
    expect(lista[0].que).toBe('Solicitud N° 31 · boleta');
  });

  it('la solicitud de una cabaña se ve en la pestaña Cabañas', async () => {
    const { servicio, repo } = armarNotas();
    repo.solicitudes.mockResolvedValue([
      { ...SOLICITUD, aloha_reserva_id: 'r-9' },
    ]);
    const lista = await servicio.lista(1, '2026-12-01', '2026-12-31');
    const s = lista.find((n) => n.origen === 'recepcion');
    expect(s?.pestana).toBe('cabanas');
  });

  it('un evento que se terminó de facturar en Eventia ya no es nota de venta', async () => {
    const { servicio } = armarNotas({ emitido: EVENTO.total });
    const lista = await servicio.lista(1, '2026-08-01', '2026-12-31');
    expect(lista.some((n) => n.origen === 'eventos')).toBe(false);
  });

  it('el PDF del evento es como la factura: el detalle, la OC de referencia y solo el total con IVA', async () => {
    const { servicio, html, base } = armarNotas();
    const r = await servicio.pdf(1, 'eventos', 'ev-423');

    expect(r.pdf.toString()).toBe('%PDF-nota');
    expect(r.archivo).toBe('Nota de venta evento 423.pdf');
    const hoja = html();
    // Sin alarma tributaria (Felipe, 11-12-2026): el recuadro dice solo
    // «NOTA DE VENTA»; sin franjas, sin pie y sin «Sin folio».
    expect(hoja).toContain('NOTA DE VENTA');
    expect(hoja).not.toContain('sin validez tributaria');
    expect(hoja).not.toContain('timbre del SII');
    expect(hoja).not.toContain('Generada por Eventia');
    expect(hoja).toContain('Total (IVA incluido)');
    expect(hoja).toContain('$3.440.000');
    expect(hoja).toContain(`Orden de compra N° ${OC.numero} · 15-05-2026`);
    expect(hoja).not.toContain('Neto');
    expect(hoja).not.toContain('IVA 19');
    // Nada a facturacion.cl ni a documentos_tributarios.
    expect(base.repo.crear).not.toHaveBeenCalled();
  });

  it('el PDF de la cabaña y el de la solicitud llevan su detalle', async () => {
    const { servicio, html } = armarNotas();
    await servicio.pdf(1, 'cabanas', 'r-1');
    expect(html()).toContain(
      'Alojamiento Cabaña 4 · 2 noches · 05-12-2026 al 07-12-2026',
    );
    expect(html()).toContain('$168.000');

    await servicio.pdf(1, 'recepcion', '31');
    expect(html()).toContain('Pulsera piscina');
    expect(html()).toContain('$15.000');
    expect(html()).toContain('Consumidor final');
  });

  it('la hoja escapa lo que viene de la base', () => {
    const hoja = hojaDeLaNotaDeVenta({
      emisor: { ...EMISOR, logo: null },
      que: 'Evento #1',
      fecha: '2026-12-01',
      condicion: null,
      destinatario: { nombre: '<script>x</script>', rut: null },
      lineas: [],
      referencias: [],
      observaciones: [],
      total: 0,
      hoy: '2026-12-11',
    });
    expect(hoja).not.toContain('<script>x');
    expect(hoja).toContain('&lt;script&gt;');
  });

  it('«✓ Emitir» de una cabaña la devuelve a «Por boletear»; recepción no puede', async () => {
    const { servicio, repo } = armarNotas();
    await expect(
      servicio.emitirReserva(usuario(UserRole.RECEPCION), 'r-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.devolverReserva).not.toHaveBeenCalled();

    await servicio.emitirReserva(usuario(UserRole.ADMINISTRADOR), 'r-1');
    expect(repo.devolverReserva).toHaveBeenCalledWith(1, 'r-1');

    repo.devolverReserva.mockResolvedValue(false);
    await expect(
      servicio.emitirReserva(usuario(UserRole.ADMINISTRADOR), 'r-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('«✓ Emitir» de una solicitud la devuelve a «Por aprobar»', async () => {
    const { servicio, repo } = armarNotas();
    await servicio.emitirSolicitud(usuario(UserRole.OPERACIONES), 31);
    expect(repo.devolverSolicitud).toHaveBeenCalledWith(1, 31);
  });

  it('cada puerta dice su permiso', () => {
    const p = NotasDeVentaController.prototype;
    const de = (h: unknown) => [
      Reflect.getMetadata(PERMISO_KEY, h) as string[],
      (Reflect.getMetadata(ROLES_KEY, h) as string[]).length > 0,
    ];
    expect(de(p.lista)).toEqual([['facturacion_documentos'], true]);
    expect(de(p.delEvento)).toEqual([['facturacion_documentos'], true]);
    expect(de(p.emitirReserva)).toEqual([['boletas'], true]);
    expect(de(p.emitirSolicitud)).toEqual([['facturacion_solicitudes'], true]);
  });

  it('el día siguiente cruza el mes y el año', () => {
    expect(diaSiguiente('2026-12-31')).toBe('2027-01-01');
    expect(diaSiguiente('2026-02-28')).toBe('2026-03-01');
  });

  it('§9.84: «✓ Emitir» solo cuando vuelve a su lista; si no, el motivo', async () => {
    const { servicio, repo } = armarNotas();
    repo.eventos.mockResolvedValue([
      MARCADO, // 11-08: fuera de los 90 días de «Por facturar»
      { ...MARCADO, quotation_id: 'ev-500', numero: 500, fecha: '2026-11-20' },
    ]);
    repo.reservas.mockResolvedValue([
      RESERVA, // salió el 07-12
      { ...RESERVA, reserva_id: 'r-2', salida: '2026-09-01' },
    ]);
    const lista = await servicio.lista(1, '2026-08-01', '2026-12-31');
    const de = (id: string) => lista.find((n) => n.id === id)?.noVuelve;
    expect(de('ev-423')).toBe(NO_VUELVE_EVENTO);
    expect(de('ev-500')).toBeNull();
    expect(de('r-1')).toBeNull();
    expect(de('r-2')).toBe(NO_VUELVE_RESERVA);
    expect(de('31')).toBeNull();
  });

  it('§9.84: la reserva que «Por boletear» ya no mostraría no se devuelve', async () => {
    const { servicio, repo } = armarNotas();
    repo.reservas.mockResolvedValue([{ ...RESERVA, salida: '2026-09-01' }]);
    await expect(
      servicio.emitirReserva(usuario(UserRole.ADMINISTRADOR), 'r-1'),
    ).rejects.toThrow(NO_VUELVE_RESERVA);
    expect(repo.devolverReserva).not.toHaveBeenCalled();
  });

  it('§9.84: la solicitud lleva el día de Chile, en la lista y en el PDF', async () => {
    const { servicio, repo, html } = armarNotas();
    // 30-11 a las 22:30 en Chile.
    const tarde = { ...SOLICITUD, created_at: '2026-12-01T01:30:00Z' };
    repo.solicitudes.mockResolvedValue([tarde]);
    const lista = await servicio.lista(1, '2026-11-01', '2026-11-30');
    expect(lista.find((n) => n.origen === 'recepcion')?.fecha).toBe(
      '2026-11-30',
    );
    await servicio.pdf(1, 'recepcion', '31');
    expect(html()).toContain('30-11-2026');
  });
});

describe('Lo que lee la nota de venta (§9.84)', () => {
  /** Un cliente de Supabase que anota cada filtro. */
  const cliente = () => {
    const llamadas: [string, unknown[]][] = [];
    const q: Record<string, unknown> = {};
    for (const m of ['from', 'select', 'eq', 'in', 'gt', 'gte', 'lt', 'limit'])
      q[m] = (...a: unknown[]) => {
        llamadas.push([m, a]);
        return q;
      };
    q.then = (ok: (v: unknown) => unknown) => ok({ data: [], error: null });
    return {
      repo: new NotasDeVentaRepository({ client: q } as never),
      llamadas,
    };
  };

  it('una cotización anulada después de marcarla no es nota de venta', async () => {
    const { repo, llamadas } = cliente();
    await repo.eventos(1, '2026-12-01', '2026-12-31');
    expect(llamadas).toContainEqual([
      'in',
      ['evento.quotation_status', ['aceptada', 'realizada']],
    ]);
  });

  it('las solicitudes se piden por el día de Chile, no el de UTC', async () => {
    const { repo, llamadas } = cliente();
    await repo.solicitudes(1, '2026-11-30', '2026-11-30');
    expect(llamadas).toContainEqual([
      'gte',
      ['created_at', '2026-11-30T03:00:00.000Z'],
    ]);
    expect(llamadas).toContainEqual([
      'lt',
      ['created_at', '2026-12-01T03:00:00.000Z'],
    ]);
  });
});
