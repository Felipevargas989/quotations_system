import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import { nombreDelMedio } from "../../constants/facturacion";
import {
  anotarEnElCierre,
  corregirMovimiento,
  quitarMovimiento,
  traerPagoDeEvento,
  type CierreDeCaja,
  type MovimientoDeCaja,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import FormularioDelMovimiento from "./FormularioDelMovimiento";
import { movimientosDe, TIPO } from "./tipoDeMovimiento";
import { Seccion } from "./PiezasDelDocumento";
import TraerPagoDeEvento from "./TraerPagoDeEvento";

// LOS INGRESOS Y LOS RETIROS DE UN CIERRE, PARA REVISARLOS (doc 19 §9.51).
// Los totales en líneas separadas y, por hora, cada movimiento con su chip,
// su motivo, la hora y quién lo anotó (si se sabe), y el monto con signo.
// Un ingreso no es venta: va aparte de «Lo vendido».
//
// Desde el §9.86, con la caja ya cerrada, quien revisa anota lo que
// recepción no supo, trae el pago de un evento, corrige y quita. Lo que
// declaró recepción no se toca; cada cambio queda escrito debajo.

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });
/** «16-12 09:40»: lo de después del cierre puede ser de otro día. */
const diaYHora = (iso: string) =>
  `${new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" })} ${hora(iso)}`;

/** Lo que decía antes de una corrección: solo lo que cambió de vista. */
const loDeAntes = (
  a: NonNullable<MovimientoDeCaja["cambios"]>[number]["antes"],
) =>
  [
    TIPO[a.tipo].chip,
    clp(a.monto),
    ...(a.tipo === "ingreso" ? [nombreDelMedio(a.medio)] : []),
    a.motivo,
  ].join(" · ");

type Abierto =
  | { que: "anotar" | "evento" }
  | { que: "corregir" | "quitar"; id: number }
  | null;

const ICONO = "rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700";

export default function MovimientosDelCierre({
  cierre: c,
  onCambio,
}: {
  readonly cierre: CierreDeCaja;
  /** El cierre como quedó, con la diferencia recalculada. */
  readonly onCambio: (c: CierreDeCaja) => void;
}) {
  const [abierto, setAbierto] = useState<Abierto>(null);
  const cambiar = useMutation({
    mutationFn: (hacer: () => Promise<CierreDeCaja>) => hacer(),
    onSuccess: (nuevo) => {
      onCambio(nuevo);
      setAbierto(null);
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo guardar el movimiento.")),
  });
  const cerrar = () => setAbierto(null);
  const cerrada = c.estado !== "abierta";
  const movimientos = movimientosDe(c);
  const ingresos = c.cuadre.ingresos ?? 0;

  return (
    <Seccion titulo="Movimientos del turno">
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span>
          Ingresos{" "}
          <span className={`font-medium ${TIPO.ingreso.claseMonto}`}>
            +{clp(ingresos)}
          </span>
        </span>
        <span>
          Retiros{" "}
          <span className={`font-medium ${TIPO.retiro.claseMonto}`}>
            −{clp(c.cuadre.retiros)}
          </span>
        </span>
        {/* §9.56: lo gastado, aparte de los retiros. */}
        <span>
          Gastos{" "}
          <span className={`font-medium ${TIPO.gasto.claseMonto}`}>
            −{clp(c.cuadre.gastos ?? 0)}
          </span>
        </span>
      </div>
      {movimientos.length === 0 ? (
        <p className="text-xs text-gray-400">Sin movimientos.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {movimientos.map((m) => {
            const t = TIPO[m.tipo];
            if (abierto?.que === "corregir" && abierto.id === m.id)
              return (
                <li key={`${m.tipo}-${m.id}`} className="py-1.5">
                  <FormularioDelMovimiento
                    inicial={m}
                    guardando={cambiar.isPending}
                    onGuardar={(d) =>
                      cambiar.mutate(() => corregirMovimiento(c.id, m.id, d))
                    }
                    onCancelar={cerrar}
                  />
                </li>
              );
            return (
              <li key={`${m.tipo}-${m.id}`} className="py-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${t.claseChip}`}
                  >
                    {t.chip}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate" title={m.motivo}>
                      {m.motivo}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {m.medio && m.medio !== "efectivo"
                        ? `${nombreDelMedio(m.medio)} · `
                        : ""}
                      {m.despues_del_cierre
                        ? diaYHora(m.creado_en)
                        : hora(m.creado_en)}
                      {m.creado_por_nombre ? ` · ${m.creado_por_nombre}` : ""}
                      {m.despues_del_cierre && (
                        <span className="ml-1 whitespace-nowrap font-medium text-blue-700">
                          Después del cierre
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    className={`whitespace-nowrap text-right font-medium ${t.claseMonto}`}
                  >
                    {t.signo}
                    {clp(m.monto)}
                  </span>
                  {cerrada && (
                    <span className="flex">
                      <button
                        type="button"
                        aria-label={`Corregir ${m.motivo}`}
                        title="Corregir"
                        onClick={() =>
                          setAbierto({ que: "corregir", id: m.id })
                        }
                        className={ICONO}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Quitar ${m.motivo}`}
                        title="Quitar"
                        onClick={() => setAbierto({ que: "quitar", id: m.id })}
                        className={ICONO}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </span>
                  )}
                </div>
                {(m.cambios ?? []).map((x) => (
                  <p key={x.en} className="mt-0.5 text-xs text-gray-500">
                    Antes: {loDeAntes(x.antes)}. Lo corrigió {x.por ?? "—"},{" "}
                    {diaYHora(x.en)}.
                  </p>
                ))}
                {abierto?.que === "quitar" && abierto.id === m.id && (
                  <div className="mt-1 flex justify-end">
                    <ConfirmInline
                      question="¿Quitar este movimiento?"
                      yesLabel="Sí, quitar"
                      busy={cambiar.isPending}
                      onYes={() =>
                        cambiar.mutate(() => quitarMovimiento(c.id, m.id))
                      }
                      onNo={cerrar}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {(c.quitados ?? []).map((m) => (
        <p key={m.id} className="text-xs text-gray-500">
          <span className="line-through">
            {TIPO[m.tipo].chip} · {m.motivo} · {clp(m.monto)}
          </span>{" "}
          Lo quitó {m.quitado_por_nombre ?? "—"}, {diaYHora(m.quitado_en)}.
        </p>
      ))}
      {cerrada &&
        (abierto?.que === "anotar" ? (
          <FormularioDelMovimiento
            guardando={cambiar.isPending}
            onGuardar={(d) => cambiar.mutate(() => anotarEnElCierre(c.id, d))}
            onCancelar={cerrar}
          />
        ) : abierto?.que === "evento" ? (
          <TraerPagoDeEvento
            cierreId={c.id}
            guardando={cambiar.isPending}
            onTraer={(d) => cambiar.mutate(() => traerPagoDeEvento(c.id, d))}
            onCancelar={cerrar}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAbierto({ que: "anotar" })}
              className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Anotar movimiento
            </button>
            <button
              type="button"
              onClick={() => setAbierto({ que: "evento" })}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
            >
              Traer pago de un evento
            </button>
          </div>
        ))}
    </Seccion>
  );
}
