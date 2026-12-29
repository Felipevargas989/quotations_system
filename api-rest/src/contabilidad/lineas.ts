import type { Fila } from './panel';

// LAS LÍNEAS DEL NEGOCIO (doc 29 §3.4): cómo se juntan las cuentas de Clay en
// el resultado. Es solo la vista: las cuentas y sus códigos no cambian.

type Linea = {
  clave: string;
  nombre: string;
  /** Con una sola cuenta, la línea ES la cuenta y se abre por `por`. */
  por?: Fila['por'];
  cuentas: readonly (Pick<Fila, 'nombre' | 'cerrada' | 'nota'> & {
    codigo: string;
  })[];
};

const LINEAS: Readonly<Record<string, readonly Linea[]>> = {
  ingresos: [
    {
      clave: 'hospedaje',
      nombre: 'Hospedaje',
      por: 'cabana',
      cuentas: [{ codigo: '4.01.01.02', nombre: 'Hospedaje' }],
    },
    {
      clave: 'restaurante',
      nombre: 'Restaurante',
      cuentas: [
        {
          codigo: '4.01.01.05',
          nombre: 'Restaurante del complejo',
          cerrada: true,
        },
        { codigo: '4.01.01.12', nombre: 'Restaurante Laguna', cerrada: true },
      ],
    },
    {
      clave: 'eventos',
      nombre: 'Eventos',
      cuentas: [
        { codigo: '4.01.01.08', nombre: 'Alimentación' },
        { codigo: '4.01.01.09', nombre: 'Cabañas' },
        { codigo: '4.01.01.11', nombre: 'Salones y otros' },
        { codigo: '4.01.01.10', nombre: 'Intermediaciones' },
        { codigo: '4.01.01.01', nombre: 'Sin separar', nota: 'Por repartir' },
      ],
    },
  ],
  remuneracion: [
    {
      clave: 'planta',
      nombre: 'Planta',
      cuentas: [
        { codigo: '3.01.02.01', nombre: 'Administración' },
        { codigo: '3.01.02.02', nombre: 'Recepción' },
        { codigo: '3.01.02.03', nombre: 'Mucamas' },
        { codigo: '3.01.02.04', nombre: 'Cocina y restaurante' },
        { codigo: '3.01.02.05', nombre: 'Mantención' },
      ],
    },
    {
      clave: 'staff',
      nombre: 'Staff',
      por: 'cargo',
      cuentas: [{ codigo: '3.02.01.05', nombre: 'Staff' }],
    },
  ],
};

/** Las cuentas de una sección, juntas por línea. Una cuenta que no está en
 *  ninguna línea queda suelta al final: nada se pierde. */
export function enLineas(seccion: string, filas: Fila[]): Fila[] {
  const lineas = LINEAS[seccion];
  if (!lineas) return filas;
  const porCodigo = new Map(filas.map((f) => [f.clave, f]));
  const salida: Fila[] = [];
  for (const { clave, nombre, por, cuentas } of lineas) {
    const suyas = cuentas.flatMap(({ codigo, ...vista }) => {
      const fila = porCodigo.get(codigo);
      porCodigo.delete(codigo);
      return fila ? [{ ...fila, ...vista }] : [];
    });
    if (!suyas.length) continue;
    salida.push(
      por
        ? { ...suyas[0], nombre, por }
        : {
            clave,
            nombre,
            filas: suyas,
            valores: suyas[0].valores.map((_, i) =>
              suyas.reduce((s, f) => s + f.valores[i], 0),
            ),
          },
    );
  }
  return [...salida, ...porCodigo.values()];
}
