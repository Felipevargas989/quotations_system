import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
import Interruptor from "../../components/Interruptor";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import {
  configurarCanal,
  desconectarCanal,
  getEquipoDeLaBandeja,
  type Canal,
  type CambiosDelCanal,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

const MODOS = [
  ["apagada", "Apagada", "Contesta solo el equipo."],
  ["sugiere", "Sugiere", "Escribe la respuesta y una persona la envía."],
  [
    "sola",
    "Responde sola",
    "Contesta a todos y pasa a una persona lo que no puede resolver.",
  ],
] as const;
const HORARIOS = [
  ["siempre", "Siempre"],
  ["noche", "Solo de noche"],
] as const;

const SIN_ASIGNAR = "nadie";

function Opciones<T extends string>({
  nombre,
  opciones,
  valor,
  ocupado,
  onElegir,
}: {
  readonly nombre: string;
  readonly opciones: readonly (readonly [T, string, ...string[]])[];
  readonly valor: T;
  readonly ocupado: boolean;
  readonly onElegir: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={nombre} className="flex flex-wrap gap-2">
      {opciones.map(([id, texto]) => (
        <button
          key={id}
          type="button"
          aria-pressed={valor === id}
          disabled={ocupado}
          onClick={() => valor !== id && onElegir(id)}
          className={`px-3 py-1.5 text-sm rounded-lg border disabled:opacity-60 ${
            valor === id
              ? "bg-violet-600 border-violet-600 text-white font-medium"
              : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

export function Funcion({
  titulo,
  detalle,
  motivo,
  children,
}: {
  readonly titulo: string;
  readonly detalle: string;
  /** Por qué está con candado: a la vista, que en el celular no hay mouse. */
  readonly motivo?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900">{titulo}</p>
        <p className="text-xs text-gray-600">{detalle}</p>
        {motivo && <p className="text-xs text-amber-700">{motivo}</p>}
      </div>
      {children}
    </div>
  );
}

/** Cómo se atiende un canal (doc 28 §31). Cada cambio se guarda al tiro. */
export default function ConfigurarCanal({
  canal: c,
}: {
  readonly canal: Canal;
}) {
  const qc = useQueryClient();
  const [nombre, setNombre] = useState(c.nombre);
  const [quitando, setQuitando] = useState(false);
  const refrescar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["conversaciones"] }),
      qc.invalidateQueries({ queryKey: ["conversacion"] }),
    ]);
  const { data: equipo = [] } = useQuery({
    queryKey: ["equipo-de-la-bandeja"],
    queryFn: getEquipoDeLaBandeja,
    staleTime: 10 * 60_000,
  });
  const aCargo = [
    { value: SIN_ASIGNAR, label: "Sin asignar" },
    ...equipo.map((p) => ({ value: p.id, label: p.nombre })),
  ];
  const guardar = useMutation({
    mutationFn: (cambios: CambiosDelCanal) => configurarCanal(c.id, cambios),
    onSuccess: () => toast.success("Guardado"),
    onError: (e) => {
      setNombre(c.nombre);
      toast.error(humanizeApiError(e, "No se pudo guardar"));
    },
    onSettled: refrescar,
  });
  const desconectar = useMutation({
    mutationFn: () => desconectarCanal(c.id),
    onSuccess: () => {
      setQuitando(false);
      toast.success("Canal desconectado");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo desconectar")),
    onSettled: refrescar,
  });
  const guardarNombre = () => {
    const limpio = nombre.trim();
    if (!limpio) setNombre(c.nombre);
    else if (limpio !== c.nombre) guardar.mutate({ nombre: limpio });
  };
  const ocupado = guardar.isPending;
  const faltaParaReservar = c.puede_reservar
    ? undefined
    : "Falta que Aloha lo autorice";
  const faltaParaCotizar = c.puede_cotizar
    ? undefined
    : "Falta un plan que cotiza con IA";

  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="nombre-del-canal"
          className="block text-sm font-medium text-gray-900"
        >
          Nombre del canal
        </label>
        <input
          id="nombre-del-canal"
          value={nombre}
          maxLength={60}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={guardarNombre}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="mt-1 w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
        />
        <p className="mt-1 text-xs text-gray-600">Solo lo ve el equipo.</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-gray-900">Bela en este canal</p>
        <Opciones
          nombre="Bela en este canal"
          opciones={MODOS}
          valor={c.belia}
          ocupado={ocupado}
          onElegir={(belia) => guardar.mutate({ belia })}
        />
        <p className="text-xs text-gray-600">
          {MODOS.find(([id]) => id === c.belia)?.[2]}
        </p>
      </div>

      {c.belia === "sola" && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-900">
            Cuándo responde sola
          </p>
          <Opciones
            nombre="Cuándo responde sola"
            opciones={HORARIOS}
            valor={c.cuando}
            ocupado={ocupado}
            onElegir={(cuando) => guardar.mutate({ cuando })}
          />
          {c.cuando === "noche" && (
            <p className="text-xs text-gray-600">
              De 19:00 a 9:00. De día, sugiere.
            </p>
          )}
        </div>
      )}

      {c.belia !== "apagada" && (
        <div className="space-y-4 rounded-xl border border-gray-200 p-3">
          <Funcion
            titulo="Reservar cabañas con cobro"
            detalle={
              c.reserva_sola
                ? "Cuando responde sola, reserva y manda el link de pago."
                : "Deja la reserva preparada y una persona la aprueba."
            }
            motivo={faltaParaReservar}
          >
            <Interruptor
              etiqueta="Reservar cabañas con cobro"
              prendido={c.reserva_sola}
              ocupado={ocupado}
              candado={!c.puede_reservar}
              motivo={faltaParaReservar}
              onCambiar={(reserva_sola) => guardar.mutate({ reserva_sola })}
            />
          </Funcion>
          <Funcion
            titulo="Cotizar eventos"
            detalle={
              c.cotiza_sola
                ? `Cuando responde sola, crea la cotización y manda el PDF por ${c.tipo === "correo" ? "correo" : "el chat"}.`
                : "Junta los datos y una persona la crea y la manda."
            }
            motivo={faltaParaCotizar}
          >
            <Interruptor
              etiqueta="Cotizar eventos"
              prendido={c.cotiza_sola}
              ocupado={ocupado}
              candado={!c.puede_cotizar}
              motivo={faltaParaCotizar}
              onCambiar={(cotiza_sola) => guardar.mutate({ cotiza_sola })}
            />
          </Funcion>
          {c.tipo !== "correo" && (
            <Funcion
              titulo="Cerrar chats sin respuesta"
              detalle={
                c.cierra_sola
                  ? "A las 20 horas Bela les escribe una vez y a las 48 se cierran. Si se despiden, a las 2 horas."
                  : "Los chats quedan abiertos hasta que alguien los cierre."
              }
            >
              <Interruptor
                etiqueta="Cerrar chats sin respuesta"
                prendido={c.cierra_sola}
                ocupado={ocupado}
                onCambiar={(cierra_sola) => guardar.mutate({ cierra_sola })}
              />
            </Funcion>
          )}
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-900">
              Lo que Bela no puede resolver
            </p>
            <p className="text-xs text-gray-600">
              El chat le queda a cargo, al tiro, a:
            </p>
            <SelectWithSearch
              sinLimpiar
              tamano="sm"
              options={aCargo}
              value={c.pasa_a ?? SIN_ASIGNAR}
              onChange={(id) =>
                guardar.mutate({ pasa_a: id === SIN_ASIGNAR ? null : id })
              }
            />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-900">
              Empresas y cotizaciones grandes
            </p>
            <p className="text-xs text-gray-600">
              Siempre las ve una persona.{" "}
              {c.tipo === "correo" &&
                "Por correo Bela no les contesta: deja la respuesta escrita. "}
              Cuando Bela responde sola, le deja el chat a cargo a:
            </p>
            <SelectWithSearch
              sinLimpiar
              tamano="sm"
              options={aCargo}
              value={c.empresas_a ?? SIN_ASIGNAR}
              onChange={(id) =>
                guardar.mutate({ empresas_a: id === SIN_ASIGNAR ? null : id })
              }
            />
          </div>
        </div>
      )}

      {c.tipo === "whatsapp" && (
        <Funcion
          titulo="Escribir primero"
          detalle={
            c.escribe_primero
              ? "Sale en «Nuevo chat». Necesita una tarjeta en su cuenta de Meta: WhatsApp cobra cada mensaje."
              : "No sale en «Nuevo chat». Recibe y contesta igual."
          }
        >
          <Interruptor
            etiqueta="Escribir primero"
            prendido={c.escribe_primero}
            ocupado={ocupado}
            onCambiar={(escribe_primero) => guardar.mutate({ escribe_primero })}
          />
        </Funcion>
      )}

      <div className="flex items-center gap-3 border-t border-gray-100 pt-4 text-xs text-gray-600">
        <span className="flex-1">
          {c.privado ? "Todavía no lo ve el equipo. " : "Lo ve el equipo. "}Se
          cambia en Gestión de usuarios, Permisos por cargo.
        </span>
        {quitando ? (
          <ConfirmInline
            question="¿Desconectar?"
            yesLabel="Sí, desconectar"
            busy={desconectar.isPending}
            onYes={() => desconectar.mutate()}
            onNo={() => setQuitando(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setQuitando(true)}
            className="text-red-700 hover:underline"
          >
            Desconectar
          </button>
        )}
      </div>
    </div>
  );
}
