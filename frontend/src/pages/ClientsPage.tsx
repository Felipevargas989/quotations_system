import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, Phone, Mail, ChevronRight } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import ConfirmInline from "../components/ConfirmInline";
import MultiSelect, { MultiSelectOption } from "../components/MultiSelect";
import { getClientTypeColor } from "../utils/clientTypeColor";
import { matchesSearch } from "../utils/searchMatch";
import {
  emailProblem,
  formatPhone,
  normalizePhone,
  phoneProblem,
} from "../utils/phone";
import { clientsQueryOptions } from "../services/clients.service";
import { useCrearCliente } from "../hooks/useCrearCliente";
import {
  clientTypesQueryOptions,
  createClientType,
  deleteClientType,
  reorderClientTypes,
} from "../services/clientTypes.service";
import { Client, ClientFormData } from "../types/clients.types";
import EdificioConvenio from "../components/clientes/EdificioConvenio";
import SelectWithSearch from "../components/selects/SelectWithSearch";
import { tieneDerecho } from "../constants/permissions";
import { tiposQueTrabaja } from "../utils/recepcion";

// Persistencia por usuario del filtro de tipos (mismo patrón que el
// filtro de estados de Cotizaciones): la selección sobrevive recargas.
const TYPE_FILTER_KEY = (userId: string | number) =>
  `eventia_clients_type_filter_${userId}`;
const SEGMENT_FILTER_KEY = (userId: string | number) =>
  `eventia_clients_segment_filter_${userId}`;

export default function ClientsPage() {
  const { user, company, userRole, tiposDeCliente } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Lista de clientes vía React Query (Etapa 1, 21-07-2026): al volver
  // a esta pantalla se pinta AL INSTANTE con lo último conocido y se
  // revalida en segundo plano. Tras cada guardado se invalida.
  const { data: todosLosClientes = [], isPending: loading } = useQuery({
    ...clientsQueryOptions,
    enabled: !!user,
  });

  // La búsqueda sobrevive al viaje ficha ↔ lista (03-08, mismo patrón
  // que Post-Venta; los filtros ya se guardaban por usuario).
  const [searchTerm, setSearchTerm] = useState(
    () => localStorage.getItem("eventia_clients_search") || "",
  );
  useEffect(() => {
    localStorage.setItem("eventia_clients_search", searchTerm);
  }, [searchTerm]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<ClientFormData>({
    name: "",
    client_type: "Particulares",
    address: "",
    contact_person: "",
    notes: "",
  });
  // Confirmación inline de borrado de cliente (solo clientes sin
  // cotizaciones; los demás muestran el basurero desactivado).

  // ---- Filtro múltiple por tipo (vacío = todos), guardado por usuario ----
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [typeFilterRestored, setTypeFilterRestored] = useState(false);

  // ---- Filtro múltiple por segmento comercial (vacío = todos), guardado
  // por usuario, igual que el de tipo. El MultiSelect deja las selecciones
  // a la vista, así que un segmento activo no esconde clientes en silencio. ----
  const [segmentFilter, setSegmentFilter] = useState<string[]>([]);
  const [segmentFilterRestored, setSegmentFilterRestored] = useState(false);

  // ---- Tipos de cliente dinámicos (tabla client_types) ----
  // TODA la gestión (crear, ordenar con flechas, eliminar) vive en el
  // panel "Gestionar tipos" (decisión Felipe 21-07-2026); el desplegable
  // solo selecciona. Caché compartido con la ficha 360° (misma
  // queryKey); respaldo con los 6 estándar si el catálogo no responde.
  const { data: clientTypes = [] } = useQuery({
    ...clientTypesQueryOptions,
    enabled: !!user,
  });
  // Los clientes de un tipo que su cargo no trabaja no aparecen (doc 22
  // §9.8): la lista es la de todos porque los requerimientos son de todos,
  // y acá se dejan solo los suyos. Editarlos o borrarlos lo frena el motor.
  const trabaja = tiposQueTrabaja(userRole, clientTypes, tiposDeCliente);
  const clients = trabaja
    ? todosLosClientes.filter((c) =>
        trabaja.has((c.client_type ?? "").trim().toLowerCase()),
      )
    : todosLosClientes;
  const invalidateTypes = () =>
    queryClient.invalidateQueries({ queryKey: ["clientTypes"] });

  const [newTypeName, setNewTypeName] = useState("");
  const [savingType, setSavingType] = useState(false);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [managingTypes, setManagingTypes] = useState(false); // panel de gestión
  const [confirmTypeDelId, setConfirmTypeDelId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  const handleCreateType = async () => {
    const name = newTypeName.trim();
    if (!name) return;
    setSavingType(true);
    setTypeError(null);
    try {
      await createClientType(name);
      await invalidateTypes();
      setNewTypeName("");
    } catch (error: any) {
      setTypeError(
        error?.response?.data?.message || "No se pudo crear el tipo",
      );
    } finally {
      setSavingType(false);
    }
  };

  // Subir/bajar un tipo: reordena en pantalla al instante (caché) y
  // persiste; si el servidor rechaza, se recarga el orden real.
  const moveType = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= clientTypes.length || reordering) return;
    const next = [...clientTypes];
    [next[index], next[target]] = [next[target], next[index]];
    queryClient.setQueryData(["clientTypes"], next);
    setReordering(true);
    try {
      await reorderClientTypes(next.map((t) => t.id));
    } catch {
      await invalidateTypes();
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteType = async (id: number) => {
    setTypeError(null);
    try {
      await deleteClientType(id);
      setConfirmTypeDelId(null);
      await invalidateTypes();
    } catch (error: any) {
      setTypeError(
        error?.response?.data?.message || "No se pudo eliminar el tipo",
      );
      setConfirmTypeDelId(null);
    }
  };

  // Cuántos clientes usan cada tipo (para bloquear el borrado en uso).
  const typeUsage = (name: string) =>
    clients.filter((c) => (c.client_type || "").trim() === name).length;

  // Al CREAR una empresa: correo y teléfono de la persona de contacto
  // (la empresa no tiene correo/teléfono propios; las personas sí)
  const [newContactEmail, setNewContactEmail] = useState("");
  // Error de los datos de la persona al crear (aviso 38): junto al campo.
  const [contactErr, setContactErr] = useState<string | null>(null);
  const [newContactPhone, setNewContactPhone] = useState("");

  const isEmpresa = formData.client_type !== "Particulares";

  // (03-08) Toda la gestión de personas se jubiló de este modal:
  // vive ÚNICAMENTE en la ficha 360° (una sola puerta por regla).

  // (Clientes y tipos los carga React Query automáticamente.)

  // Restaurar el filtro de tipos guardado (por usuario).
  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(TYPE_FILTER_KEY(user.id));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setTypeFilter(parsed);
      }
    } catch {
      /* almacenamiento no disponible o corrupto: se parte sin filtro */
    }
    setTypeFilterRestored(true);
  }, [user]);

  // Guardar el filtro de tipos en cada cambio (después de restaurar).
  useEffect(() => {
    if (!user || !typeFilterRestored) return;
    try {
      localStorage.setItem(
        TYPE_FILTER_KEY(user.id),
        JSON.stringify(typeFilter),
      );
    } catch {
      /* sin espacio o deshabilitado: el filtro sigue funcionando en memoria */
    }
  }, [typeFilter, user, typeFilterRestored]);

  // Restaurar el filtro de segmentos guardado (por usuario).
  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(SEGMENT_FILTER_KEY(user.id));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setSegmentFilter(parsed);
      }
    } catch {
      /* almacenamiento no disponible o corrupto: se parte sin filtro */
    }
    setSegmentFilterRestored(true);
  }, [user]);

  // Guardar el filtro de segmentos en cada cambio (después de restaurar).
  useEffect(() => {
    if (!user || !segmentFilterRestored) return;
    try {
      localStorage.setItem(
        SEGMENT_FILTER_KEY(user.id),
        JSON.stringify(segmentFilter),
      );
    } catch {
      /* sin espacio o deshabilitado: el filtro sigue funcionando en memoria */
    }
  }, [segmentFilter, user, segmentFilterRestored]);

  // Tras cualquier guardado que afecte la lista, se invalida el caché y
  // React Query trae la versión fresca.
  const loadClients = () =>
    queryClient.invalidateQueries({ queryKey: ["clients"] });

  // "Crear nuevo cliente" con el aviso de cliente parecido (16-10-2026):
  // la misma pieza de Recepción y del cotizador (useCrearCliente). Acá,
  // usar un cliente existente o sumarle el contacto abre su ficha.
  const nuevoCliente = useCrearCliente({
    abierto: showForm,
    datos: {
      ...formData,
      contact_email: newContactEmail,
      contact_phone: newContactPhone,
    },
    armar: () => armarCliente(),
    alElegir: (c, _persona, origen) => {
      if (origen !== "creado") navigate(`/clients/${c.id}`);
    },
    alTerminar: () => {
      setShowForm(false);
      setFormData({
        name: "",
        client_type: "Particulares",
        address: "",
        contact_person: "",
        notes: "",
      });
      setNewContactEmail("");
      setNewContactPhone("");
      loadClients();
    },
  });

  // El cliente a crear con lo escrito, ya revisado; null si falta algo.
  // (03-08) Este formulario es SOLO de creación: editar vive en la
  // ficha 360° (una sola puerta por regla).
  const armarCliente = (): ClientFormData | null => {
    if (!user) return null;

    // Portero (30-07): los datos de la persona se revisan antes de crear.
    const problema =
      phoneProblem(newContactPhone) || emailProblem(newContactEmail);
    if (problema) {
      setContactErr(problema);
      return null;
    }
    setContactErr(null);

    // Boceto 30-07: la ficha no captura correo/teléfono propios; el
    // espejo del cliente se llena desde la persona principal (lo usa
    // el anti-duplicados del formulario público).
    const payload = {
      ...formData,
      email: newContactEmail.trim() || null,
      phone: normalizePhone(newContactPhone) || null,
    } as typeof formData;

    // En Particulares, si no se escribió persona, la persona ES el
    // cliente (boceto 30-07): se crea sola con su nombre.
    // La SIEMBRA la hace el backend (garantía de nacimiento, 31-07):
    // acá solo viajan los datos de la persona en el mismo payload.
    const personaNombre =
      formData.contact_person?.trim() ||
      (!isEmpresa ? formData.name.trim() : "");
    return {
      ...payload,
      contact_person: personaNombre || payload.contact_person,
      contact_email: newContactEmail.trim() || null,
      contact_phone: normalizePhone(newContactPhone) || null,
    } as typeof formData;
  };
  const handleSubmit = nuevoCliente.enviar;

  // (03-08) handleEdit/handleDelete jubilados: editar y eliminar
  // viven SOLO en la ficha 360°.

  // Opciones del filtro: el catálogo en SU orden manual primero, y al
  // final (alfabéticos) los tipos antiguos que aún viven en clientes
  // pero ya no están en el catálogo.
  const catalogNames = clientTypes.map((t) => t.name);
  const extraNames = [
    ...new Set(
      clients
        .map((c) => (c.client_type || "").trim())
        .filter((n) => n && !catalogNames.includes(n)),
    ),
  ].sort((a, b) => a.localeCompare(b, "es"));
  // LOS CONTEOS SON EL FILTRO (Felipe, 09-09: "ocupan mucho espacio las
  // cajas y dejan poco para la lista"): las tarjetas de abajo pasaron a
  // una fila de chips bajo el buscador —tipo · cantidad, con el color
  // del tipo— y cada chip filtra al pincharlo. Orden: el del catálogo
  // primero, después los tipos antiguos; sin clientes no hay chip.
  const conteoPorTipo = new Map<string, number>();
  clients.forEach((c) => {
    const t = (c.client_type || "").trim();
    conteoPorTipo.set(t, (conteoPorTipo.get(t) || 0) + 1);
  });
  const chipsDeTipo = [...catalogNames, ...extraNames, ""]
    .filter((name, i, arr) => arr.indexOf(name) === i)
    .map((name) => ({ name, n: conteoPorTipo.get(name) || 0 }))
    .filter((c) => c.n > 0);

  // ---- Segmento comercial (Felipe, 23-07): cada cliente cae en UNO ----
  // No se filtra por estado crudo (un cliente puede tener rechazadas Y una
  // aceptada); se segmenta a nivel de cliente:
  //   efectivos       ≥1 aceptada o realizada (compró alguna vez)
  //   en_proceso      nada aceptado aún, pero hay algo vivo
  //   sin_concretar   cotizó y todo murió (rechazada/cancelada) → reactivar
  //   sin_cotizaciones nunca ha cotizado
  // OJO: vale lo que valga la disciplina de estados — una cotización muerta
  // dejada en "enviada" mantiene al cliente en "en proceso".
  const clientSegment = (c: Client): string => {
    const sts = c.quotation_statuses || [];
    if (sts.length === 0) return "sin_cotizaciones";
    if (sts.some((s) => s === "aceptada" || s === "realizada"))
      return "efectivos";
    if (
      sts.some(
        (s) => s === "solicitada" || s === "enviada" || s === "en_negociacion",
      )
    )
      return "en_proceso";
    return "sin_concretar";
  };
  const segmentCount = (seg: string) =>
    clients.filter((c) => clientSegment(c) === seg).length;
  const SEGMENT_OPTIONS: MultiSelectOption[] = [
    { value: "efectivos", label: `Efectivos (${segmentCount("efectivos")})` },
    {
      value: "en_proceso",
      label: `En proceso (${segmentCount("en_proceso")})`,
    },
    {
      value: "sin_concretar",
      label: `Cotizaron sin concretar (${segmentCount("sin_concretar")})`,
    },
    {
      value: "sin_cotizaciones",
      label: `Sin cotizaciones (${segmentCount("sin_cotizaciones")})`,
    },
  ];

  // La persona VIVA (31-07): la lista muestra a la principal de la tabla
  // de personas — si cambia de trabajo y la actualizan, acá se refleja.
  // El espejo de la ficha queda solo de respaldo para registros viejos.
  const principalDe = (client: Client) =>
    client.client_contacts?.find((c) => c.is_primary) ||
    client.client_contacts?.[0];

  // Buscador, filtro de tipos y segmento se aplican JUNTOS (vacío = todos).
  // Búsqueda inteligente: sin tildes, por palabras en cualquier orden;
  // también encuentra por TODAS las personas del cliente y sus correos.
  const filteredClients = clients.filter((client) => {
    const matchesText = matchesSearch(
      searchTerm,
      client.name,
      client.client_type,
      client.email,
      client.contact_person,
      ...(client.client_contacts || []).flatMap((c) => [c.name, c.email || ""]),
    );
    const matchesType =
      typeFilter.length === 0 ||
      typeFilter.includes((client.client_type || "").trim());
    const matchesSegment =
      segmentFilter.length === 0 ||
      segmentFilter.includes(clientSegment(client));
    return matchesText && matchesType && matchesSegment;
  });

  // (getClientTypeColor vive ahora en utils/clientTypeColor.ts, compartido
  // con la ficha 360° del cliente.)

  if (showForm) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-900">Nuevo Cliente</h1>
          <button
            onClick={() => {
              setShowForm(false);
              setFormData({
                name: "",
                client_type: "Particulares",
                address: "",
                contact_person: "",
                notes: "",
              });
            }}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            ← Volver a la lista
          </button>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Nombre del Cliente *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Nombre y apellido, club o empresa"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tipo de Cliente *
                </label>
                {/* Desplegable del sistema (pedido de Felipe 30-07): el
                    nativo del navegador se veía ajeno al resto. */}
                <SelectWithSearch
                  options={[
                    ...clientTypes.map((type) => ({
                      value: type.name,
                      label: type.name,
                    })),
                    // Si el cliente en edición tiene un tipo que ya no
                    // existe en el catálogo, se muestra igual.
                    ...(formData.client_type &&
                    !clientTypes.some((t) => t.name === formData.client_type)
                      ? [
                          {
                            value: formData.client_type,
                            label: formData.client_type,
                          },
                        ]
                      : []),
                  ]}
                  value={formData.client_type}
                  onChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      client_type: value,
                    }))
                  }
                  placeholder="Elige un tipo"
                  searchPlaceholder="Buscar tipo…"
                  required
                />

                {/* Administrar los tipos de cliente es parte de Clientes
                    360 (Gestiona y Cobra, paso 3.2 del 14-09-2026). LEER
                    la lista sigue abierta en todos los planes: la pide el
                    cotizador cada vez que se abre. */}
                {tieneDerecho(company, "clientes_360") && (
                  <button
                    type="button"
                    onClick={() => {
                      setManagingTypes((v) => !v);
                      setTypeError(null);
                      setConfirmTypeDelId(null);
                    }}
                    className="mt-1 text-xs font-semibold text-blue-600 hover:underline"
                  >
                    {managingTypes ? "Ocultar tipos" : "Gestionar tipos…"}
                  </button>
                )}

                {managingTypes && (
                  <div className="mt-1 border border-gray-200 rounded-lg divide-y divide-gray-100">
                    {clientTypes.map((type, index) => {
                      const inUse = typeUsage(type.name);
                      return (
                        <div
                          key={type.id}
                          className="flex items-center justify-between px-3 py-1.5 text-sm"
                        >
                          {confirmTypeDelId === type.id ? (
                            <ConfirmInline
                              question={`¿Eliminar "${type.name}"?`}
                              onYes={() => handleDeleteType(type.id)}
                              onNo={() => setConfirmTypeDelId(null)}
                            />
                          ) : (
                            <>
                              <span className="text-gray-800">
                                {type.name}
                                <span className="text-gray-400 ml-2 text-xs">
                                  {inUse} cliente{inUse === 1 ? "" : "s"}
                                </span>
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={index === 0 || reordering}
                                  onClick={() => moveType(index, -1)}
                                  className="text-gray-500 hover:text-blue-600 disabled:text-gray-200 disabled:cursor-not-allowed font-bold"
                                  title="Subir"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    index === clientTypes.length - 1 ||
                                    reordering
                                  }
                                  onClick={() => moveType(index, 1)}
                                  className="text-gray-500 hover:text-blue-600 disabled:text-gray-200 disabled:cursor-not-allowed font-bold"
                                  title="Bajar"
                                >
                                  ↓
                                </button>
                                {inUse > 0 ? (
                                  <span
                                    title={`No se puede eliminar: ${inUse} cliente${inUse === 1 ? "" : "s"} usa${inUse === 1 ? "" : "n"} este tipo`}
                                    className="text-gray-300 cursor-not-allowed ml-1"
                                  >
                                    <Trash2 size={14} />
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTypeDelId(type.id)}
                                    className="text-red-600 hover:text-red-800 ml-1"
                                    title="Eliminar tipo (sin clientes)"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </span>
                            </>
                          )}
                        </div>
                      );
                    })}
                    {/* Crear un tipo nuevo: vive AQUÍ, junto al resto de
                        la gestión (no en el desplegable). */}
                    <div className="flex items-center gap-2 px-3 py-2">
                      <input
                        type="text"
                        value={newTypeName}
                        onChange={(e) => setNewTypeName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateType();
                          }
                        }}
                        placeholder="Nuevo tipo (Ej: Club Adulto Mayor)"
                        maxLength={60}
                        className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                      <button
                        type="button"
                        disabled={savingType || !newTypeName.trim()}
                        onClick={handleCreateType}
                        className="shrink-0 px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50"
                      >
                        {savingType ? "…" : "+ Agregar"}
                      </button>
                    </div>
                  </div>
                )}

                {typeError && (
                  <p className="text-xs text-red-600 mt-1">{typeError}</p>
                )}
              </div>

              {/* Boceto de Felipe (30-07): la ficha ya no tiene correo ni
                  teléfono propios — NINGÚN tipo de cliente. Esos datos
                  viven en las personas de contacto; abajo, al crear, se
                  escriben directo en la persona principal. */}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Persona de contacto (principal)
                </label>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={formData.contact_person}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        contact_person: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Nombre y apellido"
                  />
                  {/* Correo y teléfono DE LA PERSONA, para todo tipo de
                      cliente (boceto 30-07). */}
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      value={newContactEmail}
                      onChange={(e) => setNewContactEmail(e.target.value)}
                      className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      placeholder="Correo de la persona"
                    />
                    <input
                      type="tel"
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      onBlur={() =>
                        setNewContactPhone((p) => normalizePhone(p || ""))
                      }
                      className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      placeholder="Teléfono de la persona"
                    />
                  </div>
                  {contactErr && (
                    <p className="text-xs font-semibold text-red-600">
                      {contactErr}
                    </p>
                  )}
                </div>
              </div>

              {/* Dirección fuera del formulario (medición 30-07: solo 6 de
                  291 clientes la tenían — dato muerto). La columna sigue
                  en la base; no se borra nada. */}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Notas
              </label>
              <textarea
                value={formData.notes}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, notes: e.target.value }))
                }
                rows={4}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                placeholder="Información adicional sobre el cliente..."
              />
            </div>

            {nuevoCliente.aviso}
            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                }}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Cancelar
              </button>
              {/* Bloqueado mientras guarda (deuda A3 del plan de
                  homologación: dos clics hacían dos clientes). */}
              <button
                type="submit"
                disabled={nuevoCliente.cargando}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
              >
                {nuevoCliente.cargando ? "Creando…" : "Crear Cliente"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">
          Gestión de Clientes{" "}
          <span className="text-base font-medium text-gray-400">
            · {clients.length.toLocaleString("es-CL")} en total
          </span>
        </h1>
        <button
          onClick={() => {
            setShowForm(true);
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2"
        >
          <Plus size={20} />
          <span>Nuevo Cliente</span>
        </button>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative">
              <Search
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                size={20}
              />
              <input
                type="text"
                placeholder="Buscar clientes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            {/* Segmento comercial: quién compró, quién quedó en el camino */}
            <div className="min-w-[230px]">
              <MultiSelect
                options={SEGMENT_OPTIONS}
                value={segmentFilter}
                onChange={setSegmentFilter}
                placeholder="Filtrar por segmento"
                className="w-full"
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {chipsDeTipo.map(({ name, n }) => {
              const activo = typeFilter.includes(name);
              return (
                <button
                  key={name || "__sin_tipo"}
                  type="button"
                  onClick={() =>
                    setTypeFilter((prev) =>
                      activo ? prev.filter((t) => t !== name) : [...prev, name],
                    )
                  }
                  title={activo ? "Quitar este filtro" : "Ver solo este tipo"}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition ${getClientTypeColor(name)} ${
                    activo
                      ? "border-transparent ring-2 ring-blue-500 ring-offset-1"
                      : "border-transparent opacity-75 hover:opacity-100"
                  }`}
                >
                  <span>{name || "Sin tipo"}</span>
                  <span className="tabular-nums font-bold">
                    {n.toLocaleString("es-CL")}
                  </span>
                </button>
              );
            })}
            {typeFilter.length > 0 && (
              <button
                type="button"
                onClick={() => setTypeFilter([])}
                className="text-xs font-medium text-blue-600 hover:underline px-1"
              >
                Ver todos
              </button>
            )}
          </div>
        </div>

        {/* La lista se queda con el alto que sobra de la pantalla. */}
        <div className="overflow-x-auto overflow-y-auto min-h-[16rem] max-h-[calc(100vh-17rem)] lg:max-h-[calc(100vh-13rem)]">
          {/* COLUMNAS QUIETAS (Felipe, 09-09: "hoy bailan según qué
              busco"): anchos fijos por columna; lo largo se corta con
              «…» y muestra el texto completo al pasar el mouse. */}
          <table className="w-full table-fixed">
            <colgroup>
              <col className="w-[42%]" />
              <col className="w-[18%]" />
              <col className="w-[27%]" />
              <col className="w-[10%]" />
              <col className="w-[3%]" />
            </colgroup>
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Cliente
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Tipo
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Contacto
                </th>
                {/* Cotizaciones en vez de fecha de registro (Felipe,
                    09-09: "fecha de registro no dice nada"). */}
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Cotizaciones
                </th>
                {/* Columna del chevron › (la fila se abre al pinchar) */}
                <th aria-label="Abrir ficha" />
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-4 text-center text-gray-500"
                  >
                    Cargando...
                  </td>
                </tr>
              ) : filteredClients.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-4 text-center text-gray-500"
                  >
                    No se encontraron clientes
                  </td>
                </tr>
              ) : (
                filteredClients.map((client) => (
                  // Toda la fila abre la ficha 360° del cliente; los
                  // botones de acciones detienen la propagación.
                  <tr
                    key={client.id}
                    onClick={() => navigate(`/clients/${client.id}`)}
                    title="Ver ficha del cliente"
                    className="hover:bg-gray-50 cursor-pointer"
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center min-w-0">
                        {/* El edificio de color: verde firmado, ámbar
                            enviado (doc 24 §7). */}
                        <EdificioConvenio
                          convenio={client.convenio}
                          variante="lista"
                        />
                        <div className="min-w-0">
                          <div
                            className="text-sm font-medium text-gray-900 truncate"
                            title={client.name}
                          >
                            {client.name}
                          </div>
                          {(principalDe(client)?.name ||
                            client.contact_person) && (
                            <div className="text-sm text-gray-500 truncate">
                              Contacto:{" "}
                              {principalDe(client)?.name ||
                                client.contact_person}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-block max-w-full truncate align-middle whitespace-nowrap px-2 py-1 text-xs font-semibold rounded-full ${getClientTypeColor(client.client_type)}`}
                        title={client.client_type}
                      >
                        {client.client_type}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="space-y-1">
                        {(principalDe(client)?.email || client.email) && (
                          <div className="flex items-center text-sm text-gray-900">
                            <Mail className="h-4 w-4 text-gray-400 mr-2 flex-shrink-0" />
                            <span
                              title={
                                principalDe(client)?.email ||
                                client.email ||
                                undefined
                              }
                              className="truncate"
                            >
                              {principalDe(client)?.email || client.email}
                            </span>
                          </div>
                        )}
                        {(principalDe(client)?.phone || client.phone) && (
                          <div className="flex items-center text-sm text-gray-900 truncate">
                            <Phone className="h-4 w-4 text-gray-400 mr-2 shrink-0" />
                            {formatPhone(
                              principalDe(client)?.phone || client.phone || "",
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm tabular-nums">
                      {(client.quotation_statuses || []).length > 0 ? (
                        <span className="font-semibold text-gray-900">
                          {(client.quotation_statuses || []).length}
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                    {/* (03-08) Editar y eliminar viven ahora SOLO en la
                        ficha 360°: la lista busca, crea y entra. */}
                    {/* Chevron › : señal visual de que la fila se abre
                        (mismo lenguaje que Post-Venta) */}
                    <td className="pr-4 text-right">
                      <ChevronRight
                        size={18}
                        className="inline text-gray-300"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
