import { useCallback, useRef, useState } from "react";
import { toast } from "../components/toast/Toast";
import type { CamposDelRegistro } from "../pages/postventa/FormularioDeRegistro";
import {
  mezclarLectura,
  type CampoLeido,
} from "../pages/postventa/lecturaDelComprobante";
import {
  leerComprobante,
  type VoucherLeido,
} from "../services/payments.service";

/** Lo más que se espera a BelIA antes de soltar el formulario. */
export const MAXIMO_DE_LECTURA_MS = 15000;

/**
 * BELIA LEE EL COMPROBANTE DE «REGISTRAR PAGO» (doc 20 §27, Felipe
 * 10-12-2026). Al elegir el archivo lo manda al motor y llena monto, fecha
 * y medio marcados como propuestos, sin pisar lo escrito a mano. Si la IA
 * falla, un aviso suave y la persona sigue a mano. Nada se guarda aquí.
 * Desde el 11-12-2026 (Felipe: «que primero se suba el comprobante y
 * mientras BelIA lee (…) se achure todo»), `leyendo` bloquea el resto del
 * formulario; por eso se suelta siempre: al terminar, al fallar, si no es
 * un comprobante y a los 15 s.
 *
 * `opciones` vacío: el formulario no lee (los reembolsos).
 */
export function useLeerComprobante(
  opciones: { quotationId: string; saldo: number } | undefined,
  campos: CamposDelRegistro,
  onCampos: (c: CamposDelRegistro) => void,
) {
  const [leyendo, setLeyendo] = useState(false);
  const [propuestos, setPropuestos] = useState<ReadonlySet<CampoLeido>>(
    new Set(),
  );
  const [avisos, setAvisos] = useState<string[]>([]);
  // El voucher leído: la propina se descontó, nunca se registra.
  const [voucher, setVoucher] = useState<VoucherLeido | null>(null);
  const [superaElSaldo, setSuperaElSaldo] = useState(false);
  const aMano = useRef(new Set<CampoLeido>());
  // Lo último de la pantalla: la respuesta llega después de varios renders.
  const ultimos = useRef(campos);
  ultimos.current = campos;
  // Los que puso BelIA, para soltar su monto al cambiar de archivo.
  const deBelia = useRef(propuestos);
  deBelia.current = propuestos;
  // Si se elige otro archivo antes de que llegue la lectura, gana el último.
  const turno = useRef(0);

  /** La persona escribió en un campo: ya no es de BelIA ni se pisa. */
  const tocar = useCallback((campo: CampoLeido) => {
    aMano.current.add(campo);
    setPropuestos((p) => {
      if (!p.has(campo)) return p;
      const n = new Set(p);
      n.delete(campo);
      return n;
    });
    if (campo === "monto") setSuperaElSaldo(false);
  }, []);

  const leer = useCallback(
    async (archivo: File) => {
      if (!opciones) return;
      const mio = ++turno.current;
      setLeyendo(true);
      setAvisos([]);
      setVoucher(null);
      // El monto del archivo anterior no vale para este: si ahora no se lee,
      // queda vacío y la persona lo escribe.
      if (deBelia.current.has("monto")) {
        onCampos({ ...ultimos.current, monto: 0 });
        setPropuestos(new Set());
        setSuperaElSaldo(false);
      }
      // Nunca trabado (Felipe, 11-12-2026): si BelIA tarda más que esto,
      // el formulario se suelta y la respuesta tardía ya no cuenta.
      let reloj: ReturnType<typeof setTimeout> | undefined;
      const tarde = new Promise<"tarde">((r) => {
        reloj = setTimeout(() => r("tarde"), MAXIMO_DE_LECTURA_MS);
      });
      try {
        const lectura = await Promise.race([
          leerComprobante(archivo, opciones.quotationId),
          tarde,
        ]);
        if (mio !== turno.current) return;
        if (lectura === "tarde") {
          turno.current++;
          setLeyendo(false);
          toast.warn("BelIA tardó demasiado; llena los datos a mano.");
          return;
        }
        const r = mezclarLectura(
          ultimos.current,
          lectura,
          aMano.current,
          opciones.saldo,
        );
        if (r.propuestos.length > 0) onCampos(r.campos);
        setPropuestos(new Set(r.propuestos));
        setSuperaElSaldo(r.superaElSaldo);
        setVoucher(lectura.propuesta?.voucher ?? null);
        const avisos = lectura.avisos ?? [];
        setAvisos(
          r.propuestos.length === 0 && avisos.length === 0
            ? ["BelIA no encontró monto, fecha ni medio: llénalos a mano."]
            : avisos,
        );
      } catch {
        if (mio !== turno.current) return;
        toast.warn("No pude leer el comprobante; llena los datos a mano.");
      } finally {
        clearTimeout(reloj);
        if (mio === turno.current) setLeyendo(false);
      }
    },
    [opciones, onCampos],
  );

  return { leyendo, propuestos, avisos, superaElSaldo, voucher, leer, tocar };
}
