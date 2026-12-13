import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { ROLE_GROUPS } from "../../constants/permissions";
import { getResumenDeCabanas } from "../../services/aloha.service";
import CerrarCabanasEnAloha from "./CerrarCabanasEnAloha";

// «CABAÑAS EN ALOHA» A MANO (doc 26 §5.4; Felipe, 01-12-2026): en una
// cotización ya aceptada, desde Post-Venta o la ficha, para cerrar
// cabañas, sumar otras o liberarlas. Aparece solo si la cotización trae un
// servicio de alojamiento (Felipe, 13-12-2026), o si ya tiene cabañas
// cerradas, para poder liberarlas. Solo operaciones y el administrador, y
// solo la empresa conectada a Aloha.
export default function BotonCabanasEnAloha({
  quotationId,
}: {
  readonly quotationId: string;
}) {
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const [abierta, setAbierta] = useState(false);
  const puede = !!userRole && ROLE_GROUPS.OPERATIONS_AND_UP.includes(userRole);
  const resumen = useQuery({
    queryKey: ["aloha", "cierres", quotationId, "resumen"],
    queryFn: () => getResumenDeCabanas(quotationId),
    enabled: puede,
    retry: false,
    staleTime: 0,
  });
  if (!puede || !resumen.data?.conectado) return null;
  const n = resumen.data.cerradas;
  if (!resumen.data.conAlojamiento && n === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 border border-blue-200 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-50"
        title="Cerrar, sumar o liberar cabañas en Aloha"
      >
        <BedDouble size={14} /> Cabañas en Aloha
        {n > 0 && (
          <span className="rounded-full bg-emerald-100 px-1.5 text-[11px] text-emerald-800">
            {n} cerradas
          </span>
        )}
      </button>
      {abierta && (
        <CerrarCabanasEnAloha
          quotationId={quotationId}
          onListo={() => {
            setAbierta(false);
            void queryClient.invalidateQueries({
              queryKey: ["aloha", "cierres", quotationId],
            });
          }}
        />
      )}
    </>
  );
}
