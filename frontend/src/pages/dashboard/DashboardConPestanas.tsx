import { Suspense, lazy } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import PageSkeleton from "../../components/PageSkeleton";

// LAS DOS PESTAÑAS DEL DASHBOARD (30-11-2026, mapa 13 §9). Felipe pidió el
// Dashboard operativo «al lado del Dashboard financiero». Cada pestaña
// tiene su interruptor en Permisos por cargo (`dashboard` y
// `dashboard_operativo`): con uno solo, se ve solo esa. La financiera es
// la pantalla de siempre (DashboardPage, congelada por tamaño: no se toca
// más que su título); cada una se carga recién al abrirla, así un cargo
// con solo la operativa nunca pide los números de la financiera.

const Financiero = lazy(() => import("./DashboardPage"));
const Operativo = lazy(() => import("./operativo/DashboardOperativo"));

type Vista = "financiero" | "operativo";

export default function DashboardConPestanas() {
  const { permisos } = useAuth();
  const [params, setParams] = useSearchParams();
  const pestanas: { clave: Vista; nombre: string }[] = [];
  if (permisos.includes("dashboard"))
    pestanas.push({ clave: "financiero", nombre: "Dashboard financiero" });
  if (permisos.includes("dashboard_operativo"))
    pestanas.push({ clave: "operativo", nombre: "Dashboard operativo" });

  const pedida =
    params.get("vista") === "operativo" ? "operativo" : "financiero";
  const vista: Vista = pestanas.some((p) => p.clave === pedida)
    ? pedida
    : (pestanas[0]?.clave ?? "financiero");

  return (
    <div className="space-y-6">
      <div className="flex gap-6 border-b border-gray-200">
        {pestanas.map((p) => (
          <button
            key={p.clave}
            onClick={() =>
              setParams(p.clave === "operativo" ? { vista: "operativo" } : {}, {
                replace: true,
              })
            }
            className={`-mb-px border-b-2 pb-2 text-xl font-bold ${
              vista === p.clave
                ? "border-blue-600 text-gray-900"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            {p.nombre}
          </button>
        ))}
      </div>
      <Suspense fallback={<PageSkeleton />}>
        {vista === "operativo" ? <Operativo /> : <Financiero />}
      </Suspense>
    </div>
  );
}
