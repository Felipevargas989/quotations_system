import { useEffect, useState } from "react";
import Modal from "../../components/Modal";
import { NumberInput } from "../../components/inputs";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { MEDIOS_DE_PAGO as PAYMENT_METHODS } from "../../constants/mediosDePago";
import {
  sobranteDelRegistro,
  updatePaymentTransaction,
  type PaymentTransaction,
} from "../../services/paymentTransactions.service";
import { uploadPaymentReceipt } from "../../services/storage.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { hoyEnChile } from "../../utils/dates";
import PreguntaDelSobrante from "./PreguntaDelSobrante";
import {
  decisionDe,
  eleccionInicial,
  type EleccionDelSobrante,
} from "./decisionDelSobrante";

/**
 * RECTIFICAR UN PAGO (fecha, monto, medio, nota, comprobante). Salió de
 * PostVentaPage el 11-12-2026 (falla del 496, Felipe):
 *  - con el monto igual o menor se guarda sin tope (antes un evento con
 *    adicional o reembolso daba 400 aunque solo se cambiara el medio);
 *  - si el monto SUBE y pasa el saldo, la misma pregunta de «Registrar
 *    pago» (`PreguntaDelSobrante`): «¿Se devuelven al cliente o se cobró
 *    un adicional?». El motor dice cuánto sobra con la misma cuenta;
 *  - el error del motor se muestra con sus palabras (`humanizeApiError`),
 *    no «Request failed with status code 400».
 * `tx` es el pago entero (`pagoEntero`), con todas sus piezas sumadas.
 */
export default function RectificarPagoModal({
  tx,
  quotationId,
  onClose,
  onSaved,
}: {
  readonly tx: PaymentTransaction;
  readonly quotationId: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const [amount, setAmount] = useState<number>(tx.amount);
  const [date, setDate] = useState<string>(
    String(tx.transaction_date || "").slice(0, 10),
  );
  const [method, setMethod] = useState<string>(
    tx.payment_method || PAYMENT_METHODS[0],
  );
  const [nota, setNota] = useState<string>(tx.notes || "");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [porDecidir, setPorDecidir] = useState<number | null>(0);
  const [eleccion, setEleccion] = useState<EleccionDelSobrante>(() =>
    eleccionInicial(hoyEnChile()),
  );

  // Solo lo que SUBE puede pasar el saldo: el motor dice cuánto sobra
  // (descuenta lo que ya es reembolso o adicional). Espera a que se deje
  // de escribir.
  const sube = Math.round(amount || 0) - Math.round(tx.amount);
  useEffect(() => {
    if (sube <= 0) {
      setPorDecidir(0);
      return;
    }
    setPorDecidir(null);
    let vigente = true;
    const t = setTimeout(() => {
      sobranteDelRegistro(quotationId, sube)
        .then((s) => vigente && setPorDecidir(s.porDecidir))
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
  }, [sube, quotationId]);

  const decision =
    porDecidir && porDecidir > 0 ? decisionDe(porDecidir, eleccion) : null;
  const listo =
    !!amount &&
    amount > 0 &&
    porDecidir !== null &&
    (porDecidir === 0 || decision !== null);

  const save = async () => {
    if (!amount || amount <= 0) {
      setErr("El monto debe ser mayor que cero.");
      return;
    }
    if (!listo) return;
    setSaving(true);
    setErr(null);
    try {
      let receipt = tx.receipt_photo_url || undefined;
      if (file) {
        const up = await uploadPaymentReceipt(
          file,
          quotationId,
          tx.payment_id,
          tx.id,
        );
        if (!up.success || !up.url) {
          throw new Error(up.error || "No se pudo subir el comprobante");
        }
        receipt = up.url;
      }
      await updatePaymentTransaction(tx.id, {
        amount,
        payment_method: method,
        transaction_date: date,
        notes: nota.trim() || undefined,
        receipt_photo_url: receipt,
        ...(decision ? { sobrante: decision } : {}),
      });
      onSaved();
    } catch (e) {
      setErr(humanizeApiError(e, "No se pudo guardar el pago."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      titulo="Rectificar pago"
      ancho="max-w-md"
      onCerrar={onClose}
      pie={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !listo}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-gray-600">Monto</label>
            <NumberInput
              value={amount || undefined}
              onChange={(v) => setAmount(v || 0)}
              min={0}
              formatThousands
              currency
              placeholder="0"
              className="text-right"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600">
              Fecha de pago
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
            />
          </div>
        </div>
        {porDecidir !== null && porDecidir > 0 && (
          <PreguntaDelSobrante
            porDecidir={porDecidir}
            eleccion={eleccion}
            onCambio={setEleccion}
          />
        )}
        <div>
          <label className="text-xs font-semibold text-gray-600">
            Medio de pago
          </label>
          <SelectWithSearch
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
            value={method}
            onChange={setMethod}
            placeholder="Medio de pago"
            searchPlaceholder="Buscar medio…"
            noResultsText="Sin resultados"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-600">Nota</label>
          <input
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Información adicional…"
            className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-600">
            Reemplazar comprobante{" "}
            <span className="font-normal text-gray-400">
              (opcional · imagen o PDF · máx. 5 MB)
            </span>
          </label>
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full text-xs mt-1"
          />
          {tx.receipt_photo_url && !file && (
            <p className="text-[11px] text-gray-400 mt-1">
              Si no eliges archivo, se conserva el comprobante actual.
            </p>
          )}
        </div>
        {err && <p className="text-xs text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
