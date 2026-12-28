import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import CajaDeRecepcion from "./CajaDeRecepcion";
import PestanasDeFacturacion, {
  type PestanaDeLaBarra,
} from "./PestanasDeFacturacion";
import Pulseras from "./Pulseras";

// CAJA DE RECEPCIÓN (doc 29 §7, 28-12-2026). Felipe: *"una subcategoría que
// sea caja de recepción, y ahí esté caja y pulseras"*. Eran dos pestañas de
// Facturación; las piezas y los permisos son los mismos.
type Pestana = "caja" | "pulseras";

export default function CajaPage() {
  const { permisos, userName } = useAuth();
  // Doc 19 §9.43, §9.55 y §9.56: con cualquiera se ve la caja; adentro, cada
  // uno hace lo suyo.
  const conCaja = permisos.includes("caja_recepcion");
  const conCierres = permisos.includes("caja_revision");
  const conMovimientos = permisos.includes("caja_movimientos");
  const conGastos = permisos.includes("caja_gastos");
  const conPulseras = permisos.includes("facturacion_vendido");
  const pestanas: PestanaDeLaBarra<Pestana>[] = [
    ...(conCaja || conCierres || conMovimientos || conGastos
      ? [{ key: "caja" as const, label: "Caja" }]
      : []),
    ...(conPulseras ? [{ key: "pulseras" as const, label: "Pulseras" }] : []),
  ];
  const [elegida, setElegida] = useState<Pestana | null>(null);
  const pestana = elegida ?? pestanas[0]?.key ?? null;

  return (
    <div className="space-y-4 p-4 pb-24 sm:p-6 sm:pb-24">
      <h1 className="text-xl font-semibold text-gray-900">Caja de recepción</h1>
      {pestanas.length > 1 && (
        <PestanasDeFacturacion
          pestanas={pestanas}
          valor={pestana}
          onCambio={setElegida}
        />
      )}
      {pestana === "caja" && (
        <CajaDeRecepcion
          nombre={userName}
          puedeAbrirYCerrar={conCaja}
          puedeRevisar={conCierres}
          puedeAnotar={conMovimientos}
          puedeGastar={conGastos}
          puedeVerPulseras={conPulseras}
        />
      )}
      {pestana === "pulseras" && <Pulseras />}
    </div>
  );
}
