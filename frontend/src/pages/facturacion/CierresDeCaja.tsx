import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "../../components/Modal";
import {
  getCierre,
  getCierres,
  getResumenDeCierres,
  type CierreDeCaja,
} from "../../services/caja.service";
import AprobarElCierre from "./AprobarElCierre";
import CadenaDelEfectivo, { CifrasDeLaCadena } from "./CadenaDelEfectivo";
import CambiosDelCierre from "./CambiosDelCierre";
import ChipDeApertura from "./ChipDeApertura";
import ChipDePulseras from "./ChipDePulseras";
import { hora } from "./horaDelCierre";
import ListaDelCierre from "./ListaDelCierre";
import PagosPorDecidir from "./PagosPorDecidir";
import { Seccion } from "./PiezasDelDocumento";

// LOS CIERRES DE LA CAJA DE RECEPCIÓN, PARA REVISARLOS (doc 19 §9.43,
// sprint 2; Felipe, 09-11: *"luego Camila valide viendo qué se vendió y
// cuánto debería tener"*). Desde el §9.54, la lista es la cadena del
// efectivo (`CadenaDelEfectivo`: abrió con, debía tener, cerró con, la
// franja entre turnos y las tres cifras de 7 días). Cada cierre en el panel
// de la derecha: con cuánto se abrió contra el cierre anterior (§9.53,
// `ChipDeApertura`); una sola lista por medio de pago, donde se corrige todo
// (§9.90, `ListaDelCierre`); la decisión (§9.89, `AprobarElCierre`), y los
// cambios, plegados (`CambiosDelCierre`).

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
          {c.comentario && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {c.cerrada_por_nombre ?? c.abierta_por_nombre} comentó:{" "}
              {c.comentario}
            </p>
          )}
          <PagosPorDecidir cierre={c} onCambio={alDia} />
          <ListaDelCierre cierre={c} onCambio={alDia} />
          {!!c.pulseras?.diferencia && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
              Pulseras: contó {c.pulseras.contadas}, deberían quedar{" "}
              {c.pulseras.deberian}
              <ChipDePulseras diferencia={c.pulseras.diferencia} />
            </p>
          )}
          {c.estado !== "abierta" && (
            <AprobarElCierre cierre={c} onCambio={alDia} />
          )}
          <CambiosDelCierre cierre={c} />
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
