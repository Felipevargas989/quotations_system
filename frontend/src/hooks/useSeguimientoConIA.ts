import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { tieneDerecho } from "../constants/permissions";
import { useAuth } from "../contexts/AuthContext";
import { revisarSeguimientos } from "../services/quotations.service";
import { getSeguimientos } from "../services/revisarSeguimientos.service";
import { revisarLosDeWhatsapp } from "../services/seguimientoPorWhatsapp.service";

// A QUIÉN LE TOCA SEGUIMIENTO HOY (doc 18 §12 y doc 28 §91). Al abrir la
// lista, el motor mira además si salieron los borradores que esperaban en
// Outlook (doc 18 §9) y si WhatsApp no entregó alguno.

/** El mismo freno del motor: Outlook se mira como mucho cada 5 minutos. */
const REVISAR_CADA_MS = 5 * 60_000;
export const LISTA_DE_SEGUIMIENTOS = ["seguimiento-ia", "lista"];

export function useSeguimientoConIA() {
  const qc = useQueryClient();
  const { company, permisos } = useAuth();
  const enabled =
    permisos.includes("cotizaciones") &&
    permisos.includes("conversaciones") &&
    tieneDerecho(company, "seguimiento_con_ia");
  const { data: filas = [] } = useQuery({
    queryKey: LISTA_DE_SEGUIMIENTOS,
    enabled,
    staleTime: 60_000,
    queryFn: getSeguimientos,
  });
  const { data: deOutlook } = useQuery({
    queryKey: ["seguimiento-ia", "revision"],
    enabled,
    staleTime: REVISAR_CADA_MS,
    retry: false,
    queryFn: revisarSeguimientos,
  });
  const { data: deWhatsapp } = useQuery({
    queryKey: ["seguimiento-ia", "revision-whatsapp"],
    enabled: enabled && tieneDerecho(company, "conversaciones"),
    staleTime: REVISAR_CADA_MS,
    retry: false,
    queryFn: revisarLosDeWhatsapp,
  });
  useEffect(() => {
    const cambiaron = [
      ...(deOutlook?.cambiaron ?? []),
      ...(deWhatsapp?.cambiaron ?? []),
    ];
    if (!cambiaron.length) return;
    for (const queryKey of [
      LISTA_DE_SEGUIMIENTOS,
      ["seguimientos", "map"],
      ...cambiaron.map((id) => ["seguimientos", id]),
    ])
      void qc.invalidateQueries({ queryKey });
  }, [deOutlook, deWhatsapp, qc]);
  return { filas, de: (id: string) => filas.find((f) => f.id === id) };
}
