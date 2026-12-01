import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, CalendarDays, CheckCircle2 } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import QuantitySelector from "../../components/QuantitySelector";
import { toast } from "../../components/toast/Toast";
import {
  cerrarCabanas,
  deshacerCierres,
  getCierresDeCabanas,
} from "../../services/aloha.service";
import { humanizeApiError } from "../../utils/apiErrors";

// CERRAR CABAÑAS EN ALOHA (doc 26 §5.4; maqueta aprobada por Felipe el
// 30-11-2026). Se abre al aceptar una cotización con alojamiento: las
// noches, cuántas cabañas de cada tipo (sugeridas por las personas,
// editables) y lo libre en Aloha. Si la cotización no tiene alojamiento o
// la empresa no está conectada a Aloha, no se muestra y sigue de largo.

/** «lunes 14-12» desde «2026-12-14» (fecha del día, sin hora). */
const diaLargo = (f: string) => {
  const d = new Date(`${f}T12:00:00Z`);
  const dia = d.toLocaleDateString("es-CL", {
    weekday: "long",
    timeZone: "UTC",
  });
  return `${dia} ${f.slice(8, 10)}-${f.slice(5, 7)}`;
};

export default function CerrarCabanasEnAloha({
  quotationId,
  onListo,
}: {
  readonly quotationId: string;
  /** Al cerrar la ventana (o al no haber nada que cerrar). */
  readonly onListo: () => void;
}) {
  const q = useQuery({
    queryKey: ["aloha", "cierres", quotationId],
    queryFn: () => getCierresDeCabanas(quotationId),
    staleTime: 0,
    retry: false,
  });
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [enviando, setEnviando] = useState(false);
  const [liberando, setLiberando] = useState(false);

  const datos = q.data;
  const activos = (datos?.cierres ?? []).filter((c) => c.estado === "cerrada");
  const nada =
    q.isError ||
    (datos && (!datos.conectado || (!datos.propuesta && !activos.length)));

  useEffect(() => {
    if (nada) onListo();
  }, [nada, onListo]);

  useEffect(() => {
    if (datos?.sugerencia) setCantidades(datos.sugerencia);
  }, [datos?.sugerencia]);

  const camas = useMemo(
    () =>
      (datos?.tipos ?? []).reduce(
        (s, t) => s + (cantidades[t.unit_id] ?? 0) * t.capacidad,
        0,
      ),
    [datos?.tipos, cantidades],
  );
  const total = Object.values(cantidades).reduce((s, n) => s + n, 0);

  if (q.isLoading || nada || !datos) return null;
  const p = datos.propuesta;
  const subtitulo = `C-${datos.cotizacion.numero}${
    datos.cotizacion.cliente ? ` · ${datos.cotizacion.cliente}` : ""
  }${p ? ` · ${p.personas} personas alojadas` : ""}`;

  const cerrar = async () => {
    if (!p) return;
    setEnviando(true);
    try {
      const r = await cerrarCabanas(quotationId, {
        llegada: p.llegada,
        salida: p.salida,
        cantidades: Object.entries(cantidades).map(([unit_id, cantidad]) => ({
          unit_id,
          cantidad,
        })),
      });
      if (r.aviso) toast.warn(r.aviso, { sticky: true });
      else toast.success(`${r.cerradas.length} cabañas cerradas en Aloha`);
      onListo();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudieron cerrar las cabañas."));
      void q.refetch();
    } finally {
      setEnviando(false);
    }
  };

  const deshacer = async () => {
    setEnviando(true);
    try {
      const r = await deshacerCierres(quotationId);
      if (r.aviso) toast.warn(r.aviso, { sticky: true });
      else toast.success(`${r.canceladas} cabañas liberadas en Aloha`);
      setLiberando(false);
      await q.refetch();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudieron liberar las cabañas."));
    } finally {
      setEnviando(false);
    }
  };

  if (activos.length > 0)
    return (
      <Modal
        titulo="Cabañas cerradas en Aloha"
        subtitulo={subtitulo}
        ancho="max-w-lg"
        onCerrar={onListo}
        pie={
          <div className="flex items-center justify-between gap-3">
            {liberando ? (
              <ConfirmInline
                question={`¿Liberar las ${activos.length} cabañas en Aloha?`}
                yesLabel="Liberar"
                busy={enviando}
                onYes={() => void deshacer()}
                onNo={() => setLiberando(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setLiberando(true)}
                className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
              >
                Liberar cabañas
              </button>
            )}
            <button
              type="button"
              onClick={onListo}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Listo
            </button>
          </div>
        }
      >
        <ul className="space-y-2">
          {activos.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm"
            >
              <span className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 size={16} /> {c.tipo}
              </span>
              <span className="text-xs text-emerald-700">
                {c.codigo ?? ""} · {diaLargo(c.llegada)} al {diaLargo(c.salida)}
              </span>
            </li>
          ))}
        </ul>
      </Modal>
    );

  if (!p) return null;
  const alcanza = camas >= p.personas;
  return (
    <Modal
      titulo={
        <span className="flex items-center gap-2">
          <BedDouble size={18} className="text-blue-600" /> Cerrar cabañas en
          Aloha
        </span>
      }
      subtitulo={subtitulo}
      ancho="max-w-lg"
      onCerrar={onListo}
      pie={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onListo}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            Ahora no
          </button>
          <button
            type="button"
            disabled={enviando || total === 0}
            onClick={() => void cerrar()}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Cerrando…" : `Cerrar ${total} cabañas`}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
          <CalendarDays size={16} />
          {p.noches === 1
            ? `Noche del ${diaLargo(p.llegada)} (sale el ${diaLargo(p.salida)})`
            : `${p.noches} noches: llega el ${diaLargo(p.llegada)} y sale el ${diaLargo(p.salida)}`}
        </div>
        <ul className="divide-y divide-gray-100">
          {datos.tipos.map((t) => (
            <li
              key={t.unit_id}
              className="flex items-center justify-between py-2"
            >
              <div>
                <div className="text-sm text-gray-900">{t.nombre}</div>
                <div
                  className={`text-xs ${t.libres === 0 ? "text-red-600" : "text-gray-500"}`}
                >
                  {t.libres === 0
                    ? "Sin cupo esas noches"
                    : `${t.libres} libres esas noches`}
                </div>
              </div>
              <QuantitySelector
                value={cantidades[t.unit_id] ?? 0}
                min={0}
                max={t.libres}
                disabled={t.libres === 0}
                onChange={(n) =>
                  setCantidades((c) => ({ ...c, [t.unit_id]: n }))
                }
              />
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between border-t border-gray-200 pt-3 text-sm">
          <span className="text-gray-500">Camas</span>
          <span className="font-semibold text-gray-900">
            {camas} de {p.personas} personas
          </span>
        </div>
        <p
          className={`text-xs ${alcanza ? "text-emerald-700" : "text-amber-700"}`}
        >
          {alcanza
            ? `Alcanza para todos. Se crean ${total} reservas «Eventia C-${datos.cotizacion.numero}» en Aloha, sin correo al huésped.`
            : `Faltan ${p.personas - camas} camas.`}
        </p>
      </div>
    </Modal>
  );
}
