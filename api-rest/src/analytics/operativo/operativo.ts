// EL DASHBOARD OPERATIVO (30-11-2026, maqueta aprobada por Felipe: «Sí,
// prográmala»). Mapa 13 §9.
//
// Felipe: «que me muestre para mañana, para esta semana, para los próximos
// 7 días y los próximos 15 días cuánta gente tengo que conseguir, cuántos
// proveedores tengo que coordinar, pero no los proveedores de las compras…
// sino arriendo de salón, sillas, Somos Show, cabalgatas, caminatas».
//
// Cuenta pura, sin base, para poder probarla. Tres reglas medidas en
// producción ese día:
//  - El proveedor de un servicio fijo NO se inventa: sale de la receta del
//    servicio (`fixed_service_cost_items` → recurso → `supplier_id`) o del
//    recurso ya cargado en el evento (`event_resources`). Lo propio
//    (`no_cost`: salones, exclusividad, tinajas) no se coordina. Un fijo
//    con costo y sin receta queda «sin proveedor», para completar el
//    catálogo.
//  - La gente: no hay regla de cuánta gente pide un evento (la historia es
//    muy dispareja), así que se cuenta lo que hay en Gestión: puestos,
//    sillas vacías y freelance por confirmar. Las filas solo de propina
//    (invitados de otro evento o del día de staff) no son puestos.
//  - Las fechas de evento son medianoche UTC: se comparan como texto
//    AAAA-MM-DD, nunca con `new Date()` en hora de Chile.

export type FijoDeLaCotizacion = {
  /** `items.fixed_services[].codigo`: el id del servicio fijo. */
  codigo?: string | number | null;
  nombre?: string | null;
};

export type EventoCrudo = {
  id: string;
  quotation_number: number | null;
  event_date: string | null;
  event_end_date: string | null;
  people_count: number | null;
  cliente: string | null;
  fijos: FijoDeLaCotizacion[];
};

export type ServicioFijoDelCatalogo = {
  id: number;
  no_cost: boolean | null;
};

/** Una línea de la receta de un servicio fijo, con el proveedor de su
 *  recurso. */
export type LineaDeReceta = {
  fixed_service_id: number;
  supplier_id: number | null;
  proveedor: string | null;
  telefono?: string | null;
};

/** Un recurso ya cargado en el evento, con su proveedor. */
export type RecursoDelEvento = {
  quotation_id: string;
  origin_fixed_service_id: number | null;
  recurso: string | null;
  supplier_id: number | null;
  proveedor: string | null;
  telefono?: string | null;
};

export type SillaDelEvento = {
  quotation_id: string;
  person_id: number | null;
  status: string | null;
  solo_propina: boolean | null;
};

export type Coordinacion = {
  quotation_id: string;
  supplier_id: number;
  coordinado_por_nombre: string | null;
  coordinado_en: string;
};

export type CuotaDelEvento = {
  quotation_id: string;
  amount: number | string | null;
  status: string | null;
  due_date: string | null;
  abonado: number;
};

export type ProveedorDelEvento = {
  supplierId: number;
  proveedor: string;
  /** Para coordinar directo (WhatsApp o llamada), si el proveedor lo tiene. */
  telefono: string | null;
  servicios: string[];
  coordinado: { por: string | null; en: string } | null;
};

export type EstadoDeLaGente =
  | 'sin_gente'
  | 'faltan'
  | 'por_confirmar'
  | 'con_gente';

export type EventoOperativo = {
  id: string;
  numero: number | null;
  cliente: string | null;
  desde: string;
  hasta: string;
  personas: number | null;
  gente: {
    estado: EstadoDeLaGente;
    puestos: number;
    vacias: number;
    porConfirmar: number;
  };
  proveedores: ProveedorDelEvento[];
  sinProveedor: string[];
  cuotasVencidas: number;
  sinAbono: boolean;
};

const dia = (iso: string | null | undefined): string | null =>
  iso ? iso.slice(0, 10) : null;

const limpio = (t: string | null | undefined): string => (t ?? '').trim();

/** Los proveedores de un evento: de la receta de cada fijo y de lo ya
 *  cargado en el evento, uno por proveedor, con sus servicios. */
export function proveedoresDelEvento(
  evento: Pick<EventoCrudo, 'id' | 'fijos'>,
  catalogo: ReadonlyMap<number, ServicioFijoDelCatalogo>,
  recetas: readonly LineaDeReceta[],
  recursos: readonly RecursoDelEvento[],
  coordinaciones: readonly Coordinacion[],
): { proveedores: ProveedorDelEvento[]; sinProveedor: string[] } {
  const porProveedor = new Map<number, ProveedorDelEvento>();
  const sinProveedor: string[] = [];
  const sumar = (
    supplierId: number,
    proveedor: string,
    servicio: string,
    telefono: string | null | undefined,
  ) => {
    let p = porProveedor.get(supplierId);
    if (!p) {
      const c = coordinaciones.find(
        (x) => x.quotation_id === evento.id && x.supplier_id === supplierId,
      );
      p = {
        supplierId,
        proveedor,
        telefono: telefono?.trim() || null,
        servicios: [],
        coordinado: c
          ? { por: c.coordinado_por_nombre, en: c.coordinado_en }
          : null,
      };
      porProveedor.set(supplierId, p);
    }
    if (servicio && !p.servicios.includes(servicio)) p.servicios.push(servicio);
  };

  const delEvento = recursos.filter((r) => r.quotation_id === evento.id);

  for (const fijo of evento.fijos) {
    const id = Number(fijo.codigo);
    const nombre = limpio(fijo.nombre);
    const delCatalogo = Number.isFinite(id) ? catalogo.get(id) : undefined;
    if (delCatalogo?.no_cost) continue; // propio: no se coordina
    const conProveedor = [
      ...recetas
        .filter((l) => l.fixed_service_id === id && l.supplier_id)
        .map((l) => ({
          supplier_id: l.supplier_id!,
          proveedor: l.proveedor,
          telefono: l.telefono,
        })),
      ...delEvento
        .filter((r) => r.origin_fixed_service_id === id && r.supplier_id)
        .map((r) => ({
          supplier_id: r.supplier_id!,
          proveedor: r.proveedor,
          telefono: r.telefono,
        })),
    ];
    if (conProveedor.length === 0) {
      if (nombre && !sinProveedor.includes(nombre)) sinProveedor.push(nombre);
      continue;
    }
    for (const c of conProveedor) {
      sumar(
        c.supplier_id,
        limpio(c.proveedor) || 'Proveedor',
        nombre,
        c.telefono,
      );
    }
  }

  // Un recurso cargado a mano en el evento (o desde un fijo que ya no está
  // en la cotización) también se coordina.
  for (const r of delEvento) {
    if (!r.supplier_id || porProveedor.has(r.supplier_id)) continue;
    sumar(
      r.supplier_id,
      limpio(r.proveedor) || 'Proveedor',
      limpio(r.recurso),
      r.telefono,
    );
  }

  return {
    proveedores: [...porProveedor.values()].sort((a, b) =>
      a.proveedor.localeCompare(b.proveedor, 'es'),
    ),
    sinProveedor,
  };
}

/** La gente del evento según Gestión. */
export function genteDelEvento(
  sillas: readonly SillaDelEvento[],
): EventoOperativo['gente'] {
  const puestos = sillas.filter((s) => !s.solo_propina);
  const vacias = puestos.filter((s) => s.person_id == null).length;
  const porConfirmar = puestos.filter(
    (s) => s.person_id != null && s.status === 'por_confirmar',
  ).length;
  const estado: EstadoDeLaGente =
    puestos.length === 0
      ? 'sin_gente'
      : vacias > 0
        ? 'faltan'
        : porConfirmar > 0
          ? 'por_confirmar'
          : 'con_gente';
  return { estado, puestos: puestos.length, vacias, porConfirmar };
}

/** Cuotas vencidas (con saldo) y si el evento no tiene ningún abono. */
export function plataDelEvento(
  cuotas: readonly CuotaDelEvento[],
  hoy: string,
): { cuotasVencidas: number; sinAbono: boolean } {
  let cuotasVencidas = 0;
  let abonado = 0;
  for (const c of cuotas) {
    abonado += Number(c.abonado) || 0;
    const resta = (Number(c.amount) || 0) - (Number(c.abonado) || 0);
    const vence = dia(c.due_date);
    if (c.status !== 'pagado' && resta > 0 && vence !== null && vence < hoy)
      cuotasVencidas += 1;
  }
  return { cuotasVencidas, sinAbono: cuotas.length > 0 && abonado <= 0 };
}

/** Arma cada evento del rango con su gente, sus proveedores y su plata. */
export function armarEventos(args: {
  eventos: readonly EventoCrudo[];
  catalogo: ReadonlyMap<number, ServicioFijoDelCatalogo>;
  recetas: readonly LineaDeReceta[];
  recursos: readonly RecursoDelEvento[];
  sillas: readonly SillaDelEvento[];
  coordinaciones: readonly Coordinacion[];
  cuotas: readonly CuotaDelEvento[];
  hoy: string;
}): EventoOperativo[] {
  return args.eventos
    .filter((e) => dia(e.event_date))
    .map((e) => {
      const desde = dia(e.event_date)!;
      const fin = dia(e.event_end_date);
      // La #498 tiene término antes del inicio: se trata como de un día.
      const hasta = fin && fin >= desde ? fin : desde;
      const { proveedores, sinProveedor } = proveedoresDelEvento(
        e,
        args.catalogo,
        args.recetas,
        args.recursos,
        args.coordinaciones,
      );
      return {
        id: e.id,
        numero: e.quotation_number,
        cliente: e.cliente,
        desde,
        hasta,
        personas: e.people_count,
        gente: genteDelEvento(
          args.sillas.filter((s) => s.quotation_id === e.id),
        ),
        proveedores,
        sinProveedor,
        ...plataDelEvento(
          args.cuotas.filter((c) => c.quotation_id === e.id),
          args.hoy,
        ),
      };
    })
    .sort(
      (a, b) =>
        a.desde.localeCompare(b.desde) || (a.numero ?? 0) - (b.numero ?? 0),
    );
}

/** Hoy en Chile, como AAAA-MM-DD. */
export const hoyEnChile = (ahora: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);

/** Suma días a un AAAA-MM-DD, sin husos horarios. */
export const sumarDias = (iso: string, dias: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
