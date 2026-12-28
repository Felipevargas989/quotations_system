import { useNavigate } from "react-router-dom";
import { Building, ChevronsUpDown, Cog, LogOut } from "lucide-react";
import MenuDeAcciones from "../components/MenuDeAcciones";
import { canAccessSection } from "../constants/permissions";
import { useAuth } from "../contexts/AuthContext";

// TU CUENTA, al pie del menú (28-12-2026, doc 29 §7). Antes iba en una barra
// arriba, que en el computador ya no existe: cada pantalla ganó ese alto.

const iniciales = (nombre: string) =>
  nombre
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

const precargar = () => {
  import("../pages/configuration/ConfigurationPage").catch(() => {});
  import("../pages/configuration/MiEmpresa.tsx").catch(() => {});
};

export default function TuCuenta({
  chico,
  alNavegar,
}: {
  /** Menú achicado: solo las iniciales. */
  readonly chico: boolean;
  readonly alNavegar: () => void;
}) {
  const { userName, user, userRole, permisos, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const nombre = userName || user.email || "";
  // Mientras el cargo viene en camino no se ofrece nada (12-08).
  const puede = (seccion: "configuration" | "company_configuration") =>
    !!userRole && canAccessSection(userRole, seccion, permisos);
  const ir = (ruta: string) => () => {
    alNavegar();
    navigate(ruta);
  };
  const salir = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error("Error during sign out:", error);
    }
    navigate("/login");
  };

  return (
    <div
      className="border-t border-gray-200 p-2 lg:pl-1"
      title={user.email}
      onMouseEnter={precargar}
    >
      <MenuDeAcciones
        abre="arriba"
        tono="plano"
        aTodoElAncho
        etiqueta={`Tu cuenta: ${nombre}`}
        boton={
          <>
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 ${chico ? "lg:mx-auto" : ""}`}
            >
              {iniciales(nombre)}
            </span>
            <span
              className={`min-w-0 flex-1 pl-1 text-left leading-tight ${chico ? "lg:hidden" : ""}`}
            >
              <span className="block truncate text-sm font-medium text-gray-900">
                {nombre}
              </span>
              {userRole && (
                <span className="block text-xs font-normal capitalize text-gray-600">
                  {userRole}
                </span>
              )}
            </span>
            <ChevronsUpDown
              size={16}
              className={`shrink-0 text-gray-500 ${chico ? "lg:hidden" : ""}`}
            />
          </>
        }
        acciones={[
          ...(puede("configuration")
            ? [
                {
                  texto: "Mi cuenta",
                  icono: <Cog size={16} />,
                  alElegir: ir("/configuration"),
                },
              ]
            : []),
          ...(puede("company_configuration")
            ? [
                {
                  texto: "Mi empresa",
                  icono: <Building size={16} />,
                  alElegir: ir("/company-configuration"),
                },
              ]
            : []),
          {
            texto: "Cerrar sesión",
            icono: <LogOut size={16} />,
            alElegir: salir,
          },
        ]}
      />
    </div>
  );
}
