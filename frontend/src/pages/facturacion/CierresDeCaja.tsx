import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "../../components/Modal";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import {
  MEDIOS_DE_PAGO,
  nombreDelMedio,
  type MedioDePago,
} from "../../constants/facturacion";
import {
  corregirMedio,
  corregirMedioDeSolicitud,
  getCierre,
  getCierres,
  getResumenDeCierres,
  type CierreDeCaja,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import AprobarElCierre from "./AprobarElCierre";
import CadenaDelEfectivo, { CifrasDeLaCadena } from "./CadenaDelEfectivo";
import ChipDeApertura from "./ChipDeApertura";
import ChipDePulseras from "./ChipDePulseras";
import CuadreDelCierre from "./CuadreDelCierre";
import { hora } from "./horaDelCierre";
import MovimientosDelCierre from "./MovimientosDelCierre";
import PagosDeAlohaDelCierre from "./PagosDeAlohaDelCierre";
import { Seccion } from "./PiezasDelDocumento";

// LOS CIERRES DE LA CAJA DE RECEPCIÓN, PARA REVISARLOS (doc 19 §9.43,
// sprint 2; Felipe, 09-11: *"luego Camila valide viendo qué se vendió y
// cuánto debería tener"*). Desde el §9.54, la lista es la cadena del
// efectivo (`CadenaDelEfectivo`: abrió con, debía tener, cerró con, la
// franja entre turnos y las tres cifras de 7 días). Cada cierre en el panel
// de la derecha: con cuánto se abrió contra el cierre anterior (§9.53,
// `ChipDeApertura`); por medio de pago, lo informado, lo validado, lo de
// Eventia y la diferencia (§9.89, `CuadreDelCierre`); sus documentos, con el medio de pago que se corrige ahí; lo
// vendido; los ingresos y los retiros (§9.51, `MovimientosDelCierre`); y
// aprobarlo u observarlo (§9.89, `AprobarElCierre`).

const clp = (n: number) =>
  `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-CL")}`;
const dia = (iso: string) =>
  new Date(iso).toLocaleDateString("es-CL", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
/** «a las 18:05», y «a la 01:30» con la una. */
const aLas = (iso: string) => {
  const h = hora(iso);
  return `${h.startsWith("01") ? "a la" : "a las"} ${h}`;
};
/** §9.45: las solicitudes de recepción del turno cuentan en la caja. */
const ESTADO_DE_SOLICITUD: Record<string, string> = {
  solicitud_pendiente: "solicitud pendiente",
  solicitud_rechazada: "solicitud rechazada (no va al SII)",
  solicitud_aprobada: "solicitud aprobada, por confirmar",
};
const NOMBRE_DEL_TIPO: Record<number, string> = {
  33: "Factura",
  39: "Boleta",
};

function Detalle({
  id,
  onCerrar,
}: {
  readonly id: number;
  readonly onCerrar: () => void;
}) {
  const queryClient = useQueryClient();
  const cierre = useQuery({
    queryKey: ["caja", "cierre", id],
    queryFn: () => getCierre(id),
  });
  const alDia = (c: CierreDeCaja) => {
    queryClient.setQueryData(["caja", "cierre", id], c);
    void queryClient.invalidateQueries({ queryKey: ["caja", "cierres"] });
  };
  const corregir = useMutation({
    // §9.45: una solicitud de recepción se corrige por su propia puerta.
    mutationFn: (v: {
      documentoId: number;
      solicitud: boolean;
      medio: MedioDePago;
    }) =>
      v.solicitud
        ? corregirMedioDeSolicitud(id, v.documentoId, v.medio)
        : corregirMedio(id, v.documentoId, v.medio),
    onSuccess: alDia,
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo corregir el medio de pago.")),
  });
  const c = cierre.data;
  return (
    <Modal
      lado="derecha"
      ancho="max-w-2xl"
      titulo={c ? `Caja del ${dia(c.abierta_en)}` : "Cierre de la caja"}
      onCerrar={onCerrar}
    >
      {!c ? (
        <p className="text-sm text-gray-400">Cargando el cierre…</p>
      ) : (
        <div className="space-y-4">
          {/* Quién abrió y quién cerró, cada uno con su hora: los dos salen
              del perfil de la sesión (Felipe, 09-11: *"que diga las dos"*). */}
          <p className="text-sm text-gray-700">
            Abrió <strong>{c.abierta_por_nombre}</strong> {aLas(c.abierta_en)} ·{" "}
            {c.cerrada_en ? (
              <>
                Cerró <strong>{c.cerrada_por_nombre ?? "—"}</strong>
                {dia(c.cerrada_en) !== dia(c.abierta_en) &&
                  ` el ${dia(c.cerrada_en)}`}{" "}
                {aLas(c.cerrada_en)}
              </>
            ) : (
              "Sigue abierta"
            )}
          </p>
          {/* §9.53: con cuánto se abrió y si calza con el cierre anterior. */}
          <div className="flex flex-wrap items-start justify-between gap-2 text-sm text-gray-700">
            <p>
              Abrió con <strong>{clp(c.sencillo_inicial)}</strong>
              {c.apertura && (
                <span className="text-gray-500">
                  {" "}
                  · cierre anterior {clp(c.apertura.cierre_anterior)}
                </span>
              )}
            </p>
            <ChipDeApertura apertura={c.apertura} />
          </div>
          <CuadreDelCierre cierre={c} onCambio={alDia} />

          <Seccion titulo="Documentos del turno">
            {c.documentos.length === 0 ? (
              <p className="text-xs text-gray-400">Sin documentos.</p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {c.documentos.map((d) => (
                  <li
                    key={`${d.solicitud_id ? "s" : "d"}${d.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                  >
                    <span
                      className={
                        d.estado === "emitido" || d.solicitud_id
                          ? ""
                          : "text-gray-400"
                      }
                    >
                      {NOMBRE_DEL_TIPO[d.tipo] ?? "Documento"}{" "}
                      {d.solicitud_id ? "" : (d.folio ?? "s/n")}
                      {d.emitido_en && ` · ${hora(d.emitido_en)}`} ·{" "}
                      {clp(d.total)}
                      {d.solicitud_id
                        ? ` · ${ESTADO_DE_SOLICITUD[d.estado] ?? "solicitud"}`
                        : d.estado !== "emitido" &&
                          ` · ${d.estado.replace("_", " ")}`}
                      {d.de_aloha && (
                        <span className="block text-xs text-sky-700">
                          cabaña: se corrige en «Pagos de cabañas»
                        </span>
                      )}
                    </span>
                    {/* §9.89: el de una cabaña se corrige en su pago. */}
                    {d.de_aloha ? (
                      <span className="whitespace-nowrap text-xs font-medium text-gray-600">
                        {nombreDelMedio(d.medio_de_pago) ?? "Sin medio"}
                      </span>
                    ) : (
                      <span className="w-40">
                        <SelectWithSearch
                          options={MEDIOS_DE_PAGO.map((m) => ({
                            value: m.value,
                            label: m.label,
                          }))}
                          value={d.medio_de_pago ?? ""}
                          onChange={(v) =>
                            v &&
                            v !== d.medio_de_pago &&
                            corregir.mutate({
                              documentoId: d.id,
                              solicitud: !!d.solicitud_id,
                              medio: v as MedioDePago,
                            })
                          }
                          placeholder="Sin medio"
                          tamano="sm"
                          sinLimpiar
                          mostrarConteo={false}
                        />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {c.correcciones.length > 0 && (
              <ul className="space-y-0.5 text-xs text-gray-500">
                {c.correcciones.map((x) => {
                  const d = c.documentos.find((y) =>
                    x.solicitud_id
                      ? y.solicitud_id === x.solicitud_id
                      : !y.solicitud_id && y.id === x.documento_id,
                  );
                  return (
                    <li key={x.id}>
                      {d
                        ? `${NOMBRE_DEL_TIPO[d.tipo] ?? ""} ${d.solicitud_id ? "solicitada" : (d.folio ?? "")}`
                        : x.solicitud_id
                          ? "Solicitud"
                          : "Documento"}{" "}
                      pasado de {nombreDelMedio(x.medio_antes) ?? "sin medio"} a{" "}
                      {nombreDelMedio(x.medio_despues)} por{" "}
                      {x.corregido_por_nombre ?? "—"}, {dia(x.created_at)}{" "}
                      {hora(x.created_at)}.
                    </li>
                  );
                })}
              </ul>
            )}
          </Seccion>

          <PagosDeAlohaDelCierre cierre={c} onCambio={alDia} />

          {c.pulseras && (
            <Seccion titulo="Pulseras">
              <p className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
                <ChipDePulseras diferencia={c.pulseras.diferencia} />
                Contó {c.pulseras.contadas} · deberían quedar{" "}
                {c.pulseras.deberian}
              </p>
            </Seccion>
          )}

          <Seccion titulo="Lo vendido en el turno">
            <table className="w-full table-fixed text-sm">
              <tbody>
                {c.cuadre.vendidoPorItem.map((i) => (
                  <tr
                    key={`${i.tarifario_id}-${i.nombre}`}
                    className="border-t border-gray-100 first:border-t-0"
                  >
                    <td className="w-[60%] py-1.5">{i.nombre}</td>
                    <td className="py-1.5 text-right">{i.cantidad}</td>
                    <td className="py-1.5 text-right">{clp(i.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-gray-500">
              Comentario de {c.cerrada_por_nombre ?? c.abierta_por_nombre}:{" "}
              {c.comentario ?? "sin comentario"}
            </p>
          </Seccion>

          <MovimientosDelCierre cierre={c} onCambio={alDia} />

          {c.estado !== "abierta" && (
            <AprobarElCierre cierre={c} onCambio={alDia} />
          )}
        </div>
      )}
    </Modal>
  );
}

export default function CierresDeCaja({
  onAbrirLaCaja,
}: {
  /** §9.55: pinchar la fila de la caja abierta abre su panel (el de la
   *  pestaña Caja) en vez del detalle de un cierre. */
  readonly onAbrirLaCaja?: () => void;
} = {}) {
  const cierres = useQuery({
    queryKey: ["caja", "cierres"],
    queryFn: getCierres,
  });
  // §9.54: las tres cifras de los últimos 7 días.
  const resumen = useQuery({
    queryKey: ["caja", "cierres", "resumen"],
    queryFn: getResumenDeCierres,
  });
  const [abierto, setAbierto] = useState<number | null>(null);
  const lista = cierres.data ?? [];
  return (
    <Seccion titulo="Cierres de la caja de recepción">
      <CifrasDeLaCadena resumen={resumen.data} />
      {cierres.isPending ? (
        <p className="text-sm text-gray-400">Cargando los cierres…</p>
      ) : lista.length === 0 ? (
        <p className="text-sm text-gray-500">Todavía no hay cierres.</p>
      ) : (
        <CadenaDelEfectivo
          lista={lista}
          onAbrir={(id) =>
            onAbrirLaCaja &&
            lista.find((x) => x.id === id)?.estado === "abierta"
              ? onAbrirLaCaja()
              : setAbierto(id)
          }
        />
      )}
      {abierto != null && (
        <Detalle id={abierto} onCerrar={() => setAbierto(null)} />
      )}
    </Seccion>
  );
}
