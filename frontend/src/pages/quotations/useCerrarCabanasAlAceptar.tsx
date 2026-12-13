import { useCallback, useRef, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { ROLE_GROUPS } from "../../constants/permissions";
import CerrarCabanasEnAloha from "./CerrarCabanasEnAloha";

// Al aceptar una cotización, ofrece cerrar sus cabañas en Aloha (doc 26
// §5.4). Solo para quien puede cerrarlas (operaciones y el administrador,
// las mismas manos que guardan el plan de pagos); para los demás sigue de
// largo. `despues` corre al cerrar la ventana (la ficha va a Post-Venta).
export function useCerrarCabanasAlAceptar() {
  const { userRole } = useAuth();
  const [abierta, setAbierta] = useState<string | null>(null);
  const despuesRef = useRef<(() => void) | null>(null);

  const abrir = useCallback(
    (quotationId: string, despues?: () => void) => {
      const puede =
        !!userRole && ROLE_GROUPS.OPERATIONS_AND_UP.includes(userRole);
      if (!puede) {
        despues?.();
        return;
      }
      despuesRef.current = despues ?? null;
      setAbierta(quotationId);
    },
    [userRole],
  );

  const listo = useCallback(() => {
    setAbierta(null);
    const d = despuesRef.current;
    despuesRef.current = null;
    d?.();
  }, []);

  const ventana = abierta ? (
    <CerrarCabanasEnAloha quotationId={abierta} onListo={listo} alAceptar />
  ) : null;

  return { abrir, ventana };
}
