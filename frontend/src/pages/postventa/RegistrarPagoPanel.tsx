import { useEffect, useState } from "react";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO as PAYMENT_METHODS } from "../../constants/mediosDePago";
import {
  createOverflowPayment,
  sobranteDelRegistro,
} from "../../services/paymentTransactions.service";
import type { PropuestaDeOrden } from "../../services/payments.service";
import { uploadPaymentReceipt } from "../../services/storage.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { hoyEnChile } from "../../utils/dates";
import {
  decisionDe,
  eleccionInicial,
  type EleccionDelSobrante,
} from "./decisionDelSobrante";
import type { EventRow } from "./filasDePostVenta";
import FormularioDeRegistro, {
  type CamposDelRegistro,
} from "./FormularioDeRegistro";
import PreguntaDelSobrante from "./PreguntaDelSobrante";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

type Sobra = NonNullable<PropuestaDeOrden["sobra"]>;

/**
 * «+ REGISTRAR PAGO» de Post-Venta (sacado de PostVentaPage el 11-12-2026,
 * que está congelada por tamaño). El pago llena desde la primera cuota con
 * saldo y lo que sobra pasa a la siguiente (doc 14, cuotas que se llenan).
 *
 * PAGARON DE MÁS (Felipe, 11-12-2026, caso 353, sprint 2): se anota lo que
 * llegó al banco aunque pase el saldo, a mano o con lo que leyó BelIA del
 * comprobante, y también con el evento ya pagado completo. Lo que pasa del
 * total se decide con la misma pregunta de la varita
 * (`PreguntaDelSobrante`): se devuelve (nace el reembolso) o se cobró un
 * adicional. Puede hacerlo quien registra pagos.
 */
export default function RegistrarPagoPanel({
  event,
  onChanged,
}: {
  readonly event: EventRow;
  readonly onChanged: () => void;
}) {
  const vacio = (): CamposDelRegistro => ({
    monto: 0,
    fecha: hoyEnChile(),
    medio: PAYMENT_METHODS[0],
    notas: "",
    archivo: null,
  });
  const [open, setOpen] = useState(false);
  const [campos, setCampos] = useState<CamposDelRegistro>(vacio);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sobra, setSobra] = useState<Sobra | null>(null);
  const [eleccion, setEleccion] = useState<EleccionDelSobrante>(() =>
    eleccionInicial(hoyEnChile()),
  );
  const amount = campos.monto;

  // Cuotas con saldo, de la más próxima (menor número) hacia adelante.
  const pending = event.payments
    .map((p) => ({
      id: p.id,
      number: p.payment_number,
      remaining: (p.amount || 0) - (p.paid_amount || 0),
    }))
    .filter((p) => p.remaining > 0);
  const maxAmount = pending.reduce((s, p) => s + p.remaining, 0);
  const pasaElSaldo = !!amount && amount > maxAmount;

  // Vista previa del derrame: cómo se repartirá lo que cabe en el saldo.
  const preview: { number: number; portion: number; fills: boolean }[] = [];
  let left = Math.min(amount || 0, maxAmount);
  for (const p of pending) {
    if (left <= 0) break;
    const portion = Math.min(p.remaining, left);
    preview.push({
      number: p.number,
      portion,
      fills: portion === p.remaining,
    });
    left -= portion;
  }

  // Si pasa el saldo, el motor dice cuánto sobra y qué falta decidir
  // (descuenta lo que ya es reembolso o adicional). Espera a que se deje
  // de escribir.
  useEffect(() => {
    setSobra(null);
    if (!open || !pasaElSaldo) return;
    let vigente = true;
    const t = setTimeout(() => {
      sobranteDelRegistro(event.quotationId, Math.round(amount))
        .then((s) => vigente && setSobra(s))
        .catch(
          (e: unknown) =>
            vigente &&
            setErr(humanizeApiError(e, "No pude calcular lo que sobra")),
        );
    }, 400);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [open, pasaElSaldo, amount, event.quotationId]);

  const reset = () => {
    setCampos(vacio());
    setEleccion(eleccionInicial(hoyEnChile()));
    setSobra(null);
    setErr(null);
  };

  const porDecidir = sobra?.porDecidir ?? 0;
  // Monto válido: mayor que cero. Si pasa el saldo, hasta saber cuánto
  // sobra (y, si queda algo por decidir, con la fecha y el medio si ya se
  // devolvió).
  const amountValid =
    !!amount &&
    amount > 0 &&
    (!pasaElSaldo ||
      (sobra !== null &&
        (porDecidir === 0 || decisionDe(porDecidir, eleccion) !== null)));

  const submit = async () => {
    if (!amountValid) return;
    setSaving(true);
    setErr(null);
    try {
      let receipt_photo_url: string | undefined;
      if (campos.archivo) {
        const up = await uploadPaymentReceipt(
          campos.archivo,
          event.quotationId,
          pending[0]?.id ?? event.payments[event.payments.length - 1]?.id,
        );
        if (!up.success)
          throw new Error(up.error || "No se pudo subir el comprobante");
        receipt_photo_url = up.url;
      }
      const { data } = await createOverflowPayment({
        quotation_id: event.quotationId,
        amount: Math.round(amount),
        payment_method: campos.medio,
        transaction_date: campos.fecha,
        notes: campos.notas || undefined,
        receipt_photo_url,
        sobrante: porDecidir > 0 ? decisionDe(porDecidir, eleccion) : null,
      });
      const frase = (data as { sobrante?: string }).sobrante;
      toast.success(
        `Pago de ${clp(amount)} registrado${
          preview.length > 1 ? ` (repartido en ${preview.length} cuotas)` : ""
        }${frase ? `: ${frase}` : ""}.`,
      );
      reset();
      setOpen(false);
      onChanged();
    } catch (e) {
      setErr(humanizeApiError(e, "No se pudo registrar el pago"));
    } finally {
      setSaving(false);
    }
  };

  // Un evento anulado sin saldo no recibe pagos (el reembolso va aparte).
  if (event.cancelled && maxAmount <= 0) return null;

  return (
    <div>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700"
        >
          + Registrar pago
        </button>
      ) : (
        <FormularioDeRegistro
          tono="pago"
          titulo="Registrar pago"
          campos={campos}
          onCampos={setCampos}
          maximo={maxAmount}
          sinTope
          ayudaMonto={
            maxAmount > 0
              ? `Saldo pendiente: ${clp(maxAmount)}`
              : "El evento ya está pagado: lo que registres pasa del total."
          }
          textoBoton={
            amountValid ? `Registrar ${clp(amount)}` : "Registrar pago"
          }
          valido={amountValid}
          guardando={saving}
          error={err}
          onGuardar={() => void submit()}
          onCerrar={() => setOpen(false)}
          leerComprobante={{ quotationId: event.quotationId, saldo: maxAmount }}
          extra={
            <>
              {!!amount && preview.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <p className="text-[11px] font-bold uppercase text-gray-500 mb-1.5">
                    Así se repartirá el pago
                  </p>
                  {preview.map((pv) => (
                    <div
                      key={pv.number}
                      className="flex justify-between text-xs py-0.5"
                    >
                      <span className="text-gray-600">
                        Cuota {pv.number}
                        {pv.fills ? (
                          <span className="ml-1.5 text-green-600 font-semibold">
                            → queda pagada
                          </span>
                        ) : (
                          <span className="ml-1.5 text-gray-400">→ abono</span>
                        )}
                      </span>
                      <span className="font-medium">{clp(pv.portion)}</span>
                    </div>
                  ))}
                </div>
              )}
              {pasaElSaldo && (
                <SobranteDelRegistro
                  monto={amount}
                  sobra={sobra}
                  eleccion={eleccion}
                  onCambio={setEleccion}
                />
              )}
            </>
          }
        />
      )}
    </div>
  );
}

/** El aviso rojo de un pago que pasa el saldo, con la pregunta de la varita. */
function SobranteDelRegistro({
  monto,
  sobra,
  eleccion,
  onCambio,
}: {
  readonly monto: number;
  readonly sobra: Sobra | null;
  readonly eleccion: EleccionDelSobrante;
  readonly onCambio: (e: EleccionDelSobrante) => void;
}) {
  if (!sobra) {
    return <p className="text-xs text-gray-500">Calculando lo que sobra…</p>;
  }
  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
        <p className="font-semibold">
          Este pago pasa el saldo: se anota {clp(monto)}, lo que llegó al banco.
        </p>
        <p className="mt-0.5 text-xs">
          El evento cuesta {clp(sobra.cuesta)} y con este pago quedan{" "}
          {clp(sobra.transferido)} pagados.
          {sobra.yaReembolsado > 0 &&
            ` Ya hay ${clp(sobra.yaReembolsado)} en reembolsos.`}
          {sobra.yaAdicional > 0 &&
            ` Ya hay ${clp(sobra.yaAdicional)} como adicional cobrado.`}
          {sobra.porDecidir === 0 && " No queda nada por decidir."}
        </p>
      </div>
      {sobra.porDecidir > 0 && (
        <PreguntaDelSobrante
          porDecidir={sobra.porDecidir}
          eleccion={eleccion}
          onCambio={onCambio}
        />
      )}
    </div>
  );
}
