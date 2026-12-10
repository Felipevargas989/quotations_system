import TarifarioDeBoletas from "../boletas/TarifarioDeBoletas";
import ProbarLaConexion from "../facturacion/ProbarLaConexion";

// MI EMPRESA → FINANZAS (doc 19 §9.79; Felipe, 09-12-2026: *"puede ir en
// mi empresa, configuración en algo que se llame no tarifario, sino…
// finanzas"*, y *"una cosa es probar conexión, otra cosa es pedir
// folios"*). Con el interruptor «Tarifario y conexión», como antes: el
// tarifario, la conexión con facturacion.cl y los folios, cada uno aparte.
// Pedir folios nuevos no existe en Eventia: se piden en facturacion.cl.

function Bloque({
  titulo,
  detalle,
  children,
}: {
  readonly titulo: string;
  readonly detalle: string;
  readonly children: React.ReactNode;
}) {
  return (
    <section className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">{titulo}</h2>
        <p className="text-xs text-gray-500">{detalle}</p>
      </div>
      {children}
    </section>
  );
}

export default function ConfiguracionDeFinanzas() {
  return (
    <div className="space-y-4">
      <Bloque
        titulo="Conexión con facturacion.cl"
        detalle="Si facturacion.cl responde desde Eventia, y en cuánto. No emite nada."
      >
        <ProbarLaConexion que="conexion" />
      </Bloque>
      <Bloque
        titulo="Folios"
        detalle="Cuántos folios quedan de cada documento y hasta cuándo. Los folios nuevos se piden en facturacion.cl."
      >
        <ProbarLaConexion que="folios" />
      </Bloque>
      <TarifarioDeBoletas />
    </div>
  );
}
