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
import { enMillones, estadoDelMes, rotuloDeMes } from "./mesesYMontos";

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
  meses,
  mesEnCurso,
  entro,
  salio,
  saldo,
}: {
  readonly meses: readonly string[];
  readonly mesEnCurso: string | null;
  readonly entro: readonly number[];
  readonly salio: readonly number[];
  readonly saldo: readonly number[];
}) {
  const viene = meses.map((m) => estadoDelMes(m, mesEnCurso) === "forecast");
  const barras = (fuerte: string, claro: string) =>
    viene.map((v) => (v ? claro : fuerte));
  return (
    // `contain`: el gráfico toma el ancho del marco y nunca lo estira, ni al
    // achicar la ventana.
    <div className="h-72 [contain:inline-size]">
      <Chart
        type="bar"
        aria-label="Lo que entró, lo que salió y el saldo del banco por mes"
        data={{
          labels: meses.map(rotuloDeMes),
          datasets: [
            {
              type: "line" as const,
              label: "Saldo en el banco a fin de mes",
              data: [...saldo],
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
              data: [...entro],
              backgroundColor: barras(
                "rgb(59, 130, 246)",
                "rgba(59, 130, 246, 0.4)",
              ),
              borderRadius: 3,
            },
            {
              type: "bar" as const,
              label: "Salió",
              data: salio.map((x) => -x),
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
