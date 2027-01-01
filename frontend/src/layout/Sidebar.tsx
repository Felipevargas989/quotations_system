import { useEffect, useRef } from "react";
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
  Banknote,
  Calculator,
  Landmark,
  ReceiptText,
  Percent,
  Pin,
  PinOff,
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
import TuCuenta from "./TuCuenta";
import { useMenuQueSeRepliega } from "./useMenuQueSeRepliega";

// EL MENÚ FIJO CON TÍTULOS (28-12-2026, doc 29 §7). Felipe, sobre las listas
// que se abrían: *"lo encuentro como un poquito tosco… me gusta este que usa
// Aloha"*. En el computador queda siempre a la vista: títulos de sección y
// todas las pantallas a un clic. Si no alcanza el alto se desliza la lista; el
// logo y la cuenta quedan fijos. Parte replegado a puros íconos y se abre al
// acercar el mouse; las filas miden lo mismo en los dos tamaños, para que nada
// se corra bajo el puntero. En el celular se abre con las tres rayas, encima de la pantalla.
type Grupo = "Ventas" | "Operación" | "Finanzas";

const CADA_MINUTO = 60_000;
const esComputador = () =>
  window.matchMedia?.("(min-width: 1024px)").matches ?? false;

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

  const menu = useMenuQueSeRepliega();
  const { chico, encima, fijo } = menu;
  const alElegir = () => {
    onClose();
    menu.replegar();
  };

  // Los chats por atender (doc 28 §15 y §88). En el computador el menú está
  // siempre a la vista: se pregunta cada minuto, con la pestaña en uso.
  const { data: chats } = useQuery({
    queryKey: ["conversaciones", "por-atender"],
    queryFn: getPorAtender,
    enabled:
      (isOpen || esComputador()) &&
      canAccess("conversaciones") &&
      tieneDerecho(company, "conversaciones"),
    staleTime: 15_000,
    refetchInterval: CADA_MINUTO,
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
      name: "Encuestas",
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
      // 28-12-2026 Finanzas es la sección, y esta entrada, Facturación.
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
      // Cada movimiento del banco con su documento (doc 29 §8).
      name: "Banco",
      href: "/banco",
      icon: Landmark,
      section: "contabilidad",
      grupo: "Finanzas" as Grupo,
      precargar: () => import("../pages/banco/BancoPage.tsx"),
    },
    {
      name: "Facturas recibidas",
      href: "/facturas-recibidas",
      icon: ReceiptText,
      section: "contabilidad",
      grupo: "Finanzas" as Grupo,
      precargar: () => import("../pages/banco/FacturasRecibidasPage.tsx"),
    },
    {
      // El F29 de cada mes (doc 29 §9).
      name: "Impuestos",
      href: "/impuestos",
      icon: Percent,
      section: "contabilidad",
      grupo: "Finanzas" as Grupo,
      precargar: () => import("../pages/impuestos/ImpuestosPage.tsx"),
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

  // Las secciones, en el orden de la lista. Lo sin grupo va arriba.
  const secciones: { grupo?: Grupo; items: Item[] }[] = [];
  for (const item of visibles) {
    const grupo = grupoDe(item);
    const suya = secciones.find((r) => r.grupo === grupo);
    if (suya) suya.items.push(item);
    else secciones.push({ grupo, items: [item] });
  }

  // La pantalla en que se está, a la vista aunque quede al fondo de la lista.
  const lista = useRef<HTMLElement>(null);
  const hayMenu = visibles.length > 0;
  useEffect(() => {
    lista.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [pathname, isOpen, hayMenu]);

  const porAtender = Boolean(chats?.por_atender) && (
    <span
      aria-label={`${String(chats?.por_atender)} por atender`}
      className={`min-w-5 px-1.5 text-center text-xs font-bold rounded-full bg-amber-100 text-amber-800 ${chico ? "lg:absolute lg:-right-0.5 lg:-top-0.5 lg:min-w-4 lg:px-1 lg:text-[10px]" : ""}`}
    >
      {chats?.por_atender}
    </span>
  );

  const enlace = (item: Item) => {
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
        onClick={alElegir}
        onMouseEnter={precargar}
        onFocus={precargar}
        aria-current={esActual(item) ? "page" : undefined}
        title={
          conCandado ? `${item.name}: no está incluido en tu plan` : undefined
        }
        className={`relative flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium lg:h-8 lg:px-3.5 ${
          esActual(item)
            ? "bg-white text-blue-700 shadow-sm ring-1 ring-gray-200"
            : conCandado
              ? "text-gray-500 hover:bg-gray-200/70"
              : "text-gray-800 hover:bg-gray-200/70 hover:text-gray-900"
        }`}
      >
        <Icon size={18} className="shrink-0" />
        <span className={`flex-1 truncate ${chico ? "lg:sr-only" : ""}`}>
          {item.name}
        </span>
        {item.section === "conversaciones" && porAtender}
        {conCandado && (
          <Lock
            size={14}
            className={`shrink-0 text-gray-500 ${chico ? "lg:hidden" : ""}`}
          />
        )}
      </Link>
    );
  };

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <button
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={onClose}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onClose();
            }
          }}
          aria-label="Cerrar el menú"
        />
      )}

      {/* El lugar que ocupa el menú en el computador: abierto con el mouse
          no crece, así la pantalla no se mueve. */}
      <div
        className={`lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:shrink-0 lg:self-start ${fijo ? "lg:w-60" : "lg:w-16"}`}
      >
        <aside
          ref={menu.caja}
          aria-label="Menú"
          onPointerEnter={menu.alEntrar}
          onPointerLeave={menu.alSalir}
          className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-gray-100 transition-transform duration-300 ease-in-out lg:visible lg:absolute lg:translate-x-0 lg:transition-[width] lg:duration-150 ${
            chico ? "lg:w-16" : "lg:w-60"
          } ${encima ? "lg:shadow-xl" : ""} ${isOpen ? "translate-x-0" : "invisible -translate-x-full"}`}
        >
          <div className="relative flex h-16 shrink-0 items-center gap-2 px-4">
            <span className="flex flex-1 items-center gap-2">
              {/* 28-07 (pedido de Felipe): el MISMO logo de la landing
                nueva, para coherencia visual en todo el producto. */}
              <svg
                width="30"
                height="30"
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
              <span
                className={`text-xl font-extrabold tracking-tight text-gray-900 ${chico ? "lg:hidden" : ""}`}
              >
                Eventia
              </span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar el menú"
              className="rounded-md p-2 hover:bg-gray-200 lg:hidden"
            >
              <X size={20} />
            </button>
            <button
              type="button"
              onClick={menu.cambiarFijo}
              aria-pressed={fijo}
              aria-label="Dejar el menú fijo"
              title={fijo ? "Que se repliegue solo" : "Dejar el menú fijo"}
              className={`hidden rounded-md p-2 text-gray-600 hover:bg-gray-200 hover:text-gray-900 ${chico ? "" : "lg:block"}`}
            >
              {fijo ? <PinOff size={18} /> : <Pin size={18} />}
            </button>
            {/* Sin mouse (tableta o teclado), se abre desde el logo. */}
            {chico && (
              <button
                type="button"
                onClick={menu.abrir}
                aria-label="Abrir el menú completo"
                className="absolute inset-y-2 left-2 hidden w-12 rounded-lg hover:bg-gray-200/70 lg:block"
              />
            )}
          </div>

          <nav
            ref={lista}
            aria-label="Pantallas"
            className={`min-h-0 flex-1 scroll-py-3 overflow-y-auto overscroll-contain px-2 pb-3 pt-0.5 ${chico ? "lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden" : ""}`}
          >
            {secciones.map(({ grupo, items }) => (
              <div key={grupo ?? "inicio"} role="group" aria-label={grupo}>
                {grupo && (
                  <p className="relative px-3 pb-1 pt-4 text-xs text-gray-600">
                    <span className={chico ? "lg:invisible" : ""}>{grupo}</span>
                    {chico && (
                      <span className="absolute inset-x-2 top-5 hidden border-t border-gray-300 lg:block" />
                    )}
                  </p>
                )}
                <div className="space-y-0.5">{items.map(enlace)}</div>
              </div>
            ))}
          </nav>

          <TuCuenta chico={chico} alNavegar={alElegir} />
        </aside>
      </div>
    </>
  );
}
