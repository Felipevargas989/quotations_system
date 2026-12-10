import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import FileViewLink from "../../components/FileViewLink";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO } from "../../constants/facturacion";
import {
  aprobarSolicitud,
  getSolicitudes,
  rechazarSolicitud,
  type Solicitud,
} from "../../services/solicitudes.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diasDesde, masAntiguosPrimero } from "./antiguedad";
import ChipDeDias from "./ChipDeDias";
import ChipDeSolicitud from "./ChipDeSolicitud";
import { LLAVE_SOLICITUDES, clp, nombreDelTipo } from "./solicitudes";
import CajaDePendientes, { CLASE_TABLA } from "./CajaDePendientes";
import EmisionDeSeleccionadas from "./EmisionDeSeleccionadas";
import type { DatosDeLaFila, FilaParaEmitir, ResultadoDeLaFila } from "./tanda";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import { matchesSearch } from "../../utils/searchMatch";

// «SOLICITUDES» (doc 19 §9.45). Felipe, 09-11: recepción ya no emite al
// SII; manda la boleta o la factura al contado como solicitud. Aquí, quien
// tiene «Aprobar y emitir solicitudes» revisa cada una para que nada se
// boletee dos veces: «Emitir» (aprobar y emitir) corre la emisión de
// siempre, y «Rechazar» la deja sin emitir (su plata sigue en la caja del
// turno). Dos del mismo día con el mismo tipo, total y medio se avisan en
// ámbar. Una tabla con las mismas seis columnas arriba y abajo.
// §9.80 (Felipe, 09-12-2026: *"yo la selecciono y sigue el mismo proceso
// lógico"*): como en Eventos y Cabañas, se marcan y «Emitir seleccionadas»
// abre la misma ventana; cada una sale tal como la pidió recepción (el
// motor emite lo pedido: el tipo y el medio no se cambian ahí). «Rechazar»
// sigue por fila.

/** La solicitud como fila de la ventana común: fija, tal como se pidió. */
// §9.81: quien aprueba puede cambiar boleta por factura, el medio y el
// correo antes de emitir (las líneas y el total son los que pidió
// recepción). La solicitud sigue diciendo lo que pidió; el documento, lo
// que salió.
const filaDe = (s: Solicitud): FilaParaEmitir => ({
  id: String(s.id),
  titulo: s.para ?? nombreDelTipo(s.tipo),
  detalle: loVendido(s),
  quien: s.receptor?.razon_social || s.rut || s.solicitada_por_nombre,
  monto: s.total,
  inicial: {
    tipo: s.tipo === 33 ? "factura" : "boleta",
    medio: s.medio_de_pago,
    correo: s.correo ?? s.receptor?.correo ?? "",
    receptor: s.receptor
      ? { ...RECEPTOR_VACIO, ...s.receptor }
      : RECEPTOR_VACIO,
  },
});

const emitirSolicitud = async (
  id: string,
  d: DatosDeLaFila,
): Promise<ResultadoDeLaFila> => {
  const r = await aprobarSolicitud(Number(id), {
    tipo: d.tipo === "factura" ? 33 : 39,
    ...(d.medio ? { medio_de_pago: d.medio } : {}),
    correo: d.correo.trim() || null,
    ...(d.tipo === "factura" ? { receptor: d.receptor } : {}),
  });
  if (r.documento.estado === "por_confirmar") return { como: "por_confirmar" };
  return { como: "emitida", folio: r.documento.folio, aviso: r.aviso ?? null };
};

const medioDe = (m: string) =>
  MEDIOS_DE_PAGO.find((x) => x.value === m)?.label ?? m;

/** «22:04»: la hora en 24 h, para que no se parta («09:50 p. m.»). */
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
/** «09-11», como en el resto de Eventia (el navegador a veces da «9/11»). */
const dia = (iso: string) => {
  const d = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(d.getDate())}-${dos(d.getMonth() + 1)}`;
};
const esDeHoy = (iso: string) =>
  new Date(iso).toDateString() === new Date().toDateString();

/** Lo vendido en una línea («2 × Tinaja · 1 × Ticket diario»), sin la
 *  cabaña del comienzo, que ya va arriba. */
const loVendido = (s: Solicitud) =>
  s.lineas
    .map((l) => {
      const que =
        s.para && l.descripcion.startsWith(`${s.para} · `)
          ? l.descripcion.slice(s.para.length + 3)
          : l.descripcion;
      return `${l.cantidad} × ${que}`;
    })
    .join(" · ");
/** Lo mismo con el monto de cada línea, para leerlo entero con el mouse. */
const loVendidoConMontos = (s: Solicitud) =>
  s.lineas
    .map((l) => `${l.cantidad} × ${l.descripcion}: ${clp(l.monto)}`)
    .join("\n");

// Las mismas seis columnas en «Por aprobar» y en «Resueltas» (Felipe: lo que
// se repite va siempre en el mismo lugar).
const columnas = (casilla: ReactNode = null) => (
  <>
    <colgroup>
      <col className="w-9" />
      <col className="w-28" />
      <col />
      <col className="w-64" />
      <col className="w-28" />
      <col className="w-36" />
      {/* Cabe «Rechazar» + «Emitiendo…» sin cortarse (Felipe, 16-11). */}
      <col className="w-52" />
    </colgroup>
    <thead>
      <tr className="text-left text-xs text-gray-500">
        <th className="pl-3">{casilla}</th>
        <th className="px-2 py-2 font-medium">Pedida</th>
        <th className="px-2 py-2 font-medium">Documento</th>
        <th className="px-2 py-2 font-medium">Pago y correo</th>
        <th className="px-2 py-2 text-right font-medium">Total</th>
        <th className="px-2 py-2 font-medium">Estado</th>
        <th className="px-2 py-2 pr-4 text-right font-medium">Acción</th>
      </tr>
    </thead>
  </>
);
const CELDA = "px-2 py-2.5 align-top";
const ABAJO = "block truncate text-xs text-gray-500";

export default function SolicitudesPorAprobar({
  origen,
  limite,
}: {
  /** §9.74: dentro de la franja, la más antigua primero; con número, solo
   *  esas, y sin «Resueltas». */
  readonly limite?: number | null;
  /** §9.71 (09-12): en la pestaña de su origen, solo las de ahí (la que
   *  mezcla va donde su primer ítem, con el chip «También …»). Sin él,
   *  todas. */
  readonly origen?: "cabanas" | "recepcion";
} = {}) {
  const queryClient = useQueryClient();
  const consulta = useQuery({
    queryKey: LLAVE_SOLICITUDES,
    queryFn: getSolicitudes,
    refetchInterval: 30_000,
  });
  const [ocupada, setOcupada] = useState<number | null>(null);
  const [rechazando, setRechazando] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const [buscar, setBuscar] = useState("");
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set());
  const [enTanda, setEnTanda] = useState<Solicitud[] | null>(null);

  const todas = consulta.data?.solicitudes ?? [];
  const solicitudes = origen ? todas.filter((s) => s.origen === origen) : todas;
  const enEspera = solicitudes.filter(
    (s) => s.estado === "pendiente" || s.estado === "emitiendo",
  );
  const esperando = enEspera.filter((s) =>
    matchesSearch(
      buscar,
      nombreDelTipo(s.tipo),
      s.para,
      s.rut,
      s.correo,
      s.solicitada_por_nombre,
      clp(s.total),
      ...s.lineas.map((l) => l.descripcion),
    ),
  );
  const porResolver =
    limite === undefined
      ? esperando
      : masAntiguosPrimero(esperando, (s) => s.created_at).slice(
          0,
          limite ?? undefined,
        );
  // La última resuelta arriba (08-12-2026: se pueden aprobar de una vez
  // pedidas de semanas atrás).
  const resueltas = solicitudes
    .filter((s) => s.estado === "aprobada" || s.estado === "rechazada")
    .sort((a, b) => (b.resuelta_en ?? "").localeCompare(a.resuelta_en ?? ""));
  const refrescar = () => {
    void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
    void queryClient.invalidateQueries({ queryKey: ["facturacion", "lista"] });
  };

  const rechazar = async (s: Solicitud) => {
    setOcupada(s.id);
    try {
      await rechazarSolicitud(s.id, motivo.trim() || null);
      toast.success("Solicitud rechazada: no se emite.");
      setRechazando(null);
      setMotivo("");
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo rechazar la solicitud."));
    } finally {
      setOcupada(null);
      refrescar();
    }
  };

  if (limite === 0) return null;
  if (consulta.isPending)
    return <p className="text-sm text-gray-400">Cargando las solicitudes…</p>;

  // Cada solicitud en dos líneas, y nada se parte: lo que no cabe termina
  // en «…» y se lee entero al pasar el mouse (Felipe, 09-11: «mejoremos
  // estas tablas»; la maqueta que aprobó).
  const marcar = (id: number, si: boolean) =>
    setMarcadas((m) => {
      const n = new Set(m);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });
  const marcables = porResolver.filter((s) => s.estado === "pendiente");
  const elegidas = enEspera.filter(
    (s) => s.estado === "pendiente" && marcadas.has(s.id),
  );

  const fila = (s: Solicitud, conAcciones: boolean) => {
    const igual = s.igual_a ? todas.find((o) => o.id === s.igual_a) : null;
    const cuando =
      conAcciones && esDeHoy(s.created_at)
        ? hora(s.created_at)
        : `${dia(s.created_at)} ${hora(s.created_at)}`;
    const documento = `${nombreDelTipo(s.tipo)}${s.para ? ` · ${s.para}` : ""}`;
    const vendido = `${s.rut ? `${s.rut} · ` : ""}${loVendido(s)}`;
    return [
      <tr
        key={s.id}
        onClick={(ev) => {
          // Como en Eventos y Cabañas: pinchar la fila la marca.
          if (
            !conAcciones ||
            s.estado !== "pendiente" ||
            (ev.target as HTMLElement).closest("a, button, input, label")
          )
            return;
          marcar(s.id, !marcadas.has(s.id));
        }}
        className={`border-t border-gray-100 ${conAcciones && marcadas.has(s.id) ? "bg-blue-50" : ""} ${conAcciones && s.estado === "pendiente" ? "cursor-pointer hover:bg-blue-50/60" : ""}`}
      >
        <td className={`${CELDA} pl-3`}>
          {conAcciones && s.estado === "pendiente" && (
            <input
              type="checkbox"
              aria-label={`Marcar la solicitud de ${hora(s.created_at)}`}
              checked={marcadas.has(s.id)}
              onChange={(ev) => marcar(s.id, ev.target.checked)}
            />
          )}
        </td>
        <td className={`${CELDA} whitespace-nowrap text-gray-900`}>
          {cuando}
          {conAcciones && (
            <span className="ml-1.5">
              <ChipDeDias dias={diasDesde(s.created_at)} />
            </span>
          )}
          <span className={ABAJO}>{s.solicitada_por_nombre}</span>
        </td>
        <td className={`${CELDA} max-w-0`}>
          <span
            title={documento}
            className="block truncate font-medium text-gray-900"
          >
            {documento}
            {origen && s.mezcla && (
              <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                {origen === "cabanas" ? "También Recepción" : "También Cabañas"}
              </span>
            )}
          </span>
          <span title={loVendidoConMontos(s)} className={ABAJO}>
            {vendido}
          </span>
        </td>
        <td className={`${CELDA} max-w-0 text-gray-900`}>
          {medioDe(s.medio_de_pago)}
          <span title={s.correo ?? undefined} className={ABAJO}>
            {s.correo ?? "Sin correo"}
          </span>
        </td>
        <td
          className={`${CELDA} whitespace-nowrap text-right font-semibold text-gray-900`}
        >
          {clp(s.total)}
        </td>
        <td className={`${CELDA} max-w-0`}>
          <ChipDeSolicitud
            solicitud={s}
            alinear="izquierda"
            aviso={
              conAcciones && igual
                ? `Igual a la de ${hora(igual.created_at)}`
                : null
            }
          />
        </td>
        <td className={`${CELDA} whitespace-nowrap pr-4 text-right`}>
          {conAcciones ? (
            s.estado === "pendiente" ? (
              <span className="inline-flex gap-1.5">
                <button
                  type="button"
                  disabled={ocupada !== null}
                  onClick={() => {
                    setMotivo("");
                    setRechazando(s.id);
                  }}
                  className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Rechazar
                </button>
              </span>
            ) : (
              <span className="text-gray-300">—</span>
            )
          ) : (
            <>
              {s.estado === "aprobada" && s.documento?.pdf_path ? (
                <span className="text-xs">
                  <FileViewLink
                    url={s.documento.pdf_path}
                    title={`${nombreDelTipo(s.tipo)} ${s.documento.folio ?? ""}.pdf`}
                  />
                </span>
              ) : (
                <span className="text-gray-300">—</span>
              )}
              <span className={ABAJO}>{s.resuelta_por_nombre ?? ""}</span>
            </>
          )}
        </td>
      </tr>,
      conAcciones && rechazando === s.id && (
        <tr key={`${s.id}-rechazar`}>
          <td colSpan={7} className="px-4 pb-2.5">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <input
                type="text"
                value={motivo}
                maxLength={300}
                placeholder="Motivo (opcional)"
                onChange={(e) => setMotivo(e.target.value)}
                className="w-64 rounded-lg border border-gray-300 px-2 py-1 text-xs"
              />
              <ConfirmInline
                question="¿Rechazarla? No se emite."
                yesLabel="Rechazar"
                busy={ocupada === s.id}
                onYes={() => void rechazar(s)}
                onNo={() => {
                  setRechazando(null);
                  setMotivo("");
                }}
              />
            </div>
          </td>
        </tr>
      ),
      conAcciones && igual && (
        <tr key={`${s.id}-igual`}>
          <td colSpan={7} className="px-4 pb-2.5">
            <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
              <AlertTriangle size={13} />
              Igual a otra de las {hora(igual.created_at)} (
              {nombreDelTipo(igual.tipo)} por {clp(igual.total)},{" "}
              {medioDe(igual.medio_de_pago)}): revisa que no sea la misma.
            </p>
          </td>
        </tr>
      ),
      conAcciones && s.error && (
        <tr key={`${s.id}-error`}>
          <td colSpan={7} className="px-4 pb-2.5">
            <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800">
              {s.estado === "emitiendo"
                ? `No se sabe si salió: ${s.error}. Revísala en «Documentos» antes de hacer nada.`
                : `La última vez no salió: ${s.error}`}
            </p>
          </td>
        </tr>
      ),
    ];
  };

  const cuerpo = (filas: Solicitud[], conAcciones: boolean) => (
    <table className={`${CLASE_TABLA} min-w-[58rem] table-fixed`}>
      {columnas(
        conAcciones && marcables.length > 0 ? (
          <input
            type="checkbox"
            aria-label="Marcar todas"
            checked={marcables.every((s) => marcadas.has(s.id))}
            onChange={(ev) =>
              setMarcadas((m) => {
                const n = new Set(m);
                for (const s of marcables)
                  if (ev.target.checked) n.add(s.id);
                  else n.delete(s.id);
                return n;
              })
            }
          />
        ) : null,
      )}
      <tbody>{filas.map((s) => fila(s, conAcciones))}</tbody>
    </table>
  );
  const tabla = (filas: Solicitud[], conAcciones: boolean) => (
    <div className="overflow-x-auto">{cuerpo(filas, conAcciones)}</div>
  );

  return (
    <div className="space-y-6">
      {enTanda && (
        <EmisionDeSeleccionadas
          filas={enTanda.map(filaDe)}
          fuente="lo que pidió recepción"
          emitirUna={emitirSolicitud}
          onCambio={refrescar}
          onCerrar={() => {
            setEnTanda(null);
            setMarcadas(new Set());
            refrescar();
          }}
        />
      )}
      <CajaDePendientes
        buscar={buscar}
        onBuscar={setBuscar}
        placeholder="Buscar por cliente, RUT, correo, quién la pidió o lo vendido"
        accion={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEnTanda(elegidas)}
              disabled={elegidas.length === 0}
              title={
                elegidas.length === 0
                  ? "Marca las solicitudes que vas a emitir"
                  : undefined
              }
              className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Emitir seleccionadas
              {elegidas.length > 0 ? ` (${elegidas.length})` : ""}
            </button>
          </div>
        }
        vacio={
          enEspera.length === 0
            ? "No hay solicitudes esperando."
            : porResolver.length === 0
              ? `Ninguna solicitud coincide con «${buscar.trim()}».`
              : null
        }
      >
        {cuerpo(porResolver, true)}
      </CajaDePendientes>
      {limite == null && resueltas.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white">
          <h2 className="flex items-baseline gap-2 border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">
            Resueltas
            <span className="text-xs font-normal text-gray-400">
              últimos 7 días
            </span>
          </h2>
          {tabla(resueltas, false)}
        </section>
      )}
    </div>
  );
}
