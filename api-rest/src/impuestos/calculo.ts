// EL F29 DE CADA MES (doc 29 §9.1). Sin base de datos: se prueba contra los
// formularios ya presentados. Los números entre paréntesis son los códigos.

export type Resumen = {
  /** 33 factura, 34 exenta, 39 boleta, 56 nota de débito, 61 de crédito. */
  tipo: number;
  n: number;
  neto: number;
  exento: number;
  iva: number;
};
export type Anticipo = {
  proveedor: string;
  folio: number;
  fecha: string;
  /** Negativo en una nota de crédito. */
  monto: number;
};
export type Honorario = {
  nombre: string;
  folio: number;
  fecha: string;
  bruto: number;
  retencion: number;
};

export type MesDeImpuestos = {
  mes: string;
  ventas: Resumen[];
  compras: Resumen[];
  sin_aceptar: Resumen[];
  anticipos: Anticipo[];
  honorarios: Honorario[];
  /** La UTM del mes y la del mes en que se declara. */
  utm: number | null;
  utm_siguiente: number | null;
  /** Los códigos del F29 presentado. */
  declarado: Record<string, number> | null;
  pagado: { monto: number; fecha: string } | null;
  registro_al: string | null;
  impuesto_unico: number | null;
};

const NOTA_DE_CREDITO = 61;
const IVA = 0.19;
/** Bajo esto, una diferencia es de documentos que llegaron después. */
const SALTO_QUE_IMPORTA = 100_000;

const suma = (filas: readonly Resumen[], que: 'iva' | 'exento') =>
  filas.reduce(
    (s, f) => s + (f.tipo === NOTA_DE_CREDITO ? -f[que] : f[que]),
    0,
  );

/** El saldo que pasa de un mes a otro va en UTM, con dos decimales. */
const reajustar = (monto: number, m: MesDeImpuestos) =>
  m.utm && m.utm_siguiente
    ? Math.round((Math.round((monto / m.utm) * 100) / 100) * m.utm_siguiente)
    : monto;

/** La tasa sale del último F29 presentado que la usó. */
function tasaDelPpm(meses: readonly MesDeImpuestos[], mes: string) {
  const con = meses.filter((m) => m.declarado?.['62'] && m.declarado['563']);
  const de = con.filter((m) => m.mes <= mes).pop() ?? con[0];
  if (!de?.declarado) return null;
  return (
    Math.round((de.declarado['62'] / de.declarado['563']) * 100_000) / 100_000
  );
}

/** El 20 del mes siguiente; si cae en fin de semana, el lunes. */
export function vencimiento(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  const dia = new Date(Date.UTC(a, m, 20));
  const corre = { 6: 2, 0: 1 }[dia.getUTCDay()] ?? 0;
  dia.setUTCDate(dia.getUTCDate() + corre);
  return dia.toISOString().slice(0, 10);
}

type Arrastre = { iva: number; anticipo: number };

function unMes(m: MesDeImpuestos, previo: Arrastre, tasa: number | null) {
  const debito = suma(m.ventas, 'iva'); // 538
  const compras = suma(m.compras, 'iva');
  const saldoAnterior = reajustar(previo.iva, m); // 504
  const resultado = debito - compras - saldoAnterior;
  const iva = Math.max(0, resultado); // 89
  const anticipoAnterior = reajustar(previo.anticipo, m); // 557
  const anticipoDelMes = m.anticipos.reduce((s, a) => s + a.monto, 0); // 556
  const anticipo = Math.max(0, anticipoAnterior + anticipoDelMes); // 543
  const anticipoUsado = Math.min(anticipo, iva); // 598
  const base = Math.round(Math.max(0, debito) / IVA) + suma(m.ventas, 'exento'); // 563
  const ppm = Math.round(Math.max(0, base) * (tasa ?? 0)); // 62
  const honorarios = m.honorarios.reduce((s, h) => s + h.retencion, 0); // 151
  const sueldos = m.impuesto_unico ?? m.declarado?.['48'] ?? 0; // 48
  return {
    debito,
    compras,
    saldoAnterior,
    iva,
    saldoSiguiente: Math.max(0, -resultado), // 77
    anticipoAnterior,
    anticipoDelMes,
    anticipoUsado,
    anticipoSiguiente: anticipo - anticipoUsado, // 573
    base,
    ppm,
    honorarios,
    sueldos,
    total: iva - anticipoUsado + ppm + honorarios + sueldos, // 91
  };
}

export type MesCalculado = ReturnType<typeof unMes> & {
  mes: string;
  estado: 'declarado' | 'pagado' | 'por_declarar';
  vence: string;
  tasa: number | null;
  /** El total presentado o, sin su detalle, lo pagado. */
  declarado: number | null;
  /** El saldo a favor del mes anterior que el F29 presentado no usó. */
  saldoSinUsar: number;
  /** Cuánto saldría este mes si ese saldo se recupera. */
  siSeCorrige: { total: number; saldoSiguiente: number } | null;
};

/** Los meses van en orden. Cada uno parte de lo que dejó el anterior. */
export function calcularMeses(
  meses: readonly MesDeImpuestos[],
): MesCalculado[] {
  let previo: Arrastre = { iva: 0, anticipo: 0 };
  /** Lo mismo, sin perder el saldo que un F29 presentado dejó afuera. */
  let corregido: Arrastre | null = null;

  return meses.map((m, i) => {
    // Con un mes en blanco entre medio no se sabe qué saldo venía.
    if (i > 0 && siguiente(meses[i - 1].mes) !== m.mes) {
      previo = { iva: 0, anticipo: 0 };
      corregido = null;
    }
    const tasa = tasaDelPpm(meses, m.mes);
    const r = unMes(m, previo, tasa);
    const d = m.declarado;
    const falta = d ? r.saldoAnterior - ((d['537'] ?? 0) - r.compras) : 0;
    const saldoSinUsar = falta > SALTO_QUE_IMPORTA ? falta : 0;

    const c: ReturnType<typeof unMes> | null = corregido
      ? unMes(m, corregido, tasa)
      : saldoSinUsar
        ? r
        : null;
    corregido = c && { iva: c.saldoSiguiente, anticipo: c.anticipoSiguiente };
    previo = {
      iva: d?.['77'] ?? r.saldoSiguiente,
      // El 543 es el anticipo completo; se gasta en el IVA que hubo que pagar.
      anticipo: d
        ? Math.max(
            0,
            (d['543'] ?? 0) - Math.max(0, (d['538'] ?? 0) - (d['537'] ?? 0)),
          )
        : r.anticipoSiguiente,
    };
    return {
      ...r,
      mes: m.mes,
      estado: d ? 'declarado' : m.pagado ? 'pagado' : 'por_declarar',
      vence: vencimiento(m.mes),
      tasa,
      declarado: d ? (d.total ?? 0) : (m.pagado?.monto ?? null),
      saldoSinUsar,
      siSeCorrige: c && {
        total: c.total,
        saldoSiguiente: c.saldoSiguiente,
      },
    };
  });
}

function siguiente(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 7);
}
