import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  conectarConAloha,
  getConexionConAloha,
  ponerQuienCobra,
  type CanalDeVenta,
  type QuienCobra,
} from "../../services/cobros.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { useCobrosAlDia } from "./cobros";

// QUIÉN COBRA CADA CANAL (doc 26 §7; Felipe, 16-12-2026: *"hay cosas que se
// cobran y cosas que no, y eso tenemos que terminar de configurarlo"*). Una
// lista, para quien revisa los cierres, y la conexión con Aloha que trae de
// dónde viene cada reserva.

const OPCIONES: { valor: QuienCobra; texto: string; clase: string }[] = [
  {
    valor: "recepcion",
    texto: "Nosotros",
    clase: "bg-emerald-100 text-emerald-800",
  },
  { valor: "canal", texto: "El canal", clase: "bg-violet-100 text-violet-800" },
  {
    valor: "tarjeta_virtual",
    texto: "Tarjeta virtual",
    clase: "bg-amber-100 text-amber-800",
  },
];

export default function QuienCobraCadaCanal({
  canales,
  onCerrar,
}: {
  readonly canales: CanalDeVenta[];
  readonly onCerrar: () => void;
}) {
  const alDia = useCobrosAlDia();
  const [guardando, setGuardando] = useState<string | null>(null);
  const conexion = useQuery({
    queryKey: ["facturacion", "aloha", "conexion"],
    queryFn: getConexionConAloha,
  });

  const elegir = async (canal: string, quien: QuienCobra) => {
    setGuardando(canal);
    try {
      await ponerQuienCobra(canal, quien);
      alDia();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo guardar."));
    } finally {
      setGuardando(null);
    }
  };

  const conectar = async () => {
    setGuardando("aloha");
    try {
      window.location.assign((await conectarConAloha()).url);
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo conectar con Aloha."));
      setGuardando(null);
    }
  };

  const c = conexion.data;
  return (
    <Modal
      titulo="Quién le cobra al huésped"
      subtitulo="Según de dónde viene la reserva"
      ancho="max-w-xl"
      onCerrar={onCerrar}
    >
      <div className="space-y-4 text-sm">
        {(c?.disponible || c?.conectado) && (
          <div
            className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
              c?.conectado
                ? "bg-emerald-50 text-emerald-800"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            <span className="min-w-0 flex-1">
              <strong className="block">
                {c?.conectado ? "Aloha conectado" : "Aloha sin conectar"}
              </strong>
              <span className="block text-xs">
                {c?.conectado
                  ? "De dónde viene cada reserva llega solo."
                  : (c?.error ??
                    "Sin conectar, recepción elige de dónde viene cada reserva.")}
              </span>
            </span>
            <button
              type="button"
              disabled={guardando === "aloha"}
              onClick={() => void conectar()}
              className="shrink-0 rounded-lg border border-current px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              {c?.conectado ? "Conectar de nuevo" : "Conectar Aloha"}
            </button>
          </div>
        )}
        <ul className="divide-y divide-gray-100">
          {canales.map((x) => (
            <li key={x.canal} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate font-medium text-gray-900">
                {x.nombre}
                {!x.quien && (
                  <span className="ml-2 text-xs font-normal text-amber-700">
                    sin definir
                  </span>
                )}
              </span>
              <span
                role="group"
                aria-label={`Quién cobra ${x.nombre}`}
                className="flex shrink-0 gap-1"
              >
                {OPCIONES.map((o) => (
                  <button
                    key={o.valor}
                    type="button"
                    aria-pressed={x.quien === o.valor}
                    disabled={guardando === x.canal}
                    onClick={() => void elegir(x.canal, o.valor)}
                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                      x.quien === o.valor
                        ? o.clase
                        : "border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                    }`}
                  >
                    {o.texto}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
