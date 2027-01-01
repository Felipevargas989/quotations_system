import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ToastHost } from "./components/toast/Toast";
import Layout from "./layout/Layout.tsx";
import PermissionGuard from "./components/PermissionGuard";
import { esLinkDeTurnos, initGA } from "./lib/analytics.ts";
import { usePageViews } from "./hooks/usePageViews.ts";

// CARGA POR PARTES (Fase 3, 28-07). Antes TODAS las pantallas viajaban
// en un solo archivo de 1,7 MB que el navegador descargaba entero al
// entrar, aunque el usuario solo mirara la portada. Ahora:
//
//  - Lo que se ve primero (landing, login, recuperar contraseña) va en
//    el paquete inicial, para que la primera pintura sea inmediata.
//  - Cada pantalla del sistema se descarga LA PRIMERA VEZ que se
//    visita (lazy). Las visitas siguientes salen del caché.
//
// Regla para pantallas nuevas: si vive detrás del login, va lazy.
import PageSkeleton from "./components/PageSkeleton";
import SiYaEntro from "./components/SiYaEntro";
import LandingPage from "./pages/landingPage/LandingPage.tsx";
import LoginPage from "./pages/LoginPage.tsx";
import RegisterPage from "./pages/landingPage/RegisterPage.tsx";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage.tsx";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage.tsx";

// PERCEPCIÓN DE CARGA (28-07): las piezas más usadas se PRECARGAN en
// segundo plano apenas la app abre (ver useEffect en App) — así el
// "Cargando..." entre pantallas casi nunca aparece. Los import quedan
// en funciones nombradas para poder dispararlos anticipadamente.
const importDashboard = () =>
  import("./pages/dashboard/DashboardConPestanas.tsx");
const importRequests = () => import("./pages/RequestsPage");
const importQuotations = () => import("./pages/quotations/QuotationsPage");
const importQuotationForm = () => import("./pages/quotations/QuotationForm");
const importClients = () => import("./pages/ClientsPage");
const importPostVenta = () => import("./pages/postventa/PostVentaPage");
const importLogistica = () => import("./pages/logistica/LogisticaPage");
const importPersonas = () => import("./pages/personas/PersonasPage");
const importMarketing = () => import("./pages/marketing/MarketingPage");
const OportunidadesPage = lazy(
  () => import("./pages/oportunidades/OportunidadesPage"),
);
const FacturacionPage = lazy(
  () => import("./pages/facturacion/FacturacionPage"),
);
const CajaPage = lazy(() => import("./pages/facturacion/CajaPage"));
const CompetidorPage = lazy(
  () => import("./pages/oportunidades/CompetidorPage"),
);
const OportunidadFichaPage = lazy(
  () => import("./pages/oportunidades/OportunidadFichaPage"),
);
const CampanaFichaPage = lazy(
  () => import("./pages/marketing/CampanaFichaPage"),
);
const importPersonaFicha = () => import("./pages/personas/PersonaFichaPage");
const PersonaFichaPage = lazy(importPersonaFicha);
const importInventario = () => import("./pages/inventario/InventarioPage");
const importServices = () => import("./pages/services");
const importCalendar = () => import("./pages/calendar/Calendar.tsx");

const DashboardPage = lazy(importDashboard);
const RequestsPage = lazy(importRequests);
const QuotationsPage = lazy(importQuotations);
const QuotationForm = lazy(importQuotationForm);
const ClientsPage = lazy(importClients);
const ClientDetailPage = lazy(() => import("./pages/ClientDetailPage"));
// Ficha del negocio (04-08): la página propia de cada cotización.
const NegocioPage = lazy(() => import("./pages/quotations/NegocioPage"));
const BancoPage = lazy(() => import("./pages/banco/BancoPage"));
const FacturasRecibidasPage = lazy(
  () => import("./pages/banco/FacturasRecibidasPage"),
);
const ImpuestosPage = lazy(() => import("./pages/impuestos/ImpuestosPage"));
const ContabilidadPage = lazy(
  () => import("./pages/contabilidad/ContabilidadPage"),
);
const ConversacionesPage = lazy(
  () => import("./pages/conversaciones/ConversacionesPage"),
);
const ConsultasPage = lazy(() => import("./pages/consultas/ConsultasPage"));
const PostVentaPage = lazy(importPostVenta);
const LogisticaPage = lazy(importLogistica);
const PersonasPage = lazy(importPersonas);
const MarketingPage = lazy(importMarketing);
const InventarioPage = lazy(importInventario);
// Usuarios y la marca viven dentro de Mi empresa desde el 18-09; la
// ruta vieja /admin/users redirige a su pestaña.
const MiEmpresa = lazy(() => import("./pages/configuration/MiEmpresa.tsx"));
// Las páginas legales (18-09): públicas y rara vez visitadas → perezosas.
const Terminos = lazy(() => import("./pages/legal/Terminos"));
const Privacidad = lazy(() => import("./pages/legal/Privacidad"));
const SuperAdminPage = lazy(() => import("./pages/superAdmin/Index.tsx"));
const ServicesPage = lazy(() =>
  importServices().then((m) => ({ default: m.ServicesPage })),
);
const ConfigurationPage = lazy(
  () => import("./pages/configuration/ConfigurationPage"),
);
const Calendar = lazy(importCalendar);
const Plans = lazy(() => import("./pages/plans/Plans.tsx"));
const ConfirmationPage = lazy(
  () => import("./pages/plans/ConfirmationPage.tsx"),
);
const CreateQuotationPublic = lazy(
  () => import("./pages/quotations/CreateQuotationPublic.tsx"),
);
const CustomerSatisfactionSurveyPublicPage = lazy(
  () => import("./pages/customerSatisfactionSurveys/PublicSurvey.tsx"),
);
// Portal del cliente (Fase 2a): página pública por enlace secreto.
const PortalPage = lazy(() => import("./pages/portal/PortalPage.tsx"));
// La página pública del convenio del cliente (doc 24).
const ConvenioPublicoPage = lazy(
  () => import("./pages/portal/ConvenioPublicoPage.tsx"),
);
// El link personal para confirmar turnos (doc 10 §27).
const MisTurnosPage = lazy(() => import("./pages/portal/MisTurnosPage.tsx"));
// La hoja que imprime el navegador invisible del motor (doc 13).
const ImprimirCotizacion = lazy(
  () => import("./pages/quotations/ImprimirCotizacion.tsx"),
);
const CustomerSatisfactionSurveysPage = lazy(
  () => import("./pages/customerSatisfactionSurveys/index.tsx"),
);
const TemplateView = lazy(
  () =>
    import("./pages/customerSatisfactionSurveys/components/TemplateView.tsx"),
);
const AnswersView = lazy(
  () =>
    import("./pages/customerSatisfactionSurveys/components/AnswersView.tsx"),
);

// Lo que se ve el instante entre pedir una pantalla y que llegue.
// PERCEPCIÓN DE CARGA (28-07): antes era un círculo girando y los
// esqueletos de datos eran grises — DOS texturas = el ojo contaba dos
// esperas. Ahora todo el "preparando" es UNA sola textura de esqueleto.
const PageLoader = () => <PageSkeleton />;

function RastreadorDeRutas() {
  usePageViews();
  return null;
}

function App() {
  // Initialize Google Analytics
  useEffect(() => {
    initGA();
  }, []);

  // PERCEPCIÓN DE CARGA (28-07): precarga silenciosa de las pantallas
  // más usadas cuando el navegador está desocupado — navegar después
  // es instantáneo (la pieza ya está). Si algo falla, no pasa nada:
  // la pantalla se descarga normal al visitarla.
  useEffect(() => {
    // Quien abre su link de turnos no usa el sistema: no se le gastan datos.
    if (esLinkDeTurnos()) return;
    const precargar = () => {
      [
        importDashboard,
        importQuotations,
        importPostVenta,
        importLogistica,
        importPersonas,
        importClients,
        importQuotationForm,
        importServices,
        importCalendar,
        importRequests,
      ].forEach((imp) => {
        imp().catch(() => {});
      });
    };
    const t = window.setTimeout(precargar, 2500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <AuthProvider>
      <Router>
        {/* Contador por rutas (10-08): estaba escrito pero desenchufado.
            Vive dentro del Router y no dibuja nada. */}
        <RastreadorDeRutas />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Las dos puertas: quien llega con la sesión iniciada pasa
                derecho adentro (Felipe, 09-11-2026; ver SiYaEntro). */}
            <Route
              path="/"
              element={
                <SiYaEntro>
                  <LandingPage />
                </SiYaEntro>
              }
            />
            <Route
              path="/login"
              element={
                <SiYaEntro>
                  <LoginPage />
                </SiYaEntro>
              }
            />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/terminos" element={<Terminos />} />
            <Route path="/privacidad" element={<Privacidad />} />
            {/* TODO: add authentication */}
            <Route path="/superAdminqweasdzxc" element={<SuperAdminPage />} />
            <Route
              path="/public-quotation/:company_id"
              element={<CreateQuotationPublic />}
            />

            {/* Customer Satisfaction Survey */}
            <Route
              path="/customer-satisfaction-survey/:companyId/:quotationId"
              element={<CustomerSatisfactionSurveyPublicPage />}
            />

            {/* Portal del cliente (enlace secreto, sin clave) */}
            <Route path="/portal/:token" element={<PortalPage />} />

            {/* El convenio del cliente: enlace personal, sin clave (doc 24) */}
            <Route path="/convenio/:token" element={<ConvenioPublicoPage />} />

            {/* Confirmar turnos: link personal y corto (doc 10 §27) */}
            <Route path="/t/:codigo" element={<MisTurnosPage />} />

            {/* La hoja del PDF (token firmado de corta vida, doc 13) */}
            <Route path="/imprimir/:token" element={<ImprimirCotizacion />} />

            <Route path="/" element={<Layout />}>
              {/* Dashboard - Admin only */}
              <Route
                path="dashboard"
                element={
                  <PermissionGuard section="dashboard">
                    <DashboardPage />
                  </PermissionGuard>
                }
              />

              {/* Requests - All roles */}
              <Route
                path="requests"
                element={
                  <PermissionGuard section="requests">
                    <RequestsPage />
                  </PermissionGuard>
                }
              />

              {/* Quotations - Vendedor, Operaciones, Admin */}
              <Route
                path="quotations"
                element={
                  <PermissionGuard section="quotations">
                    <QuotationsPage />
                  </PermissionGuard>
                }
              />

              {/* El embudo de consultas (05-09, doc 12): la bandeja de
                  las consultas masivas y la configuración del embudo. */}
              <Route
                path="consultas"
                element={
                  <PermissionGuard
                    section="quotations"
                    permiso="consultas"
                    derecho="consultas"
                  >
                    <ConsultasPage />
                  </PermissionGuard>
                }
              />

              {/* El resultado, la caja y el balance (doc 29). */}
              <Route
                path="contabilidad"
                element={
                  <PermissionGuard
                    section="contabilidad"
                    derecho="contabilidad"
                  >
                    <ContabilidadPage />
                  </PermissionGuard>
                }
              />

              {/* El banco y lo que nos facturan (doc 29 §8). */}
              <Route
                path="banco"
                element={
                  <PermissionGuard
                    section="contabilidad"
                    derecho="contabilidad"
                  >
                    <BancoPage />
                  </PermissionGuard>
                }
              />
              <Route
                path="facturas-recibidas"
                element={
                  <PermissionGuard
                    section="contabilidad"
                    derecho="contabilidad"
                  >
                    <FacturasRecibidasPage />
                  </PermissionGuard>
                }
              />

              {/* El F29 de cada mes (doc 29 §9). */}
              <Route
                path="impuestos"
                element={
                  <PermissionGuard
                    section="contabilidad"
                    derecho="contabilidad"
                  >
                    <ImpuestosPage />
                  </PermissionGuard>
                }
              />

              {/* La bandeja de Messenger e Instagram (doc 28). */}
              <Route
                path="conversaciones"
                element={
                  <PermissionGuard
                    section="conversaciones"
                    derecho="conversaciones"
                  >
                    <ConversacionesPage />
                  </PermissionGuard>
                }
              />

              {/* Ficha del negocio (04-08): página propia por cotización */}
              <Route
                path="negocio/:id"
                element={
                  <PermissionGuard section="quotations">
                    <NegocioPage />
                  </PermissionGuard>
                }
              />

              {/* El COTIZADOR pide quotations_edit, no quotations
                  (12-08): recepción ve el tablero y la ficha, pero acá
                  se cambian ítems y descuentos. Si escribe la dirección
                  a mano, la pantalla la rebota. */}
              <Route
                path="quotation-form"
                element={
                  <PermissionGuard section="quotations_edit">
                    <QuotationForm />
                  </PermissionGuard>
                }
              />

              {/* Edit Quotation Form (with ID) */}
              <Route
                path="quotation-form/:id"
                element={
                  <PermissionGuard section="quotations_edit">
                    <QuotationForm />
                  </PermissionGuard>
                }
              />

              {/* Clients - All roles */}
              <Route
                path="clients"
                element={
                  <PermissionGuard section="clients">
                    <ClientsPage />
                  </PermissionGuard>
                }
              />

              {/* Ficha 360° del cliente (Clientes 2.0) */}
              <Route
                path="clients/:id"
                element={
                  <PermissionGuard section="clients">
                    <ClientDetailPage />
                  </PermissionGuard>
                }
              />

              {/* Post-Venta (nueva vista de pagos centrada en el evento) */}
              <Route
                path="post-venta"
                element={
                  <PermissionGuard section="payments" derecho="post_venta">
                    <PostVentaPage />
                  </PermissionGuard>
                }
              />
              {/* Ficha del evento como página propia (03-08) */}
              <Route
                path="post-venta/:id"
                element={
                  <PermissionGuard section="payments" derecho="post_venta">
                    <PostVentaPage />
                  </PermissionGuard>
                }
              />

              {/* Usuarios vive en Mi empresa (18-09); la ruta vieja
                  sigue funcionando para los marcadores. */}
              <Route
                path="admin/users"
                element={
                  <Navigate to="/company-configuration?tab=usuarios" replace />
                }
              />

              {/* Services - Admin */}
              <Route
                path="services"
                element={
                  <PermissionGuard section="services">
                    <ServicesPage />
                  </PermissionGuard>
                }
              />

              {/* Logística - Operaciones, Admin */}
              <Route
                path="logistica"
                element={
                  <PermissionGuard section="logistics" derecho="logistica">
                    <LogisticaPage />
                  </PermissionGuard>
                }
              />

              {/* Inventario (15-08): el mobiliario, separado de Proveedores.
                  Mismo permiso que logística. */}
              <Route
                path="inventario"
                element={
                  <PermissionGuard section="logistics" derecho="logistica">
                    <InventarioPage />
                  </PermissionGuard>
                }
              />

              {/* Personas - solo administrador: ahi viven los RUT y las
                  cuentas bancarias de toda la gente que trabaja. */}
              <Route
                path="personas"
                element={
                  <PermissionGuard section="people" derecho="personal">
                    <PersonasPage />
                  </PermissionGuard>
                }
              />
              {/* Marketing - solo administrador: campañas a toda la
                  cartera (doc 11, 25-08). */}
              <Route
                path="marketing"
                element={
                  <PermissionGuard section="marketing" derecho="marketing">
                    <MarketingPage />
                  </PermissionGuard>
                }
              />
              {/* Oportunidades - solo administrador y solo con el
                  derecho: licitaciones y compras ágiles (doc 17). */}
              {/* Facturación (doc 19 §9.19): una sola sección para las
                  boletas y los documentos; entra todo el que ve boletas, y
                  adentro cada cargo ve sus pestañas. /boletas lleva acá. */}
              <Route
                path="facturacion"
                element={
                  <PermissionGuard section="boletas" derecho="facturacion">
                    <FacturacionPage />
                  </PermissionGuard>
                }
              />
              <Route
                path="caja"
                element={
                  <PermissionGuard section="caja" derecho="facturacion">
                    <CajaPage />
                  </PermissionGuard>
                }
              />
              <Route
                path="boletas"
                element={<Navigate to="/facturacion" replace />}
              />
              <Route
                path="oportunidades"
                element={
                  <PermissionGuard
                    section="oportunidades"
                    derecho="oportunidades"
                  >
                    <OportunidadesPage />
                  </PermissionGuard>
                }
              />
              <Route
                path="oportunidades/:id"
                element={
                  <PermissionGuard
                    section="oportunidades"
                    derecho="oportunidades"
                  >
                    <OportunidadFichaPage />
                  </PermissionGuard>
                }
              />
              {/* La ficha de un competidor: lo que ganó en las regiones
                  de la empresa (doc 17 §5.3, sprint 2). */}
              <Route
                path="oportunidades/competidores/:rut"
                element={
                  <PermissionGuard
                    section="oportunidades"
                    derecho="oportunidades"
                  >
                    <CompetidorPage />
                  </PermissionGuard>
                }
              />
              {/* La ficha de una campaña: KPIs, destinatarios con
                  sellos y el correo tal como salió (26-08). */}
              <Route
                path="marketing/campana/:id"
                element={
                  <PermissionGuard section="marketing" derecho="marketing">
                    <CampanaFichaPage />
                  </PermissionGuard>
                }
              />
              {/* La ficha de una persona vive en su propia dirección
                  (15-08): el formulario dejó de caber en una ventanita
                  y ahora lleva además su calendario. */}
              <Route
                path="personas/:id"
                element={
                  <PermissionGuard section="people" derecho="personal">
                    <PersonaFichaPage />
                  </PermissionGuard>
                }
              />

              {/* Configuration - All roles */}
              <Route
                path="configuration"
                element={
                  <PermissionGuard section="configuration">
                    <ConfigurationPage />
                  </PermissionGuard>
                }
              />
              <Route
                path="company-configuration"
                element={
                  <PermissionGuard section="company_configuration">
                    <MiEmpresa />
                  </PermissionGuard>
                }
              />
              <Route
                path="calendar"
                element={
                  <PermissionGuard section="calendar" derecho="calendario">
                    <Calendar />
                  </PermissionGuard>
                }
              />

              {/* plans */}
              <Route
                path="plans"
                element={
                  <PermissionGuard section="plans">
                    <Plans />
                  </PermissionGuard>
                }
              />

              {/* confirm plan */}
              <Route
                path="plans/confirmation"
                element={
                  <PermissionGuard section="plans">
                    <ConfirmationPage />
                  </PermissionGuard>
                }
              />

              {/* analytics vive ahora dentro del Dashboard (Fase 2,
                  23-07); la ruta vieja redirige para no romper marcadores */}
              <Route
                path="analytics"
                element={<Navigate to="/dashboard" replace />}
              />

              {/* customer satisfaction survey. Las encuestas entran con
                  Opera y Crece (paso 3.2, 14-09-2026): el menú ya les
                  ponía el candado, pero sin esto la pantalla se abría
                  igual y el cliente veía un aviso suelto en vez de la
                  invitación a mejorar de plan. */}
              <Route
                path="customer-satisfaction-survey"
                element={
                  <PermissionGuard
                    section="customer_satisfaction_survey"
                    derecho="encuestas"
                  >
                    <CustomerSatisfactionSurveysPage />
                  </PermissionGuard>
                }
              />
              <Route
                path="customer-satisfaction-survey/template"
                element={
                  <PermissionGuard
                    section="customer_satisfaction_survey"
                    derecho="encuestas"
                  >
                    <TemplateView />
                  </PermissionGuard>
                }
              />
              <Route
                path="customer-satisfaction-survey/answers"
                element={
                  <PermissionGuard
                    section="customer_satisfaction_survey"
                    derecho="encuestas"
                  >
                    <AnswersView />
                  </PermissionGuard>
                }
              />
            </Route>
          </Routes>
        </Suspense>
        {/* Toasts de la casa (Tanda 0): un solo anfitrión para toda la
            app, incluidas las pantallas públicas. */}
        <ToastHost />
      </Router>
    </AuthProvider>
  );
}

export default App;
