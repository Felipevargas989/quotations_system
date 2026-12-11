import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Download, Eye, FileMinus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  emitirLaNotaDeVenta,
  pdfDeLaNotaDeVenta,
  type NotaDeVenta,
} from "../../services/notasDeVenta.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatMomento } from "../../utils/dates";
import { fechaCorta } from "../../utils/ordenesDeCompra";
import { LLAVE_NOTAS_DE_VENTA } from "./llaveDeLasNotasDeVenta";
import { ICONO } from "./notasDeVenta";
import { clp } from "./solicitudes";
import VisorDeLaProForma from "./VisorDeLaProForma";

// LA NOTA DE VENTA EN «EMITIDOS» (doc 19 §9.84; Felipe, 11-12-2026,
// maqueta 2 aprobada). Lo marcado «No emitir» en Eventos, Cabañas o
// Recepción se ve como una fila más de la lista: «Nota de venta · #688»,
// sin neto ni IVA («—»), sin chip de estado (solo quién y cuándo, chico) y
// sin sumar arriba. Ver y Descargar abren el PDF que arma el motor; en el
// lugar del XML va «✓ Emitir», que pregunta al lado («¿Pasarla a emitir?
// Sí · No») y la devuelve a su pendiente, marcada y con la franja abierta;
// la nota de crédito va achurada. Salió de `ListaDeDocumentos` para que no
// pase las 800 líneas.

const ICONO_EMITIR =
  "inline-flex h-7 w-7 items-center justify-center rounded-md border border-blue-300 bg-blue-50 text-blue-700 hover:border-blue-500 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40";

/** ¿Puede devolverla a emitir? El permiso de quien emite en cada origen. */
const puedeEmitir = (
  n: NotaDeVenta,
  permisos: readonly string[],
  rol: string | null | undefined,
) =>
  n.origen === "eventos"
    ? permisos.includes("facturacion_eventos")
    : n.origen === "cabanas"
      ? permisos.includes("boletas") && rol !== "recepcion"
      : permisos.includes("facturacion_solicitudes");

const nombreDelPdf = (n: NotaDeVenta) =>
  `${n.titulo.replace(/\s*·\s*/g, " ").replace("#", "")}.pdf`;

export default function FilaDeNotaDeVenta({
  nota: n,
  conModificar,
  onEmitida,
}: {
  readonly nota: NotaDeVenta;
  /** Si la lista tiene el botón rojo, su lugar va achurado. */
  readonly conModificar: boolean;
  /** Volvió a su pendiente: la página abre la franja y la marca. */
  readonly onEmitida: (n: NotaDeVenta) => void;
}) {
  const queryClient = useQueryClient();
  const { permisos, userRole } = useAuth();
  const [pdf, setPdf] = useState<Blob | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [preguntando, setPreguntando] = useState(false);

  const traer = async () => {
    setOcupado(true);
    try {
      return await pdfDeLaNotaDeVenta(n);
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo armar la nota de venta."));
      return null;
    } finally {
      setOcupado(false);
    }
  };

  const ver = async () => {
    const b = await traer();
    if (b) setPdf(b);
  };

  const descargar = async () => {
    const b = await traer();
    if (!b) return;
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombreDelPdf(n);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const emitir = async () => {
    setOcupado(true);
    try {
      await emitirLaNotaDeVenta(n);
      setPreguntando(false);
      await queryClient.invalidateQueries({ queryKey: LLAVE_NOTAS_DE_VENTA });
      onEmitida(n);
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo pasarla a emitir."));
    } finally {
      setOcupado(false);
    }
  };

  const conEmitir = puedeEmitir(n, permisos, userRole);
  const marca = [
    n.marcado_por?.trim().split(" ")[0],
    n.marcado_en ? formatMomento(n.marcado_en, "diaMes") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const sub = [n.fecha ? fechaCorta(n.fecha) : null, n.detalle]
    .filter(Boolean)
    .join(" · ");

  return (
    <tr className="border-t border-gray-100 align-top" data-nota-de-venta>
      <td className="py-2 pl-2 pr-2">
        <p className="whitespace-nowrap font-semibold text-gray-900">
          {/* §9.84: el evento se abre en Post-Venta, como en las listas
              plegadas de antes. */}
          {n.origen === "eventos" ? (
            <Link
              to={`/post-venta/${n.id}`}
              className="hover:text-blue-700 hover:underline"
            >
              {n.titulo}
            </Link>
          ) : (
            n.titulo
          )}
        </p>
        <p className="max-w-[14rem] truncate text-xs text-gray-400" title={sub}>
          {sub}
        </p>
      </td>
      <td className="py-2 pr-2 text-gray-700">
        <p className="line-clamp-2 break-words" title={n.cliente ?? undefined}>
          {n.cliente ?? "—"}
        </p>
      </td>
      <td className="whitespace-nowrap py-2 pr-2 text-right text-gray-400">
        —
      </td>
      <td className="whitespace-nowrap py-2 pr-2 text-right text-gray-400">
        —
      </td>
      <td className="whitespace-nowrap py-2 pr-2 text-right font-semibold text-gray-900">
        {clp(n.total)}
      </td>
      <td className="whitespace-nowrap py-2 pr-2 text-xs text-gray-500">
        {marca}
      </td>
      <td className="py-2 text-right text-xs">
        {preguntando ? (
          <div className="flex justify-end">
            <ConfirmInline
              question="¿Pasarla a emitir?"
              yesLabel="Sí"
              tono="normal"
              busy={ocupado}
              onYes={() => void emitir()}
              onNo={() => setPreguntando(false)}
            />
          </div>
        ) : (
          <div className="flex justify-end gap-1">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void ver()}
              title="Ver la nota de venta"
              aria-label={`Ver ${n.titulo}`}
              className={ICONO}
            >
              <Eye size={14} />
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void descargar()}
              title="Descargar la nota de venta"
              aria-label={`Descargar ${n.titulo}`}
              className={ICONO}
            >
              <Download size={14} />
            </button>
            {/* En el lugar del XML (maqueta 2). §9.84: solo si de verdad
                vuelve a su lista; si no, achurado con el porqué (en un span:
                el botón deshabilitado no muestra su title en todos los
                navegadores). */}
            {n.noVuelve ? (
              <span title={n.noVuelve} data-no-vuelve>
                <button
                  type="button"
                  disabled
                  aria-label={`Emitir ${n.titulo}: ${n.noVuelve}`}
                  className={ICONO}
                >
                  <Check size={14} strokeWidth={3} />
                </button>
              </span>
            ) : (
              <button
                type="button"
                disabled={!conEmitir || ocupado}
                onClick={() => setPreguntando(true)}
                title={
                  conEmitir
                    ? "Emitir: vuelve a su lista pendiente para emitir la factura o la boleta"
                    : "Emitir: sin permiso"
                }
                aria-label={`Emitir ${n.titulo}`}
                className={ICONO_EMITIR}
              >
                <Check size={14} strokeWidth={3} />
              </button>
            )}
            {conModificar && (
              // La nota de crédito, achurada: no hay documento que anular.
              <button
                type="button"
                disabled
                title="Sin nota de crédito: no es un documento tributario"
                aria-label={`Sin nota de crédito para ${n.titulo}`}
                className={ICONO}
              >
                <FileMinus size={14} />
              </button>
            )}
          </div>
        )}
        {pdf && (
          <VisorDeLaProForma
            pdf={pdf}
            archivo={nombreDelPdf(n)}
            que="la nota de venta"
            onCerrar={() => setPdf(null)}
          />
        )}
      </td>
    </tr>
  );
}
