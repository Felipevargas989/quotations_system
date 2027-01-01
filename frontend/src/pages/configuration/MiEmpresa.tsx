import { Building } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import UserManagementPage from "../UserManagementPage";
import CompanyConfiguration from "./companyConfiguration/CompanyConfiguration";
import CorreosDeLaEmpresa from "./CorreosDeLaEmpresa";
import FormularioWeb from "./FormularioWeb";
import GuiaDeLaCasa from "./GuiaDeLaCasa";
import PestanaPlan from "./PestanaPlan";
import Conexiones from "./Conexiones";
import TarifarioDeBoletas from "../boletas/TarifarioDeBoletas";
import { useAuth } from "../../contexts/AuthContext";

// MI EMPRESA (18-09-2026, sprint "Mi cuenta / Mi empresa").
//
// Felipe: "hacer LA configuración de la cuenta y configuración de la
// empresa y separar todo, hoy está revuelto". Esta es la casa de TODO
// lo que es de la empresa, en pestañas:
//   Marca    → logo, colores, redes (la antigua Configuración de la
//              Compañía, embebida tal cual)
//   Correos  → las casillas de notificaciones (vivían dentro de la
//              pantalla personal, mudadas acá)
//   Usuarios → la gestión de usuarios (antes suelta en el menú)
//   Plan     → qué plan tiene la empresa y hasta cuándo corre
//   Formulario web → el enlace público del formulario (vivía como botón
//              en Requerimientos; Felipe, 17-10-2026: "es algo como de
//              configuración")
//   Guía de la casa → lo que BelIA sabe para responderle al equipo
//              (doc 20 §18, 10-11-2026)
//   Tarifario → los precios de las boletas y facturas de recepción (doc 19
//              §9.72, 09-12-2026; vivía en Facturación. Felipe: *"eso lo
//              edito yo y nada más… no dejaría ningún atajo"*). Con el
//              interruptor «Tarifario y conexión»; editar, solo el
//              administrador (lo cierra el motor).
//
// La pestaña viaja en la URL (?tab=) para poder llegar directo, igual
// que Personas con su ?dia=. Toda la página es de administrador: la
// ruta la cierra PermissionGuard con company_configuration.
//
// 01-01-2027 (doc 29 §8.5). Felipe: *"esas configuraciones debemos ordenar
// también"*. Las pestañas en fila pasan a una lista con títulos: cada cosa
// bajo el tema que le toca. «Finanzas» se parte en Tarifario y Conexiones.
// Los `id` no cambian: los enlaces de antes siguen sirviendo.

const GRUPOS = [
  {
    nombre: "La empresa",
    partes: [
      { id: "marca", nombre: "Marca y datos" },
      { id: "plan", nombre: "Plan" },
    ],
  },
  {
    nombre: "El equipo",
    partes: [
      { id: "usuarios", nombre: "Usuarios y permisos" },
      { id: "guia", nombre: "Guía de la casa" },
    ],
  },
  {
    nombre: "Los clientes",
    partes: [
      { id: "formulario", nombre: "Formulario web" },
      { id: "correos", nombre: "Correos" },
    ],
  },
  {
    nombre: "Finanzas",
    permiso: "facturacion_ajustes",
    partes: [
      { id: "tarifario", nombre: "Tarifario" },
      { id: "conexiones", nombre: "Conexiones" },
    ],
  },
] as const;

type ParteId = (typeof GRUPOS)[number]["partes"][number]["id"];

export default function MiEmpresa() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { permisos } = useAuth();
  const grupos = GRUPOS.filter(
    (g) => !("permiso" in g) || permisos.includes(g.permiso),
  );
  const tab = searchParams.get("tab");
  const activa: ParteId =
    grupos.flatMap((g) => [...g.partes]).find((p) => p.id === tab)?.id ??
    "marca";

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-3">
        <div className="bg-blue-100 p-2 rounded-lg">
          <Building className="h-6 w-6 text-blue-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Mi empresa</h1>
      </div>

      <div className="gap-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start">
        <nav
          aria-label="Configuración de la empresa"
          className="mb-4 grid grid-cols-2 gap-x-3 gap-y-4 rounded-xl bg-white p-3 shadow-sm lg:sticky lg:top-4 lg:mb-0 lg:grid-cols-1"
        >
          {grupos.map((g) => (
            <div key={g.nombre} role="group" aria-label={g.nombre}>
              <p className="px-2 pb-1 text-xs font-semibold text-gray-600">
                {g.nombre}
              </p>
              {g.partes.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-current={activa === p.id ? "page" : undefined}
                  onClick={() => setSearchParams({ tab: p.id })}
                  className={`block w-full rounded-lg px-2 py-1.5 text-left text-sm font-medium ${
                    activa === p.id
                      ? "bg-blue-100 text-blue-700"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {p.nombre}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="min-w-0">
          {activa === "marca" && <CompanyConfiguration />}
          {activa === "correos" && <CorreosDeLaEmpresa />}
          {activa === "usuarios" && <UserManagementPage />}
          {activa === "plan" && <PestanaPlan />}
          {activa === "formulario" && <FormularioWeb />}
          {activa === "guia" && <GuiaDeLaCasa />}
          {activa === "tarifario" && <TarifarioDeBoletas />}
          {activa === "conexiones" && <Conexiones />}
        </div>
      </div>
    </div>
  );
}
