import { useCallback, useRef, useState } from "react";
import { toast } from "../components/toast/Toast";
import type { CamposDelRegistro } from "../pages/postventa/FormularioDeRegistro";
import {
  mezclarLectura,
  type CampoLeido,
} from "../pages/postventa/lecturaDelComprobante";
import { leerComprobante } from "../services/payments.service";

/**
 * BELIA LEE EL COMPROBANTE DE «REGISTRAR PAGO» (doc 20 §27, Felipe
 * 10-12-2026). Al elegir el archivo lo manda al motor y llena monto, fecha
 * y medio marcados como propuestos, sin pisar lo escrito a mano. Si la IA
 * falla, un aviso suave y la persona sigue a mano. Nada se guarda aquí.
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
  const [superaElSaldo, setSuperaElSaldo] = useState(false);
  const aMano = useRef(new Set<CampoLeido>());
  // Lo último de la pantalla: la respuesta llega después de varios renders.
  const ultimos = useRef(campos);
  ultimos.current = campos;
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
      try {
        const lectura = await leerComprobante(archivo, opciones.quotationId);
        if (mio !== turno.current) return;
        const r = mezclarLectura(
          ultimos.current,
          lectura,
          aMano.current,
          opciones.saldo,
        );
        if (r.propuestos.length > 0) onCampos(r.campos);
        setPropuestos(new Set(r.propuestos));
        setSuperaElSaldo(r.superaElSaldo);
        setAvisos(lectura.avisos ?? []);
      } catch {
        if (mio !== turno.current) return;
        toast.warn("No pude leer el comprobante; llena los datos a mano.");
      } finally {
        if (mio === turno.current) setLeyendo(false);
      }
    },
    [opciones, onCampos],
  );

  return { leyendo, propuestos, avisos, superaElSaldo, leer, tocar };
}
