import { Building } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import UserManagementPage from "../UserManagementPage";
import CompanyConfiguration from "./companyConfiguration/CompanyConfiguration";
import CorreosDeLaEmpresa from "./CorreosDeLaEmpresa";
import FormularioWeb from "./FormularioWeb";
import GuiaDeLaCasa from "./GuiaDeLaCasa";
import PestanaPlan from "./PestanaPlan";
import ConfiguracionDeFinanzas from "./ConfiguracionDeFinanzas";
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

const PESTANAS = [
  { id: "marca", nombre: "Marca" },
  { id: "correos", nombre: "Correos" },
  { id: "usuarios", nombre: "Usuarios" },
  { id: "plan", nombre: "Plan" },
  { id: "formulario", nombre: "Formulario web" },
  { id: "guia", nombre: "Guía de la casa" },
  // §9.79: «Finanzas» (el id sigue «tarifario», para los enlaces de antes).
  { id: "tarifario", nombre: "Finanzas" },
] as const;

type PestanaId = (typeof PESTANAS)[number]["id"];

export default function MiEmpresa() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { permisos } = useAuth();
  const conTarifario = permisos.includes("facturacion_ajustes");
  const pestanas = PESTANAS.filter((p) => p.id !== "tarifario" || conTarifario);
  const tab = searchParams.get("tab");
  const activa: PestanaId = pestanas.some((p) => p.id === tab)
    ? (tab as PestanaId)
    : "marca";

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-3">
        <div className="bg-blue-100 p-2 rounded-lg">
          <Building className="h-6 w-6 text-blue-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mi empresa</h1>
          <p className="text-gray-600">
            La marca, los correos, el equipo, el plan, el formulario web, la
            guía de la casa y las finanzas
          </p>
        </div>
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex gap-1 -mb-px overflow-x-auto">
          {pestanas.map((p) => (
            <button
              key={p.id}
              onClick={() => setSearchParams({ tab: p.id })}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                activa === p.id
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              {p.nombre}
            </button>
          ))}
        </nav>
      </div>

      {activa === "marca" && <CompanyConfiguration />}
      {activa === "correos" && <CorreosDeLaEmpresa />}
      {activa === "usuarios" && <UserManagementPage />}
      {activa === "plan" && <PestanaPlan />}
      {activa === "formulario" && <FormularioWeb />}
      {activa === "guia" && <GuiaDeLaCasa />}
      {activa === "tarifario" && <ConfiguracionDeFinanzas />}
    </div>
  );
}
