import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import { nombreDelMedio, type MedioDePago } from "../../constants/facturacion";
import {
  corregirMedio,
  corregirMedioDeSolicitud,
  corregirMovimiento,
  corregirPagoDeCabana,
  quitarMovimiento,
  type CierreDeCaja,
  type MovimientoDeCaja,
  type ParteDelPago,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import ComoSePago from "./ComoSePago";
import FormularioDelMovimiento from "./FormularioDelMovimiento";
import {
  lineasDelCierre,
  type DocumentoDelCierre,
  type LineaDelCierre,
} from "./lineasDelCierre";
import QuePaso from "./QuePaso";

// EL CIERRE EN UNA SOLA LISTA (doc 19 §9.90; Felipe, 27-12-2026: *"que
// entreguemos un reporte que sea simple de manejar por cualquier persona que
// no entienda cómo está hecho el sistema"*). Cuatro medios de pago: cuadra,
// faltan o sobran. Se abre el que no cuadra, se ve qué lo compone y se
// corrige tocando la línea o diciendo qué pasó.

const clp = (n: number) =>
  `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-CL")}`;
const chip =
  "inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold";

/** «Cuadra», «Faltan $5.000» o «Sobran $500», con su color. */
function Diferencia({ valor }: { readonly valor: number | null }) {
  if (valor == null) return null;
  if (valor === 0)
    return (
      <span className={`${chip} border-green-200 bg-green-50 text-green-700`}>
        Cuadra
      </span>
    );
  return valor < 0 ? (
    <span className={`${chip} border-red-200 bg-red-50 text-red-700`}>
      Faltan {clp(-valor)}
    </span>
  ) : (
    <span className={`${chip} border-amber-200 bg-amber-50 text-amber-800`}>
      Sobran {clp(valor)}
    </span>
  );
}

function CorregirMovimiento({
  cierreId,
  movimiento: m,
  guardando,
  onGuardar,
  onCancelar,
}: {
  readonly cierreId: number;
  readonly movimiento: MovimientoDeCaja;
  readonly guardando: boolean;
  readonly onGuardar: (hacer: () => Promise<CierreDeCaja>) => void;
  readonly onCancelar: () => void;
}) {
  const [quitar, setQuitar] = useState(false);
  return (
    <div className="space-y-3">
      <FormularioDelMovimiento
        inicial={m}
        guardando={guardando}
        onGuardar={(d) =>
          onGuardar(() => corregirMovimiento(cierreId, m.id, d))
        }
        onCancelar={onCancelar}
      />
      {quitar ? (
        <ConfirmInline
          question="¿Quitarlo de la caja?"
          yesLabel="Sí, quitar"
          busy={guardando}
          onYes={() => onGuardar(() => quitarMovimiento(cierreId, m.id))}
          onNo={() => setQuitar(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setQuitar(true)}
          className="text-sm font-semibold text-red-700 hover:underline"
        >
          Quitar de la caja
        </button>
      )}
    </div>
  );
}

const corregirVenta = (
  cierreId: number,
  d: DocumentoDelCierre,
  partes: ParteDelPago[],
) =>
  // §9.45: una solicitud de recepción se corrige por su propia puerta.
  (d.solicitud_id ? corregirMedioDeSolicitud : corregirMedio)(
    cierreId,
    d.solicitud_id ?? d.id,
    partes[0].medio,
    partes.length > 1 ? partes : undefined,
  );

export default function ListaDelCierre({
  cierre: c,
  onCambio,
}: {
  readonly cierre: CierreDeCaja;
  /** El cierre como quedó, con la diferencia recalculada. */
  readonly onCambio: (c: CierreDeCaja) => void;
}) {
  const malos = c.cuadre.lineas.filter((l) => l.diferencia);
  // Parte abierto el primero que no cuadra.
  const [grupo, setGrupo] = useState<MedioDePago | "sin_medio" | null>(
    malos[0]?.medio ?? null,
  );
  const [linea, setLinea] = useState<string | null>(null);
  const [guardados, setGuardados] = useState(0);
  const guardar = useMutation({
    mutationFn: (hacer: () => Promise<CierreDeCaja>) => hacer(),
    onSuccess: (nuevo) => {
      onCambio(nuevo);
      setLinea(null);
      setGuardados((n) => n + 1);
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo guardar el cambio.")),
  });
  const cerrada = c.estado !== "abierta";
  const lineas = lineasDelCierre(c);
  // Débito y crédito que se compensan: lo más común es una venta cargada
  // con el medio equivocado.
  const dif = (m: MedioDePago) =>
    c.cuadre.lineas.find((l) => l.medio === m)?.diferencia ?? 0;
  const seCompensan = dif("debito") !== 0 && dif("debito") === -dif("credito");

  const editor = (l: LineaDelCierre) => {
    const comun = {
      guardando: guardar.isPending,
      onCancelar: () => setLinea(null),
    };
    const { venta, cabana, movimiento } = l;
    if (movimiento)
      return (
        <CorregirMovimiento
          {...comun}
          cierreId={c.id}
          movimiento={movimiento}
          onGuardar={guardar.mutate}
        />
      );
    if (cabana)
      return (
        <ComoSePago
          {...comun}
          pago={cabana}
          onGuardar={(partes) =>
            guardar.mutate(() => corregirPagoDeCabana(c.id, cabana.id, partes))
          }
        />
      );
    return venta ? (
      <ComoSePago
        {...comun}
        pago={{
          monto: venta.total,
          medio: venta.medio_de_pago,
          partes: venta.partes,
        }}
        onGuardar={(partes) =>
          guardar.mutate(() => corregirVenta(c.id, venta, partes))
        }
      />
    ) : null;
  };

  const lista = (suyas: LineaDelCierre[]) => (
    <ul className="divide-y divide-gray-100 border-t border-gray-100 text-sm">
      {suyas.length === 0 && (
        <li className="px-4 py-2 pl-7 text-gray-500">
          Eventia no tiene nada con este medio.
        </li>
      )}
      {suyas.map((l) => {
        const dentro = (
          <>
            <span className="min-w-0 flex-1">
              <span className={`block ${l.cuenta ? "" : "text-gray-500"}`}>
                {l.titulo}
              </span>
              {l.detalle && (
                <span className="block text-xs text-gray-500">{l.detalle}</span>
              )}
            </span>
            <span
              className={`whitespace-nowrap font-medium ${
                !l.cuenta
                  ? "text-gray-400 line-through"
                  : l.monto < 0
                    ? "text-red-700"
                    : "text-gray-900"
              }`}
            >
              {clp(l.monto)}
            </span>
          </>
        );
        const clase = "flex w-full items-center gap-3 px-4 py-2 pl-7 text-left";
        const seToca = cerrada && (l.venta ?? l.cabana ?? l.movimiento);
        const abierta = linea === l.clave;
        return (
          <li key={l.clave}>
            {seToca ? (
              <button
                type="button"
                aria-expanded={abierta}
                onClick={() => setLinea(abierta ? null : l.clave)}
                className={`${clase} ${abierta ? "bg-blue-50" : "hover:bg-blue-50"}`}
              >
                {dentro}
              </button>
            ) : (
              <div className={clase}>{dentro}</div>
            )}
            {abierta && (
              <div className="bg-blue-50 px-4 py-3 pl-7">{editor(l)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );

  const cabecera = (
    cual: MedioDePago | "sin_medio",
    titulo: string,
    texto: string,
    derecha: ReactNode,
  ) => (
    <button
      type="button"
      aria-expanded={grupo === cual}
      onClick={() => {
        setGrupo(grupo === cual ? null : cual);
        setLinea(null);
      }}
      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-gray-900">
          {titulo}
        </span>
        <span className="block text-xs text-gray-500">{texto}</span>
      </span>
      {derecha}
      <ChevronDown
        className={`h-4 w-4 shrink-0 text-gray-400 ${grupo === cual ? "rotate-180" : ""}`}
      />
    </button>
  );

  return (
    <div className="space-y-4">
      {cerrada && (
        <div
          className="flex flex-wrap items-center justify-between gap-2"
          aria-live="polite"
        >
          <h2 className="text-lg font-semibold text-gray-900">
            {malos.length === 0
              ? "La caja cuadra"
              : `Falta revisar ${malos.length} de ${c.cuadre.lineas.length}`}
          </h2>
          {!!c.cuadre.diferencia && (
            <span className="flex items-center gap-2 text-xs text-gray-500">
              En total <Diferencia valor={c.cuadre.diferencia} />
            </span>
          )}
        </div>
      )}
      <section
        aria-label="Por medio de pago"
        className="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white"
      >
        {c.cuadre.lineas.map((l) => (
          <div key={l.medio}>
            {cabecera(
              l.medio,
              nombreDelMedio(l.medio) ?? l.medio,
              [
                l.declarado == null
                  ? null
                  : `${l.medio === "efectivo" ? "Contó" : "Informó"} ${clp(l.declarado)}${
                      l.validacion && l.validado != null
                        ? `, corregido a ${clp(l.validado)}`
                        : ""
                    }`,
                `Eventia registró ${clp(l.esperado)}`,
              ]
                .filter(Boolean)
                .join(" · "),
              <Diferencia valor={l.diferencia} />,
            )}
            {grupo === l.medio && (
              <>
                {lista(lineas[l.medio])}
                {seCompensan &&
                  (l.medio === "debito" || l.medio === "credito") && (
                    <p className="bg-amber-50 px-4 py-2 pl-7 text-xs text-amber-900">
                      Débito y crédito se compensan: puede ser una venta con el
                      medio equivocado.
                    </p>
                  )}
                {cerrada && !linea && (
                  <QuePaso
                    key={`${l.medio}-${guardados}`}
                    cierre={c}
                    linea={l}
                    guardando={guardar.isPending}
                    onGuardar={guardar.mutate}
                  />
                )}
              </>
            )}
          </div>
        ))}
        {lineas.sin_medio.length > 0 && (
          <div>
            {cabecera(
              "sin_medio",
              "Sin medio de pago",
              "Toca cada una y elige cómo se pagó",
              <span
                className={`${chip} border-amber-200 bg-amber-50 text-amber-800`}
              >
                {lineas.sin_medio.length} por elegir
              </span>,
            )}
            {grupo === "sin_medio" && lista(lineas.sin_medio)}
          </div>
        )}
      </section>
    </div>
  );
}
