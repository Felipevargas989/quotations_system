import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createPortal } from "react-dom";
import ConfirmInline from "../../components/ConfirmInline";
import Interruptor from "../../components/Interruptor";
import Tooltip from "../../components/Tooltip";
import { toast } from "../../components/toast/Toast";
import { Permiso, UserRole } from "../../constants/permissions";
import {
  FilaDePermisos,
  PantallaDePermisos,
  cambiarCanal,
  cambiarPermiso,
  cambiarTipo,
  getPermisos,
  volverAFabrica,
} from "../../services/permisos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import FilasDeCanales from "./FilasDeCanales";
import SeccionDePermisos from "./SeccionDePermisos";
import { NOMBRE_DEL_CARGO, textoDelUltimoCambio } from "./ultimoCambio";

// PERMISOS POR CARGO (doc 22, 05-11-2026): la maqueta que aprobó Felipe
// («si me parece perfecto»). Filas = permisos agrupados por área;
// columnas = los cuatro cargos; cada celda, un interruptor. Arriba
// «Volver a lo de fábrica»; abajo, el último cambio.
//
// Rige al instante: el motor guarda, anota quién y olvida su memoria. Lo
// que el plan no trae y lo que es fijo del administrador vienen con
// candado desde el motor, que además rechaza moverlos.
//
// Debajo, «Tipos de cliente» (doc 22 §9; Felipe, 05-11-2026: "un botón que
// prende y se apaga"): qué tipos trabaja cada cargo, en todas las
// secciones. Sin candados: los cuatro cargos se editan.
//
// En «Conversaciones» va también quién ve cada canal (doc 28 §14).
//
// Las secciones se pliegan y parten cerradas (doc 22 §15): el orden lo
// manda el motor.

const NOMBRE_DEL_AREA: Record<string, string> = {
  ventas: "Ventas",
  conversaciones: "Conversaciones",
  eventos: "Eventos",
  facturacion: "Facturación",
  caja: "Caja",
  compras: "Compras y catálogo",
  administracion: "Administración",
};
const TIPOS = "tipos_de_cliente";

const MOTIVO_DEL_CANDADO = {
  fijo: "Fijo: es del administrador y de nadie más",
  plan: "No está incluido en tu plan",
  dueno: "Reservado al súper administrador de la empresa",
} as const;

/** Los 403 que ya avisó `services/api.ts` con su mensaje propio. */
const yaAvisado = (e: unknown): boolean =>
  ["SIN_DERECHO", "SIN_PERMISO", "SIN_CUPO", "PLAN_BLOQUEADO"].includes(
    String(
      (e as { response?: { data?: { codigo?: string } } })?.response?.data
        ?.codigo,
    ),
  );

export default function PermisosPorCargo({
  ranura,
}: {
  /** Dónde va «Volver a lo de fábrica»: la fila de las pestañas de Mi
   *  empresa → Usuarios. Sin ella, arriba de la tabla. */
  ranura?: HTMLElement | null;
} = {}) {
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery({
    queryKey: ["permisos-por-cargo"],
    queryFn: getPermisos,
  });
  const [guardando, setGuardando] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [volviendo, setVolviendo] = useState(false);
  const [abiertas, setAbiertas] = useState<string[]>([]);

  const alGuardar = (pantalla: PantallaDePermisos) => {
    queryClient.setQueryData(["permisos-por-cargo"], pantalla);
    // Si cambió algo del propio cargo, el menú se pone al día.
    void queryClient.invalidateQueries({ queryKey: ["profile"] });
    void queryClient.invalidateQueries({ queryKey: ["conversaciones"] });
  };

  const cambiar = async (
    permiso: Permiso,
    cargo: UserRole,
    prendido: boolean,
  ) => {
    setGuardando(`${permiso}:${cargo}`);
    try {
      alGuardar(await cambiarPermiso({ cargo, permiso, prendido }));
    } catch (e) {
      if (!yaAvisado(e)) toast.error(humanizeApiError(e));
    } finally {
      setGuardando(null);
    }
  };

  const cambiarElTipo = async (
    tipo: number,
    cargo: UserRole,
    prendido: boolean,
  ) => {
    setGuardando(`tipo:${tipo}:${cargo}`);
    try {
      alGuardar(await cambiarTipo({ cargo, tipo, prendido }));
    } catch (e) {
      if (!yaAvisado(e)) toast.error(humanizeApiError(e));
    } finally {
      setGuardando(null);
    }
  };

  const cambiarElCanal = async (
    canal: number,
    cargo: UserRole,
    prendido: boolean,
  ) => {
    setGuardando(`canal:${canal}:${cargo}`);
    try {
      alGuardar(await cambiarCanal({ cargo, canal, prendido }));
    } catch (e) {
      if (!yaAvisado(e)) toast.error(humanizeApiError(e));
    } finally {
      setGuardando(null);
    }
  };

  const aFabrica = async () => {
    setVolviendo(true);
    try {
      alGuardar(await volverAFabrica());
      setConfirmando(false);
    } catch (e) {
      if (!yaAvisado(e)) toast.error(humanizeApiError(e));
    } finally {
      setVolviendo(false);
    }
  };

  if (isPending) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }
  if (isError || !data) {
    return (
      <p className="text-sm text-red-600">
        No se pudieron leer los permisos. Intenta de nuevo en un minuto.
      </p>
    );
  }

  const areas = [...new Set(data.permisos.map((p) => p.area))];
  const tipos = data.tipos ?? [];
  const canales = data.canales ?? [];
  const nombreDe = (clave: string) => {
    const deCanal = /^canal(?:_privado)?:(\d+)$/.exec(clave);
    if (deCanal) {
      const c = canales.find((x) => x.id === Number(deCanal[1]));
      return c ? `el canal «${c.nombre}»` : "un canal";
    }
    if (clave.startsWith("tipo_cliente:")) {
      const t = tipos.find((x) => `tipo_cliente:${x.id}` === clave);
      return t ? `el tipo «${t.nombre}»` : "un tipo de cliente";
    }
    return data.permisos.find((p) => p.clave === clave)?.nombre ?? clave;
  };

  const secciones = tipos.length > 0 ? [...areas, TIPOS] : areas;
  const todasAbiertas = secciones.every((x) => abiertas.includes(x));
  const alternar = (seccion: string) =>
    setAbiertas((antes) =>
      antes.includes(seccion)
        ? antes.filter((x) => x !== seccion)
        : [...antes, seccion],
    );
  const atienden = data.cargos.filter(
    (c) =>
      data.permisos.find((p) => p.clave === "conversaciones")?.celdas[c]
        .prendido,
  );

  const filaDe = (p: FilaDePermisos) => (
    <tr key={p.clave} className="border-t border-gray-100">
      <td className="px-4 py-3 text-gray-900">
        <span className="mr-2">
          {p.detalle ? (
            <Tooltip flotante lado="derecha" contenido={p.detalle} titulo="">
              <span className="cursor-help underline decoration-dotted decoration-gray-400 underline-offset-4">
                {p.nombre}
              </span>
            </Tooltip>
          ) : (
            p.nombre
          )}
        </span>
        {p.candado === "dueno" && (
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
            Solo súper administradores
          </span>
        )}
      </td>
      {data.cargos.map((c) => (
        <td key={c} className="px-4 py-3 text-center">
          <Interruptor
            prendido={p.celdas[c].prendido}
            etiqueta={`${p.nombre} de ${NOMBRE_DEL_CARGO[c]}`}
            candado={p.candado !== null}
            motivo={p.candado ? MOTIVO_DEL_CANDADO[p.candado] : undefined}
            ocupado={guardando === `${p.clave}:${c}`}
            onCambiar={(prendido) => cambiar(p.clave, c, prendido)}
          />
        </td>
      ))}
    </tr>
  );

  const aLoDeFabrica = confirmando ? (
    <ConfirmInline
      question="¿Volver todos los cargos a lo de fábrica?"
      yesLabel="Sí, volver"
      tono="normal"
      busy={volviendo}
      onYes={aFabrica}
      onNo={() => setConfirmando(false)}
    />
  ) : (
    <button
      type="button"
      onClick={() => setConfirmando(true)}
      disabled={data.deFabrica}
      title={data.deFabrica ? "Ya está todo de fábrica" : undefined}
      className="px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 disabled:text-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
    >
      Volver a lo de fábrica
    </button>
  );

  return (
    <div className="space-y-4">
      {ranura ? (
        createPortal(aLoDeFabrica, ranura)
      ) : (
        <div className="flex justify-end">{aLoDeFabrica}</div>
      )}

      {/* Sin el corte horizontal en pantallas anchas, para que la fila de
          los cargos quede fija arriba al bajar (Felipe, 05-11-2026: "cuando
          bajo no veo el perfil que estamos configurando"). */}
      <div className="bg-white shadow rounded-lg overflow-x-auto md:overflow-visible">
        {/* Columnas fijas (Felipe, 05-11-2026: "se ven chuecos los
            botones"): la primera más ancha y las de los cargos iguales,
            así cada interruptor queda justo bajo su cargo. */}
        <table className="w-full min-w-[40rem] table-fixed text-sm">
          <colgroup>
            <col className="w-64" />
            {data.cargos.map((c) => (
              <col key={c} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-gray-200">
              <th className="sticky top-0 z-10 bg-white px-4 py-3 text-left font-medium text-gray-500 shadow-[inset_0_-1px_0_theme(colors.gray.200)]">
                <button
                  type="button"
                  onClick={() => setAbiertas(todasAbiertas ? [] : secciones)}
                  className="font-medium text-blue-700 hover:underline"
                >
                  {todasAbiertas ? "Cerrar todas" : "Abrir todas"}
                </button>
              </th>
              {data.cargos.map((c) => (
                <th
                  key={c}
                  className="sticky top-0 z-10 bg-white px-4 py-3 text-center font-medium text-gray-500 shadow-[inset_0_-1px_0_theme(colors.gray.200)]"
                >
                  {NOMBRE_DEL_CARGO[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {areas.map((area) => {
              const suyos = data.permisos.filter((p) => p.area === area);
              const susCanales = area === "conversaciones" ? canales : [];
              return (
                <SeccionDePermisos
                  key={area}
                  nombre={NOMBRE_DEL_AREA[area] ?? area}
                  cargos={data.cargos}
                  total={suyos.length + susCanales.length}
                  prendidos={(c) =>
                    suyos.filter((p) => p.celdas[c].prendido).length +
                    (atienden.includes(c)
                      ? susCanales.filter((x) => x.celdas[c].prendido).length
                      : 0)
                  }
                  abierta={abiertas.includes(area)}
                  onAbrir={() => alternar(area)}
                >
                  {suyos.map(filaDe)}
                  <FilasDeCanales
                    canales={susCanales}
                    cargos={data.cargos}
                    atienden={atienden}
                    guardando={guardando}
                    onCambiar={cambiarElCanal}
                  />
                </SeccionDePermisos>
              );
            })}
            {tipos.length > 0 && (
              <SeccionDePermisos
                nombre="Tipos de cliente"
                nota="En Cotizaciones, Post-Venta y las demás secciones; no en los chats"
                cargos={data.cargos}
                total={tipos.length}
                prendidos={(c) =>
                  tipos.filter((t) => t.celdas[c].prendido).length
                }
                abierta={abiertas.includes(TIPOS)}
                onAbrir={() => alternar(TIPOS)}
              >
                {tipos.map((t) => (
                  <tr key={`tipo-${t.id}`} className="border-t border-gray-100">
                    <td className="px-4 py-3 text-gray-900">{t.nombre}</td>
                    {data.cargos.map((c) => (
                      <td key={c} className="px-4 py-3 text-center">
                        <Interruptor
                          prendido={t.celdas[c].prendido}
                          etiqueta={`${t.nombre} de ${NOMBRE_DEL_CARGO[c]}`}
                          ocupado={guardando === `tipo:${t.id}:${c}`}
                          onCambiar={(prendido) =>
                            cambiarElTipo(t.id, c, prendido)
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </SeccionDePermisos>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-sm text-gray-500">
        {textoDelUltimoCambio(data.ultimoCambio, nombreDe)}
      </p>
    </div>
  );
}
