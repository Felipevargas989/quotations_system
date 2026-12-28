import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import {
  Calendar,
  AlertCircle,
  Sparkles,
  MessageCircle,
  Menu,
} from "lucide-react";
import Sidebar from "./Sidebar";
import PageSkeleton from "../components/PageSkeleton";
import BeliaVentanilla from "../components/belia/BeliaVentanilla";

// ¿Estamos en el LABORATORIO? (la base espejo, no producción). El
// letrero evita para siempre confundir ambientes: acá se puede romper
// todo; en producción no. (28-07: Felipe entró al lab sin querer.)
const ES_LABORATORIO = String(import.meta.env.VITE_SUPABASE_URL || "").includes(
  "uonjtbyoxawxvhuikbgx",
);

export default function Layout() {
  const { user, loading, company } = useAuth();

  // Cuántos días le quedan de prueba (paso 3.2, 14-09-2026). El día del
  // vencimiento cuenta como cero: esa mañana el reloj la bloquea.
  const diasDePrueba = (() => {
    if (!company?.prueba_vence) return null;
    const faltan = new Date(company.prueba_vence).getTime() - Date.now();
    return Math.max(0, Math.ceil(faltan / (24 * 60 * 60 * 1000)));
  })();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login");
    }
  }, [user, navigate, loading]);

  const handleUpgradeClick = () => {
    navigate("/plans");
  };

  const handleSalesClick = () => {
    window.open(
      "https://api.whatsapp.com/send/?phone=%2B56940589151&text&type=phone_number&app_absent=0&message=Hola, quiero hablar con ventas",
    );
  };

  if (loading) {
    // Misma textura que toda espera del sistema (PageSkeleton, 28-07).
    return <PageSkeleton />;
  }

  if (!user) {
    return null;
  }

  return (
    <>
      <div className="min-h-screen bg-gray-50 flex">
        {/* Sidebar */}
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* `min-w-0`: una tabla ancha se desliza adentro, no empuja el menú. */}
        <div className="flex min-w-0 flex-1 flex-col">
          {ES_LABORATORIO && (
            <div className="bg-amber-400 text-amber-950 text-center text-xs font-bold py-1 tracking-wide">
              🧪 LABORATORIO — copia de prueba: lo que hagas aquí NO afecta el
              sistema real
            </div>
          )}

          {/* En el celular, las tres rayas; en el computador el menú está fijo
              y esta barra no existe (28-12-2026, doc 29 §7). */}
          <div className="flex h-14 items-center border-b bg-white px-4 shadow-sm lg:hidden">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir el menú"
              className="-ml-2 rounded-md p-2 text-gray-700 hover:bg-gray-100 hover:text-gray-900"
            >
              <Menu size={24} />
            </button>
          </div>

          {/* Free Trial Banner */}
          {/* SE LE ACABÓ LA PRUEBA Y NO CONTRATÓ (paso 3.2, 14-09-2026).
              El motor ya le cierra todo salvo su perfil, Configuración y
              Planes; acá se le dice por qué, en vez de dejarlo chocando
              con avisos sueltos en cada pantalla. Lo importante del
              texto: sus datos siguen ahí. Nadie borra nada al bloquear. */}
          {company && company.estado_plan === "bloqueado" && (
            <div className="bg-red-600">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-center">
                  <AlertCircle className="h-5 w-5 text-white flex-shrink-0" />
                  <p className="text-white text-sm font-medium">
                    Tu prueba gratis terminó. Elige un plan para volver a
                    entrar: tus cotizaciones y tus clientes están guardados.
                  </p>
                  <button
                    onClick={handleUpgradeClick}
                    className="rounded-lg bg-white px-3 py-1 text-sm font-semibold text-red-700 hover:bg-red-50"
                  >
                    Ver los planes
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EL BANNER DE LA PRUEBA (paso 3.2, 14-09-2026). Antes miraba
              `is_premium`, que nadie vencía nunca: una empresa quedaba
              "en prueba" para siempre. Ahora mira el estado real del plan
              y dice cuántos días quedan, porque a los 7 el reloj de las
              11:00 la deja bloqueada. `is_premium` sigue en la base y se
              retira cuando ya nadie lo lea. */}
          {company && company.estado_plan === "prueba" && (
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 border-b border-blue-700">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col items-center justify-center py-3 gap-2">
                  {/* First Row - Free Trial Text */}
                  <div className="flex items-center space-x-2">
                    <AlertCircle className="h-5 w-5 text-white flex-shrink-0" />
                    <p className="text-white text-sm font-medium">
                      {diasDePrueba === null
                        ? "Estás en el período de prueba gratuito de 7 días."
                        : diasDePrueba > 0
                          ? `Te ${diasDePrueba === 1 ? "queda 1 día" : `quedan ${diasDePrueba} días`} de prueba gratis.`
                          : "Tu prueba gratis termina hoy."}
                    </p>
                  </div>

                  {/* Second Row - Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4">
                    <button
                      onClick={handleUpgradeClick}
                      className="flex flex-col items-center gap-2 text-white hover:scale-105 transition-transform duration-200"
                    >
                      <div className="flex items-center gap-2">
                        <Sparkles size={18} className="flex-shrink-0" />
                        <span className="text-sm font-semibold underline">
                          Contrata el plan profesional de Eventia
                        </span>
                      </div>
                      <p className="text-xs text-blue-100 text-center max-w-md">
                        Accede a todas las funcionalidades sin límites
                      </p>
                    </button>
                    <span className="hidden sm:inline text-white text-sm">
                      |
                    </span>
                    <a
                      href="https://calendly.com/hola-eventi-app/30min"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col items-center gap-2 text-white hover:scale-105 transition-transform duration-200"
                    >
                      <div className="flex items-center gap-2">
                        <Calendar size={18} className="flex-shrink-0" />
                        <span className="text-sm font-semibold underline">
                          ¿Quieres una demo gratuita? Agéndala aquí
                        </span>
                      </div>
                      <p className="text-xs text-blue-100 text-center max-w-md">
                        Te enseñamos cómo funciona Eventia y te resolvemos
                        cualquier posible duda
                      </p>
                    </a>
                    <span className="hidden sm:inline text-white text-sm">
                      |
                    </span>
                    <button
                      onClick={handleSalesClick}
                      className="flex flex-col items-center gap-2 text-white hover:scale-105 transition-transform duration-200"
                    >
                      <div className="flex items-center gap-2">
                        <MessageCircle size={18} className="flex-shrink-0" />
                        <span className="text-sm font-semibold underline">
                          Hablar con ventas
                        </span>
                      </div>
                      <p className="text-xs text-blue-100 text-center max-w-md">
                        Contacta directamente con nuestro equipo de ventas
                      </p>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Main content */}
          {/* pb-28: el botón de BelIA flota abajo a la derecha (bottom-6,
              ~4 rem); con este espacio, la última fila de cualquier lista
              queda arriba de él y no debajo (Felipe, 10-11-2026: «BelIA me
              molesta para pinchar los detalles»). */}
          <main className="flex-1 pt-6 pb-28 px-4 sm:px-6 lg:px-8">
            <Outlet />
          </main>
        </div>

        {/* BelIA, la asistente con IA (doc 20): de vendedor para arriba, en
            la empresa con el módulo propio. Ella misma decide si se muestra. */}
        <BeliaVentanilla />
      </div>
    </>
  );
}
