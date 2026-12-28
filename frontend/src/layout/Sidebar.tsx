import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import {
  FileText,
  Home,
  Users,
  ClipboardList,
  LibraryBig,
  Calendar,
  X,
  MessageCircle,
  MessagesSquare,
  Receipt,
  Contact,
  Truck,
  Armchair,
  Megaphone,
  Inbox,
  Lock,
  Radar,
  FileSpreadsheet,
  Landmark,
  Banknote,
  Calculator,
  ChevronDown,
  ChevronRight,
  Handshake,
  ClipboardCheck,
} from "lucide-react";
import {
  canAccessSection,
  Derecho,
  Permiso,
  SECTION_DERECHO,
  tieneDerecho,
  Section,
} from "../constants/permissions";
import { useAuth } from "../contexts/AuthContext";
import { getPorAtender } from "../services/conversaciones.service";

// EL MENÚ AGRUPADO (28-12-2026, doc 29 §7). Felipe: *"no sé bien cómo
// ordenar los módulos para que no sea una lista tan larga"*. Dashboard y
// Calendario, sueltos; lo demás, en tres grupos que se abren de a uno, y
// parte abierto el de la pantalla en que se está. Un grupo con una sola
// pantalla a la vista (por el cargo) no se dibuja: va la pantalla directo.
type Grupo = "Ventas" | "Operación" | "Finanzas";
const ICONO_DEL_GRUPO = {
  Ventas: Handshake,
  Operación: ClipboardCheck,
  Finanzas: Landmark,
};

interface SidebarProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { userRole, company, permisos } = useAuth();

  const canAccess = (section: string, permiso?: Permiso): boolean => {
    // Mientras el rol viene en camino NO se muestra nada (12-08). El
    // "mostrar todo por defecto" de antes le hacía ver a recepción, por
    // un parpadeo, Dashboard / Post-Venta / Catálogo / Logística; un
    // clic en esa ventana la dejaba en "Permisos Insuficientes". Y si la
    // consulta del rol falla, el menú se queda vacío en vez de mentir.
    if (!userRole) return false;
    // Los permisos por cargo de su empresa (doc 22, 05-11-2026).
    if (permiso) return permisos.includes(permiso);
    return canAccessSection(userRole, section as any, permisos);
  };

  // Los chats por atender (doc 28 §15 y §88). Se pregunta al abrir el
  // menú, no todo el tiempo.
  const { data: chats } = useQuery({
    queryKey: ["conversaciones", "por-atender"],
    queryFn: getPorAtender,
    enabled:
      isOpen &&
      canAccess("conversaciones") &&
      tieneDerecho(company, "conversaciones"),
    staleTime: 15_000,
    retry: false,
  });

  // PRECALENTADO POR CURSOR (12-08, hallazgo #2 de velocidad): al posar
  // el mouse sobre un botón, su pantalla se empieza a descargar; para
  // cuando llega el clic (~0,3 s después) ya está lista. Es el mismo
  // archivo que App.tsx carga perezoso — Vite no duplica nada, y si la
  // descarga falla no pasa nada: la pantalla baja normal al entrar.
  const navigationItems = [
    {
      name: "Dashboard",
      href: "/dashboard",
      icon: Home,
      section: "dashboard",
      precargar: () => import("../pages/dashboard/DashboardConPestanas.tsx"),
    },
    {
      name: "Calendario",
      href: "/calendar",
      icon: Calendar,
      section: "calendar",
      precargar: () => import("../pages/calendar/Calendar.tsx"),
    },
    {
      name: "Requerimientos",
      href: "/requests",
      icon: ClipboardList,
      section: "requests",
      grupo: "Ventas" as Grupo,
      precargar: () => import("../pages/RequestsPage"),
    },
    {
      name: "Cotizaciones",
      href: "/quotations",
      icon: FileText,
      section: "quotations",
      grupo: "Ventas" as Grupo,
      precargar: () => import("../pages/quotations/QuotationsPage"),
    },
    {
      // El embudo (05-09, doc 12): las consultas masivas con su brochure.
      name: "Consultas",
      href: "/consultas",
      icon: Inbox,
      section: "quotations",
      grupo: "Ventas" as Grupo,
      // Comparte sección con Cotizaciones (el cargo es el mismo) pero NO
      // el plan: el embudo con brochure automático entra con Opera y
      // Crece. Por eso el derecho va acá y no en SECTION_DERECHO, que
      // solo sabe de secciones (15-09-2026). Y su propio interruptor
      // (doc 22, 05-11-2026).
      derecho: "consultas" as Derecho,
      permiso: "consultas" as Permiso,
      precargar: () => import("../pages/consultas/ConsultasPage.tsx"),
    },
    {
      // La bandeja de Messenger e Instagram (doc 28, 21-12-2026).
      name: "Comunicaciones",
      href: "/conversaciones",
      icon: MessagesSquare,
      section: "conversaciones",
      grupo: "Ventas" as Grupo,
      precargar: () => import("../pages/conversaciones/ConversacionesPage.tsx"),
    },
    {
      name: "Clientes",
      href: "/clients",
      icon: Users,
      section: "clients",
      grupo: "Ventas" as Grupo,
      precargar: () => import("../pages/ClientsPage"),
    },
    {
      // Licitaciones y compras ágiles de Mercado Público (doc 17). Solo
      // administrador y solo con el derecho `oportunidades`.
      name: "Oportunidades",
      href: "/oportunidades",
      icon: Radar,
      section: "oportunidades",
      grupo: "Ventas" as Grupo,
      precargar: () => import("../pages/oportunidades/OportunidadesPage.tsx"),
    },
    {
      name: "Marketing",
      href: "/marketing",
      icon: Megaphone,
      section: "marketing",
      grupo: "Ventas" as Grupo,
      precargar: () => import("../pages/marketing/MarketingPage.tsx"),
    },
    {
      name: "Post‑Venta",
      href: "/post-venta",
      icon: Receipt,
      section: "payments",
      grupo: "Operación" as Grupo,
      precargar: () => import("../pages/postventa/PostVentaPage"),
    },
    {
      // 28-07 (pedido de Felipe): "Catálogo" describe mejor lo que hay
      // adentro, y el libro le queda mejor que la tuerca. La dirección
      // interna (/services) NO cambia para no romper enlaces guardados.
      name: "Catálogo",
      href: "/services",
      icon: LibraryBig,
      section: "services",
      grupo: "Operación" as Grupo,
      precargar: () => import("../pages/services"),
    },
    {
      // 15-08 (Felipe): Proveedores = lo que se COMPRA. La dirección
      // interna no cambia.
      name: "Proveedores",
      href: "/logistica",
      icon: Truck,
      section: "logistics",
      grupo: "Operación" as Grupo,
      precargar: () => import("../pages/logistica/LogisticaPage"),
    },
    {
      // Inventario = lo que YA es nuestro (mobiliario). Mismo permiso que
      // Proveedores: lo maneja operaciones.
      name: "Inventario",
      href: "/inventario",
      icon: Armchair,
      section: "logistics",
      grupo: "Operación" as Grupo,
      precargar: () => import("../pages/inventario/InventarioPage.tsx"),
    },
    {
      // Despues de Logistica (decision de Felipe, 14-08). Solo la ve
      // administrador: aca estan los datos bancarios de la gente.
      // 15-08: se llama "Personal". La dirección interna (/personas) NO
      // cambia — misma regla que Catálogo: no romper enlaces guardados.
      name: "Personal",
      href: "/personas",
      icon: Contact,
      section: "people",
      grupo: "Operación" as Grupo,
      precargar: () => import("../pages/personas/PersonasPage.tsx"),
    },
    {
      name: "Encuestas de Satisfacción",
      href: "/customer-satisfaction-survey",
      icon: MessageCircle,
      section: "customer_satisfaction_survey",
      grupo: "Operación" as Grupo,
      precargar: () => import("../pages/customerSatisfactionSurveys/index.tsx"),
    },
    {
      // Facturación (doc 19 §9.19 y §9.21): una sola entrada para las
      // boletas y los documentos, solo con el módulo propio `facturacion`,
      // justo debajo de Dashboard (Felipe, 06-11). La ve todo el que ve
      // boletas (recepción hacia arriba); adentro, cada cargo ve lo suyo.
      // §9.79 (Felipe, 09-12-2026): el módulo se llama «Finanzas»; desde el
      // 28-12-2026 Finanzas es el grupo, y esta entrada, Facturación.
      name: "Facturación",
      href: "/facturacion",
      icon: FileSpreadsheet,
      section: "boletas",
      grupo: "Finanzas" as Grupo,
      precargar: () => import("../pages/facturacion/FacturacionPage.tsx"),
    },
    {
      // La caja y las pulseras, que eran pestañas de Facturación.
      name: "Caja de recepción",
      href: "/caja",
      icon: Banknote,
      section: "caja",
      grupo: "Finanzas" as Grupo,
      precargar: () => import("../pages/facturacion/CajaPage.tsx"),
    },
    {
      // El resultado, la caja y el balance (doc 29): módulo propio.
      name: "Contabilidad",
      href: "/contabilidad",
      icon: Calculator,
      section: "contabilidad",
      grupo: "Finanzas" as Grupo,
      precargar: () => import("../pages/contabilidad/ContabilidadPage.tsx"),
    },
  ];

  type Item = (typeof navigationItems)[number];
  const { pathname } = useLocation();
  const esActual = (item: Item) =>
    pathname === item.href || pathname.startsWith(`${item.href}/`);
  const visibles = navigationItems.filter((item) =>
    canAccess(item.section, "permiso" in item ? item.permiso : undefined),
  );
  const grupoDe = (item: Item): Grupo | undefined =>
    "grupo" in item ? item.grupo : undefined;

  // Los renglones del menú, en el orden de la lista.
  const renglones: { grupo?: Grupo; items: Item[] }[] = [];
  for (const item of visibles) {
    const grupo = grupoDe(item);
    const suyo = grupo && renglones.find((r) => r.grupo === grupo);
    if (suyo) suyo.items.push(item);
    else renglones.push({ grupo, items: [item] });
  }
  for (const r of renglones) if (r.items.length === 1) r.grupo = undefined;

  // Sin elegir (undefined), el de la pantalla en que se está; al cerrar el
  // menú se olvida lo elegido.
  const [elegido, setElegido] = useState<Grupo | null | undefined>();
  useEffect(() => {
    if (!isOpen) setElegido(undefined);
  }, [isOpen]);
  const actual = visibles.find(esActual);
  const grupoAbierto =
    elegido === undefined ? actual && grupoDe(actual) : elegido;

  const porAtender = Boolean(chats?.por_atender) && (
    <span
      aria-label={`${String(chats?.por_atender)} por atender`}
      className="min-w-5 px-1.5 text-center text-xs font-bold rounded-full bg-amber-100 text-amber-800"
    >
      {chats?.por_atender}
    </span>
  );

  const enlace = (item: Item, dentro: boolean) => {
    const Icon = item.icon;
    // FUERA DEL PLAN (paso 3.2, 14-09-2026): el ítem se muestra CON CANDADO
    // en vez de esconderse. Ver lo que uno se está perdiendo es lo que hace
    // subir de plan; esconderlo solo deja al cliente sin saber que existe.
    // Al pinchar, la pantalla dice en qué plan está y lleva a /plans.
    const derecho =
      ("derecho" in item ? item.derecho : undefined) ??
      SECTION_DERECHO[item.section as Section];
    const conCandado = !tieneDerecho(company, derecho);
    const precargar = () => {
      if (!conCandado) item.precargar().catch(() => {});
    };
    return (
      <Link
        key={item.name}
        to={item.href}
        onClick={onClose}
        onMouseEnter={precargar}
        onFocus={precargar}
        aria-current={esActual(item) ? "page" : undefined}
        title={conCandado ? "No está incluido en tu plan" : undefined}
        className={`flex items-center space-x-3 py-2 pr-3 rounded-lg text-sm font-medium transition-colors duration-200 ${
          dentro ? "pl-11" : "pl-3"
        } ${
          conCandado
            ? "text-gray-400 hover:bg-gray-50"
            : esActual(item)
              ? "bg-blue-50 text-blue-700"
              : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
        }`}
      >
        {!dentro && <Icon size={20} />}
        <span className="flex-1">{item.name}</span>
        {item.section === "conversaciones" && porAtender}
        {conCandado && <Lock size={14} className="text-gray-400" />}
      </Link>
    );
  };

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <button
          className="fixed inset-0 bg-black bg-opacity-50 z-40"
          onClick={onClose}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onClose();
            }
          }}
          aria-label="Close sidebar"
        />
      )}

      {/* Sidebar */}
      <div
        className={`
        fixed top-0 left-0 z-50 w-64 bg-white shadow-lg h-screen overflow-y-auto
        transform transition-transform duration-300 ease-in-out
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
      `}
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center space-x-2">
              {/* 28-07 (pedido de Felipe): el MISMO logo de la landing
                  nueva, para coherencia visual en todo el producto. */}
              <svg
                width="34"
                height="34"
                viewBox="0 0 64 64"
                fill="none"
                aria-label="Eventia"
              >
                <path d="M8 11 H41 L32 21 H8 Z" fill="#1597E5" />
                <path d="M8 25 H35 L26 35 H8 Z" fill="#1597E5" />
                <path
                  d="M11 41 L22 53 L49 24"
                  stroke="#0B1F33"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="text-xl font-extrabold tracking-tight text-gray-900">
                Eventia
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-md hover:bg-gray-100"
            >
              <X size={20} />
            </button>
          </div>

          <nav className="space-y-2">
            {renglones.map((r) => {
              if (!r.grupo) return enlace(r.items[0], false);
              const { grupo, items } = r;
              const abierto = grupoAbierto === grupo;
              const Icon = ICONO_DEL_GRUPO[grupo];
              return (
                <div key={grupo}>
                  <button
                    type="button"
                    aria-expanded={abierto}
                    onClick={() => setElegido(abierto ? null : grupo)}
                    className="flex w-full items-center space-x-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                  >
                    <Icon size={20} />
                    <span className="flex-1 text-left">{grupo}</span>
                    {!abierto &&
                      items.some((x) => x.section === "conversaciones") &&
                      porAtender}
                    {abierto ? (
                      <ChevronDown size={16} />
                    ) : (
                      <ChevronRight size={16} />
                    )}
                  </button>
                  {abierto && (
                    <div className="mt-1 space-y-1">
                      {items.map((x) => enlace(x, true))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      </div>
    </>
  );
}
