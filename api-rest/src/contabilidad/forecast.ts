import {
  diasConComida,
  repartirEvento,
  type ServiciosDelEvento,
} from './lineas-de-evento';
import { mesesEntre, type Cuenta } from './panel';

// EL FORECAST (doc 29 §3.1), sin base de datos. Entra lo cerrado (eventos
// aceptados y cabañas reservadas), los libros y las reglas de la empresa;
// sale una fila por mes, cuenta o línea de la caja, con el nombre de lo que
// la explica. Lo que ya está en los libros no se vuelve a sumar.

export type FilaDelForecast = {
  tipo: 'resultado' | 'caja';
  /** «2027-01» */
  mes: string;
  /** El código de la cuenta (resultado) o la línea (caja). */
  clave: string;
  detalle: string;
  /** Positivo suma, negativo resta. */
  monto: number;
};

export type EventoCerrado = {
  id: string;
  numero: number;
  cliente: string;
  fecha: string;
  /** El último día; la cobranza corre desde ahí. */
  hasta: string;
  total: number;
  personas: number;
  /** Lo que falta por emitir, con IVA. */
  porFacturar: number;
  /** Lo que falta por cobrar, con IVA. */
  porCobrar: number;
  /** Los de su cotización: dicen a qué línea va lo por facturar. */
  servicios?: ServiciosDelEvento | null;
  /** Lo que cuestan sus insumos según las recetas, neto. */
  compras?: number;
};

export type CabanaReservada = {
  llegada: string;
  salida: string;
  total: number;
  saldo: number;
};

export type Turno = { cargo: string; personas: number; monto: number };

/** Las reglas de la empresa (`contabilidad_forecast.parametros`). */
export type ReglasDelForecast = {
  /** Qué parte de la venta neta cuesta cada cuenta. */
  costos: Record<string, { eventos?: number; cabanas?: number }>;
  /** Las cuentas de `costos` que en un evento salen de sus recetas; su
   *  porcentaje dice cómo se reparte la compra entre ellas. */
  porReceta?: string[];
  /** Arriendo de mobiliario: sube cuando el evento es grande. */
  mobiliario?: {
    cuenta: string;
    desde: number;
    grande: number;
    chico: number;
  };
  /** Personal de eventos cuando todavía no hay turnos asignados. */
  personal: {
    cuenta: string;
    tasa: number;
    porCliente?: { contiene: string; tasa: number }[];
    /** La gente de un día con comida. Reemplaza a las tasas. */
    cuadrilla?: {
      /** Por cada cliente que come ese día. */
      porCliente: Turno[];
      /** Una sola vez al día: la cocina es una. */
      porDia: Turno[];
    };
  };
  contratos: {
    cuenta: string;
    nombre: string;
    monto: number;
    /** Último mes que se paga; sin esto, sigue. */
    hasta?: string;
  }[];
  previred: number;
  anticipos: { normal: number; porMes?: Record<string, number> };
  /** Cuentas con un monto fijo al mes. */
  fijos: Record<string, { monto: number; detalle: string }>;
  mismoMesDelAnioAnterior: string[];
  /** Costos que se proyectan parejos, con el promedio del año. */
  parejos?: string[];
  noSeProyectan: string[];
  arriendoEnCaja: number;
  convenioTgr: number;
  /** IVA de un mes calculado aparte, mientras los libros no calcen con el SII. */
  ivaEstimado?: Record<string, number>;
  /** Compras decididas, una fila por resultado y otra por caja. */
  puntuales?: FilaDelForecast[];
  /** Lo que se debe sin factura: se muestra aparte y no entra a la caja. */
  provisiones?: { cuenta: string; nombre: string }[];
};

export type LibrosDelForecast = {
  /** El día de la última carga: hasta ahí llega lo real. */
  dia: string;
  cuentas: Cuenta[];
  /** Debe menos haber de cada cuenta en cada mes. */
  meses: { codigo: string; mes: string; saldo: number }[];
  caja: { linea: string; mes: string; monto: number }[];
  /** Ventas sin factura ya anotadas, neto, por número de cotización. */
  ventasPorCotizacion: { numero: number; neto: number }[];
  deudas: { clave: string; nombre: string; monto: number }[];
  /** Los meses cerrados: no reciben nada más. */
  cerrados: string[];
};

export type EntradaDelForecast = {
  hoy: string;
  reglas: ReglasDelForecast;
  libros: LibrosDelForecast;
  eventos: EventoCerrado[];
  cabanas: CabanaReservada[];
  /** El mes elegido para pagarle a cada proveedor; vacío es «sin fecha». */
  pagos: Record<string, string>;
  /** Turnos por pagar desde la última carga. */
  turnos: { dia: string; monto: number }[];
};

const IVA = 0.19;
const CTA_HOSPEDAJE = '4.01.01.02';
const IVA_VENTAS = '2.06.02.01';
const IVA_COMPRAS = '1.08.02.01';
/** Se cobra 30 días después del evento. */
export const DIAS_DE_COBRO = 30;
/** Lo vencido y lo atrasado se espera dentro de 15 días. */
const DIAS_DE_ESPERA = 15;
/** Meses que se muestran después del que está en curso, y el tope. Siempre
 *  se llega a un diciembre: en diciembre, al del año que viene. */
const MESES_ADELANTE = 5;
const TOPE_DE_MESES = 12;
/** Desde este día, lo que falta pagar del mes se ve como deuda. */
const DIA_DE_CIERRE = 26;
const PROMEDIADOS = [
  'administracion',
  'comercial',
  'financiero',
  'no_operacional',
];
const LINEAS_PROMEDIO = [
  'Proveedores: gastos generales',
  'Publicidad',
  'Mantención y otros',
  'Retiros',
];
const GENERALES = 'Proveedores: gastos generales';

const mesDe = (fecha: string) => fecha.slice(0, 7);
export const sumarDias = (fecha: string, dias: number): string => {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
};
export const sumarMeses = (mes: string, n: number): string => {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const mayor = (a: string, b: string) => (a > b ? a : b);
const menor = (a: string, b: string) => (a < b ? a : b);
const porCiento = (x: number) =>
  `${(x * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 })} %`;

/** Cuándo se le paga a un proveedor: el mes elegido, o en 15 días si no se
 *  eligió o ya pasó. Vacío es «sin fecha». */
export function mesDePago(
  clave: string,
  e: Pick<EntradaDelForecast, 'hoy' | 'libros' | 'pagos'>,
): string {
  const elegido = e.pagos[clave];
  if (elegido === '') return '';
  const desde = mayor(mesDe(e.libros.dia), mesDe(e.hoy));
  return elegido && elegido >= desde
    ? elegido
    : mayor(desde, mesDe(sumarDias(e.hoy, DIAS_DE_ESPERA)));
}

export function calcularForecast(e: EntradaDelForecast): FilaDelForecast[] {
  const { hoy, reglas: r, libros } = e;
  const base = mesDe(libros.dia);
  const pronto = sumarDias(hoy, DIAS_DE_ESPERA);
  const filas: FilaDelForecast[] = [];
  const poner = (
    tipo: FilaDelForecast['tipo'],
    mes: string,
    clave: string,
    detalle: string,
    monto: number,
  ) => {
    if (Math.round(monto))
      filas.push({ tipo, mes, clave, detalle, monto: Math.round(monto) });
  };

  // ── Hasta dónde se mira: hasta diciembre, seis meses, o hasta cobrar el
  // último evento, lo que llegue más lejos.
  const cobros = e.eventos
    .filter((v) => v.porCobrar > 0)
    .map((v) => ({
      ...v,
      mes: mayor(base, mesDe(mayor(sumarDias(v.hasta, DIAS_DE_COBRO), pronto))),
    }));
  const ultimo = [
    sumarMeses(base, MESES_ADELANTE),
    `${sumarMeses(base, 1).slice(0, 4)}-12`,
    ...cobros.map((c) => c.mes),
  ].reduce(mayor);
  const tope = sumarMeses(base, TOPE_DE_MESES);
  const meses = mesesEntre(base, ultimo < tope ? ultimo : tope);
  const adelante = meses.slice(1);

  // ── Lo real, para no sumar dos veces en el mes en curso.
  const realDe = new Map<string, number>();
  for (const m of libros.meses)
    realDe.set(`${m.codigo}|${m.mes}`, -Number(m.saldo) || 0);
  const cajaDe = new Map<string, number>();
  for (const c of libros.caja)
    cajaDe.set(`${c.linea}|${c.mes}`, Number(c.monto));
  const real = (codigo: string, mes: string) =>
    realDe.get(`${codigo}|${mes}`) ?? 0;
  /** Lo que falta para llegar a lo esperado (ambos son gastos). */
  const falta = (esperado: number, yaVa: number) =>
    esperado < 0 ? Math.min(0, esperado - Math.min(0, yaVa)) : 0;
  const pasados = [
    ...new Set([...libros.meses, ...libros.caja].map((x) => x.mes)),
  ].filter((m) => m < base && m >= sumarMeses(base, -12));
  const promedio = (valor: (mes: string) => number) =>
    pasados.length
      ? pasados.reduce((s, m) => s + valor(m), 0) / pasados.length
      : 0;

  // ── Ventas: lo que falta por facturar y no está en los libros.
  const anotado = new Map(
    libros.ventasPorCotizacion.map((v) => [v.numero, v.neto * (1 + IVA)]),
  );
  const ivaVentas = new Map<string, number>();
  const conIva = (mes: string, neto: number) =>
    ivaVentas.set(mes, (ivaVentas.get(mes) ?? 0) + neto * IVA);
  // La venta es del mes del evento aunque ya haya pasado; con ese mes cerrado,
  // del primero que siga abierto. Lo anterior a los libros va al mes en curso.
  const primero = libros.meses.map((m) => m.mes).reduce(menor, base);
  const mesDeVenta = (fecha: string) => {
    let mes = mesDe(fecha) < primero ? base : mesDe(fecha);
    while (libros.cerrados.includes(mes)) mes = sumarMeses(mes, 1);
    return mes;
  };
  for (const v of e.eventos) {
    const bruto = v.porFacturar - (anotado.get(v.numero) ?? 0);
    // Menos de mil pesos es redondeo.
    if (bruto < 1000) continue;
    const mes = mesDeVenta(v.fecha);
    const nombre = `${v.numero} · ${v.cliente}`;
    const neto = bruto / (1 + IVA);
    for (const [cuenta, x] of repartirEvento(neto, v.personas, v.servicios))
      poner('resultado', mes, cuenta, nombre, x);
    // Lo ya hecho sin factura se factura en los próximos días.
    conIva(mayor(base, mesDe(v.fecha < hoy ? pronto : v.fecha)), neto);
  }
  for (const c of cobros)
    poner(
      'caja',
      c.mes,
      'Eventos cobrados',
      `${c.numero} · ${c.cliente}`,
      c.porCobrar,
    );

  const cabanas = e.cabanas.filter((c) => c.salida >= libros.dia);
  for (const mes of meses) {
    const saldo = cabanas
      .filter((c) => mayor(base, mesDe(c.llegada)) === mes)
      .reduce((s, c) => s + Math.max(0, c.saldo), 0);
    const detalle = 'Saldo de reservas en Aloha';
    poner('resultado', mes, CTA_HOSPEDAJE, detalle, saldo / (1 + IVA));
    poner('caja', mes, 'Cabañas por transferencia y agencias', detalle, saldo);
    if (saldo) conIva(mes, saldo / (1 + IVA));
  }

  // ── Costo directo de lo que los libros todavía no traen.
  const porHacer = e.eventos.filter((v) => v.fecha >= libros.dia);
  const venta = new Map<string, number>();
  /** La venta de los eventos sin recetas: esa sí va por porcentaje. */
  const ventaSinReceta = new Map<string, number>();
  const recetas = new Map<string, number>();
  const alojamiento = new Map<string, number>();
  const mobiliario = new Map<string, number>();
  const personal = new Map<string, number>();
  const sumar = (t: Map<string, number>, mes: string, x: number) =>
    t.set(mes, (t.get(mes) ?? 0) + x);
  for (const v of porHacer) {
    const mes = mayor(base, mesDe(v.fecha));
    const neto = v.total / (1 + IVA);
    sumar(venta, mes, neto);
    if (v.compras) sumar(recetas, mes, v.compras);
    else sumar(ventaSinReceta, mes, neto);
    if (r.mobiliario)
      sumar(
        mobiliario,
        mes,
        neto *
          (v.personas >= r.mobiliario.desde
            ? r.mobiliario.grande
            : r.mobiliario.chico),
      );
    const suya = r.personal.porCliente?.find((p) =>
      v.cliente.toLowerCase().includes(p.contiene.toLowerCase()),
    );
    if (!r.personal.cuadrilla)
      sumar(personal, mes, neto * (suya?.tasa ?? r.personal.tasa));
  }
  if (r.personal.cuadrilla) {
    const { porCliente, porDia } = r.personal.cuadrilla;
    const cuesta = (t: Turno[]) =>
      t.reduce((s, x) => s + x.personas * x.monto, 0);
    // El día en que un grupo sale y otro del mismo cliente entra es uno solo.
    const comen = new Map<string, Set<string>>();
    for (const v of porHacer)
      for (const dia of diasConComida(v.fecha, v.hasta, v.servicios))
        comen.set(dia, (comen.get(dia) ?? new Set()).add(v.cliente));
    for (const [dia, clientes] of comen)
      if (dia >= libros.dia)
        sumar(
          personal,
          mayor(base, mesDe(dia)),
          cuesta(porDia) + clientes.size * cuesta(porCliente),
        );
  }
  for (const c of cabanas)
    if (c.llegada >= libros.dia)
      sumar(alojamiento, mesDe(c.llegada), c.total / (1 + IVA));

  const costo = new Map<string, number>();
  const gastar = (mes: string, cuenta: string, detalle: string, x: number) => {
    poner('resultado', mes, cuenta, detalle, -x);
    sumar(costo, mes, x);
  };
  const porReceta = new Set(r.porReceta);
  const pesoDe = (cuenta: string) => r.costos[cuenta]?.eventos ?? 0;
  const pesos = [...porReceta].reduce((s, c) => s + pesoDe(c), 0);
  for (const [cuenta, t] of Object.entries(r.costos)) {
    const conReceta = porReceta.has(cuenta) && pesos > 0;
    if (conReceta)
      for (const [mes, x] of recetas)
        gastar(
          mes,
          cuenta,
          'Compras según las recetas de cada evento',
          (x * pesoDe(cuenta)) / pesos,
        );
    const detalle = `Regla: ${[
      t.eventos ? `${porCiento(t.eventos)} de eventos` : '',
      t.cabanas ? `${porCiento(t.cabanas)} de cabañas` : '',
    ]
      .filter(Boolean)
      .join(' y ')}`;
    for (const mes of meses)
      gastar(
        mes,
        cuenta,
        detalle,
        ((conReceta ? ventaSinReceta : venta).get(mes) ?? 0) *
          (t.eventos ?? 0) +
          (alojamiento.get(mes) ?? 0) * (t.cabanas ?? 0),
      );
  }
  if (r.mobiliario) {
    const m = r.mobiliario;
    for (const [mes, x] of mobiliario)
      gastar(
        mes,
        m.cuenta,
        `Regla: ${porCiento(m.grande)} con ${m.desde} o más personas, si no ${porCiento(m.chico)}`,
        x,
      );
  }

  // ── Personal: turnos y contratos.
  const turnos = new Map<string, number>();
  for (const t of e.turnos)
    if (t.dia >= libros.dia) sumar(turnos, mayor(base, mesDe(t.dia)), t.monto);
  for (const mes of meses) {
    const asignados = turnos.get(mes) ?? 0;
    const segunRegla = personal.get(mes) ?? 0;
    const x = Math.max(asignados, segunRegla);
    const detalle =
      asignados >= segunRegla
        ? 'Turnos ya asignados'
        : r.personal.cuadrilla
          ? 'Regla: la gente de cada día con comida'
          : 'Regla: parte de la venta de los eventos';
    poner('resultado', mes, r.personal.cuenta, detalle, -x);
    poner('caja', mes, 'Personal de eventos', detalle, -x);
  }
  const vigentes = (mes: string) =>
    r.contratos.filter((c) => !c.hasta || mes <= c.hasta);
  const nomina = (mes: string) =>
    vigentes(mes).reduce((s, c) => s + c.monto, 0);
  for (const cuenta of new Set(r.contratos.map((c) => c.cuenta))) {
    // Lo del mes en curso que ya está anotado se descuenta una sola vez.
    // Menos de la mitad es un aguinaldo o un bono: el sueldo todavía falta.
    const suma = vigentes(base)
      .filter((k) => k.cuenta === cuenta)
      .reduce((s, k) => s + k.monto, 0);
    const enElMes = -Math.min(0, real(cuenta, base));
    let anotada = enElMes < suma / 2 ? 0 : enElMes;
    for (const mes of meses)
      for (const c of vigentes(mes).filter((k) => k.cuenta === cuenta)) {
        const yaVa = mes === base ? Math.min(anotada, c.monto) : 0;
        if (mes === base) anotada -= yaVa;
        const fin = c.hasta ? `, hasta ${c.hasta}` : '';
        poner(
          'resultado',
          mes,
          cuenta,
          `Contrato: ${c.nombre}${fin}`,
          yaVa - c.monto,
        );
      }
  }

  // ── Gastos que se repiten.
  const mensual = (
    cuenta: string,
    detalle: string,
    valor: (mes: string) => number,
    esCosto = false,
  ) => {
    for (const mes of meses) {
      const x =
        mes === base ? falta(valor(mes), real(cuenta, base)) : valor(mes);
      if (esCosto) gastar(mes, cuenta, detalle, -x);
      else poner('resultado', mes, cuenta, detalle, x);
    }
  };
  const directos = new Set(
    libros.cuentas
      .filter((c) => c.grupo === 'costo_directo')
      .map((c) => c.codigo),
  );
  for (const cuenta of r.mismoMesDelAnioAnterior)
    mensual(
      cuenta,
      'Regla: igual al mismo mes del año anterior',
      (mes) => Math.min(0, real(cuenta, sumarMeses(mes, -12))),
      directos.has(cuenta),
    );
  for (const [cuenta, f] of Object.entries(r.fijos))
    mensual(cuenta, `Regla: ${f.detalle}`, () => -f.monto);
  const parejo = (cuenta: string) => {
    const x = promedio((m) => real(cuenta, m));
    mensual(
      cuenta,
      'Regla: promedio de los meses cerrados',
      () => x,
      directos.has(cuenta),
    );
  };
  for (const cuenta of r.parejos ?? []) parejo(cuenta);
  const conRegla = new Set([
    ...(r.parejos ?? []),
    ...Object.keys(r.costos),
    ...Object.keys(r.fijos),
    ...r.mismoMesDelAnioAnterior,
    ...r.noSeProyectan,
    ...r.contratos.map((c) => c.cuenta),
    r.personal.cuenta,
  ]);
  for (const c of libros.cuentas) {
    if (c.clase !== 'resultado' || !PROMEDIADOS.includes(c.grupo)) continue;
    if (!conRegla.has(c.codigo)) parejo(c.codigo);
  }

  // ── Caja: lo que se paga cada mes.
  const alCierre = hoy >= `${base}-${DIA_DE_CIERRE}`;
  const pagar = (
    linea: string,
    detalle: string,
    valor: (mes: string) => number,
  ) => {
    for (const mes of adelante) poner('caja', mes, linea, detalle, valor(mes));
    if (!alCierre)
      poner(
        'caja',
        base,
        linea,
        detalle,
        falta(valor(base), cajaDe.get(`${linea}|${base}`) ?? 0),
      );
  };
  const anticipo = (mes: string) =>
    r.anticipos.porMes?.[mes] ?? r.anticipos.normal;
  const contratados = 'Personas contratadas';
  pagar('Nómina: sueldos líquidos', contratados, (mes) => {
    const antes = sumarMeses(mes, -1);
    return -(nomina(antes) * (1 - r.previred) - anticipo(antes));
  });
  pagar('Nómina: anticipos', contratados, (mes) => -anticipo(mes));
  pagar(
    'Nómina: Previred',
    contratados,
    (mes) => -nomina(sumarMeses(mes, -1)) * r.previred,
  );
  for (const linea of LINEAS_PROMEDIO) {
    const x = promedio((m) => cajaDe.get(`${linea}|${m}`) ?? 0);
    pagar(linea, 'Regla: promedio de los meses cerrados', () => x);
  }
  pagar('Arriendo', 'Arriendo del mes', () => -r.arriendoEnCaja);
  for (const [mes, x] of costo)
    poner(
      'caja',
      mes,
      'Proveedores: costo directo',
      'Según lo cerrado',
      -x * (1 + IVA),
    );
  for (const d of libros.deudas) {
    const mes = mesDePago(d.clave, e);
    if (mes)
      poner('caja', mes, 'Deuda actual con proveedores', d.nombre, -d.monto);
  }

  // ── IVA: el de un mes se paga el siguiente; lo que sobra se arrastra.
  const enLibros = (mes: string) =>
    real(IVA_VENTAS, mes) + real(IVA_COMPRAS, mes);
  const generales = -promedio((m) => cajaDe.get(`${GENERALES}|${m}`) ?? 0);
  const ivaDe = new Map<string, number>();
  let aFavor = 0;
  for (const mes of [sumarMeses(base, -1), ...meses]) {
    const compras =
      mes <= base
        ? mes === base
          ? (costo.get(mes) ?? 0) * IVA
          : 0
        : (costo.get(mes) ?? 0) * IVA + (generales * IVA) / (1 + IVA);
    const estimado = r.ivaEstimado?.[mes];
    // El estimado ya viene con lo que sobraba.
    const partida = estimado ?? (mes <= base ? enLibros(mes) : 0) - aFavor;
    const x = partida + (ivaVentas.get(mes) ?? 0) - compras;
    ivaDe.set(mes, Math.max(0, x));
    aFavor = Math.max(0, -x);
  }
  const impuestos = 'Impuestos y convenio TGR';
  const iva = (mes: string) => -(ivaDe.get(sumarMeses(mes, -1)) ?? 0);
  for (const mes of adelante) {
    poner('caja', mes, impuestos, 'IVA del mes anterior (estimado)', iva(mes));
    poner('caja', mes, impuestos, 'Convenio con Tesorería', -r.convenioTgr);
  }
  if (!alCierre)
    poner(
      'caja',
      base,
      impuestos,
      'IVA y convenio que faltan este mes',
      falta(iva(base) - r.convenioTgr, cajaDe.get(`${impuestos}|${base}`) ?? 0),
    );

  for (const p of r.puntuales ?? [])
    if (p.mes >= base && p.mes <= meses[meses.length - 1])
      poner(p.tipo, p.mes, p.clave, p.detalle, p.monto);
  return filas;
}
