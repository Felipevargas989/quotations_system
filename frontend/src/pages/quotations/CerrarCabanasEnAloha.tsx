import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, CalendarDays, CheckCircle2 } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import QuantitySelector from "../../components/QuantitySelector";
import { toast } from "../../components/toast/Toast";
import {
  cerrarCabanas,
  deshacerCierres,
  getCabanasLibres,
  getCierresDeCabanas,
  type TipoDeCabana,
} from "../../services/aloha.service";
import { humanizeApiError } from "../../utils/apiErrors";

// CERRAR CABAÑAS EN ALOHA (doc 26 §5.4; maqueta aprobada por Felipe el
// 30-11-2026). Al aceptar una cotización con alojamiento (`alAceptar`) se
// abre sola: las noches, cuántas cabañas de cada tipo (sugeridas por las
// personas, editables) y lo libre en Aloha. Si no tiene alojamiento o la
// empresa no está conectada, sigue de largo. A mano (botón «Cabañas en
// Aloha», 01-12-2026) también sirve sin alojamiento —propone la noche del
// evento—, deja cambiar las fechas y sumar cabañas a las ya cerradas.

/** «lunes 14-12» desde «2026-12-14» (fecha del día, sin hora). */
const diaLargo = (f: string) => {
  const d = new Date(`${f}T12:00:00Z`);
  const dia = d.toLocaleDateString("es-CL", {
    weekday: "long",
    timeZone: "UTC",
  });
  return `${dia} ${f.slice(8, 10)}-${f.slice(5, 7)}`;
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const nochesEntre = (llegada: string, salida: string) =>
  Math.round((Date.parse(salida) - Date.parse(llegada)) / 86_400_000);

export default function CerrarCabanasEnAloha({
  quotationId,
  onListo,
  alAceptar = false,
}: {
  readonly quotationId: string;
  /** Al cerrar la ventana (o al no haber nada que cerrar). */
  readonly onListo: () => void;
  /** Se abrió sola al aceptar: sin alojamiento, no se muestra. */
  readonly alAceptar?: boolean;
}) {
  const q = useQuery({
    queryKey: ["aloha", "cierres", quotationId],
    queryFn: () => getCierresDeCabanas(quotationId),
    staleTime: 0,
    retry: false,
  });
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [llegada, setLlegada] = useState("");
  const [salida, setSalida] = useState("");
  const [agregando, setAgregando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [liberando, setLiberando] = useState(false);

  const datos = q.data;
  const p = datos?.propuesta ?? null;
  const activos = (datos?.cierres ?? []).filter((c) => c.estado === "cerrada");
  const nada =
    q.isError ||
    (datos &&
      (!datos.conectado ||
        (!activos.length &&
          (!p || (alAceptar && datos.desdeAlojamiento === false)))));

  useEffect(() => {
    if (nada) onListo();
  }, [nada, onListo]);

  useEffect(() => {
    if (datos?.sugerencia) setCantidades(datos.sugerencia);
  }, [datos?.sugerencia]);

  const propLlegada = p?.llegada;
  const propSalida = p?.salida;
  useEffect(() => {
    if (propLlegada && propSalida) {
      setLlegada(propLlegada);
      setSalida(propSalida);
    }
  }, [propLlegada, propSalida]);

  const fechasOk =
    FECHA.test(llegada) && FECHA.test(salida) && llegada < salida;
  const otrasFechas =
    !!p && fechasOk && (llegada !== p.llegada || salida !== p.salida);
  // Lo libre para las fechas corregidas (el motor vuelve a leer Aloha).
  const libresQ = useQuery({
    queryKey: ["aloha", "libres", llegada, salida],
    queryFn: () => getCabanasLibres(llegada, salida),
    enabled: otrasFechas,
    retry: false,
  });
  const tipos: TipoDeCabana[] = otrasFechas
    ? (libresQ.data ?? [])
    : (datos?.tipos ?? []);
  const cant = (t: TipoDeCabana) =>
    Math.min(cantidades[t.unit_id] ?? 0, t.libres);

  const camas = tipos.reduce((s, t) => s + cant(t) * t.capacidad, 0);
  const total = tipos.reduce((s, t) => s + cant(t), 0);

  if (q.isLoading || nada || !datos) return null;
  const subtitulo = `C-${datos.cotizacion.numero}${
    datos.cotizacion.cliente ? ` · ${datos.cotizacion.cliente}` : ""
  }${p ? ` · ${p.personas} personas${datos.desdeAlojamiento === false ? "" : " alojadas"}` : ""}`;

  const cerrar = async () => {
    if (!fechasOk) return;
    setEnviando(true);
    try {
      const r = await cerrarCabanas(quotationId, {
        llegada,
        salida,
        cantidades: tipos.map((t) => ({
          unit_id: t.unit_id,
          cantidad: cant(t),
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

  if (activos.length > 0 && !agregando)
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
            <div className="flex gap-2">
              {!liberando && p && (
                <button
                  type="button"
                  onClick={() => {
                    setCantidades({});
                    setAgregando(true);
                  }}
                  className="rounded-lg border border-blue-200 px-3 py-2 text-sm text-blue-700 hover:bg-blue-50"
                >
                  Agregar cabañas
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
  const noches = fechasOk ? nochesEntre(llegada, salida) : 0;
  const alcanza = camas >= p.personas;
  const cargando = otrasFechas && libresQ.isLoading;
  return (
    <Modal
      titulo={
        <span className="flex items-center gap-2">
          <BedDouble size={18} className="text-blue-600" />{" "}
          {agregando ? "Agregar cabañas en Aloha" : "Cerrar cabañas en Aloha"}
        </span>
      }
      subtitulo={subtitulo}
      ancho="max-w-lg"
      onCerrar={onListo}
      pie={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={agregando ? () => setAgregando(false) : onListo}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            {agregando ? "Volver" : "Ahora no"}
          </button>
          <button
            type="button"
            disabled={enviando || total === 0 || !fechasOk || cargando}
            onClick={() => void cerrar()}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Cerrando…" : `Cerrar ${total} cabañas`}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays size={16} />
            <label className="flex items-center gap-1">
              Llega
              <input
                type="date"
                aria-label="Llegada"
                value={llegada}
                onChange={(e) => setLlegada(e.target.value)}
                className="rounded border border-gray-300 px-2 py-1 text-sm"
              />
            </label>
            <label className="flex items-center gap-1">
              Sale
              <input
                type="date"
                aria-label="Salida"
                value={salida}
                onChange={(e) => setSalida(e.target.value)}
                className="rounded border border-gray-300 px-2 py-1 text-sm"
              />
            </label>
          </div>
          <div
            className={`mt-1 text-xs ${fechasOk ? "text-gray-500" : "text-red-600"}`}
          >
            {!fechasOk
              ? "La salida tiene que ser después de la llegada."
              : noches === 1
                ? `Noche del ${diaLargo(llegada)}`
                : `${noches} noches: llega el ${diaLargo(llegada)} y sale el ${diaLargo(salida)}`}
          </div>
        </div>
        {agregando && (
          <p className="text-xs text-gray-600">
            Ya hay {activos.length} cabañas cerradas; estas se suman.
          </p>
        )}
        {cargando ? (
          <p className="py-4 text-center text-sm text-gray-500">
            Viendo lo libre en Aloha…
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {tipos.map((t) => (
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
                  value={cant(t)}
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
        )}
        {!agregando && (
          <>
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
          </>
        )}
      </div>
    </Modal>
  );
}
