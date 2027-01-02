// EL LIBRO MAYOR Y EL LIBRO DIARIO (doc 29 §3.6): lo que entrega la base y
// cómo se limpia lo que se busca.

type Asiento = {
  asiento: string;
  numero: number | null;
  fecha: string;
  tipo: string;
  glosa: string;
  contraparte: string | null;
  rut: string | null;
};

export type LibroMayor = {
  cuenta: { codigo: string; nombre: string } | null;
  /** Lo que traía la cuenta antes del período. */
  anterior: number;
  debe: number;
  haber: number;
  cierre: number;
  total: number;
  sinAsiento: { cuantos: number; monto: number };
  filas: (Asiento & { debe: number; haber: number; acumulado: number })[];
};

export type AsientoCompleto = Asiento & {
  lineas: { codigo: string; cuenta: string; debe: number; haber: number }[];
};

export type LibroDiario = {
  total: number;
  debe: number;
  haber: number;
  asientos: AsientoCompleto[];
};

/** Lo movido en cada cuenta; las ocho columnas las arma la pantalla. */
export type Balance8 = {
  cuentas: {
    codigo: string;
    nombre: string;
    clase: string;
    debe: number;
    haber: number;
  }[];
  banco: number;
  contable: number;
};

export type PedidoDeLibro = {
  desde: string;
  hasta: string;
  busca: string;
  limite: number;
  salto: number;
};

/** Un RUT queda en su número, sin puntos ni dígito (así está en los libros);
 *  lo demás, en minúsculas y sin tildes. */
export const limpiarBusqueda = (texto = ''): string => {
  const t = texto.trim();
  const rut = /^(\d{1,2}(?:\.?\d{3}){2})-[\dkK]$/.exec(t);
  if (rut) return rut[1].replace(/\./g, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return t.replace(/\./g, '');
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
};
