import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createFollowup } from "../../services/quotationFollowups.service";
import { updateQuotation } from "../../services/quotations.service";
import type { FilaDeSeguimiento } from "../../services/revisarSeguimientos.service";
import { QuotationStatus } from "../../types/quotations.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { hoyEnChile } from "../../utils/dates";
import { formatPhone } from "../../utils/phone";
import ConfirmInline from "../ConfirmInline";
import { toast } from "../toast/Toast";
import Encabezado from "./Encabezado";
import { ddmm } from "./fechas";

const BOTON =
  "rounded-lg border border-gray-300 bg-white px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";

/** El que no responde: lo decide una persona. */
export default function LlamarODarDeBaja({
  fila,
}: {
  readonly fila: FilaDeSeguimiento;
}) {
  const qc = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);
  const refrescar = (...mas: string[][]) =>
    Promise.all(
      [
        ["seguimiento-ia", "lista"],
        ["seguimientos", "map"],
        ["seguimientos", fila.id],
        ...mas,
      ].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
  const alFallar = (e: unknown) =>
    toast.error(humanizeApiError(e, "No se pudo guardar."));

  const llamar = useMutation({
    mutationFn: () =>
      createFollowup({
        quotation_id: fila.id,
        note: `Se agenda una llamada para hoy: ${fila.motivo ?? ""}.`,
        tipo: "llamada",
        next_contact_date: hoyEnChile(),
      }),
    onSuccess: () => refrescar(),
    onError: alFallar,
  });
  const baja = useMutation({
    mutationFn: async () => {
      const { error } = await updateQuotation(
        {
          quotation_status: QuotationStatus.RECHAZADA,
          loss_reason: "no_respondio",
        } as never,
        fila.id,
      );
      if (error) throw new Error(error.message);
    },
    onSuccess: () => refrescar(["quotations"], ["quotation", fila.id]),
    onError: alFallar,
  });

  const hecho = llamar.isSuccess
    ? "Llamada agendada para hoy"
    : baja.isSuccess
      ? "Pasó a Rechazada: no respondió"
      : null;
  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <Encabezado fila={fila}>
        {hecho ? (
          <span className="text-xs font-semibold text-emerald-700">
            {hecho}
          </span>
        ) : confirmando ? (
          <ConfirmInline
            question="¿Pasarla a Rechazada?"
            yesLabel="Sí, dar de baja"
            busy={baja.isPending}
            onYes={() => baja.mutate()}
            onNo={() => setConfirmando(false)}
          />
        ) : (
          <>
            <button
              type="button"
              className={BOTON}
              disabled={llamar.isPending}
              onClick={() => llamar.mutate()}
            >
              Llamar
            </button>
            <button
              type="button"
              className={BOTON}
              onClick={() => setConfirmando(true)}
            >
              Dar de baja
            </button>
          </>
        )}
      </Encabezado>
      <p className="mt-1 text-xs text-gray-500">
        <span className="font-semibold text-red-700">{fila.motivo}</span>
        {fila.ultimo && ` · último ${ddmm(fila.ultimo)}`}
        {fila.evento && ` · evento ${ddmm(fila.evento)}`}
        {" · "}
        {fila.telefono ? (
          <a
            href={`tel:${fila.telefono}`}
            className="font-medium text-blue-700 hover:underline"
          >
            {formatPhone(fila.telefono)}
          </a>
        ) : (
          "sin teléfono anotado"
        )}
      </p>
    </div>
  );
}
