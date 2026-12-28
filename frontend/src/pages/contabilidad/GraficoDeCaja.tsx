import {
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Chart } from "react-chartjs-2";
import { enMillones } from "./mesesYMontos";
import { valorDe, type Columna } from "./periodos";

ChartJS.register(
  BarController,
  BarElement,
  CategoryScale,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

// Cómo se ha movido la caja: lo que entró (azul), lo que salió (gris) y el
// saldo del banco a fin de mes (morado): los colores de los gráficos del
// Dashboard. Lo que viene, en claro y punteado.
export default function GraficoDeCaja({
  columnas,
  entro,
  salio,
  saldo,
}: {
  readonly columnas: readonly Columna[];
  /** Un valor por mes del panel, en su orden. */
  readonly entro: readonly number[];
  readonly salio: readonly number[];
  readonly saldo: readonly number[];
}) {
  const viene = columnas.map((c) => c.estado === "forecast");
  const sumado = (v: readonly number[]) =>
    columnas.map((c) => valorDe(v, c.indices, "suma"));
  const barras = (fuerte: string, claro: string) =>
    viene.map((v) => (v ? claro : fuerte));
  return (
    // `contain`: el gráfico toma el ancho del marco y nunca lo estira, ni al
    // achicar la ventana.
    <div className="h-72 [contain:inline-size]">
      <Chart
        type="bar"
        aria-label="Lo que entró, lo que salió y el saldo del banco por período"
        data={{
          labels: columnas.map((c) => c.nombre),
          datasets: [
            {
              type: "line" as const,
              label: "Saldo en el banco al cierre",
              data: columnas.map((c) => valorDe(saldo, c.indices, "cierra")),
              borderColor: "rgb(147, 51, 234)",
              backgroundColor: "rgb(147, 51, 234)",
              borderWidth: 2.5,
              pointRadius: 3,
              segment: {
                borderDash: (c) => (viene[c.p1DataIndex] ? [5, 4] : undefined),
              },
            },
            {
              type: "bar" as const,
              label: "Entró",
              data: sumado(entro),
              backgroundColor: barras(
                "rgb(59, 130, 246)",
                "rgba(59, 130, 246, 0.4)",
              ),
              borderRadius: 3,
            },
            {
              type: "bar" as const,
              label: "Salió",
              data: sumado(salio).map((x) => -x),
              backgroundColor: barras(
                "rgb(148, 163, 184)",
                "rgba(148, 163, 184, 0.45)",
              ),
              borderRadius: 3,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "top", align: "start" },
            tooltip: {
              callbacks: {
                label: (c) =>
                  `${c.dataset.label}: ${enMillones(Number(c.parsed.y))}`,
              },
            },
          },
          scales: {
            x: { grid: { display: false } },
            y: { ticks: { callback: (v) => enMillones(Number(v)) } },
          },
        }}
      />
    </div>
  );
}
