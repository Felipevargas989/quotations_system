import type { EventoOperativo } from "../../../services/operativo.service";

// LOS RANGOS DEL DASHBOARD OPERATIVO (Felipe, 30-11-2026: «para mañana,
// para esta semana, para los próximos 7 días y los próximos 15 días»).
// Todos parten mañana: lo de hoy ya está en marcha, y lo que pasó y sigue
// abierto sale en «Otros pendientes». Fechas como texto AAAA-MM-DD, sin
// husos horarios (las del evento son medianoche UTC).

export type Periodo = "manana" | "semana" | "7" | "15";

export const PERIODOS: { clave: Periodo; nombre: string }[] = [
  { clave: "manana", nombre: "Mañana" },
  { clave: "semana", nombre: "Esta semana" },
  { clave: "7", nombre: "Próximos 7 días" },
  { clave: "15", nombre: "Próximos 15 días" },
];

/** Un día con tantos eventos o más se avisa como «día cargado». */
export const EVENTOS_DE_UN_DIA_CARGADO = 3;

export const sumarDias = (iso: string, dias: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

/** Desde mañana hasta el fin del periodo. «Esta semana» llega al domingo
 *  que viene (si hoy es domingo, al de la semana siguiente). */
export function rangoDe(
  periodo: Periodo,
  hoy: string,
): { desde: string; hasta: string } {
  const desde = sumarDias(hoy, 1);
  if (periodo === "manana") return { desde, hasta: desde };
  if (periodo === "7") return { desde, hasta: sumarDias(hoy, 7) };
  if (periodo === "15") return { desde, hasta: sumarDias(hoy, 15) };
  const diaDeLaSemana = new Date(`${hoy}T12:00:00Z`).getUTCDay(); // 0 = dom
  return {
    desde,
    hasta: sumarDias(hoy, diaDeLaSemana === 0 ? 7 : 7 - diaDeLaSemana),
  };
}

/** Los eventos que tocan el rango (uno de varios días cuenta si algún día
 *  cae adentro). */
export const eventosDelRango = (
  eventos: readonly EventoOperativo[],
  rango: { desde: string; hasta: string },
): EventoOperativo[] =>
  eventos.filter((e) => e.desde <= rango.hasta && e.hasta >= rango.desde);

/** Los días del rango con varios eventos a la vez. */
export function diasCargados(
  eventos: readonly EventoOperativo[],
  rango: { desde: string; hasta: string },
): { dia: string; eventos: EventoOperativo[] }[] {
  const salida: { dia: string; eventos: EventoOperativo[] }[] = [];
  for (let d = rango.desde; d <= rango.hasta; d = sumarDias(d, 1)) {
    const delDia = eventos.filter((e) => e.desde <= d && e.hasta >= d);
    if (delDia.length >= EVENTOS_DE_UN_DIA_CARGADO)
      salida.push({ dia: d, eventos: delDia });
  }
  return salida;
}

/** «mié 9 dic», leída en UTC para no correr el día. */
export const fechaCorta = (iso: string): string =>
  new Date(`${iso}T12:00:00Z`)
    .toLocaleDateString("es-CL", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })
    .replace(/\./g, "")
    .replace(",", "");

/** «1 al 15 dic» o «mar 1 dic» si es un solo día. */
export const rotuloDelRango = (rango: { desde: string; hasta: string }) => {
  if (rango.desde === rango.hasta) return fechaCorta(rango.desde);
  const d = new Date(`${rango.desde}T12:00:00Z`);
  const h = new Date(`${rango.hasta}T12:00:00Z`);
  const mes = (x: Date) =>
    x
      .toLocaleDateString("es-CL", { month: "short", timeZone: "UTC" })
      .replace(".", "");
  return d.getUTCMonth() === h.getUTCMonth()
    ? `${d.getUTCDate()} al ${h.getUTCDate()} ${mes(h)}`
    : `${d.getUTCDate()} ${mes(d)} al ${h.getUTCDate()} ${mes(h)}`;
};
