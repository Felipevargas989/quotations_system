// LA CUENTA DEL MÓDULO DE CONTABILIDAD (doc 29), sin base de datos: toma lo
// que ya viene sumado por mes y arma las tres tablas de la pantalla. Una sola
// línea de tiempo: los meses cerrados son lo real; el mes en curso, lo real
// más lo que falta; los de adelante, lo proyectado.

import { enLineas } from './lineas';

export type Clase = 'activo' | 'pasivo' | 'patrimonio' | 'resultado';

export type Cuenta = {
  codigo: string;
  nombre: string;
  clase: Clase;
  grupo: string;
  esBanco: boolean;
  saldoInicial: number;
};

type PorMes = { mes: string; monto: number };

export type DatosDelPanel = {
  cuentas: Cuenta[];
  /** Debe menos haber de cada cuenta en cada mes. */
  meses: { codigo: string; mes: string; saldo: number }[];
  caja: ({ linea: string } & PorMes)[];
  /** Movimientos del banco que todavía no tienen asiento. */
  sinAsiento: ({ codigo: string } & PorMes)[];
  /** Solo la que cuenta (`contabilidad_proyeccion_vigente`, doc 29 §3.8): de
   *  un mes que ya pasó, la venta por facturar; de uno cerrado, nada. */
  proyeccion: ({ tipo: 'resultado' | 'caja'; clave: string } & PorMes)[];
  /** Los meses cerrados, en orden. */
  cerrados: string[];
  carga: { origen: string; asientos: number; hechaEn: string } | null;
};

export type Fila = {
  clave: string;
  nombre: string;
  valores: number[];
  /** Una línea del negocio trae sus cuentas adentro (`lineas.ts`). */
  filas?: Fila[];
  /** Se abre por cabaña o por cargo, en vez de por nombre. */
  por?: 'cabana' | 'cargo';
  /** Ya no se abre más. */
  cerrada?: boolean;
  nota?: string;
};
export type Grupo = Fila & { esTotal?: boolean; filas: Fila[] };

export type Panel = {
  meses: string[];
  mesEnCurso: string | null;
  /** Ya pasaron, siguen abiertos y suman ventas por facturar. */
  porCerrar: string[];
  carga: DatosDelPanel['carga'];
  resultado: Grupo[];
  caja: {
    grupos: Grupo[];
    inicial: number[];
    flujo: number[];
    saldo: number[];
  };
  /** Solo hasta el mes en curso: un balance no se proyecta. */
  balance: {
    activo: Grupo[];
    pasivo: Grupo[];
    patrimonio: Grupo[];
    totalActivo: number[];
    totalPasivo: number[];
    totalPatrimonio: number[];
  };
};

type Seccion = { clave: string; nombre: string; esTotal?: boolean };

export const SECCIONES_DEL_RESULTADO: readonly Seccion[] = [
  { clave: 'ingresos', nombre: 'Ingresos' },
  { clave: 'costo_directo', nombre: 'Costo directo' },
  { clave: 'remuneracion', nombre: 'Remuneración' },
  { clave: 'contribucion', nombre: 'Contribución directa', esTotal: true },
  { clave: 'administracion', nombre: 'Gastos de administración' },
  { clave: 'comercial', nombre: 'Gasto comercial' },
  { clave: 'ebitda', nombre: 'EBITDA', esTotal: true },
  { clave: 'financiero', nombre: 'Financiero' },
  { clave: 'no_operacional', nombre: 'No operacional' },
  { clave: 'inversion', nombre: 'Inversión' },
  { clave: 'subsidios', nombre: 'Subsidios' },
  { clave: 'final', nombre: 'Resultado final', esTotal: true },
];

const GRUPOS_DE_LA_CAJA: readonly (Seccion & { lineas: readonly string[] })[] =
  [
    {
      clave: 'entradas',
      nombre: 'Entradas',
      lineas: [
        'Eventos cobrados',
        'Abonos de eventos por hacer',
        'Tarjetas (Getnet y Transbank)',
        'Cabañas por transferencia y agencias',
        'Efectivo depositado en el banco',
        'Subsidios (CORFO y SENCE)',
        'Préstamo recibido',
        'Otros ingresos',
      ],
    },
    {
      clave: 'personal',
      nombre: 'Personal',
      lineas: [
        'Nómina: sueldos líquidos',
        'Nómina: anticipos',
        'Nómina: Previred',
        'Personal de eventos',
        'Honorarios',
        'Finiquitos',
        'Propinas al equipo',
      ],
    },
    {
      clave: 'proveedores',
      nombre: 'Proveedores y gastos',
      lineas: [
        'Deuda actual con proveedores',
        'Proveedores: costo directo',
        'Proveedores: gastos generales',
        'Arriendo',
        'Publicidad',
        'Mantención y otros',
        'Otros proveedores',
        'Cargos por conciliar',
      ],
    },
    { clave: 'inversion', nombre: 'Inversión', lineas: ['Inversión'] },
    {
      clave: 'impuestos',
      nombre: 'Impuestos, deudas y retiros',
      // Lo que no está en ninguna lista cae acá, para que el saldo cuadre.
      lineas: [
        'Impuestos y convenio TGR',
        'Cuentas de 2025 pagadas en 2026',
        'Préstamos y garantías',
        'Préstamo devuelto',
        'Devoluciones a clientes',
        'Retiros',
      ],
    },
  ];

const GRUPOS_DEL_BALANCE: Record<string, string> = {
  caja_y_bancos: 'Caja y bancos',
  por_cobrar: 'Por cobrar',
  impuestos_a_favor: 'Impuestos a favor',
  anticipos: 'Anticipos y garantías',
  por_aclarar: 'Por aclarar',
  proveedores: 'Proveedores y arriendos',
  adelantos: 'Eventos pagados por adelantado',
  personal: 'Personal',
  impuestos: 'Impuestos por pagar',
  prestamos: 'Préstamos',
  patrimonio: 'Capital, retiros y años anteriores',
};

const sumar = (filas: readonly number[][], largo: number): number[] =>
  Array.from({ length: largo }, (_, i) =>
    filas.reduce((s, f) => s + (f[i] ?? 0), 0),
  );
const acumular = (v: readonly number[], desde = 0): number[] => {
  let s = desde;
  return v.map((x) => (s += x));
};
const conAlgo = (v: readonly number[]) => v.some((x) => Math.abs(x) >= 0.5);

/** Todos los meses entre el primero y el último, sin huecos. */
export const mesesEntre = (primero: string, ultimo: string): string[] => {
  const salida: string[] = [];
  let [a, m] = primero.split('-').map(Number);
  for (;;) {
    const mes = `${a}-${String(m).padStart(2, '0')}`;
    if (mes > ultimo) return salida;
    salida.push(mes);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
};

/** El día y el mes de una fecha con hora, en Chile. */
export const diaEnChile = (iso: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
export const mesEnChile = (iso: string): string => diaEnChile(iso).slice(0, 7);

export function armarPanel(d: DatosDelPanel): Panel {
  const reales = [...d.meses, ...d.caja].map((x) => x.mes).sort();
  // El mes en curso es el de la última carga: hasta ahí llegan los libros.
  const mesEnCurso = reales.length
    ? d.carga
      ? mesEnChile(d.carga.hechaEn)
      : reales[reales.length - 1]
    : null;
  const proyeccion = mesEnCurso ? d.proyeccion : [];
  const todos = [
    ...reales,
    ...proyeccion.map((p) => p.mes),
    ...(mesEnCurso ? [mesEnCurso] : []),
  ].sort();
  const meses = todos.length
    ? mesesEntre(todos[0], todos[todos.length - 1])
    : [];
  const n = meses.length;
  const lugar = new Map(meses.map((m, i) => [m, i]));
  const tabla = <T extends PorMes>(filas: T[], clave: (f: T) => string) => {
    const t = new Map<string, number[]>();
    for (const f of filas) {
      const v = t.get(clave(f)) ?? new Array<number>(n).fill(0);
      v[lugar.get(f.mes) as number] += Number(f.monto);
      t.set(clave(f), v);
    }
    return t;
  };
  const vacio = () => new Array<number>(n).fill(0);

  // ── Resultado: ingresos en positivo, gastos en negativo.
  const saldos = tabla(
    d.meses.map((m) => ({ ...m, monto: Number(m.saldo) })),
    (m) => m.codigo,
  );
  const proyectadoEnCuenta = tabla(
    proyeccion.filter((p) => p.tipo === 'resultado'),
    (p) => p.clave,
  );
  const realDe = (codigo: string) =>
    (saldos.get(codigo) ?? vacio()).map((x) => -x || 0);
  const resultado: Grupo[] = [];
  for (const s of SECCIONES_DEL_RESULTADO) {
    if (s.esTotal) {
      resultado.push({
        ...s,
        filas: [],
        valores: sumar(
          resultado.filter((g) => !g.esTotal).map((g) => g.valores),
          n,
        ),
      });
      continue;
    }
    const filas = d.cuentas
      .filter((c) => c.clase === 'resultado' && c.grupo === s.clave)
      .map((c) => ({
        clave: c.codigo,
        nombre: c.nombre,
        valores: sumar(
          [realDe(c.codigo), proyectadoEnCuenta.get(c.codigo) ?? []],
          n,
        ),
      }));
    resultado.push({
      ...s,
      filas: enLineas(
        s.clave,
        filas.filter((f) => conAlgo(f.valores)),
      ),
      valores: sumar(
        filas.map((f) => f.valores),
        n,
      ),
    });
  }

  // ── Caja: lo que pasó por los bancos, con IVA.
  const lineas = tabla(
    [
      ...d.caja,
      ...proyeccion
        .filter((p) => p.tipo === 'caja')
        .map((p) => ({ linea: p.clave, mes: p.mes, monto: p.monto })),
    ],
    (x) => x.linea,
  );
  const conocidas = new Set(GRUPOS_DE_LA_CAJA.flatMap((g) => g.lineas));
  const sueltas = [...lineas.keys()].filter((l) => !conocidas.has(l)).sort();
  const grupos: Grupo[] = GRUPOS_DE_LA_CAJA.map((g, i) => {
    const suyas =
      i === GRUPOS_DE_LA_CAJA.length - 1 ? [...g.lineas, ...sueltas] : g.lineas;
    const filas = suyas
      .map((l) => ({ clave: l, nombre: l, valores: lineas.get(l) ?? vacio() }))
      .filter((f) => conAlgo(f.valores));
    return {
      clave: g.clave,
      nombre: g.nombre,
      filas,
      valores: sumar(
        filas.map((f) => f.valores),
        n,
      ),
    };
  });
  const enBancos = d.cuentas
    .filter((c) => c.esBanco)
    .reduce((s, c) => s + Number(c.saldoInicial), 0);
  const flujo = sumar(
    grupos.map((g) => g.valores),
    n,
  );
  const saldo = acumular(flujo, enBancos);
  const inicial = [enBancos, ...saldo.slice(0, -1)].slice(0, n);

  // ── Balance: lo que hay y lo que se debe al cierre de cada mes.
  const nb = mesEnCurso ? (lugar.get(mesEnCurso) as number) + 1 : 0;
  const hastaHoy = (v: readonly number[]) => v.slice(0, nb);
  const sinAsiento = tabla(d.sinAsiento, (x) => x.codigo);
  const filasDe = (clase: Clase) =>
    d.cuentas
      .filter((c) => c.clase === clase)
      .map((c) => {
        const signo = clase === 'activo' ? 1 : -1;
        const movido = sumar(
          [
            saldos.get(c.codigo) ?? [],
            c.esBanco ? (sinAsiento.get(c.codigo) ?? []) : [],
          ],
          n,
        );
        return {
          grupo: c.grupo,
          clave: c.codigo,
          nombre: c.nombre,
          valores: hastaHoy(
            acumular(
              movido.map((x) => x * signo || 0),
              Number(c.saldoInicial),
            ),
          ),
        };
      });
  const agrupar = (filas: (Fila & { grupo: string })[]): Grupo[] =>
    [...new Set(filas.map((f) => f.grupo))]
      .map((g) => {
        const suyas = filas.filter((f) => f.grupo === g);
        return {
          clave: g,
          nombre: GRUPOS_DEL_BALANCE[g] ?? g,
          filas: suyas
            .filter((f) => conAlgo(f.valores))
            .map(({ clave, nombre, valores }) => ({ clave, nombre, valores })),
          valores: sumar(
            suyas.map((f) => f.valores),
            nb,
          ),
        };
      })
      .filter((g) => g.filas.length);
  const activo = agrupar(filasDe('activo'));
  // La plata que salió del banco y nadie ha respaldado: falta su asiento.
  const porAclarar = hastaHoy(
    acumular(sumar([...sinAsiento.values()], n).map((x) => -x || 0)),
  );
  if (conAlgo(porAclarar)) {
    activo.push({
      clave: 'por_aclarar',
      nombre: GRUPOS_DEL_BALANCE.por_aclarar,
      valores: porAclarar,
      filas: [
        {
          clave: 'sin_asiento',
          nombre: 'Cargos del banco sin respaldo',
          valores: porAclarar,
        },
      ],
    });
  }
  const pasivo = agrupar(filasDe('pasivo'));
  const patrimonio = agrupar(filasDe('patrimonio'));
  const apertura = d.cuentas
    .filter((c) => c.clase === 'activo')
    .reduce((s, c) => s + Number(c.saldoInicial), 0);
  const otraApertura = d.cuentas
    .filter((c) => c.clase === 'pasivo' || c.clase === 'patrimonio')
    .reduce((s, c) => s + Number(c.saldoInicial), 0);
  if (apertura - otraApertura) {
    const valores = new Array<number>(nb).fill(apertura - otraApertura);
    patrimonio.unshift({
      clave: 'apertura',
      nombre: 'Lo que había al partir el año',
      valores,
      filas: [
        {
          clave: 'apertura_bancos',
          nombre: 'Plata en los bancos al partir',
          valores,
        },
      ],
    });
  }
  // El resultado, dentro del patrimonio: el del año corre solo hasta su mes y
  // el de los años anteriores queda aparte.
  const delAnio = (v: readonly number[]) =>
    v
      .slice(0, nb)
      .map((_, i) =>
        v
          .slice(0, i + 1)
          .reduce(
            (s, x, j) =>
              s + (meses[j].slice(0, 4) === meses[i].slice(0, 4) ? x : 0),
            0,
          ),
      );
  const realPorSeccion = SECCIONES_DEL_RESULTADO.filter((s) => !s.esTotal).map(
    (s) => ({
      clave: `resultado:${s.clave}`,
      nombre: s.nombre,
      valores: sumar(
        d.cuentas
          .filter((c) => c.clase === 'resultado' && c.grupo === s.clave)
          .map((c) => realDe(c.codigo)),
        n,
      ),
    }),
  );
  const realTotal = sumar(
    realPorSeccion.map((s) => s.valores),
    n,
  );
  const total = hastaHoy(acumular(realTotal));
  const esteAnio = delAnio(realTotal);
  const anteriores = total.map((x, i) => x - esteAnio[i]);
  if (conAlgo(anteriores)) {
    patrimonio.push({
      clave: 'resultados_anteriores',
      nombre: 'Resultados de años anteriores',
      valores: anteriores,
      filas: [],
    });
  }
  if (nb) {
    patrimonio.push({
      clave: 'resultado_del_ejercicio',
      nombre: 'Resultado del año',
      valores: esteAnio,
      filas: realPorSeccion
        .map((s) => ({ ...s, valores: delAnio(s.valores) }))
        .filter((s) => conAlgo(s.valores)),
    });
  }

  const redondo = (v: number[]) => v.map((x) => Math.round(x) || 0);
  const filaLimpia = (f: Fila): Fila => ({
    ...f,
    valores: redondo(f.valores),
    ...(f.filas ? { filas: f.filas.map(filaLimpia) } : {}),
  });
  const limpio = (g: Grupo): Grupo => ({
    ...g,
    valores: redondo(g.valores),
    filas: g.filas.map(filaLimpia),
  });
  const totalDe = (g: Grupo[]) =>
    redondo(
      sumar(
        g.map((x) => x.valores),
        nb,
      ),
    );
  return {
    meses,
    mesEnCurso,
    porCerrar: meses.filter(
      (m) =>
        mesEnCurso !== null &&
        m < mesEnCurso &&
        proyeccion.some((p) => p.mes === m && Number(p.monto)),
    ),
    carga: d.carga,
    resultado: resultado.map(limpio),
    caja: {
      grupos: grupos.map(limpio),
      inicial: redondo(inicial),
      flujo: redondo(flujo),
      saldo: redondo(saldo),
    },
    balance: {
      activo: activo.map(limpio),
      pasivo: pasivo.map(limpio),
      patrimonio: patrimonio.map(limpio),
      totalActivo: totalDe(activo),
      totalPasivo: totalDe(pasivo),
      totalPatrimonio: totalDe(patrimonio),
    },
  };
}
