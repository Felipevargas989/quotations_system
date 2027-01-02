import { useState, useEffect } from "react";
import { toast } from "../components/toast/Toast";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Building,
  Mail,
  Phone,
  Star,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Copy,
  Eye,
  Check,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { formatFechaEvento, formatMomento } from "../utils/dates";
import { chipEstado, etiquetaEstado } from "../utils/estadoCotizacion";
import ConfirmInline from "../components/ConfirmInline";
import { useCopiarDato } from "../hooks/useCopiarDato";
import QuotationViewer from "../components/QuotationViewer";
import { getQuotationById } from "../services/quotations.service";
import {
  deleteClient,
  getClientSummary,
  updateClient,
} from "../services/clients.service";
import {
  createClientContact,
  deleteClientContact,
  setPrimaryContact,
  updateClientContact,
} from "../services/clientContacts.service";
import { clientTypesQueryOptions } from "../services/clientTypes.service";
import { getClientTypeColor } from "../utils/clientTypeColor";
import {
  emailProblem,
  formatPhone,
  normalizePhone,
  phoneProblem,
} from "../utils/phone";
import { ClientFormData } from "../types/clients.types";
import CuentaDelCliente from "../components/clientes/CuentaDelCliente";
import DatosDeFacturacion from "../components/clientes/DatosDeFacturacion";
import FichaDeConvenio from "../components/clientes/FichaDeConvenio";

// Ficha 360° del cliente (Clientes 2.0, definida con Felipe el
// 21-07-2026): resumen comercial para hacer gestión — cotizaciones
// enviadas con su estado, indicadores de venta, saldo pendiente,
// recencia y satisfacción. Se llega haciendo clic en la fila del
// cliente; "Volver" regresa a la lista (los filtros se conservan
// porque quedan guardados por usuario).

interface SummaryContact {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  is_primary: boolean;
}

interface SummaryClient {
  id: string;
  name: string;
  client_type: string;
  contact_person?: string | null;
  notes?: string | null;
  created_at: string;
  client_contacts: SummaryContact[];
}

interface SummaryQuotation {
  id: string;
  quotation_number: number;
  quotation_status: string;
  event_type?: string | null;
  event_date?: string | null;
  total_amount: number;
  people_count?: number | null;
  children_count?: number | null;
  contact_name?: string | null;
  created_at: string;
}

interface SummaryData {
  client: SummaryClient;
  quotations: SummaryQuotation[];
  pendingPayments: { quotation_id: string; amount: number; status: string }[];
  surveys: {
    quotation_id: string;
    answers: { id: number; answer: string }[];
  }[];
}

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

// 13-08: acá vivía un fmtDate propio que leía TODO en hora chilena, y
// se usaba para dos cosas distintas: la fecha del evento (que se guarda
// a medianoche UTC y por eso salía un día ANTES en la tabla de eventos
// del cliente) y el momento de la última cotización creada (que sí va
// en hora chilena). Ahora cada uno llama a la función que le
// corresponde — ver utils/dates.

// Mismos colores de estado que la lista de cotizaciones.

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { company, permisos } = useAuth();
  // La ficha del cliente tiene tres puertas al cotizador (nueva, lápiz y
  // duplicar). Recepción entra acá a buscar datos y a mirar el historial,
  // no a cotizar: sin esto, el lápiz la mandaba a "Permisos Insuficientes"
  // (pillado por Felipe en el laboratorio, 12-08).
  const puedeEditar = permisos.includes("cotizaciones");
  const queryClient = useQueryClient();

  // Ficha 360° vía React Query (Etapa 1, 21-07-2026): la primera visita
  // carga del servidor; volver a una ficha ya vista abre AL INSTANTE y
  // se revalida en segundo plano. Tras cada guardado se invalida.
  const summaryQuery = useQuery({
    queryKey: ["clientSummary", id],
    enabled: !!id,
    queryFn: async () => (await getClientSummary(id!)) as SummaryData,
  });
  const data = summaryQuery.data ?? null;
  const loading = summaryQuery.isPending;
  const loadError = summaryQuery.isError;

  const invalidateSummary = () =>
    queryClient.invalidateQueries({ queryKey: ["clientSummary", id] });
  const invalidateClients = () =>
    queryClient.invalidateQueries({ queryKey: ["clients"] });

  const saveHeader = async () => {
    if (!data) return;
    const nombre = draftName.trim();
    if (!nombre) return;
    // Puerta trasera cerrada (30-07): a Particulares solo se llega con
    // UNA persona — si hay más, primero se ordenan.
    const personas = (data.client.client_contacts || []).length;
    if (
      draftType === "Particulares" &&
      data.client.client_type !== "Particulares" &&
      personas > 1
    ) {
      toast.warn(
        `Esta ficha tiene ${personas} personas de contacto; una Particular lleva solo una. Elimina las demás antes de cambiar el tipo.`,
        { sticky: true },
      );
      return;
    }
    const cambios: Record<string, string> = {};
    if (nombre !== data.client.name) cambios.name = nombre;
    if (draftType && draftType !== data.client.client_type)
      cambios.client_type = draftType;
    if (Object.keys(cambios).length === 0) {
      setHeaderOpen(false);
      return;
    }
    setSavingHeader(true);
    try {
      await updateClient(cambios as unknown as ClientFormData, data.client.id);
      invalidateSummary();
      invalidateClients();
      toast.success("Datos del cliente actualizados.");
      setHeaderOpen(false);
    } catch {
      toast.error("No se pudieron guardar los cambios.");
    } finally {
      setSavingHeader(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!data) return;
    setDeleting(true);
    try {
      await deleteClient(data.client.id);
      invalidateClients();
      toast.success("Cliente eliminado.");
      navigate("/clients");
    } catch {
      toast.error("No se pudo eliminar el cliente.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  // Notas editables directamente en la ficha
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);

  // El borrador de notas se sincroniza una vez por cliente cargado (los
  // refrescos en segundo plano NO pisan lo que se esté escribiendo).
  useEffect(() => {
    setNotesDraft(data?.client.notes || "");
  }, [data?.client.id]);

  // Encabezado editable con UN solo lápiz (03-08): nombre y tipo se
  // editan juntos en una tarjetita.
  const [headerOpen, setHeaderOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftType, setDraftType] = useState("");
  const [savingHeader, setSavingHeader] = useState(false);
  // Eliminar cliente desde la ficha (solo sin cotizaciones).
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Tipo de cliente editable en la ficha (caché de tipos compartido con
  // Gestión de Clientes — misma queryKey)
  const { data: clientTypesList = [] } = useQuery(clientTypesQueryOptions);

  // Contactos: agregar / eliminar / marcar principal desde la ficha
  const [contactDraft, setContactDraft] = useState<{
    name: string;
    email: string;
    phone: string;
  } | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [confirmContactDelId, setConfirmContactDelId] = useState<number | null>(
    null,
  );
  // Edición en línea de un contacto existente (mismo formulario que
  // "Agregar contacto", precargado). La mayoría de los contactos
  // migrados vienen solo con el nombre; aquí se les completa el dato.
  const [contactEdit, setContactEdit] = useState<{
    id: number;
    name: string;
    email: string;
    phone: string;
  } | null>(null);
  // Portero de los formularios de persona (30-07): el guardado se
  // niega si el teléfono o el correo no parecen tales, y dice por qué.
  const [contactFormError, setContactFormError] = useState<string | null>(null);
  // Correos y teléfonos de la tarjeta: pincharlos COPIA (decisión de
  // Felipe 29-07 — antes eran mailto:/tel: y en el Mac abrían el app de
  // correo o FaceTime cuando uno solo quería pegar el dato en otro lado).
  const { copiado: copiedKey, copiar: copyDato } = useCopiarDato();

  // Visor de resumen (el mismo del "ojo" del panel de cotizaciones).
  // fetchQuery cachea la cotización completa: reabrir el mismo visor
  // dentro de la ventana de frescura es instantáneo.
  const [viewingQuotation, setViewingQuotation] = useState<any>(null);

  const openViewer = async (quotationId: string) => {
    try {
      const full = await queryClient.fetchQuery({
        queryKey: ["quotation", quotationId],
        queryFn: async () => {
          const { data: q } = await getQuotationById(quotationId);
          return q;
        },
      });
      if (full) {
        setViewingQuotation({
          ...full,
          clients: { name: data?.client.name || "" },
        });
      }
    } catch (error) {
      console.error("Error abriendo el visor de cotización:", error);
    }
  };

  // Espejo: clients.contact_person refleja el nombre del principal
  const syncPrimaryMirror = async (clientId: string, name: string) => {
    try {
      await updateClient({ contact_person: name } as ClientFormData, clientId);
    } catch {
      /* espejo best-effort */
    }
  };

  const addContact = async () => {
    if (!data || !contactDraft || !contactDraft.name.trim() || !company?.id)
      return;
    const problema =
      phoneProblem(contactDraft.phone) || emailProblem(contactDraft.email);
    if (problema) {
      setContactFormError(problema);
      return;
    }
    setContactFormError(null);
    setSavingContact(true);
    try {
      const isFirst = (data.client.client_contacts || []).length === 0;
      await createClientContact({
        company_id: company.id,
        client_id: data.client.id,
        name: contactDraft.name.trim(),
        email: contactDraft.email.trim() || null,
        phone: contactDraft.phone.trim() || null,
        is_primary: isFirst,
      });
      if (isFirst) {
        await syncPrimaryMirror(data.client.id, contactDraft.name.trim());
      }
      setContactDraft(null);
      await invalidateSummary();
      invalidateClients();
    } finally {
      setSavingContact(false);
    }
  };

  const removeContact = async (contactId: number) => {
    if (!data) return;
    const contactsNow = data.client.client_contacts || [];
    const removed = contactsNow.find((c) => c.id === contactId);
    await deleteClientContact(contactId);
    // Si se eliminó el principal, se promueve el siguiente (y el espejo
    // de la ficha se mantiene coherente).
    if (removed?.is_primary) {
      const remaining = contactsNow.filter((c) => c.id !== contactId);
      if (remaining.length > 0) {
        await setPrimaryContact(data.client.id, remaining[0].id);
        await syncPrimaryMirror(data.client.id, remaining[0].name);
      } else {
        await syncPrimaryMirror(data.client.id, "");
      }
    }
    setConfirmContactDelId(null);
    await invalidateSummary();
    invalidateClients();
  };

  const makePrimary = async (contactId: number, name: string) => {
    if (!data) return;
    await setPrimaryContact(data.client.id, contactId);
    await syncPrimaryMirror(data.client.id, name);
    await invalidateSummary();
    invalidateClients();
  };

  const saveContactEdit = async () => {
    if (!data || !contactEdit || !contactEdit.name.trim()) return;
    const problema =
      phoneProblem(contactEdit.phone) || emailProblem(contactEdit.email);
    if (problema) {
      setContactFormError(problema);
      return;
    }
    setContactFormError(null);
    setSavingContact(true);
    try {
      const edited = (data.client.client_contacts || []).find(
        (c) => c.id === contactEdit.id,
      );
      await updateClientContact(contactEdit.id, {
        name: contactEdit.name.trim(),
        email: contactEdit.email.trim() || null,
        phone: contactEdit.phone.trim() || null,
      });
      if (edited?.is_primary && edited.name !== contactEdit.name.trim()) {
        await syncPrimaryMirror(data.client.id, contactEdit.name.trim());
      }
      setContactEdit(null);
      await invalidateSummary();
      invalidateClients();
    } finally {
      setSavingContact(false);
    }
  };

  const saveNotes = async () => {
    if (!data) return;
    setSavingNotes(true);
    setNotesSaved(false);
    try {
      await updateClient(
        { notes: notesDraft } as ClientFormData,
        data.client.id,
      );
      queryClient.setQueryData<SummaryData>(
        ["clientSummary", id],
        (prev) =>
          prev && { ...prev, client: { ...prev.client, notes: notesDraft } },
      );
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2500);
    } catch {
      /* la ficha sigue; el usuario puede reintentar */
    } finally {
      setSavingNotes(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate("/clients")}
          className="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-semibold"
        >
          <ArrowLeft size={18} /> Volver a clientes
        </button>
        <p className="text-gray-600">No se pudo cargar la ficha del cliente.</p>
      </div>
    );
  }

  const { client, quotations, pendingPayments, surveys } = data;

  // ---- Indicadores comerciales ----
  const vendidas = quotations.filter((q) =>
    ["aceptada", "realizada"].includes(q.quotation_status),
  );
  const consideradas = quotations.filter(
    (q) => q.quotation_status !== "solicitada",
  );
  const totalCotizado = quotations.reduce(
    (s, q) => s + Number(q.total_amount || 0),
    0,
  );
  const totalVendido = vendidas.reduce(
    (s, q) => s + Number(q.total_amount || 0),
    0,
  );
  const conversion =
    consideradas.length > 0
      ? Math.round((vendidas.length / consideradas.length) * 100)
      : null;
  const ticketPromedio =
    vendidas.length > 0 ? totalVendido / vendidas.length : null;

  // Saldo pendiente total y por cotización (cuotas pendiente/vencido)
  const pendingByQuotation = new Map<string, number>();
  pendingPayments.forEach((p) => {
    pendingByQuotation.set(
      p.quotation_id,
      (pendingByQuotation.get(p.quotation_id) || 0) + Number(p.amount || 0),
    );
  });
  const saldoPendiente = [...pendingByQuotation.values()].reduce(
    (s, n) => s + n,
    0,
  );

  // Recencia: última cotización creada
  const lastCreated = quotations.reduce<Date | null>((acc, q) => {
    const d = new Date(q.created_at);
    if (isNaN(d.getTime())) return acc;
    return !acc || d > acc ? d : acc;
  }, null);
  const daysSince = lastCreated
    ? Math.floor((Date.now() - lastCreated.getTime()) / (1000 * 60 * 60 * 24))
    : null;
  const recencyLabel =
    daysSince === null
      ? "Sin cotizaciones"
      : daysSince < 31
        ? `hace ${daysSince} día${daysSince === 1 ? "" : "s"}`
        : `hace ${Math.floor(daysSince / 30)} mes${Math.floor(daysSince / 30) === 1 ? "" : "es"}`;
  const dormido = daysSince !== null && daysSince > 180;

  // Satisfacción: promedio de las respuestas numéricas de las encuestas
  const surveyAverages = surveys
    .map((s) => {
      const nums = (s.answers || [])
        .map((a) => parseFloat(a.answer))
        .filter((n) => !isNaN(n) && n >= 1 && n <= 5);
      if (!nums.length) return null;
      return nums.reduce((x, y) => x + y, 0) / nums.length;
    })
    .filter((n): n is number => n !== null);
  const satisfaccion = surveyAverages.length
    ? surveyAverages.reduce((x, y) => x + y, 0) / surveyAverages.length
    : null;

  const contacts = [...(client.client_contacts || [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary),
  );

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <button
          type="button"
          onClick={() => navigate("/clients")}
          className="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-semibold mb-3"
        >
          <ArrowLeft size={18} /> Volver a clientes
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <Building className="h-9 w-9 text-gray-400" />
          <h1 className="text-2xl font-bold text-gray-900">{client.name}</h1>
          <span
            className={`inline-block whitespace-nowrap px-2 py-1 text-xs font-semibold rounded-full ${getClientTypeColor(client.client_type)}`}
          >
            {client.client_type}
          </span>
          {/* UN solo lápiz (pedido de Felipe 03-08): abre la tarjetita
              que edita nombre y tipo juntos. */}
          <span className="relative">
            <button
              type="button"
              onClick={() => {
                setDraftName(client.name);
                setDraftType(client.client_type);
                setHeaderOpen((v) => !v);
              }}
              className={`${headerOpen ? "text-blue-600" : "text-gray-400"} hover:text-blue-600`}
              title="Editar nombre y tipo"
            >
              <Pencil size={14} />
            </button>
            {headerOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setHeaderOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1 z-20 w-72 bg-white border border-gray-200 rounded-lg shadow-lg p-3 space-y-2">
                  <label className="block text-xs font-semibold text-gray-500">
                    Nombre
                  </label>
                  <input
                    autoFocus
                    value={draftName}
                    maxLength={80}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveHeader();
                      if (e.key === "Escape") setHeaderOpen(false);
                    }}
                    className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                  <label className="block text-xs font-semibold text-gray-500 pt-1">
                    Tipo
                  </label>
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {clientTypesList.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDraftType(t.name)}
                        className="w-full flex items-center justify-between px-2 py-1 rounded-md hover:bg-gray-50"
                      >
                        <span
                          className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-full ${getClientTypeColor(t.name)}`}
                        >
                          {t.name}
                        </span>
                        {draftType === t.name && (
                          <Check size={14} className="text-blue-600 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setHeaderOpen(false)}
                      className="px-2.5 py-1 text-xs text-gray-500 hover:text-gray-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={savingHeader || !draftName.trim()}
                      onClick={() => void saveHeader()}
                      className="px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                    >
                      {savingHeader ? "Guardando…" : "Guardar"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </span>
          <span
            className={`text-sm ${dormido ? "text-amber-600 font-semibold" : "text-gray-500"}`}
          >
            Última cotización: {recencyLabel}
            {lastCreated ? ` (${formatMomento(lastCreated)})` : ""}
            {dormido ? " · cliente dormido" : ""}
          </span>
          {puedeEditar && (
            <button
              type="button"
              onClick={() =>
                navigate("/quotation-form", {
                  state: { clientId: client.id },
                })
              }
              className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
            >
              <Plus size={16} /> Nueva cotización
            </button>
          )}
          {/* Eliminar cliente (03-08): la ficha es la ÚNICA puerta.
              Misma regla de siempre: con cotizaciones no se elimina. */}
          <span className="relative">
            {quotations.length > 0 ? (
              <button
                type="button"
                disabled
                className="px-3 py-2 border border-gray-200 text-gray-300 rounded-lg text-sm font-semibold cursor-not-allowed"
                title={`No se puede eliminar: tiene ${quotations.length} cotización${quotations.length === 1 ? "" : "es"} asociada${quotations.length === 1 ? "" : "s"}`}
              >
                <Trash2 size={15} className="inline -mt-0.5" /> Eliminar
              </button>
            ) : confirmDelete ? (
              // La pregunta REEMPLAZA al botón (Felipe, 18-08): dos
              // "Eliminar" a la vista confunden cuál es el definitivo.
              <ConfirmInline
                question="¿Eliminar este cliente definitivamente?"
                yesLabel={deleting ? "Eliminando…" : "Eliminar"}
                busy={deleting}
                onYes={() => void handleDeleteClient()}
                onNo={() => setConfirmDelete(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-50"
                title="Eliminar cliente"
              >
                <Trash2 size={15} className="inline -mt-0.5" /> Eliminar
              </button>
            )}
          </span>
        </div>
      </div>

      {/* Indicadores comerciales */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-xs font-medium text-gray-600">Total cotizado</p>
          <p className="text-xl font-bold text-blue-600">
            {clp(totalCotizado)}
          </p>
          <p className="text-xs text-gray-400">
            {quotations.length} cotización{quotations.length === 1 ? "" : "es"}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-xs font-medium text-gray-600">Total vendido</p>
          <p className="text-xl font-bold text-green-600">
            {clp(totalVendido)}
          </p>
          <p className="text-xs text-gray-400">
            {vendidas.length} venta{vendidas.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-xs font-medium text-gray-600">Conversión</p>
          <p className="text-xl font-bold text-purple-600">
            {conversion === null ? "—" : `${conversion}%`}
          </p>
          <p className="text-xs text-gray-400">
            {vendidas.length} de {consideradas.length} enviadas
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-xs font-medium text-gray-600">Ticket promedio</p>
          <p className="text-xl font-bold text-teal-600">
            {ticketPromedio === null ? "—" : clp(ticketPromedio)}
          </p>
          <p className="text-xs text-gray-400">por venta</p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-xs font-medium text-gray-600">Saldo pendiente</p>
          <p
            className={`text-xl font-bold ${saldoPendiente > 0 ? "text-red-600" : "text-gray-400"}`}
          >
            {clp(saldoPendiente)}
          </p>
          <p className="text-xs text-gray-400">
            {saldoPendiente > 0
              ? `en ${pendingByQuotation.size} evento${pendingByQuotation.size === 1 ? "" : "s"}`
              : "sin deuda"}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-xs font-medium text-gray-600">Satisfacción</p>
          <p className="text-xl font-bold text-amber-500">
            {satisfaccion === null
              ? "—"
              : `${satisfaccion.toLocaleString("es-CL", { maximumFractionDigits: 1 })}/5`}
          </p>
          <p className="text-xs text-gray-400">
            {surveys.length
              ? `${surveys.length} encuesta${surveys.length === 1 ? "" : "s"}`
              : "sin encuestas"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          {/* Contactos y datos de la ficha */}
          <div className="bg-white rounded-lg shadow p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Contactos</h2>
            {contacts.length === 0 && !client.contact_person && (
              <p className="text-sm text-gray-500">
                Sin contactos registrados.
              </p>
            )}
            {contacts.map((c) => (
              <div key={c.id} className="text-sm">
                {confirmContactDelId === c.id ? (
                  <ConfirmInline
                    question={`¿Eliminar a ${c.name}?`}
                    onYes={() => removeContact(c.id)}
                    onNo={() => setConfirmContactDelId(null)}
                  />
                ) : contactEdit?.id === c.id ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={contactEdit.name}
                      onChange={(e) =>
                        setContactEdit(
                          (p) => p && { ...p, name: e.target.value },
                        )
                      }
                      placeholder="Nombre *"
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <input
                      type="email"
                      value={contactEdit.email}
                      onChange={(e) =>
                        setContactEdit(
                          (p) => p && { ...p, email: e.target.value },
                        )
                      }
                      placeholder="Correo (opcional)"
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <input
                      type="tel"
                      value={contactEdit.phone}
                      onChange={(e) =>
                        setContactEdit(
                          (p) => p && { ...p, phone: e.target.value },
                        )
                      }
                      onBlur={() =>
                        setContactEdit(
                          (p) => p && { ...p, phone: normalizePhone(p.phone) },
                        )
                      }
                      placeholder="Teléfono (opcional)"
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    {contactFormError && (
                      <p className="text-xs text-red-600 font-medium">
                        {contactFormError}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingContact || !contactEdit.name.trim()}
                        onClick={saveContactEdit}
                        className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50"
                      >
                        {savingContact ? "…" : "Guardar cambios"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContactEdit(null);
                          setContactFormError(null);
                        }}
                        className="px-3 py-1.5 bg-gray-100 text-gray-600 text-xs rounded-lg font-semibold hover:bg-gray-200"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="font-medium text-gray-900 flex items-center gap-1">
                      {c.is_primary ? (
                        <Star
                          size={14}
                          className="text-amber-500 fill-amber-400"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => makePrimary(c.id, c.name)}
                          className="text-gray-300 hover:text-amber-500"
                          title="Marcar como contacto principal"
                        >
                          <Star size={14} />
                        </button>
                      )}
                      {c.name}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmContactDelId(null);
                          setContactDraft(null);
                          setContactFormError(null);
                          setContactEdit({
                            id: c.id,
                            name: c.name,
                            email: c.email || "",
                            phone: c.phone || "",
                          });
                        }}
                        className="ml-auto text-gray-300 hover:text-blue-600"
                        title="Editar contacto"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmContactDelId(c.id)}
                        className="text-gray-300 hover:text-red-600"
                        title="Eliminar contacto"
                      >
                        <Trash2 size={13} />
                      </button>
                    </p>
                    {c.email && (
                      <button
                        type="button"
                        onClick={() => copyDato(`c${c.id}-mail`, c.email!)}
                        title="Copiar correo"
                        className="flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        <Mail size={13} /> {c.email}
                        {copiedKey === `c${c.id}-mail` && (
                          <Check size={13} className="text-green-600" />
                        )}
                      </button>
                    )}
                    {c.phone && (
                      <button
                        type="button"
                        onClick={() => copyDato(`c${c.id}-tel`, c.phone!)}
                        title="Copiar teléfono"
                        className="flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        <Phone size={13} /> {formatPhone(c.phone)}
                        {copiedKey === `c${c.id}-tel` && (
                          <Check size={13} className="text-green-600" />
                        )}
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}

            {/* Agregar contacto desde la ficha */}
            {contactDraft ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  autoFocus
                  value={contactDraft.name}
                  onChange={(e) =>
                    setContactDraft((p) => p && { ...p, name: e.target.value })
                  }
                  placeholder="Nombre *"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <input
                  type="email"
                  value={contactDraft.email}
                  onChange={(e) =>
                    setContactDraft((p) => p && { ...p, email: e.target.value })
                  }
                  placeholder="Correo (opcional)"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <input
                  type="tel"
                  value={contactDraft.phone}
                  onChange={(e) =>
                    setContactDraft((p) => p && { ...p, phone: e.target.value })
                  }
                  onBlur={() =>
                    setContactDraft(
                      (p) => p && { ...p, phone: normalizePhone(p.phone) },
                    )
                  }
                  placeholder="Teléfono (opcional)"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                {contactFormError && (
                  <p className="text-xs text-red-600 font-medium">
                    {contactFormError}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingContact || !contactDraft.name.trim()}
                    onClick={addContact}
                    className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingContact ? "…" : "Guardar contacto"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setContactDraft(null);
                      setContactFormError(null);
                    }}
                    className="px-3 py-1.5 bg-gray-100 text-gray-600 text-xs rounded-lg font-semibold hover:bg-gray-200"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : // Particulares = UNA persona (regla de Felipe 30-07,
            // medido: 0 de 134 tenían más; sin candado en la base).
            client.client_type === "Particulares" &&
              (data.client.client_contacts || []).length >= 1 ? null : (
              <button
                type="button"
                onClick={() => {
                  setContactFormError(null);
                  setContactDraft({ name: "", email: "", phone: "" });
                }}
                className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
              >
                <Plus size={13} /> Agregar contacto
              </button>
            )}
            {/* Los datos sueltos de la ficha ya NO se muestran (migración
              52, adopción completa): correo y teléfono viven en las
              personas. El espejo interno sigue bajo el capó para el
              anti-duplicados del formulario público. */}

            <div className="pt-3 border-t border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-1">
                <FileText size={14} /> Notas
              </h3>
              <textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                rows={4}
                placeholder="Notas de gestión comercial del cliente…"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  disabled={savingNotes || notesDraft === (client.notes || "")}
                  onClick={saveNotes}
                  className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-40"
                >
                  {savingNotes ? "Guardando…" : "Guardar notas"}
                </button>
                {notesSaved && (
                  <span className="text-xs text-green-600 font-semibold">
                    Guardado ✓
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Datos de facturación: las razones sociales (migración 184, doc 19) */}
          <DatosDeFacturacion clientId={client.id} puedeEditar={puedeEditar} />

          {/* Convenio y documentos del cliente (doc 24) */}
          <FichaDeConvenio
            client={client}
            tipos={clientTypesList}
            permisos={permisos}
          />
        </div>

        {/* En el teléfono, la cuenta y las cotizaciones van primero. */}
        <div className="order-first min-w-0 space-y-6 lg:order-none lg:col-span-2">
          <CuentaDelCliente clientId={client.id} />

          {/* Historial de cotizaciones */}
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">
                Cotizaciones
              </h2>
            </div>
            {quotations.length === 0 ? (
              <p className="p-6 text-sm text-gray-500">
                Este cliente aún no tiene cotizaciones.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        N°
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Evento
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Fecha
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Solicitante
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Monto
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Estado
                      </th>
                      {/* Acciones: ver · editar · duplicar */}
                      <th className="w-24" aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {quotations.map((q) => {
                      const saldo = pendingByQuotation.get(q.id) || 0;
                      const people =
                        (q.people_count || 0) + (q.children_count || 0);
                      return (
                        <tr
                          key={q.id}
                          onClick={() => openViewer(q.id)}
                          title="Ver resumen de la cotización"
                          className="hover:bg-gray-50 cursor-pointer"
                        >
                          <td className="px-4 py-3 text-sm font-semibold text-blue-600">
                            {/* El N° lleva a la ficha de la cotización
                              (Felipe, 14-10-2026: "en el cliente si pincho
                              el #601 me debería llevar de vuelta"). El resto
                              de la fila sigue abriendo el resumen, y el
                              lápiz, el cotizador. */}
                            <Link
                              to={`/negocio/${q.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="hover:text-blue-800 hover:underline"
                              title="Abrir la ficha de la cotización"
                            >
                              #{q.quotation_number}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900">
                            {q.event_type || "—"}
                            {people > 0 && (
                              <span className="text-xs text-gray-400 ml-1">
                                · {people} pers.
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">
                            {formatFechaEvento(q.event_date)}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {q.contact_name || "—"}
                          </td>
                          <td className="px-4 py-3 text-sm text-right whitespace-nowrap">
                            <span className="font-medium text-gray-900">
                              {clp(Number(q.total_amount || 0))}
                            </span>
                            {saldo > 0 && (
                              <span
                                className="block text-xs text-red-600 font-semibold"
                                title="Cuotas pendientes o vencidas"
                              >
                                debe {clp(saldo)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block whitespace-nowrap px-2 py-1 text-xs font-semibold rounded-full ${chipEstado(q.quotation_status)}`}
                            >
                              {etiquetaEstado(q.quotation_status)}
                            </span>
                          </td>
                          <td
                            className="px-2 py-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => openViewer(q.id)}
                                className="text-gray-400 hover:text-blue-600"
                                title="Ver resumen"
                              >
                                <Eye size={15} />
                              </button>
                              {/* El ojo se queda para todos: mirar el
                                resumen es justo lo que recepción necesita
                                para atender el teléfono. El lápiz y el
                                duplicar llevan al cotizador. */}
                              {puedeEditar && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigate(`/quotation-form/${q.id}`)
                                    }
                                    className="text-gray-400 hover:text-blue-600"
                                    title="Editar cotización"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigate("/quotation-form", {
                                        state: { duplicateFrom: q.id },
                                      })
                                    }
                                    className="text-gray-400 hover:text-blue-600"
                                    title="Duplicar: nueva cotización a partir de esta (sin fecha, número nuevo)"
                                  >
                                    <Copy size={15} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visor de resumen (el mismo del panel de cotizaciones) */}
      {viewingQuotation && (
        <QuotationViewer
          quotation={viewingQuotation}
          onClose={() => setViewingQuotation(null)}
        />
      )}
    </div>
  );
}
