/** Doc 26 §7.5: Aloha avisó un pago y no se pudo leer. Se reintenta solo:
 *  que nadie lo cobre de nuevo mientras tanto. */
export default function PagosSinLeer({
  cuantos,
}: {
  readonly cuantos: number;
}) {
  return (
    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {cuantos === 1
        ? "Hay un pago de Aloha que todavía no se puede leer. Entra solo en unos minutos."
        : `Hay ${cuantos} pagos de Aloha que todavía no se pueden leer. Entran solos en unos minutos.`}
    </p>
  );
}
