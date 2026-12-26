import { useState } from "react";
import { AlarmClock } from "lucide-react";
import HoraInput from "../../components/inputs/HoraInput";
import MenuDeAcciones from "../../components/MenuDeAcciones";
import type { Conversacion } from "../../services/conversaciones.service";
import { hoyEnChile, hoyEnChileMas } from "../../utils/dates";
import {
  cuandoVuelve,
  enChile,
  horasParaResponder,
  opcionesParaPosponer,
  pasaLas24Horas,
} from "./conversaciones";

/** Saca el chat de la bandeja hasta la hora elegida. */
export default function Posponer({
  conversacion,
  sinPlazo = false,
  ocupado,
  onElegir,
}: {
  readonly conversacion: Conversacion;
  /** Un correo no tiene las 24 horas de Meta. */
  readonly sinPlazo?: boolean;
  readonly ocupado: boolean;
  /** `null`: vuelve ahora (o quita el recordatorio). */
  readonly onElegir: (hasta: string | null) => void;
}) {
  const [fecha, setFecha] = useState(() => hoyEnChileMas(1));
  const [hora, setHora] = useState<string | null>("09:00");
  const propia = fecha && hora ? enChile(fecha, hora) : null;
  const sirve = propia !== null && new Date(propia).getTime() > Date.now();
  // Si ya pasaron, lo dice la caja de respuesta: aquí sobra.
  const aTiempo =
    !sinPlazo && horasParaResponder(conversacion.ultimo_del_cliente_en) > 0;
  const aviso = (hasta: string) =>
    aTiempo &&
    pasaLas24Horas(conversacion.ultimo_del_cliente_en, hasta) && (
      <span className="text-amber-700">pasa las 24 h</span>
    );

  return (
    <MenuDeAcciones
      etiqueta="Posponer"
      tono="ambar"
      desactivado={ocupado}
      boton={
        <span title="Posponer">
          <AlarmClock className="w-5 h-5" />
        </span>
      }
      acciones={[
        ...opcionesParaPosponer().map((o) => ({
          texto: o.texto,
          detalle: (
            <>
              {aviso(o.hasta)} {cuandoVuelve(o.hasta)}
            </>
          ),
          alElegir: () => onElegir(o.hasta),
        })),
        ...(conversacion.pospuesta_hasta
          ? [
              {
                texto: "Quitar el recordatorio",
                alElegir: () => onElegir(null),
              },
            ]
          : []),
      ]}
      pie={(cerrar) => (
        <div className="px-3 py-2 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={fecha}
              min={hoyEnChile()}
              max={hoyEnChileMas(89)}
              onChange={(e) => setFecha(e.target.value)}
              aria-label="Día en que vuelve"
              className="px-2 py-1 border border-gray-200 rounded"
            />
            <HoraInput
              value={hora}
              onChange={setHora}
              compacta
              aria-label="Hora en que vuelve"
            />
            <button
              type="button"
              disabled={!sirve}
              onClick={() => {
                if (!propia) return;
                cerrar();
                onElegir(propia);
              }}
              className="px-2.5 py-1 font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Posponer
            </button>
          </div>
          {propia && sirve && aviso(propia) && (
            <p className="mt-1">{aviso(propia)}</p>
          )}
        </div>
      )}
    />
  );
}
