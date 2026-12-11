import { CreditCard } from "lucide-react";
import type { VoucherLeido } from "../../services/payments.service";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

/**
 * EL VOUCHER DE TARJETA CON PROPINA (doc 20 §27.2, Felipe 11-12-2026).
 * BelIA pone en «Monto» el consumo; acá se ve la propina y el total cobrado,
 * solo como información: la propina no es un pago del evento, ni sobrante,
 * ni reembolso, y no se registra en ninguna parte.
 */
export default function LineaDelVoucher({
  voucher,
}: {
  voucher: VoucherLeido;
}) {
  const tarjeta = voucher.tarjeta ? ` de ${voucher.tarjeta.toLowerCase()}` : "";
  const conPropina = (voucher.propina ?? 0) > 0;
  return (
    <div
      className="mt-1 flex items-start gap-1.5 rounded-md border border-blue-100 bg-blue-50 px-2 py-1 text-xs text-blue-800"
      data-testid="linea-del-voucher"
    >
      <CreditCard size={13} className="mt-0.5 shrink-0" />
      <span>
        Voucher{tarjeta}
        {conPropina ? (
          <>
            {" "}
            con propina de{" "}
            <b className="whitespace-nowrap">{clp(voucher.propina!)}</b>
            {voucher.total ? (
              <>
                {" "}
                (total cobrado{" "}
                <b className="whitespace-nowrap">{clp(voucher.total)}</b>)
              </>
            ) : null}
            . En «Monto» va solo el consumo: la propina es información y no se
            registra.
          </>
        ) : (
          <> sin propina.</>
        )}
      </span>
    </div>
  );
}
