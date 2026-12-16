import { type ReactNode, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import {
  getSolicitudes,
  getSolicitudesDelTurno,
} from "../../services/solicitudes.service";
import { LLAVE_HOY, useEmitidasHoy } from "../boletas/consultas";
import BoletaNueva from "./BoletaNueva";
import CabanasPorBoletear from "./CabanasPorBoletear";
import CabanasDeRecepcion from "./CabanasDeRecepcion";
import CobrosDeCabanas from "./CobrosDeCabanas";
import { LLAVE_CABANAS, useCabanasPorBoletear } from "./cabanas";
import CajaDeRecepcion from "./CajaDeRecepcion";
import Pulseras from "./Pulseras";
import { usePorFacturar } from "./consultas";
import FacturaNueva from "./FacturaNueva";
import LetreroDelAmbiente from "./LetreroDelAmbiente";
import ListaDeDocumentos from "./ListaDeDocumentos";
import {
  type Filtros,
  filtrosDeHoy,
  guardarTipos,
  tiposGuardados,
} from "./filtrosDeLaLista";
import { guardarRango, rangoGuardado } from "./rangoDeFechas";
import type { PestanaDeOrigen } from "./origenDeLaLista";
import { hoyEnChile } from "../../utils/dates";
import NotaNueva from "./NotaNueva";
import NuevoDocumento from "./NuevoDocumento";
import type { TipoNuevo } from "./tiposDeDocumento";
import PorFacturar from "./PorFacturar";
import SolicitudesPorAprobar from "./SolicitudesPorAprobar";
import PestanasDeFacturacion, {
  type PestanaDeLaBarra,
} from "./PestanasDeFacturacion";
import ResumenDePendientes from "./ResumenDePendientes";
import FranjaDePendientes from "./FranjaDePendientes";
import { resumenDe, sumar } from "./resumenDeLaFranja";
import { LLAVE_DEL_TURNO, LLAVE_SOLICITUDES } from "./solicitudes";
import MisSolicitudes from "./MisSolicitudes";
import type { NotaDeVenta } from "../../services/notasDeVenta.service";
import { toast } from "../../components/toast/Toast";

// LA SECCIÓN «FACTURACIÓN» (doc 19 §9.19 y §9.21). Una sola entrada del
// menú, justo debajo de Dashboard. Felipe, 06-11: arriba *"un botón de
// crear nuevo DTE que me pregunte si va a ser nota de crédito, débito,
// factura, boleta"*, y abajo el detalle. Salieron «Boleta suelta», «Por
// boletear» y «Emitidas hoy»; el tarifario se queda. «Por facturar»: los
// eventos con algo por emitir, para facturarlos desde acá.
//
// §9.22 (la maqueta que aprobó Felipe el 06-11): «Nuevo documento» abre una
// ventana para elegir qué se emite, y cada documento se arma en su propia
// pantalla, con la misma cabecera, las mismas secciones y la misma vista
// previa: la factura (sprint 1), y la boleta y las notas (sprint 3).
// «← Documentos» vuelve a la lista, y lo recién emitido queda marcado.
// Desde la lista, «Anular o rebajar…» abre la nota con su documento ya
// elegido.
//
// Cada pieza sigue su interruptor de Mi empresa → Usuarios → Permisos por
// cargo (doc 22 §7). Desde el 07-11 todo se factura acá (doc 19 §9.23;
// Felipe: *"se debería facturar todo desde el módulo de facturación"*):
// - «Nuevo documento» ofrece la boleta y la factura con «Boletas y facturas
//   del tarifario» (`boletas`): las líneas, del tarifario; a mano y con
//   descuento, solo el administrador. Las notas, con «Anular o rebajar»
//   (`facturacion_notas`).
// - «Por facturar» es de «Facturar eventos» (`facturacion_eventos`), que
//   también los emite; «Documentos», de `facturacion_documentos`, y el
//   tarifario y «Probar la conexión», de `facturacion_ajustes`.
// Lo de fábrica: recepción, la boleta y la factura del tarifario;
// operaciones, además los eventos y «Documentos»; el administrador, todo.
//
// §9.45 (Felipe, 09-11): recepción ya no emite al SII. Su boleta y su
// factura al contado salen como «Enviar solicitud», y la pestaña
// «Solicitudes» (permiso «Aprobar y emitir solicitudes», de fábrica
// operaciones y el administrador) las aprueba y emite, o las rechaza.

// §9.71 (09-12, Felipe: *"no me convence como está quedando, muchas
// pestañas"*): un solo nivel. Los orígenes, cada uno con lo pendiente
// arriba y lo emitido abajo; salen como pestañas «Documentos», «Cabañas»,
// «Solicitudes» y «Por facturar», que pasan a ser lo pendiente de su
// origen. Cada bloque, con el mismo permiso de antes.
// §9.72 (09-12, Felipe): sale «Más…». Caja y Pulseras, pestañas después de
// una línea; el Tarifario, a Mi empresa (solo el administrador lo edita);
// Recibidos, oculto por ahora (`RecibidosDelMes` se queda). Lo vendido fue
// un botón en Todo y salió el mismo día (Felipe: *"sacarlo"*; `LoVendido`
// y su motor se quedan, sin entrada).
type Pestana = PestanaDeOrigen | "caja" | "pulseras";
const ORIGENES: readonly Pestana[] = [
  "eventos",
  "cabanas",
  "recepcion",
  "todo",
];
const esOrigen = (p: Pestana | null): p is PestanaDeOrigen =>
  !!p && ORIGENES.includes(p);

/** El documento que se está armando, y el que la nota modifica si llegó
 *  desde la lista. */
interface Abierto {
  tipo: TipoNuevo;
  doc?: DocumentoDeLaLista;
}

/** El id de la solicitud, como número (nulo si no hay). */
const numeroSi = (id: string | null) => (id == null ? null : Number(id));

export default function FacturacionPage() {
  const queryClient = useQueryClient();
  const { permisos, userRole, userName, user } = useAuth();
  const conDocumentos = permisos.includes("facturacion_documentos");
  const conEventos = permisos.includes("facturacion_eventos");
  const conAjustes = permisos.includes("facturacion_ajustes");
  // §9.43: la caja de recepción (operarla) y sus cierres (revisarlos).
  const conCaja = permisos.includes("caja_recepcion");
  const conCierres = permisos.includes("caja_revision");
  // §9.55: anotar ingresos y retiros (de fábrica, operaciones y el
  // administrador); con él también se ve la caja abierta.
  const conMovimientos = permisos.includes("caja_movimientos");
  // §9.56: anotar gastos (de fábrica recepción, operaciones y el
  // administrador); con él también se ve la caja abierta.
  const conGastos = permisos.includes("caja_gastos");
  // «Lo vendido», su propia pestaña (Felipe, 09-11: «solo lo vea
  // operaciones y administración»); desde el 16-11 es «Pulseras» (doc 19
  // §9.49) y «Lo vendido» sigue en la suya, al lado (Felipe, 16-11: «lo
  // total vendido sácalo a otra pestaña»). Las dos con la misma clave.
  const conVendido = permisos.includes("facturacion_vendido");
  // §9.45: aprobar y emitir lo que pide recepción.
  const conSolicitudes = permisos.includes("facturacion_solicitudes");
  // Recepción manda solicitudes en vez de emitir.
  const solicita = userRole === "recepcion";
  const solicitudes = useQuery({
    queryKey: LLAVE_SOLICITUDES,
    queryFn: getSolicitudes,
    enabled: conSolicitudes,
    refetchInterval: 60_000,
  });
  // §9.71: lo que espera de cada origen (la que mezcla, donde su primer ítem).
  const esperando = (o: "cabanas" | "recepcion") =>
    (solicitudes.data?.solicitudes ?? []).filter(
      (x) =>
        x.origen === o &&
        (x.estado === "pendiente" || x.estado === "emitiendo"),
    ).length;
  const solicitudesDe = (o: "cabanas" | "recepcion") =>
    conSolicitudes
      ? (solicitudes.data?.solicitudes ?? []).filter(
          (x) =>
            x.origen === o &&
            (x.estado === "pendiente" || x.estado === "emitiendo"),
        )
      : [];
  const deCabanas = conSolicitudes ? esperando("cabanas") : 0;
  const deRecepcion = conSolicitudes ? esperando("recepcion") : 0;
  const tipos: TipoNuevo[] = [
    ...(permisos.includes("boletas") ? (["factura", "boleta"] as const) : []),
    ...(permisos.includes("facturacion_notas")
      ? (["nota_credito", "nota_debito"] as const)
      : []),
  ];
  // Dónde se emite: lo trae el día de boletas, que lo lee todo el que
  // entra.
  const hoy = useEmitidasHoy();
  const porFacturar = usePorFacturar(conEventos);
  const pendientes = conEventos ? (porFacturar.data?.eventos.length ?? 0) : 0;
  // Doc 26 §4: lo pagado en Aloha por boletear, con el permiso de boletas.
  const conBoletas = permisos.includes("boletas");
  const cabanas = useCabanasPorBoletear(conBoletas);
  // Doc 26 §7.1: recepción ve sus cabañas en tres bloques; los demás, igual.
  const deTresBloques = solicita && conBoletas;
  const reservasPorBoletear = conBoletas
    ? (cabanas.data?.reservas.filter(
        (r) => r.por_boletear > 0 || r.pide_monto || r.revisar,
      ) ?? [])
    : [];
  const porBoletear = reservasPorBoletear.length;
  // Felipe, 09-12-2026: recepción ve la pestaña Recepción para solicitar
  // (no para aprobar). Quien vende con el tarifario y no aprueba.
  const soloSolicita = conBoletas && !conSolicitudes && !conDocumentos;
  const delTurno = useQuery({
    queryKey: LLAVE_DEL_TURNO,
    queryFn: getSolicitudesDelTurno,
    enabled: soloSolicita,
    refetchInterval: 60_000,
  });
  const misPendientes = soloSolicita
    ? (delTurno.data?.solicitudes ?? []).filter(
        (x) =>
          x.origen === "recepcion" &&
          (x.estado === "pendiente" || x.estado === "emitiendo"),
      ).length
    : 0;
  // §9.74: lo que dice la línea de cada franja.
  const franjaEventos = resumenDe(
    conEventos ? (porFacturar.data?.eventos ?? []) : [],
    (e) => e.queda,
    (e) => e.fecha,
  );
  const franjaDeSolicitudes = resumenDe(
    solicitudesDe("cabanas"),
    (x) => x.total,
    (x) => x.created_at,
  );
  const franjaCabanas = sumar(
    resumenDe(
      reservasPorBoletear,
      (r) => r.por_boletear,
      (r) => r.llegada,
    ),
    franjaDeSolicitudes,
  );
  const franjaRecepcion = resumenDe(
    solicitudesDe("recepcion"),
    (x) => x.total,
    (x) => x.created_at,
  );
  const pestanas: PestanaDeLaBarra<Pestana>[] = [
    ...(conEventos || conDocumentos
      ? [{ key: "eventos" as const, label: "Eventos", pendientes }]
      : []),
    ...(conBoletas || conSolicitudes || conDocumentos
      ? [
          {
            key: "cabanas" as const,
            label: "Cabañas",
            pendientes: porBoletear + deCabanas,
          },
        ]
      : []),
    ...(conSolicitudes || conDocumentos || soloSolicita
      ? [
          {
            key: "recepcion" as const,
            label: "Recepción",
            pendientes: soloSolicita ? misPendientes : deRecepcion,
          },
        ]
      : []),
    ...(conDocumentos ? [{ key: "todo" as const, label: "Todo" }] : []),
  ];
  const aparte: PestanaDeLaBarra<Pestana>[] = [
    ...(conCaja || conCierres || conMovimientos || conGastos
      ? [{ key: "caja" as const, label: "Caja" }]
      : []),
    ...(conVendido ? [{ key: "pulseras" as const, label: "Pulseras" }] : []),
  ];
  const [elegida, setElegida] = useState<Pestana | null>(null);
  const pestana = elegida ?? pestanas[0]?.key ?? aparte[0]?.key ?? null;
  // La ventana que pregunta qué se emite, y la pantalla del que se eligió.
  const [eligiendo, setEligiendo] = useState(false);
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  // El que se acaba de emitir: la lista lo marca (§9.22).
  const [recien, setRecien] = useState<number | null>(null);
  // §9.84: la nota de venta que volvió a su pendiente con «✓ Emitir»: su
  // franja se abre con todo a la vista y la fila llega marcada. `vez`
  // vuelve a abrir la franja si se devuelve otra.
  const [devuelta, setDevuelta] = useState<{
    nota: NotaDeVenta;
    vez: number;
  } | null>(null);
  const abrirSi = (p: PestanaDeOrigen) =>
    devuelta?.nota.pestana === p ? devuelta.vez : 0;
  const marcarSi = (o: NotaDeVenta["origen"]) =>
    devuelta?.nota.origen === o ? devuelta.nota.id : null;
  const notaEmitida = (n: NotaDeVenta) => {
    void queryClient.invalidateQueries({
      queryKey: ["facturacion", "por-facturar"],
    });
    void queryClient.invalidateQueries({ queryKey: LLAVE_CABANAS });
    void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
    setDevuelta((d) => ({ nota: n, vez: (d?.vez ?? 0) + 1 }));
    toast.success(
      n.origen === "eventos"
        ? "Volvió a «Por facturar», marcada para emitir."
        : n.origen === "cabanas"
          ? "Volvió a «Por boletear», marcada para emitir."
          : "Volvió a «Por aprobar», marcada para emitir.",
    );
  };
  // Las fechas y los filtros de la lista quedan al ir a anular y volver
  // (Felipe, 08-11: «el sistema me borra los filtros de fecha»).
  // §9.68 (09-12): los tipos marcados vuelven al abrir, por usuario; y
  // §9.70, cada pestaña de origen los suyos.
  const origen: PestanaDeOrigen = esOrigen(pestana) ? pestana : "todo";
  const [filtros, ponerFiltros] = useState<Filtros>(() =>
    filtrosDeHoy(
      tiposGuardados(user?.id, origen),
      rangoGuardado(user?.id, hoyEnChile()),
    ),
  );
  const setFiltros = (f: Filtros) => {
    if (f.tipos.join() !== filtros.tipos.join())
      guardarTipos(user?.id, f.tipos, origen);
    // §9.69: las fechas también se recuerdan (las del mes en curso, no).
    if (f.desde !== filtros.desde || f.hasta !== filtros.hasta)
      guardarRango(user?.id, f, hoyEnChile());
    ponerFiltros(f);
  };
  // Doc 26 §7: de vuelta de autorizar a Eventia en Aloha.
  useEffect(() => {
    const aloha = new URLSearchParams(window.location.search).get("aloha");
    if (!aloha) return;
    if (aloha === "conectado") toast.success("Aloha quedó conectado.");
    else toast.error("Aloha no quedó conectado. Prueba de nuevo.");
    setElegida("cabanas");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const irA = (p: Pestana) => {
    setElegida(p);
    if (esOrigen(p))
      ponerFiltros((f) => ({ ...f, tipos: tiposGuardados(user?.id, p) }));
  };
  // Si la sesión llega después de abrir, se traen sus tipos.
  const usuario = user?.id;
  useEffect(() => {
    if (usuario)
      ponerFiltros((f) => ({
        ...f,
        tipos: tiposGuardados(usuario, origen),
        ...rangoGuardado(usuario, hoyEnChile()),
      }));
  }, [usuario, origen]);
  const esAdmin = userRole === "administrador";
  const nuevoDocumento = () =>
    tipos.length === 1 ? setAbierto({ tipo: tipos[0] }) : setEligiendo(true);

  const refrescar = () => {
    void queryClient.invalidateQueries({ queryKey: ["facturacion", "lista"] });
    void queryClient.invalidateQueries({
      queryKey: ["facturacion", "por-facturar"],
    });
    void queryClient.invalidateQueries({ queryKey: LLAVE_HOY });
  };
  // Emitido: de vuelta a la lista, con lo nuevo marcado.
  const emitido = (id: number | null) => {
    refrescar();
    setRecien(id);
    // Se queda en su origen; desde Caja o Pulseras, a Todo.
    if (conDocumentos && !esOrigen(pestana)) setElegida("todo");
    setAbierto(null);
  };

  const letrero = (
    <LetreroDelAmbiente
      ambiente={hoy.data?.ambiente}
      sinConexion={hoy.data?.sin_conexion}
      que="Los documentos"
    />
  );

  // El documento en su propia pantalla (§9.22), a todo el ancho, como la
  // lista (Felipe, 08-11: *"acá deberíamos aprovechar el ancho también"*).
  if (abierto)
    return (
      <div className="space-y-4 p-4 pb-24 sm:p-6 sm:pb-24">
        {letrero}
        {abierto.tipo === "factura" ? (
          <FacturaNueva
            esAdmin={esAdmin}
            // §9.45 y §9.46: recepción manda la solicitud, siempre.
            solicita={solicita}
            // Sin la lista a la vista (recepción), se queda para la próxima.
            quedarse={!conDocumentos}
            onVolver={() => setAbierto(null)}
            onEmitida={(doc) => (conDocumentos ? emitido(doc.id) : refrescar())}
          />
        ) : abierto.tipo === "boleta" ? (
          <BoletaNueva
            esAdmin={esAdmin}
            // §9.43: recepción emite con la caja abierta.
            conCaja={userRole === "recepcion"}
            // §9.45: recepción manda la solicitud.
            solicita={solicita}
            // Sin la lista a la vista (recepción), se queda para la próxima.
            quedarse={!conDocumentos}
            onVolver={() => setAbierto(null)}
            onEmitida={(boleta) =>
              conDocumentos ? emitido(boleta?.id ?? null) : refrescar()
            }
          />
        ) : (
          <NotaNueva
            key={`${abierto.tipo}-${abierto.doc?.id ?? "nueva"}`}
            tipo={abierto.tipo}
            inicial={abierto.doc ?? null}
            onVolver={() => setAbierto(null)}
            onEmitida={(nota) => emitido(nota.id)}
          />
        )}
      </div>
    );

  return (
    // A todo el ancho de la pantalla (Felipe, 07-11: *"si ocupas el ancho
    // completo de la pantalla podrías tener más espacio"*); el documento que
    // se arma sigue con su ancho de formulario. Abajo, espacio para que el
    // botón de BelIA no tape las acciones de la última fila.
    <div className="space-y-4 p-4 pb-24 sm:p-6 sm:pb-24">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Finanzas</h1>
        {/* «Facturar seleccionados» (§9.31) vive en el bloque «Por
            facturar» de Eventos (§9.71). */}
        {tipos.length > 0 && (
          <button
            type="button"
            onClick={nuevoDocumento}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus size={15} /> Nuevo DTE
          </button>
        )}
      </div>
      {letrero}
      {eligiendo && (
        <NuevoDocumento
          tipos={tipos}
          onElegir={(t) => {
            setEligiendo(false);
            setAbierto({ tipo: t });
          }}
          onCerrar={() => setEligiendo(false)}
        />
      )}
      {(pestanas.length > 0 || aparte.length > 0) && (
        <>
          <PestanasDeFacturacion
            pestanas={pestanas}
            aparte={aparte}
            valor={pestana}
            onCambio={irA}
          />
          {/* §9.74: lo pendiente, plegado en una franja; la página abre
              siempre en lo emitido. La `key` la cierra al cambiar de
              pestaña. */}
          {pestana === "eventos" && conEventos && (
            <FranjaDePendientes
              key="eventos"
              que="Por facturar"
              {...franjaEventos}
              abrir={abrirSi("eventos")}
            >
              {(limite) => (
                <PorFacturar limite={limite} marcar={marcarSi("eventos")} />
              )}
            </FranjaDePendientes>
          )}
          {/* Doc 26 §7.1: recepción, en tres bloques: check-in hoy,
              pendientes de boleta y próximos check-in. */}
          {pestana === "cabanas" && deTresBloques && <CabanasDeRecepcion />}
          {/* Doc 26 §7: registrar el pago de las que llegan. */}
          {pestana === "cabanas" && conBoletas && !deTresBloques && (
            <CobrosDeCabanas puedeConfigurar={conCierres} />
          )}
          {pestana === "cabanas" && !(deTresBloques && deCabanas === 0) && (
            <FranjaDePendientes
              key="cabanas"
              que={deTresBloques ? "Por aprobar" : "Por boletear"}
              {...(deTresBloques ? franjaDeSolicitudes : franjaCabanas)}
              abrir={abrirSi("cabanas")}
            >
              {(limite) => (
                <>
                  {conBoletas && !deTresBloques && porBoletear > 0 && (
                    <CabanasPorBoletear
                      solicita={solicita}
                      limite={limite}
                      marcar={marcarSi("cabanas")}
                    />
                  )}
                  {deCabanas > 0 && (
                    <SolicitudesPorAprobar
                      origen="cabanas"
                      marcar={numeroSi(marcarSi("recepcion"))}
                      limite={
                        limite == null
                          ? null
                          : Math.max(
                              0,
                              limite - (deTresBloques ? 0 : porBoletear),
                            )
                      }
                    />
                  )}
                </>
              )}
            </FranjaDePendientes>
          )}
          {pestana === "recepcion" && conSolicitudes && (
            <FranjaDePendientes
              key="recepcion"
              que="Por aprobar"
              {...franjaRecepcion}
              abrir={abrirSi("recepcion")}
            >
              {(limite) => (
                <SolicitudesPorAprobar
                  origen="recepcion"
                  limite={limite}
                  marcar={numeroSi(marcarSi("recepcion"))}
                />
              )}
            </FranjaDePendientes>
          )}
          {pestana === "recepcion" && soloSolicita && (
            <MisSolicitudes onSolicitar={(tipo) => setAbierto({ tipo })} />
          )}
          {pestana === "todo" && (
            <ResumenDePendientes
              pendientes={[
                {
                  key: "eventos" as const,
                  label: "Eventos",
                  cuantos: pendientes,
                  que: "por facturar",
                },
                {
                  key: "cabanas" as const,
                  label: "Cabañas",
                  cuantos: porBoletear + deCabanas,
                  que: "por boletear o por aprobar",
                },
                {
                  key: "recepcion" as const,
                  label: "Recepción",
                  cuantos: deRecepcion,
                  que: "solicitudes por aprobar",
                },
              ]}
              onIr={irA}
            />
          )}
          {esOrigen(pestana) && conDocumentos && (
            <Bloque titulo={pestana === "todo" ? null : "Emitidos"}>
              <ListaDeDocumentos
                conAjustes={conAjustes}
                recien={recien}
                filtros={filtros}
                onFiltros={setFiltros}
                origen={pestana}
                onNotaEmitida={notaEmitida}
                onModificar={(doc) =>
                  setAbierto({
                    tipo: doc.tipo === 61 ? "nota_debito" : "nota_credito",
                    doc,
                  })
                }
              />
            </Bloque>
          )}
          {pestana === "caja" && (
            // §9.55: la caja abierta es la primera fila de la lista y se
            // opera en su panel; los cierres, solo para quien revisa.
            <CajaDeRecepcion
              nombre={userName}
              puedeAbrirYCerrar={conCaja}
              puedeRevisar={conCierres}
              puedeAnotar={conMovimientos}
              puedeGastar={conGastos}
              puedeVerPulseras={conVendido}
            />
          )}
          {pestana === "pulseras" && <Pulseras />}
        </>
      )}
    </div>
  );
}

/** Un bloque de la pestaña con su título chico (lo pendiente, lo emitido). */
function Bloque({
  titulo,
  children,
}: {
  readonly titulo: string | null;
  readonly children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      {titulo && (
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          {titulo}
        </h2>
      )}
      {children}
    </section>
  );
}
