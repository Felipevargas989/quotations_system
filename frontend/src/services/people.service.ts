import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";
import type {
  LiquidacionPendiente,
  PreviaNomina,
  Asignacion,
  Persona,
  PersonaFormData,
  Cargo,
  Evaluacion,
  Ficha,
  Nomina,
  NominaDetalle,
  PagoPersona,
  Pozo,
  ResultadoDelCambio,
  ResultadoDelOrigen,
} from "../types/people.types";
import type { TipoPersona } from "../utils/estadoPersona";

/* ------------------------------------------------------------------ *
 * PERSONAS
 * ------------------------------------------------------------------ */

export const getPeople = async () =>
  (await apiRequest(API_ROUTES.PEOPLE, "GET")) as Persona[];

export const getPerson = async (id: number) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/${id}`, "GET")) as Persona;

export const createPerson = async (persona: PersonaFormData) =>
  (await apiRequest(API_ROUTES.PEOPLE, "POST", persona)) as Persona;

/** Acepta solo lo que cambia: la cabecera de la ficha manda la situación
 *  sola (18-11-2026). Mandar la ficha entera la rechaza el motor, que no
 *  acepta campos de más («property id should not exist»). */
export const updatePerson = async (
  id: number,
  persona: Partial<PersonaFormData>,
) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/${id}`, "PATCH", persona)) as Persona;

export const deletePerson = async (id: number) =>
  apiRequest(`${API_ROUTES.PEOPLE}/${id}`, "DELETE");

/** La ventana «Desde» (doc 10 §12): qué pasaría con sus días, sin tocar
 *  nada. */
export const getPreviaDelTipo = async (
  id: number,
  kind: TipoPersona,
  desde: string,
) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/${id}/tipo/previa`,
    "GET",
    undefined,
    {
      kind,
      desde,
    },
  )) as ResultadoDelCambio;

/** Registra el cambio de tipo desde ese día, con su historial. */
export const cambiarTipo = async (
  id: number,
  kind: TipoPersona,
  desde: string,
) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/${id}/tipo`, "POST", {
    kind,
    desde,
  })) as ResultadoDelCambio;

/** Anotar desde cuándo tiene su tipo de hoy quien no tiene historial (doc
 *  10 §12.1): qué pasaría con sus días, sin tocar nada. */
export const getPreviaDelOrigen = async (id: number, desde: string) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/${id}/tipo/origen/previa`,
    "GET",
    undefined,
    { desde },
  )) as ResultadoDelOrigen;

/** Lo registra: su tipo de hoy desde ese día, y el otro antes. */
export const anotarOrigen = async (id: number, desde: string) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/${id}/tipo/origen`, "POST", {
    desde,
  })) as ResultadoDelOrigen;

/** La misma queryKey en todas las pantallas = un solo caché que se
 *  invalida tras cada guardado. Igual que en clientes. */
export const peopleQueryOptions = {
  queryKey: ["people"] as const,
  queryFn: getPeople,
};

/* ------------------------------------------------------------------ *
 * CARGOS
 * ------------------------------------------------------------------ */

export const getRoles = async (incluirApagados = false) =>
  (await apiRequest(
    incluirApagados
      ? `${API_ROUTES.PEOPLE_ROLES}?todos=true`
      : API_ROUTES.PEOPLE_ROLES,
    "GET",
  )) as Cargo[];

export const createRole = async (name: string) =>
  (await apiRequest(API_ROUTES.PEOPLE_ROLES, "POST", { name })) as Cargo;

export const updateRole = async (
  id: number,
  cambios: { name?: string; is_active?: boolean },
) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE_ROLES}/${id}`,
    "PATCH",
    cambios,
  )) as Cargo;

/** Un cargo se APAGA, no se borra: si alguien lo tiene como cargo por
 *  defecto, borrarlo dejaría esa ficha apuntando a la nada. */
export const deactivateRole = async (id: number) =>
  apiRequest(`${API_ROUTES.PEOPLE_ROLES}/${id}`, "DELETE");

export const rolesQueryOptions = {
  queryKey: ["people", "roles"] as const,
  queryFn: () => getRoles(),
};

/* ------------------------------------------------------------------ *
 * QUIÉN TRABAJA CADA DÍA
 * ------------------------------------------------------------------ */

export const getStaff = async (quotationId: string) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE_STAFF}?evento=${encodeURIComponent(quotationId)}`,
    "GET",
  )) as Asignacion[];

export const addStaff = async (fila: {
  /** Sin evento = restaurante, el evento permanente. */
  quotation_id?: string | null;
  /** Sin persona = SILLA VACÍA: cupo del plan sin nombre todavía. */
  person_id?: number | null;
  /** Sin día solo en eventos: silla "por ubicar". */
  day?: string | null;
  /** Cambio de día desde el calendario de la persona (migración 89). */
  ajuste?: "trabaja";
  role_id?: number | null;
  kind?: string;
  status?: string;
  amount?: number | null;
  /** Un evento REALIZADO pide confirmarlo en la pantalla antes de
   *  agregar («¿agregar igual?», doc 10 §19). */
  confirmar_realizado?: boolean;
}) => (await apiRequest(API_ROUTES.PEOPLE_STAFF, "POST", fila)) as Asignacion;

/** La sábana lo llama UNA vez al abrirse: deja el año de toda la planta
 *  proyectado. Desplazarse por los meses ya no carga nada. */
export const proyectarPlanta = async () =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE_STAFF}/proyectar-planta`,
    "POST",
    {},
  )) as { personas: number; creadas: number };

export const updateStaff = async (
  id: number,
  cambios: Partial<
    Pick<
      Asignacion,
      // "day" permite MOVER la asignación a otro día (Felipe, 15-08).
      | "day"
      | "role_id"
      | "kind"
      | "status"
      | "amount"
      | "starts_at"
      | "ends_at"
      | "break_minutes"
      | "no_tip"
      // El cambio de día de la planta (migración 89).
      | "ajuste"
    >
  >,
) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE_STAFF}/${id}`,
    "PATCH",
    cambios,
  )) as Asignacion;

/** `liberar`: en un evento deja la silla vacía (cargo, día y valor
 *  quedan); sin él, borra la fila — bajar el plan o "no se presentó". */
export const removeStaff = async (id: number, liberar = false) =>
  apiRequest(
    `${API_ROUTES.PEOPLE_STAFF}/${id}${liberar ? "?liberar=1" : ""}`,
    "DELETE",
  );

/** El costo de personal por evento y cargo, desde las sillas. */
/** Lo pagado al equipo por mes (clave `año-mesBase0`), para el flujo de
 *  caja. `personas` (31-08): el desglose del globo, por persona. */
export const getPagadoPersonalPorMes = async () =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/pagado-por-mes`, "GET")) as Record<
    string,
    {
      jornadas: number;
      propinas: number;
      personas?: { nombre: string; monto: number }[];
    }
  >;

export const getCostoPersonal = async () =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/costo-personal`, "GET")) as {
    quotation_id: string;
    role_id: number | null;
    total: number;
    sillas: number;
  }[];

/** Todo lo asignado en un rango de días, de TODOS los eventos. */
export const getStaffSemana = async (desde: string, hasta: string) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE_STAFF}?desde=${desde}&hasta=${hasta}`,
    "GET",
  )) as Asignacion[];

/** LO CERRADO DE LA SÁBANA (doc 10 §19): los eventos y días de staff de
 *  esas fechas ya liquidados o pagados, dicho por el candado del motor.
 *  La pantalla solo los achura; no decide nada. */
export interface CerradosDeLaSabana {
  eventos: { quotation_id: string; motivo: "liquidado" | "pagado" }[];
  dias: { day: string; motivo: "liquidado" | "pagado" }[];
}

export const getCerrados = async (desde: string, hasta: string) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE_STAFF}/cerrados?desde=${desde}&hasta=${hasta}`,
    "GET",
  )) as CerradosDeLaSabana;

export const staffQueryOptions = (quotationId: string) => ({
  queryKey: ["people", "staff", quotationId] as const,
  queryFn: () => getStaff(quotationId),
  enabled: !!quotationId,
});

// ---- El ciclo de la ficha ----

export const getSheets = async () =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/sheets`, "GET")) as Ficha[];

export const upsertSheet = async (quotation_id: string, status: string) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/sheets`, "POST", {
    quotation_id,
    status,
  })) as Ficha;

/** El candado vive en el backend: si la plata repartida no suma el
 *  pozo, esto rebota con el motivo. */
/** La planta con turno los días del evento entra a su ficha
 *  (Felipe, 18-08). Idempotente: no duplica a quien ya está. */
export const traerPlantaAlEvento = async (quotation_id: string) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/sheets/${quotation_id}/traer-planta`,
    "POST",
  )) as { traidos: number };

export const cerrarFicha = async (quotation_id: string) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/sheets/cerrar`, "POST", {
    quotation_id,
  })) as Ficha;

// ---- Los pozos y el reparto ----

export const getPools = async () =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/pools`, "GET")) as Pozo[];

export const createPool = async (pozo: {
  quotation_id?: string | null;
  day?: string | null;
  area?: string | null;
  first_amount?: number;
  second_amount?: number;
}) => (await apiRequest(`${API_ROUTES.PEOPLE}/pools`, "POST", pozo)) as Pozo;

export const updatePool = async (
  id: number,
  cambios: {
    first_amount?: number;
    second_amount?: number;
    area?: string | null;
  },
) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/pools/${id}`,
    "PATCH",
    cambios,
  )) as Pozo;

export const removePool = async (id: number) =>
  apiRequest(`${API_ROUTES.PEOPLE}/pools/${id}`, "DELETE");

/** Un día flojo también se liquida: pozo en cero, marcado y listo. */
export const sinPropina = async (id: number) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/pools/${String(id)}/sin-propina`,
    "POST",
    {},
  )) as Pozo;

/** Crea o corrige la fila solo-de-propina de un invitado del evento
 *  (Felipe, 24-08): ahí viven su extra y su "sin propina" del día. */
export const crearSoloPropina = async (
  eventoStaffId: number,
  cambios: { amount?: number | null; no_tip?: boolean },
) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/staff/del-evento-al-dia`, "POST", {
    evento_staff_id: eventoStaffId,
    ...cambios,
  })) as { id: number | null };

export const repartirPool = async (
  id: number,
  porcentajes: { role_id: number | null; pct: number }[],
  // Solo en pozos de día: jornadas de EVENTO cuya gente entra también
  // al pozo del día (Felipe, 24-08).
  invitados?: number[],
  // El monto del pozo en el mismo viaje (25-08): un request menos.
  monto?: number,
) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/pools/${id}/repartir`, "POST", {
    porcentajes,
    ...(invitados ? { invitados } : {}),
    ...(monto != null ? { monto } : {}),
  })) as { repartido: number; filas: number };

// ---- Las estrellas ----

export const getReviews = async (personId?: number) =>
  (await apiRequest(
    personId
      ? `${API_ROUTES.PEOPLE}/reviews?persona=${String(personId)}`
      : `${API_ROUTES.PEOPLE}/reviews`,
    "GET",
  )) as Evaluacion[];

export const createReview = async (evaluacion: {
  person_id: number;
  quotation_id?: string | null;
  stars?: number | null;
  note?: string | null;
}) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/reviews`,
    "POST",
    evaluacion,
  )) as Evaluacion;

// ---- La nómina y el pago ----

export const getPayrolls = async () =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/payrolls`, "GET")) as Nomina[];

/** El día de restaurante más viejo con gente: el piso de la ventana. */
export const getDiaMasViejo = async () =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/dias/mas-viejo`, "GET")) as {
    day: string | null;
  };

/** Lo liquidado que todavía no entró a ninguna nómina. */
/** Devuelve una liquidación a Liquidación (Felipe, 18-08). Solo si
 *  nada de ella está ya en una nómina: el backend lo verifica. */
export const reabrirLiquidacion = async (origen: {
  quotation_id?: string;
  day?: string;
  /** Visto el aviso de la propina repartida (doc 10 §14): sin esto el
   *  motor responde 409 si hay propina repartida adentro. */
  confirmado?: boolean;
}) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/reabrir`,
    "POST",
    origen,
  )) as {
    reabierto: "evento" | "dia";
  };

/** Cuánta propina repartida hay en el pozo de ese evento o día, para
 *  avisar antes de reabrir (doc 10 §14, 19-11-2026). */
export const avisoDeReabrir = async (origen: {
  quotation_id?: string;
  day?: string;
}) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/reabrir/aviso`,
    "GET",
    undefined,
    origen,
  )) as { monto: number; personas: number; en_nomina: boolean };

export interface GraficosHistorico {
  porMes: { mes: string; jornadas: number; propinas: number }[];
  top: { nombre: string; total: number }[];
  promedioDia: { mes: string; dias: number; promedio: number }[];
}

export const getGraficosHistorico = async () =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/historico/graficos`,
    "GET",
  )) as GraficosHistorico;

export const getLiquidacionesPendientes = async () =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/pendientes`,
    "GET",
  )) as LiquidacionPendiente[];

/** Lo que se va a pagar, consolidado, antes de generar la nómina. */
export const previaPayroll = async (dto: {
  label?: string;
  hasta?: string;
  desde?: string;
  quotation_ids?: string[];
  dias?: string[];
}) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/previa`,
    "POST",
    dto,
  )) as PreviaNomina;

/** La misma revisión, para un evento aún abierto: qué quedaría por
 *  pagar si se liquida ahora (Felipe, 18-08). */
export const previaPreliminar = async (quotation_id: string) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/payrolls/previa-preliminar`, "POST", {
    quotation_id,
  })) as PreviaNomina;

/** EL ANTICIPO (doc 10 §18): la misma revisión de la nómina, para una
 *  persona y las jornadas que se le adelantan. */
export const previaAnticipo = async (dto: {
  person_id: number;
  staff_ids: number[];
}) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/anticipo/previa`,
    "POST",
    dto,
  )) as PreviaNomina;

/** «Generar nómina» del anticipo: la nómina de esa persona, lista para
 *  pagar en Nómina como cualquier otra. */
export const crearAnticipo = async (dto: {
  person_id: number;
  staff_ids: number[];
}) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/anticipo`,
    "POST",
    dto,
  )) as Nomina;

export const createPayroll = async (dto: {
  label: string;
  hasta?: string;
  desde?: string;
  quotation_ids?: string[];
  /** Días sueltos de restaurante: manda por sobre las fechas y deja
   *  fuera todo lo que sea de un evento. */
  dias?: string[];
}) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/payrolls`, "POST", dto)) as Nomina;

export const getPayroll = async (id: number) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/${id}`,
    "GET",
  )) as NominaDetalle;

export const marcarPago = async (
  id: number,
  pago: { person_id: number; jornada_paid?: boolean; propina_paid?: boolean },
) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/${id}/pago`,
    "PATCH",
    pago,
  )) as PagoPersona;

/** «Seleccionada en el banco» (true), o «Quitar» y «Se cayó el banco»
 *  (false). Seleccionada NO es pagada (doc 10 §22). */
export const seleccionarEnElBanco = async (
  id: number,
  personIds: number[],
  seleccionada: boolean,
) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/payrolls/${id}/seleccion`, "PATCH", {
    person_ids: personIds,
    seleccionada,
  })) as { personas: number };

/** «Pagos procesados»: las seleccionadas pasan a pagadas, todas con la
 *  misma hora (doc 10 §22). */
export const aprobarEnElBanco = async (id: number, personIds: number[]) =>
  (await apiRequest(`${API_ROUTES.PEOPLE}/payrolls/${id}/aprobar`, "POST", {
    person_ids: personIds,
  })) as { pagadas: number; paid_at: string };

/** «Reabrir» una nómina que no se cargó al banco (doc 10 §29): sus
 *  liquidaciones vuelven a por pagar. */
export const reabrirNomina = async (id: number) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/payrolls/${String(id)}/reabrir`,
    "POST",
  )) as { personas: number; total: number };

/** Todo lo que esa persona ha trabajado: jornadas y propinas, con su
 *  evento y si ya se liquidaron. */
export const getHistorial = async (personId: number) =>
  (await apiRequest(
    `${API_ROUTES.PEOPLE}/${String(personId)}/historial`,
    "GET",
  )) as Asignacion[];

// ---- Las notas del día ----
// Las leía y escribía el recuadro «Qué hay que hacer» del resumen del día,
// que salió el 09-11-2026 (Felipe). Las notas ya escritas siguen en la base
// (`day_notes`) y el motor sigue sirviendo `/people/day-notes`.
