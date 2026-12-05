import { useNavigate } from "react-router-dom";
import type { HoyAlerts } from "../../../services/hoy.service";
import { formatCurrency } from "../../../utils/currencies";
import EsperandoHoy from "./EsperandoHoy";

// LA FILA «PARA ACTUAR HOY» (Fase 5, 23-07; en su archivo el 05-12-2026).
// Dónde actuar al abrir el sistema. Independiente del período; cada
// tarjeta navega a su módulo. Vive aparte porque la usan la página y su
// esqueleto de primera carga: así los dos dibujan EXACTAMENTE la misma
// cabecera y la página no salta cuando llegan los números (Felipe:
// «el Dashboard todavía baila cuando recién entro»).
//
// Mientras falte cualquiera de sus dos datos (las alertas o los
// comprobantes del portal) muestra su lugar gris: si se dibujara con uno
// solo, la tarjeta de comprobantes aparecería después y la fila crecería.

interface Props {
  hoy: HoyAlerts | undefined;
  /** Faltan las alertas o los comprobantes: se muestra su lugar gris. */
  esperando: boolean;
  comprobantesPortal: number;
  moneda: string;
}

export default function FilaHoy({
  hoy,
  esperando,
  comprobantesPortal,
  moneda,
}: Props) {
  const navigate = useNavigate();
  if (esperando) return <EsperandoHoy />;
  if (!hoy) return null;
  return (
    <div>
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-gray-400 mb-2">
        Para actuar hoy
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {comprobantesPortal > 0 && (
          <button
            onClick={() => navigate("/post-venta")}
            className="bg-white p-4 rounded-lg shadow text-left hover:shadow-md transition-shadow border-l-4 border-amber-500"
            title="Comprobantes subidos por clientes desde el portal, esperando confirmación en Post-Venta"
          >
            <p className="text-sm font-medium text-gray-600">
              💸 Comprobantes del portal
            </p>
            <p className="text-xl font-bold text-gray-900">
              {comprobantesPortal}
            </p>
            <p className="text-xs mt-0.5 text-amber-700 font-semibold">
              por confirmar
            </p>
          </button>
        )}
        <button
          // Si hay plata vencida, el clic lleva a Post-Venta CON el
          // filtro puesto: quien pincha un número rojo quiere ver
          // esas cuotas, no la lista completa (07-08, Felipe).
          onClick={() =>
            navigate(
              hoy.porCobrar.vencido > 0
                ? "/post-venta?plata=vencido"
                : "/post-venta",
            )
          }
          className={`bg-white p-4 rounded-lg shadow text-left hover:shadow-md transition-shadow border-l-4 ${
            hoy.porCobrar.vencido > 0 ? "border-red-500" : "border-emerald-400"
          }`}
          title={
            hoy.porCobrar.vencido > 0
              ? "Ver en Post-Venta solo las cuotas vencidas"
              : "Ir a Post-Venta (cobranza)"
          }
        >
          <p className="text-sm font-medium text-gray-600">Por cobrar</p>
          <p className="text-xl font-bold text-gray-900">
            {formatCurrency(
              hoy.porCobrar.pendiente + hoy.porCobrar.vencido,
              moneda,
            )}
          </p>
          <p
            className={`text-xs mt-0.5 ${
              hoy.porCobrar.vencido > 0
                ? "text-red-600 font-semibold"
                : "text-gray-500"
            }`}
          >
            {hoy.porCobrar.vencido > 0
              ? `${formatCurrency(hoy.porCobrar.vencido, moneda)} VENCIDO`
              : "Nada vencido"}
          </p>
        </button>

        <button
          onClick={() => navigate("/calendar")}
          className="bg-white p-4 rounded-lg shadow text-left hover:shadow-md transition-shadow border-l-4 border-blue-400"
          title="Ir al Calendario"
        >
          <p className="text-sm font-medium text-gray-600">
            Eventos próximos 30 días
          </p>
          <p className="text-xl font-bold text-gray-900">
            {hoy.proximos.count}
          </p>
          <p className="text-xs mt-0.5 text-gray-500">
            {hoy.proximos.primera
              ? `El más cercano: ${new Date(hoy.proximos.primera).toLocaleDateString("es-CL", { timeZone: "UTC", day: "numeric", month: "short" })}`
              : "Sin eventos agendados"}
          </p>
        </button>

        <button
          onClick={() => navigate("/requests")}
          className={`bg-white p-4 rounded-lg shadow text-left hover:shadow-md transition-shadow border-l-4 ${
            hoy.requerimientos.count > 0
              ? "border-amber-400"
              : "border-gray-200"
          }`}
          title="Ir a Requerimientos"
        >
          <p className="text-sm font-medium text-gray-600">
            Requerimientos sin responder
          </p>
          <p className="text-xl font-bold text-gray-900">
            {hoy.requerimientos.count}
          </p>
          <p className="text-xs mt-0.5 text-gray-500">
            {hoy.requerimientos.count > 0
              ? `El más antiguo espera hace ${hoy.requerimientos.oldestDays} día${hoy.requerimientos.oldestDays === 1 ? "" : "s"}`
              : "Todo respondido"}
          </p>
        </button>

        <button
          onClick={() => navigate("/quotations")}
          className={`bg-white p-4 rounded-lg shadow text-left hover:shadow-md transition-shadow border-l-4 ${
            hoy.enviadas.count > 0 ? "border-amber-400" : "border-gray-200"
          }`}
          title="Ir a Cotizaciones"
        >
          <p className="text-sm font-medium text-gray-600">
            Enviadas sin respuesta (+7 días)
          </p>
          <p className="text-xl font-bold text-gray-900">
            {hoy.enviadas.count}
          </p>
          <p className="text-xs mt-0.5 text-gray-500">
            {hoy.enviadas.count > 0
              ? `La más fría lleva ${hoy.enviadas.oldestDays} días — llámalos`
              : "Ningún lead enfriándose"}
          </p>
        </button>
      </div>
    </div>
  );
}
