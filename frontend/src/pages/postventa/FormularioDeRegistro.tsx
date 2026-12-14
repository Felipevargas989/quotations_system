import { useState, type ReactNode } from "react";
import { Sparkles, X } from "lucide-react";
import NumberInput from "../../components/inputs/NumberInput";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO } from "../../constants/mediosDePago";
import { useArrastreDeArchivos } from "../../hooks/useArrastreDeArchivos";
import { useLeerComprobante } from "../../hooks/useLeerComprobante";
import type { CampoLeido } from "./lecturaDelComprobante";
import LineaDelVoucher from "./LineaDelVoucher";

/** El achurado de lo que espera a BelIA: rayas suaves, sin poder tocarlo. */
const ACHURADO =
  "opacity-60 cursor-wait bg-[repeating-linear-gradient(135deg,rgba(148,163,184,0.18)_0,rgba(148,163,184,0.18)_6px,transparent_6px,transparent_12px)]";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

/**
 * EL FORMULARIO DE «REGISTRAR PAGO» Y «REGISTRAR REEMBOLSO» (20-10-2026).
 * Felipe: "¿por qué el registrar reembolso no tiene la misma estructura que
 * el registrar pagos (incluyendo el arrastrar y soltar)? (…) mantener todo
 * homogéneo (me gustó si el color rojo se nota que es un reembolso)".
 *
 * Una sola pieza para los dos: monto con su ayuda, fecha, medio, comprobante
 * (botón o arrastrar, validado al llegar) y notas. Azul para pagos, rojo para
 * reembolsos. El arrastre es el de la casa (useArrastreDeArchivos): antes
 * «Registrar pago» llevaba su copia a mano.
 *
 * BelIA lee el comprobante (doc 20 §27, 10-12-2026): con `leerComprobante`,
 * al elegir el archivo propone monto, fecha y medio, marcados con el chip
 * «BelIA lo leyó»; lo escrito a mano no se pisa y nada se guarda hasta
 * confirmar. Solo en pagos.
 *
 * El comprobante primero (Felipe, 11-12-2026; doc 20 §27.1): en pagos el
 * comprobante va arriba y, mientras BelIA lo lee, el resto queda achurado
 * dentro de un `fieldset` desactivado (nadie tipea encima de la lectura) y
 * «Registrar» espera. Se suelta siempre: al terminar, al fallar, si no es un
 * comprobante o a los 15 s; lo leído queda editable. Efectivo sigue sin
 * exigir comprobante.
 */
export interface CamposDelRegistro {
  readonly monto: number;
  readonly fecha: string;
  readonly medio: string;
  readonly notas: string;
  readonly archivo: File | null;
}

const TONOS = {
  pago: {
    caja: "border-blue-200 bg-blue-50/40",
    arrastre: "border-blue-400 border-dashed bg-blue-50/60",
    aviso: "text-blue-600",
    boton: "bg-blue-600 hover:bg-blue-700",
    anillo: "focus-within:ring-blue-500",
  },
  reembolso: {
    caja: "border-red-200 bg-red-50/40",
    arrastre: "border-red-400 border-dashed bg-red-50/60",
    aviso: "text-red-600",
    boton: "bg-red-600 hover:bg-red-700",
    anillo: "focus-within:ring-red-500",
  },
} as const;

export default function FormularioDeRegistro({
  tono,
  titulo,
  campos,
  onCampos,
  maximo,
  ayudaMonto,
  textoBoton,
  valido,
  guardando,
  error,
  onGuardar,
  onCerrar,
  extra,
  leerComprobante,
  sinTope = false,
}: {
  readonly tono: keyof typeof TONOS;
  readonly titulo: string;
  readonly campos: CamposDelRegistro;
  readonly onCampos: (campos: CamposDelRegistro) => void;
  readonly maximo: number;
  /** Debajo del monto: «Saldo pendiente: $X» o «Falta por reembolsar: $X». */
  readonly ayudaMonto: string;
  readonly textoBoton: string;
  readonly valido: boolean;
  readonly guardando: boolean;
  readonly error: string | null;
  readonly onGuardar: () => void;
  readonly onCerrar: () => void;
  /** Lo propio de cada uno (en pagos, cómo se reparte entre las cuotas). */
  readonly extra?: ReactNode;
  /** «Registrar pago»: BelIA lee el comprobante al elegirlo. */
  readonly leerComprobante?: { quotationId: string; saldo: number };
  /**
   * «Registrar pago» desde el caso 353 (sprint 2): el monto puede pasar el
   * saldo; lo que sobra se decide en `extra`. El reembolso sigue con tope.
   */
  readonly sinTope?: boolean;
}) {
  const t = TONOS[tono];
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const belia = useLeerComprobante(leerComprobante, campos, onCampos);
  // EL COMPROBANTE PRIMERO (Felipe, 11-12-2026): «que primero se suba el
  // comprobante y mientras BelIA lee los comprobantes, que se achure todo».
  // Solo donde BelIA lee (pagos); el reembolso sigue en su orden.
  const primero = !!leerComprobante;
  const bloqueado = primero && belia.leyendo;
  const cambiar = (parte: Partial<CamposDelRegistro>) =>
    onCampos({ ...campos, ...parte });
  // Lo que escribe la persona: deja de ser de BelIA y no se pisa.
  const aMano = (campo: CampoLeido, parte: Partial<CamposDelRegistro>) => {
    belia.tocar(campo);
    cambiar(parte);
  };
  const deBelia = (campo: CampoLeido) => belia.propuestos.has(campo);
  const marco = (campo: CampoLeido) =>
    deBelia(campo) ? "rounded-lg ring-2 ring-blue-300 bg-blue-50/60" : "";
  const chip = (campo: CampoLeido) =>
    deBelia(campo) && (
      <span className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-blue-100 px-1.5 py-px text-[10px] font-semibold text-blue-700">
        <Sparkles size={10} /> BelIA lo leyó
      </span>
    );

  // Valida tipo y tamaño AL LLEGAR el archivo (revisión 10-08), no al enviar.
  const recibir = (f: File | null | undefined) => {
    if (!f) return;
    if (!(f.type.startsWith("image/") || f.type === "application/pdf")) {
      setErrorArchivo("El comprobante debe ser imagen o PDF.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setErrorArchivo("El comprobante no puede superar los 5 MB.");
      return;
    }
    setErrorArchivo(null);
    cambiar({ archivo: f });
    void belia.leer(f);
  };
  const { arrastrando, zona } = useArrastreDeArchivos((archivos) => {
    recibir(archivos[0]);
    if (archivos.length > 1)
      toast.warn(`Se tomó "${archivos[0].name}". El comprobante va de a uno.`);
  });

  const comprobante = (
    <div>
      <label className="text-xs font-semibold text-gray-600 whitespace-nowrap">
        Comprobante{" "}
        <span className="font-normal text-gray-400">
          (imagen o PDF · máx. 5 MB)
        </span>
      </label>
      <div className="mt-1.5 flex items-center gap-2.5">
        <label
          className={`cursor-pointer shrink-0 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 focus-within:ring-2 ${t.anillo}`}
        >
          Seleccionar archivo
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={(e) => {
              recibir(e.target.files?.[0]);
              // Valor limpio: re-elegir el MISMO archivo vuelve a sonar.
              e.currentTarget.value = "";
            }}
          />
        </label>
        <span
          className={
            arrastrando
              ? `text-xs font-bold ${t.aviso}`
              : "text-xs text-gray-400"
          }
        >
          {arrastrando ? "¡Suéltalo aquí! ↓" : "o arrastra aquí"}
        </span>
      </div>
      {campos.archivo && (
        <p className="text-xs text-gray-600 truncate mt-1">
          Listo para subir:{" "}
          <b className="text-gray-800">{campos.archivo.name}</b>
        </p>
      )}
      {belia.leyendo && (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-blue-700">
          <Sparkles size={12} /> BelIA está leyendo el comprobante: espera un
          momento, los datos se cargan solos.
        </p>
      )}
      {belia.avisos.map((a) => (
        <p key={a} className="mt-1 text-xs text-amber-700">
          {a}
        </p>
      ))}
      {belia.voucher && (
        <LineaDelVoucher
          voucher={belia.voucher}
          sinMonto={!belia.propuestos.has("monto")}
        />
      )}
      {belia.propuestos.size > 0 && (
        <p className="mt-1 text-xs text-blue-700">
          Revisa y corrige si hace falta: nada se guarda hasta que confirmes.
        </p>
      )}
    </div>
  );

  return (
    <div
      className={`border rounded-xl p-4 space-y-3 max-w-2xl transition-colors ${
        arrastrando ? t.arrastre : t.caja
      }`}
      {...zona}
    >
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-gray-800">{titulo}</h4>
        <button
          type="button"
          onClick={onCerrar}
          className="text-gray-400 hover:text-gray-600"
          aria-label="Cerrar"
        >
          <X size={16} />
        </button>
      </div>
      {primero && comprobante}
      <fieldset
        disabled={bloqueado}
        aria-busy={bloqueado}
        className={`space-y-3 min-w-0 rounded-lg transition-opacity ${
          bloqueado ? ACHURADO : ""
        }`}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-gray-600 whitespace-nowrap">
              Monto{chip("monto")}
            </label>
            <div className={marco("monto")}>
              <NumberInput
                value={campos.monto || undefined}
                onChange={(v) => aMano("monto", { monto: v || 0 })}
                min={0}
                max={sinTope ? undefined : maximo}
                formatThousands
                currency
                placeholder="0"
                className="text-right"
              />
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">{ayudaMonto}</p>
            {belia.superaElSaldo && deBelia("monto") && (
              <p className="text-[11px] text-amber-700 mt-0.5">
                BelIA leyó {clp(campos.monto)} y el saldo es {clp(maximo)}
                {sinTope
                  ? ": abajo eliges qué se hace con lo que sobra."
                  : ": revisa el monto."}
              </p>
            )}
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 whitespace-nowrap">
              Fecha{chip("fecha")}
            </label>
            <div className={marco("fecha")}>
              <input
                type="date"
                value={campos.fecha}
                onChange={(e) => aMano("fecha", { fecha: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-600 whitespace-nowrap">
            Medio de pago{chip("medio")}
          </label>
          <div className={marco("medio")}>
            <SelectWithSearch
              options={MEDIOS_DE_PAGO.map((m) => ({ value: m, label: m }))}
              value={campos.medio}
              onChange={(medio) => aMano("medio", { medio })}
              placeholder="Medio de pago"
              searchPlaceholder="Buscar medio…"
              noResultsText="Sin resultados"
            />
          </div>
        </div>
        {!primero && comprobante}
        <div>
          <label className="text-xs font-semibold text-gray-600">
            Notas (opcional)
          </label>
          <input
            type="text"
            value={campos.notas}
            onChange={(e) => cambiar({ notas: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
            placeholder="Información adicional…"
          />
        </div>
        {extra}
      </fieldset>
      {(errorArchivo || error) && (
        <p className="text-xs text-red-600">{errorArchivo || error}</p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCerrar}
          className="px-3 py-1.5 text-sm text-gray-600"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onGuardar}
          disabled={guardando || !valido || bloqueado}
          className={`px-4 py-1.5 text-white rounded-lg text-sm font-semibold disabled:opacity-50 ${t.boton}`}
        >
          {guardando ? "Guardando…" : textoBoton}
        </button>
      </div>
    </div>
  );
}
