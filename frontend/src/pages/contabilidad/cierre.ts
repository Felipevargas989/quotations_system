import type { Cierres } from "../../services/contabilidad.service";

// CIERRE Y APERTURA POR MES (doc 29 §3.8), sin dibujo.

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** «2026-03» → «Marzo». */
export const soloElMes = (mes: string) => MESES[Number(mes.slice(5)) - 1];
/** «2026-03» → «Marzo de 2026». */
export const mesYAnio = (mes: string) =>
  `${soloElMes(mes)} de ${mes.slice(0, 4)}`;

export const mesesDelAnio = (anio: string) =>
  MESES.map((_, i) => `${anio}-${String(i + 1).padStart(2, "0")}`);

/** «Cerró el mes de marzo de 2026». */
export const loQueHizo = (h: Cierres["historial"][number]) =>
  `${h.cerro ? "Cerró" : "Abrió"} el mes de ${mesYAnio(h.mes).toLowerCase()}`;

const plural = (n: number, uno: string, varios: string) =>
  `hace ${n} ${n === 1 ? uno : varios}`;
/** «hace 8 días (31/03/2026)», con el día de Chile. */
export const haceCuanto = (iso: string, ahora: Date): string => {
  const fecha = new Date(iso);
  const minutos = Math.floor((ahora.getTime() - fecha.getTime()) / 60_000);
  const horas = Math.floor(minutos / 60);
  const dias = Math.floor(horas / 24);
  const hace =
    minutos < 1
      ? "hace unos segundos"
      : horas < 1
        ? plural(minutos, "minuto", "minutos")
        : dias < 1
          ? plural(horas, "hora", "horas")
          : plural(dias, "día", "días");
  const dia = new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
    .format(fecha)
    .replace(/-/g, "/");
  return `${hace} (${dia})`;
};

/** Lo que el último archivo traía distinto en un mes que sigue cerrado. */
export const avisoDeDistintos = ({
  cerrados,
  distintos,
}: Cierres): string | null => {
  const suyos = distintos.filter((d) => cerrados.includes(d.mes));
  if (!suyos.length) return null;
  const partes = suyos.map(
    (d) =>
      `${d.cuantos} ${d.cuantos === 1 ? "asiento" : "asientos"} de ${mesYAnio(d.mes).toLowerCase()}`,
  );
  return `El último archivo traía distinto: ${partes.join(", ")}. No se cambió nada, porque está cerrado. Para tomarlo, abre el mes y vuelve a cargar los libros.`;
};
