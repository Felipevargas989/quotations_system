import { CreditCard } from "lucide-react";
import type { VoucherLeido } from "../../services/payments.service";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

/**
 * LA PROPINA NO ENTRA AL PAGO (doc 20 §27.2, Felipe 14-12-2026). «Monto»
 * trae solo la cuota; esta línea dice por qué es menos que el voucher. Sin
 * propina, o si BelIA no pudo separarla (`sinMonto`), no se muestra.
 */
export default function LineaDelVoucher({
  voucher,
  sinMonto,
}: {
  readonly voucher: VoucherLeido;
  readonly sinMonto: boolean;
}) {
  if (!voucher.propina || !voucher.total || sinMonto) return null;
  return (
    <div
      className="mt-1 flex items-start gap-1.5 rounded-md border border-blue-100 bg-blue-50 px-2 py-1 text-xs text-blue-800"
      data-testid="linea-del-voucher"
    >
      <CreditCard size={13} className="mt-0.5 shrink-0" />
      <span>
        Voucher de <b className="whitespace-nowrap">{clp(voucher.total)}</b>: se
        descontó la propina de{" "}
        <b className="whitespace-nowrap">{clp(voucher.propina)}</b>.
      </span>
    </div>
  );
}
