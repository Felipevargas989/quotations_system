// FICHA DEL NEGOCIO (04-08-2026, "el descreme, no el CRM") — la página
// propia de cada cotización en juego, al estilo de la ficha de
// Post-Venta: se llega pinchando la tarjeta del tablero, "← Volver"
// conserva el tablero tal como estaba. Dos pestañas: Seguimiento (el
// hilo comercial + respaldos + compartir por WhatsApp/correo) y
// Cotización (resumen + PDF + editar).
import { useState } from "react";
import { estadosPara } from "../../utils/recepcion";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, FileText, Mail, Phone, Send } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { toast } from "../../components/toast/Toast";
import { humanizeApiError } from "../../utils/apiErrors";
import QuotationViewer from "../../components/QuotationViewer";
import {
  Quotation,
  QuotationRequestType,
  QuotationStatus,
  QuotationWithClient,
} from "../../types/quotations.types";
import {
  enviarCotizacionPorCorreo,
  getQuotationById,
  getQuotations,
  updateQuotation,
} from "../../services/quotations.service";
import {
  createPaymentPlan,
  getPaymentsByQuotationId,
} from "../../services/payments.service";
import { planCubreElTotal } from "../../utils/planDePagos";
import { CreatePayment } from "../../types/payments.types";
import PaymentPlanEditor from "../../components/PaymentPlanEditor";
import BotonCabanasEnAloha from "./BotonCabanasEnAloha";
import { useCerrarCabanasAlAceptar } from "./useCerrarCabanasAlAceptar";
import AvisoDeChoque from "../../components/AvisoDeChoque";
import EventoCajitas from "../../components/EventoCajitas";
import ServiciosTab from "../postventa/ServiciosTab";
import AvisoDeCierre from "../../components/AvisoDeCierre";
import MotivoPerdida from "../../components/MotivoPerdida";
import { createFollowup } from "../../services/quotationFollowups.service";
import { formatPhone } from "../../utils/phone";
import { useChoquesDeFecha } from "../../hooks/useChoquesDeFecha";
import { useCopiarDato } from "../../hooks/useCopiarDato";
// Los dos bloques del seguimiento se mudaron a su propio archivo el
// 07-08: ahora los monta también Post-Venta.
import { HiloSeguimiento, AdjuntosComerciales } from "./SeguimientoPanel";
import { esEventoCongelado } from "../../utils/eventoCongelado";
import { normalizeText } from "../../utils/searchMatch";
import { chipEstado, etiquetaEstado } from "../../utils/estadoCotizacion";
import SelectorDeContacto from "../../components/SelectorDeContacto";
import EdificioConvenio from "../../components/clientes/EdificioConvenio";
import PreguntaDeEnvio from "./PreguntaDeEnvio";
import type { MarcaDeConvenio } from "../../types/clients.types";

// Mandante con su teléfono/correo (misma regla que el tablero).
const contactoDe = (q: QuotationWithClient) => {
  const c = q.clients as unknown as {
    contact_person?: string;
    phone?: string;
    email?: string;
    client_contacts?: { name: string; phone?: string; email?: string }[];
  };
  const mandante = (
    q as unknown as { contact_name?: string | null }
  ).contact_name?.trim();
  if (mandante) {
    const match = (c?.client_contacts || []).find(
      (ct) => normalizeText(ct.name) === normalizeText(mandante),
    );
    return {
      name: mandante,
      phone: match?.phone || "",
      email: match?.email || "",
    };
  }
  return {
    name: c?.contact_person || "",
    phone: c?.phone || "",
    email: c?.email || "",
  };
};

// El logo clásico de WhatsApp (pedido de Felipe: íconos tradicionales).
const IconoWhatsApp = ({ size = 16 }: { readonly size?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="currentColor"
    aria-hidden
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

// Estados cuyo cambio vive en esta ficha: los vivos Y la rechazada
// (revivirla ES gestión comercial — pillada de Felipe 04-08: quedó
// atrapada sin vuelta). Aceptada/realizada/cancelada quedan como chip
// fijo: sus vueltas llevan ritual de plan de pagos (Post-Venta).
const ESTADOS_VIVOS_FICHA = [
  "solicitada",
  "enviada",
  "en_negociacion",
  "rechazada",
];

export default function NegocioPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, company, userRole, permisos } = useAuth();
  const [tab, setTab] = useState<"seguimiento" | "cotizacion">("seguimiento");
  // Cambio de estado desde la ficha (pedido de Felipe 04-08), con el
  // MISMO ritual del tablero: aceptar revisa si ya hay plan de pagos
  // y, si no, abre el editor antes de coronar.
  const [estadoMenu, setEstadoMenu] = useState(false);
  const [planAbierto, setPlanAbierto] = useState(false);
  // Al aceptar con alojamiento: cerrar las cabañas en Aloha (doc 26 §5.4).
  const cabanas = useCerrarCabanasAlAceptar();
  const [guardandoPlan, setGuardandoPlan] = useState(false);

  // La lista liviana trae cliente + mandante con teléfono/correo (la
  // misma fuente probada del tablero); el detalle por id trae el resto.
  const listaQuery = useQuery({
    queryKey: ["quotations", "ficha-lista"],
    enabled: !!user,
    queryFn: async (): Promise<QuotationWithClient[]> => {
      const { data } = await getQuotations(QuotationRequestType.COTIZACION, [
        QuotationStatus.SOLICITADA,
        QuotationStatus.ENVIADA,
        QuotationStatus.EN_NEGOCIACION,
        QuotationStatus.ACEPTADA,
        QuotationStatus.RECHAZADA,
        QuotationStatus.CANCELADA,
        QuotationStatus.REALIZADA,
      ]);
      return data;
    },
  });
  const fila = (listaQuery.data ?? []).find((q) => q.id === id) || null;

  const detalleQuery = useQuery({
    queryKey: ["quotation", id],
    enabled: !!id,
    staleTime: 0,
    queryFn: async (): Promise<Quotation | null> => {
      const { data } = await getQuotationById(id!);
      return data || null;
    },
  });
  const detalle = detalleQuery.data ?? null;

  const contacto = fila ? contactoDe(fila) : { name: "", phone: "", email: "" };
  const [verPdf, setVerPdf] = useState(false);

  // Enviar cotización (doc 13): correo tipo + PDF del motor. El
  // portero del envío vive en el motor; aquí solo se confirma y se
  // muestra su veredicto.
  const [confirmandoEnvio, setConfirmandoEnvio] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);
  // La bitácora (SeguimientoPanel) vive bajo ["seguimientos", id], y la
  // columna de Post-Venta bajo ["seguimientos", "map"].
  const refrescarBitacora = () => {
    void queryClient.invalidateQueries({ queryKey: ["seguimientos", id] });
    void queryClient.invalidateQueries({ queryKey: ["seguimientos", "map"] });
  };
  const enviarPorCorreo = async (saleIgual?: string) => {
    if (!fila) return;
    setEnviandoCorreo(true);
    try {
      const r = await enviarCotizacionPorCorreo(fila.id, saleIgual);
      toast.success(`Cotización enviada a ${r.enviado_a}.`);
      // La bitácora ganó una anotación con el envío, y una SOLICITADA
      // acaba de pasar a ENVIADA en el motor: el chip de estado, la
      // bitácora y TODAS las listas tienen que enterarse sin recargar.
      // Antes se refrescaba solo la lista de esta ficha y una clave que
      // nadie lee: el tablero seguía mostrando la cotización en
      // Solicitadas (Felipe, 10-10-2026, cotizaciones 590 y 594).
      refrescarBitacora();
      void queryClient.invalidateQueries({ queryKey: ["quotation", id] });
      void queryClient.invalidateQueries({ queryKey: ["quotations"] });
    } catch (e) {
      toast.error(humanizeApiError(e));
    } finally {
      setEnviandoCorreo(false);
      setConfirmandoEnvio(false);
    }
  };

  // Compartir: WhatsApp abre la conversación con el mandante con el
  // mensaje listo; correo abre el borrador en su aplicación.
  const telefonoWsp = contacto.phone.replace(/\D/g, "");
  const wspHref = telefonoWsp
    ? `https://wa.me/${telefonoWsp.length === 9 ? "56" + telefonoWsp : telefonoWsp}?text=${encodeURIComponent(
        `Hola ${contacto.name.split(" ")[0] || ""}, te escribo de ${company?.name || "Eventia"} por la cotización N°${fila?.quotation_number ?? ""}. ¿Conversamos?`,
      )}`
    : null;
  // El botón de Outlook vivió aquí hasta el 05-09-2026: con "Enviar
  // cotización" (doc 13) Felipe lo dio de baja — el correo artesanal
  // sigue posible copiando el correo del mandante de más abajo.

  // Copiar teléfono/correo del mandante, igual que en la ficha del
  // cliente: el dato en azul, un clic lo copia y confirma con un ✓.
  const { copiado: datoCopiado, copiar: copiarDato } = useCopiarDato();

  // Recepción entra a la ficha para hacer seguimiento, no para editar.
  const puedeEditar = permisos.includes("cotizaciones");
  // Choques de fecha con una aceptada (18-10-2026, mapa 02 §5.6).
  const choquesDeFecha = useChoquesDeFecha();
  // ACEPTADA → A POST-VENTA (Felipe, 06-10-2026: "pasé esta aceptada,
  // pero no se abrieron las pestañas de post venta, ¿debo salir y volver
  // a entrar?"). Una vez aceptada, el evento se trabaja en Post-Venta;
  // quien la ve (operaciones y administrador) va directo allá. Un
  // vendedor no la ve y se queda en esta ficha, como antes.
  const puedeVerPostVenta = permisos.includes("postventa");
  // Recepción ve la ficha de la cotización, no la del cliente (doc 21).
  const puedeVerClientes = permisos.includes("clientes");
  const irAPostVenta = (id: string) => {
    if (puedeVerPostVenta) navigate(`/post-venta/${id}`);
  };

  const refrescarEstado = async () => {
    await queryClient.invalidateQueries({ queryKey: ["quotations"] });
    await queryClient.invalidateQueries({ queryKey: ["quotation", id] });
  };

  // Motivo de pérdida (migración 61): rechazar o anular pide su razón
  // antes de aplicarse; el comentario queda como nota del hilo.
  const [pidiendoMotivo, setPidiendoMotivo] = useState<string | null>(null);
  const [guardandoMotivo, setGuardandoMotivo] = useState(false);
  // Tras rechazar: «¿Avisarle al cliente?» (Felipe, 04-11-2026).
  const [avisoDeCierre, setAvisoDeCierre] = useState(false);

  const cambiarEstado = async (nuevo: string, motivo?: string) => {
    if (!fila || nuevo === fila.quotation_status) return;
    if ((nuevo === "rechazada" || nuevo === "cancelada") && !motivo) {
      setPidiendoMotivo(nuevo);
      return;
    }
    try {
      if (nuevo === QuotationStatus.ACEPTADA) {
        const freno = choquesDeFecha.frenoAlAceptar(fila.id);
        if (freno) {
          toast.error(freno);
          return;
        }
        // Con un plan que no cubre el total (un anulado que se vuelve a
        // aceptar guarda solo lo pagado) se abre el editor para completarlo
        // (28-10-2026, caso 703); con el plan completo, solo cambia el estado.
        const { data: pagosExistentes } = await getPaymentsByQuotationId(
          fila.id,
        );
        if (
          planCubreElTotal(
            pagosExistentes as { amount: number }[],
            fila.total_amount,
          )
        ) {
          const { error } = await updateQuotation(
            { quotation_status: QuotationStatus.ACEPTADA },
            fila.id,
          );
          if (error) throw new Error(error.message);
          toast.success("Cotización aceptada (el plan de pagos ya existía).");
          await refrescarEstado();
          cabanas.abrir(fila.id, () => irAPostVenta(fila.id));
          return;
        }
        setPlanAbierto(true);
        return;
      }
      const { error } = await updateQuotation(
        {
          quotation_status: nuevo as QuotationStatus,
          ...(motivo ? { loss_reason: motivo } : {}),
        } as never,
        fila.id,
      );
      if (error) throw new Error(error.message);
      toast.success("Estado actualizado.");
      await refrescarEstado();
      return true;
    } catch (error) {
      const backendMsg = (
        error as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      toast.error(
        `No se pudo actualizar el estado: ${
          backendMsg ||
          (error instanceof Error ? error.message : "error desconocido")
        }`,
      );
      await refrescarEstado();
    }
  };

  const guardarPlan = async (customPlan: any[]) => {
    if (!fila || guardandoPlan) return;
    // Un solo guardado a la vez: el doble clic armaba dos planes (doc 09,
    // Tanda A3).
    setGuardandoPlan(true);
    try {
      const pagos = customPlan.map((payment, index) => {
        if (!payment.due_date) {
          throw new Error(
            `La fecha de vencimiento es requerida para el pago ${index + 1}`,
          );
        }
        const pago: CreatePayment = {
          quotation_id: fila.id,
          payment_number: index + 1,
          amount: Math.round(payment.amount),
          due_date: new Date(payment.due_date),
          status: "pendiente",
          payment_type: payment.payment_type,
          notes: payment.notes || "",
        };
        return pago;
      });
      await createPaymentPlan(fila.id, pagos);
      toast.success(
        "Plan de pagos creado y cotización aceptada. Se envió el correo de confirmación al cliente.",
      );
      setPlanAbierto(false);
      await refrescarEstado();
      cabanas.abrir(fila.id, () => irAPostVenta(fila.id));
    } catch (error) {
      // El motor explica qué no calzó (el portero del plan): se muestra.
      toast.error(humanizeApiError(error, "No se pudo crear el plan"));
    } finally {
      setGuardandoPlan(false);
    }
  };

  // Estados honestos (pillada 04-08: durante una racha de red la ficha
  // mostraba un esqueleto mudo con "#" y "—" — mismo pecado que tuvo
  // el tablero): cargando = rueda; error = mensaje con reintento.
  if (listaQuery.isPending) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }
  if (listaQuery.isError || !fila) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate("/quotations")}
          className="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-semibold"
        >
          ← Volver a Cotizaciones
        </button>
        <p className="text-sm text-gray-500">
          {listaQuery.isError
            ? "No se pudo cargar la ficha (¿problema de conexión?)."
            : "No se encontró esta cotización."}
        </p>
        {listaQuery.isError && (
          <button
            type="button"
            onClick={() => void listaQuery.refetch()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700"
          >
            Reintentar
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => navigate("/quotations")}
        className="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-semibold"
      >
        ← Volver a Cotizaciones
      </button>

      <div className="bg-white rounded-2xl shadow flex flex-col">
        {/* Encabezado: todo el contexto del negocio a la vista. */}
        <div className="shrink-0 flex flex-wrap items-start justify-between gap-3 p-6 border-b border-gray-200">
          <div>
            {/* La identidad manda: el cliente en grande, el número en
                gris discreto (pedido de Felipe 04-08). */}
            <h1 className="text-xl font-bold text-gray-900">
              {/* El nombre lleva a la ficha del cliente (Felipe, 14-10-2026:
                  "si pincho el nombre del cliente me debería llevar al
                  cliente"); desde ahí, el N° de la cotización trae de vuelta. */}
              {fila?.client_id && puedeVerClientes ? (
                <Link
                  to={`/clients/${fila.client_id}`}
                  className="hover:text-blue-700 hover:underline"
                  title="Ver la ficha del cliente"
                >
                  {fila.clients?.name}
                </Link>
              ) : (
                fila?.clients?.name
              )}{" "}
              {/* El edificio de color si tiene convenio (doc 24 §7). */}
              <EdificioConvenio
                convenio={
                  (fila?.clients as { convenio?: MarcaDeConvenio } | undefined)
                    ?.convenio
                }
              />{" "}
              <span className="text-base font-semibold text-gray-400">
                #{fila?.quotation_number}
              </span>
            </h1>
            {/* Apilados bajo el nombre (07-08, pedido de Felipe):
                cada dato en su línea y el ícono como etiqueta, igual que
                en la ficha del cliente y en Post-Venta. */}
            <div className="mt-1 text-sm text-gray-500">
              {fila ? (
                <SelectorDeContacto
                  quotationId={fila.id}
                  clientId={fila.client_id}
                  clientType={
                    (fila.clients as { client_type?: string } | undefined)
                      ?.client_type
                  }
                  estado={fila.quotation_status}
                  actual={contacto.name}
                  onCambiado={refrescarEstado}
                />
              ) : (
                <p>—</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
                {contacto.phone && (
                  <button
                    type="button"
                    // El número CRUDO: los espacios del formateado rompen
                    // al pegarlo en un marcador.
                    onClick={() => void copiarDato("tel", contacto.phone)}
                    title="Copiar teléfono"
                    className="flex w-fit items-center gap-1.5 text-blue-600 hover:underline"
                  >
                    <Phone size={13} className="shrink-0" />
                    {formatPhone(contacto.phone)}
                    <span className="inline-block w-3 text-green-600">
                      {datoCopiado === "tel" ? "✓" : ""}
                    </span>
                  </button>
                )}
                {contacto.email && (
                  <button
                    type="button"
                    onClick={() => void copiarDato("mail", contacto.email)}
                    title="Copiar correo"
                    className="flex w-fit items-center gap-1.5 text-blue-600 hover:underline"
                  >
                    <Mail size={13} className="shrink-0" />
                    {contacto.email}
                    <span className="inline-block w-3 text-green-600">
                      {datoCopiado === "mail" ? "✓" : ""}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
          {/* Columna de acciones: los botones arriba y, al confirmar el
              envío, la pregunta justo debajo. */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-2">
              {/* El chip cambia de estado solo si quien mira puede
                editar (12-08). Sin permiso cae al chip fijo de abajo,
                que ya existía para las cerradas: se lee el estado y no
                se ofrece una puerta que el servidor cierra con 403. */}
              {puedeEditar &&
              ESTADOS_VIVOS_FICHA.includes(fila?.quotation_status || "") ? (
                <span className="relative inline-block">
                  <button
                    type="button"
                    onClick={() => setEstadoMenu((v) => !v)}
                    className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full ${chipEstado(fila?.quotation_status || "")}`}
                    title="Cambiar estado"
                  >
                    {etiquetaEstado(fila?.quotation_status || "")}
                    <ChevronDown size={12} className="shrink-0" />
                  </button>
                  {estadoMenu && (
                    <>
                      <span
                        className="fixed inset-0 z-10 block"
                        onClick={() => setEstadoMenu(false)}
                      />
                      <span className="absolute right-0 top-full mt-1 z-20 w-44 bg-white border border-gray-200 rounded-lg shadow-lg py-1 block">
                        {/* Cancelada NO va: es destino exclusivo de lo
                          aceptado (regla de Felipe 04-08), y las
                          aceptadas llevan chip fijo en esta ficha. */}
                        {estadosPara(
                          userRole,
                          [
                            "solicitada",
                            "enviada",
                            "en_negociacion",
                            "aceptada",
                            "rechazada",
                          ],
                          fila?.quotation_status,
                        ).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setEstadoMenu(false);
                              void cambiarEstado(st);
                            }}
                            className="block w-full text-left px-2.5 py-1.5 hover:bg-gray-50"
                          >
                            <span
                              className={`block w-full px-2.5 py-1 text-xs font-semibold rounded-full ${chipEstado(st)}`}
                            >
                              {etiquetaEstado(st)}
                            </span>
                          </button>
                        ))}
                      </span>
                    </>
                  )}
                </span>
              ) : (
                <span
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full ${chipEstado(fila?.quotation_status || "")}`}
                  title="Las cerradas se gestionan en Post-Venta"
                >
                  {etiquetaEstado(fila?.quotation_status || "")}
                </span>
              )}
              {wspHref && (
                <a
                  href={wspHref}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-white text-sm font-semibold hover:brightness-95"
                  title="Abrir WhatsApp con el mandante"
                >
                  <IconoWhatsApp /> WhatsApp
                </a>
              )}
              <button
                type="button"
                disabled={enviandoCorreo}
                onClick={() => setConfirmandoEnvio((v) => !v)}
                aria-pressed={confirmandoEnvio}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-sm font-semibold ${
                  confirmandoEnvio
                    ? "bg-blue-800 ring-2 ring-blue-200"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
                title="Enviar la cotización por correo, con el PDF adjunto"
              >
                <Send size={15} /> Enviar cotización
              </button>
              {fila?.quotation_status === "aceptada" && (
                <BotonCabanasEnAloha quotationId={fila.id} />
              )}
              <button
                type="button"
                onClick={() => setVerPdf(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-sm font-semibold hover:bg-gray-200"
                title="Ver el documento de la cotización"
              >
                <FileText size={15} /> PDF
              </button>
            </div>
            {/* La pregunta va bajo los botones, en el hueco libre al lado de
              los datos del cliente, y no agranda el encabezado. En el lugar
              del botón mandaba la fila entera a la línea de abajo (cot.
              597), y en una línea propia bajo el encabezado lo estiraba
              hacia abajo (cot. 416) — Felipe, 10-10-2026. El texto es
              corto a propósito: así la pregunta no es más ancha que la
              fila de botones (medido: 412-468 px contra 467) y la columna
              no se ensancha. */}
            {confirmandoEnvio && fila && (
              <PreguntaDeEnvio
                quotationId={fila.id}
                correo={contacto.email || null}
                enviando={enviandoCorreo}
                onEnviar={(saleIgual) => void enviarPorCorreo(saleIgual)}
                onNo={() => setConfirmandoEnvio(false)}
              />
            )}
          </div>
        </div>

        {/* Las cajitas del evento: pieza única compartida con
            Post-Venta (diseño de Felipe 04-08). */}
        <EventoCajitas
          puedeEditarFecha={
            puedeEditar && !esEventoCongelado(fila.quotation_status)
          }
          quotationId={fila.id}
          tipo={String(fila.event_type || "")}
          fechaInicio={fila.event_date}
          fechaFin={fila.event_end_date}
          adultos={Math.max(
            0,
            (detalle?.people_count ?? fila.people_count ?? 0) -
              (detalle?.children_count ?? fila.children_count ?? 0),
          )}
          ninos={detalle?.children_count ?? fila.children_count ?? 0}
          monto={fila.total_amount}
          exclusividad={detalle?.exclusividad}
          items={detalle?.items}
          onFechaGuardada={() => {
            void queryClient.invalidateQueries({ queryKey: ["quotations"] });
            void queryClient.invalidateQueries({ queryKey: ["quotation", id] });
            // Si movió cabañas de Aloha, BelIA lo anotó (doc 26 §5.5).
            refrescarBitacora();
            void queryClient.invalidateQueries({
              queryKey: ["aloha", "cierres"],
            });
          }}
        />

        {/* Tope de calendario con una aceptada: bajo las fechas, el
            detalle y «Sí, puede seguir» (Felipe, 18-10). */}
        <AvisoDeChoque
          choques={choquesDeFecha.choquesDe(fila.id)}
          puedeDecidir={puedeEditar}
          guardando={choquesDeFecha.guardandoDe(fila.id)}
          onSeguir={(lista) => void choquesDeFecha.seguir(lista)}
        />

        {/* Pestañas — misma estética que Post-Venta (subrayado azul),
            coherencia del sistema (pedido de Felipe 04-08). */}
        <div className="shrink-0 flex gap-1 px-6 border-b border-gray-200 items-center">
          {(
            [
              ["seguimiento", "Seguimiento"],
              // Mismo nombre que en Post-Venta: ES la misma pieza.
              // Y por eso mismo se le esconde a recepción (12-08): esta
              // pestaña NO es un resumen, es el editor completo — cambia
              // ítems y descuentos, con auto-guardado. Recepción hace
              // seguimiento y mira la oferta por el visor del tablero.
              ...(puedeEditar ? ([["cotizacion", "Servicios"]] as const) : []),
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-4 py-3 text-sm font-semibold border-b-2 ${
                tab === k
                  ? "text-blue-600 border-blue-600"
                  : "text-gray-500 border-transparent hover:text-gray-700"
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="p-6">
          {tab === "seguimiento" && fila && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <HiloSeguimiento quotation={fila} />
              {/* Los respaldos (contratos, OC, facturas) son de
                  operaciones para arriba: sus tres endpoints niegan a
                  recepción. Se esconde entera — dejarla puesta era
                  ofrecer un formulario de subida que guardaba el archivo
                  en el bucket y DESPUÉS rebotaba con 403 (12-08). */}
              {puedeEditar && <AdjuntosComerciales quotationId={fila.id} />}
            </div>
          )}
          {tab === "cotizacion" &&
            puedeEditar &&
            fila &&
            (detalle ? (
              /* La MISMA fábrica de servicios de Post-Venta (pedido de
                 Felipe 04-08): se edita y trabaja desde aquí — una sola
                 fábrica, cero duplicación de reglas. En pre-venta no
                 hay pagos aún (paidAmount 0). */
              <ServiciosTab
                quote={detalle}
                plata={{ pagado: 0, reembolsado: 0, adicional: 0 }}
                onSaved={() => {
                  void queryClient.invalidateQueries({
                    queryKey: ["quotation", id],
                  });
                  void queryClient.invalidateQueries({
                    queryKey: ["quotations"],
                  });
                }}
              />
            ) : (
              <p className="text-sm text-gray-500">Cargando…</p>
            ))}
        </div>
      </div>

      {pidiendoMotivo && (
        <MotivoPerdida
          tipo={pidiendoMotivo === "cancelada" ? "anulacion" : "rechazo"}
          guardando={guardandoMotivo}
          onCancelar={() => setPidiendoMotivo(null)}
          onConfirmar={(motivo, comentario) => {
            const estado = pidiendoMotivo;
            setGuardandoMotivo(true);
            void (async () => {
              try {
                const cambio = await cambiarEstado(estado, motivo);
                if (comentario)
                  await createFollowup({
                    quotation_id: id!,
                    note: comentario,
                  }).catch(() => {});
                refrescarBitacora();
                setPidiendoMotivo(null);
                if (cambio && estado === "rechazada") setAvisoDeCierre(true);
              } finally {
                setGuardandoMotivo(false);
              }
            })();
          }}
        />
      )}
      {avisoDeCierre && id && (
        <AvisoDeCierre
          quotationId={id}
          onCerrar={() => setAvisoDeCierre(false)}
        />
      )}
      {/* El visor necesita la cotización COMPLETA (detalle): la fila
          de la lista viaja a dieta, SIN items — con ella el PDF salía
          sin servicios (quemadura 05-08, cotización 436). */}
      {verPdf && fila && detalle && (
        <QuotationViewer
          quotation={{ ...fila, ...detalle, items: detalle.items || [] }}
          onClose={() => setVerPdf(false)}
        />
      )}

      {planAbierto && fila && (
        <PaymentPlanEditor
          quotation={{
            id: fila.id,
            quotation_number: fila.quotation_number.toString(),
            client_name: fila.clients?.name,
            total_amount: fila.total_amount,
            event_date: fila.event_date,
          }}
          guardando={guardandoPlan}
          onSave={guardarPlan}
          onCancel={() => setPlanAbierto(false)}
        />
      )}
      {cabanas.ventana}
    </div>
  );
}

// ---- El hilo comercial (mudado desde la ventanita del tablero) ----

// ---- Respaldos comerciales: pantallazos de WhatsApp, correos… ----
// Mismo lenguaje que Documentos de Post-Venta (comentario como
// etiqueta, "Ver" sin descargas forzadas, visor al lado) pero SOLO la
// categoría "comercial": cuando el evento pase a Post-Venta, la
// historia viaja con él sin mezclarse con contratos y comprobantes.
