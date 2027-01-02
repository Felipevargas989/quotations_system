import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import AgregadorDeItems from "../../components/selects/AgregadorDeItems";
import NumberInput from "../../components/inputs/NumberInput";
import {
  HoraInput,
  formatoHoras,
  horasTrabajadas,
  SelectorColacion,
} from "../../components/inputs";
import GrillaDeDias, {
  type FilaGrillaDias,
  type SeccionGrillaDias,
} from "../../components/grilla/GrillaDeDias";
import Modal from "../../components/Modal";
import ConfirmInline from "../../components/ConfirmInline";
import { ConGlobo } from "./GloboDeLaCasilla";
import ResumenDelDia from "./ResumenDelDia";
import ConfirmacionesDePlanificacion from "./ConfirmacionesDePlanificacion";
import { jornadasQueNoPueden } from "./confirmaciones";
import { CONFIRMACIONES, useConfirmaciones } from "./useConfirmaciones";
import MiniCalendario from "./MiniCalendario";
import AdvertenciaHorasSemana from "./AdvertenciaHorasSemana";
import PreguntaDiaExtra, { esDiaExtra } from "./PreguntaDiaExtra";
import type { EleccionDiaExtra } from "./PreguntaDiaExtra";
import PreguntaDelEvento, {
  type EventoDeLaPregunta,
} from "./PreguntaDelEvento";
import { ElegirCargoDelEvento, SelectorDeCargo } from "./SelectorDeCargo";
import { colorDelEvento, type ColorDeEvento } from "./coloresDeEvento";
import { barraDelEvento } from "./barraDelEvento";
import {
  DIAS_DE_LA_VISTA,
  PASO_DE_LAS_FLECHAS,
  compararEventos,
  diasConMas,
  diasDeDatos,
  diasDe,
  eventoEnRango,
  eventosDelDia,
  type VistaDeLaSabana,
} from "./eventosDeLaSabana";
import type { SelectOption } from "../../components/selects/types";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import { getQuotations } from "../../services/quotations.service";
import { QuotationStatus } from "../../types/quotations.types";
import { getManagementResources } from "../../services/logistics.service";
import {
  addStaff,
  proyectarPlanta,
  getCerrados,
  getStaffSemana,
  peopleQueryOptions,
  removeStaff,
  updateStaff,
} from "../../services/people.service";
import type { Asignacion, Persona } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { hoyEnChile } from "../../utils/dates";
import {
  chipTipoPersona,
  etiquetaTipoPersona,
} from "../../utils/estadoPersona";
import { esPlanificacion } from "./estadoDelPago";
import {
  quedaDormida,
  semanaConUnDiaDeMas,
  tieneElDiaQuitado,
} from "./diaDeMas";
import { filasSinEvento, vaEnLaFila, type FilaSemana } from "./bandasDelStaff";
import { esDiaLibre } from "../../utils/diaLibre";

// LA SÁBANA — DONDE LA PLANIFICACIÓN RECIBE NOMBRE Y APELLIDO
//
// La grilla preliminar de cada evento (cuántos, qué días, a qué valor)
// vive en Gestión. ACÁ se junta TODO lo que viene en la semana y se le
// ponen los nombres: quién va, quién confirmó, quién falta por conseguir.
//
// Es la mesa del lunes: Felipe no se sienta a llenar el Joker No 1, se
// sienta a llenar la semana. Y la semana corre de DOMINGO a sábado, como
// su semana real (medido en el Excel: el domingo ya es semana nueva).
//
// Ver docs/arquitectura/10_MODULO_DE_PERSONAS.md

const DIA_MS = 86_400_000;
/** Las rayas de una casilla cerrada (liquidada o pagada, doc 10 §19). */
const ACHURADO =
  "repeating-linear-gradient(135deg, #f3f4f6 0 4px, #ffffff 4px 9px)";

const sumarDias = (isoDia: string, n: number) =>
  new Date(new Date(`${isoDia}T00:00:00Z`).getTime() + n * DIA_MS)
    .toISOString()
    .slice(0, 10);

/** El domingo de la semana a la que pertenece el día. */
const domingoDe = (isoDia: string) => {
  const d = new Date(`${isoDia}T00:00:00Z`);
  return sumarDias(isoDia, -d.getUTCDay());
};

const rotulo = (isoDia: string) => {
  const d = new Date(`${isoDia}T12:00:00Z`);
  return {
    dia: d
      .toLocaleDateString("es-CL", { weekday: "short", timeZone: "UTC" })
      .replace(".", ""),
    num: d.getUTCDate(),
    mes: d
      .toLocaleDateString("es-CL", { month: "short", timeZone: "UTC" })
      .replace(".", ""),
  };
};

const iso = (v: string | null | undefined) =>
  v ? String(v).slice(0, 10) : null;

/** El rótulo de un evento CON SU FECHA: "#400 · Municipalidad de
 *  Quillón · sáb 22 ago". Sin la fecha no se sabe cuándo es, que era
 *  justo el problema (Felipe, 15-08). */
const rotuloEvento = (e: {
  numero: number;
  cliente: string;
  inicio: string | null;
  termino: string | null;
}) => {
  const base = `#${String(e.numero)} · ${e.cliente}`;
  if (!e.inicio) return base;
  const r0 = rotulo(e.inicio);
  const fin = e.termino && e.termino !== e.inicio ? rotulo(e.termino) : null;
  return fin
    ? `${base} · ${r0.dia} ${String(r0.num)} ${r0.mes} al ${fin.dia} ${String(fin.num)} ${fin.mes}`
    : `${base} · ${r0.dia} ${String(r0.num)} ${r0.mes}`;
};

/** Cómo se reconoce una fila entre dos dibujos de la sábana: evento (o
 *  banda) y cargo. La casilla abierta se compara por esto y no por la
 *  fila misma, porque la fila se rearma cada vez que cambia el staff. */
const claveDeFila = (f: FilaSemana) =>
  `${f.quotationId ?? (f.ocasional ? "staff" : "planta")}|${String(f.cargoId)}`;

// LAS TRES SECCIONES DE LA SÁBANA (Felipe, 09-11-2026: "agreguemos
// separaciones visuales entre eventos / planta / Staff"), con los colores
// de sus celdas: verde los eventos, azul la planta y lila el staff.
const SECCION_EVENTOS: SeccionGrillaDias = {
  titulo: "Eventos",
  color: "verde",
};
const SECCION_PLANTA: SeccionGrillaDias = {
  titulo: "Personal de planta",
  color: "azul",
};

export default function SemanaTab({
  companyId,
  diaInicial,
}: {
  readonly companyId: number;
  /**
   * El día en que abrir la sábana. Lo manda el "Poner nombres" de un
   * evento (15-09-2026): sin esto la planificación siempre partía en el
   * mes de hoy, y para un evento de noviembre había que navegar a mano.
   */
  readonly diaInicial?: string;
}) {
  const qc = useQueryClient();
  // El número del evento lleva a su ficha en Post-Venta solo a quien
  // puede verla (19-11-2026).
  const { permisos } = useAuth();
  const puedeVerPostVenta = permisos.includes("postventa");
  const [domingo, setDomingo] = useState(() =>
    domingoDe(diaInicial || hoyEnChile()),
  );
  // DOS SEMANAS POR DEFECTO, O LOS PRÓXIMOS 30 DÍAS (Felipe, 09-11-2026:
  // "¿y si vemos solo 2 semanas adelante por defecto?", "y un botón para
  // ver los próximos 30 días", "las flechas que avancen de 1 en 1").
  // Reemplaza la vista mensual fija del 15-08. Siempre alineada al
  // domingo, y cada vez que se entra parte en dos semanas.
  const [vista, setVista] = useState<VistaDeLaSabana>("dos-semanas");
  const RANGO = DIAS_DE_LA_VISTA[vista];
  // Los datos se piden por al menos 28 días: la clave de caché que la
  // sábana comparte con la ficha de la persona (mapa 07, riesgo 14).
  const RANGO_DATOS = diasDeDatos(vista);
  // `dias` (28-11-2026): con varios días elegidos arrastrando por una
  // fila de evento, la casilla se abre una vez y lo que se pone va a
  // todos esos días (Felipe: «la gente que viene esos 5 días se repite
  // día a día»). El primero es `dia`.
  const [casilla, setCasilla] = useState<{
    dia: string;
    fila: FilaSemana;
    dias?: readonly string[];
  } | null>(null);
  // EL ARRASTRE: se aprieta una casilla de un evento y se arrastra por
  // su fila. Al soltar sobre otra, se abre una sola casilla con todos
  // esos días. Un clic sin arrastrar sigue siendo el de siempre.
  const [arrastre, setArrastre] = useState<{
    fila: FilaSemana;
    desde: string;
    hasta: string;
  } | null>(null);
  const huboArrastre = useRef(false);
  // Los cargos de planta agregados a mano en esta sesión ("+ cargo"):
  // por defecto solo se muestran los que tienen gente — 10 filas siempre
  // visibles eran invasivas (Felipe, 15-08).
  const [cargosPlanta, setCargosPlanta] = useState<number[]>([]);
  // Lo mismo para los eventos (09-11-2026): los cargos que se le sumaron
  // a un evento con su «+ cargo» se ven aunque no tengan a nadie, hasta
  // salir de la pantalla. Evento → cargos.
  const [cargosDeEvento, setCargosDeEvento] = useState<
    Record<string, number[]>
  >({});
  const sumarCargoAlEvento = (quotationId: string, cargoId: number) =>
    setCargosDeEvento((c) => ({
      ...c,
      [quotationId]: [
        ...(c[quotationId] ?? []).filter((x) => x !== cargoId),
        cargoId,
      ],
    }));
  // El «+» de un evento que todavía no tiene cargos: primero se elige el
  // cargo y después se abre la casilla de ese día.
  const [eligiendoCargo, setEligiendoCargo] = useState<{
    quotationId: string;
    dia: string;
  } | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null);

  const dias = useMemo(
    () => Array.from({ length: RANGO }, (_, i) => sumarDias(domingo, i)),
    [domingo, RANGO],
  );
  const hasta = dias[dias.length - 1];
  const hastaDatos = sumarDias(domingo, RANGO_DATOS - 1);

  const { data: eventos = [] } = useQuery({
    queryKey: ["people", "eventos-semana"],
    queryFn: async () => {
      const r = (await getQuotations(
        undefined,
        [QuotationStatus.ACEPTADA, QuotationStatus.REALIZADA],
        "event_date",
        "desc",
        undefined,
        "personal",
      )) as { data?: unknown[] };
      // Se guarda TODO lo que ya viene en la misma respuesta (15-08):
      // el resumen del día lo necesita y antes se botaba.
      return ((r?.data ?? r ?? []) as Record<string, unknown>[]).map((q) => {
        const cliente = q.clients as
          | {
              name?: string;
              phone?: string;
              contact_person?: string;
              client_contacts?: { name?: string; phone?: string }[];
            }
          | undefined;
        const nombreContacto =
          (q.contact_name as string) ||
          (q.mandante as { name?: string })?.name ||
          cliente?.contact_person ||
          null;
        // El teléfono del CONTACTO, no el de la central del cliente: si
        // no, el día del evento uno llama a la recepción del colegio en
        // vez de a la persona. Misma regla que la lista de cotizaciones.
        const suyo = nombreContacto
          ? cliente?.client_contacts?.find(
              (c) =>
                (c.name ?? "").trim().toLowerCase() ===
                nombreContacto.trim().toLowerCase(),
            )?.phone
          : undefined;
        return {
          id: String(q.id),
          numero: Number(q.quotation_number),
          cliente: String(cliente?.name ?? ""),
          inicio: iso(q.event_date as string),
          termino: iso(q.event_end_date as string),
          personas: Number(q.people_count ?? 0),
          ninos: Number(q.children_count ?? 0),
          tipo: (q.event_type as string) || null,
          observaciones: (q.observations as string) || null,
          contacto: nombreContacto,
          telefono: suyo ?? cliente?.phone ?? null,
          // REALIZADO NO CIERRA EL PERSONAL (doc 10 §19, 03-12-2026): lo
          // cierra la liquidación. Acá solo sirve para preguntar «¿agregar
          // igual?» y para no contarlo en «Faltan».
          realizado: q.quotation_status === QuotationStatus.REALIZADA,
        };
      });
    },
  });

  const realizados = useMemo(
    () => new Set(eventos.filter((e) => e.realizado).map((e) => e.id)),
    [eventos],
  );
  // El evento de cada banda: su nombre lleva las personas (04-12-2026).
  const eventoPorId = useMemo(
    () => new Map(eventos.map((e) => [e.id, e])),
    [eventos],
  );
  const esRealizado = (f: Pick<FilaSemana, "quotationId">) =>
    f.quotationId !== null && realizados.has(f.quotationId);
  // Los realizados que ya se confirmaron en esta visita: «Este evento ya
  // se realizó: ¿agregar igual?» se pregunta una vez por evento.
  const [confirmados, setConfirmados] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const { data: catalogo = [] } = useQuery({
    queryKey: ["people", "catalogo-recursos"],
    queryFn: () => getManagementResources(companyId),
  });
  const { data: staffCrudo = [] } = useQuery({
    queryKey: ["people", "staff-semana", domingo, RANGO_DATOS],
    queryFn: () => getStaffSemana(domingo, hastaDatos),
  });
  // La sábana es PLANIFICACIÓN: la planta que la ficha de liquidación
  // trae a un evento no entra acá (Felipe, 18-08). Ver esPlanificacion.
  const staff = useMemo(() => staffCrudo.filter(esPlanificacion), [staffCrudo]);
  // TODO SE ACHURA CUANDO SE LIQUIDA (Felipe, 03-12-2026, doc 10 §19):
  // un evento, un día de staff o de planta liquidado (o ya pagado) no se
  // abre. Quién está cerrado lo dice el candado del motor; acá solo se
  // pinta. El anticipo no cierra nada: congela solo su jornada (§18).
  const { data: cerrados } = useQuery({
    queryKey: ["people", "staff-cerrados", domingo, RANGO_DATOS],
    queryFn: () => getCerrados(domingo, hastaDatos),
  });
  const diasCerrados = useMemo(
    () =>
      new Map((cerrados?.dias ?? []).map((d) => [iso(d.day) ?? "", d.motivo])),
    [cerrados],
  );
  const eventosCerrados = useMemo(
    () =>
      new Map((cerrados?.eventos ?? []).map((e) => [e.quotation_id, e.motivo])),
    [cerrados],
  );
  const esCerrado = (f: Pick<FilaSemana, "quotationId">) =>
    f.quotationId !== null && eventosCerrados.has(f.quotationId);
  const { data: personas = [] } = useQuery(peopleQueryOptions);
  // Quién respondió desde su link (doc 10 §27), de los días a la vista.
  const confirmaciones = useConfirmaciones(domingo, hasta);
  const noPueden = useMemo(
    () => jornadasQueNoPueden(confirmaciones.personas),
    [confirmaciones.personas],
  );

  // Poner o sacar gente NO cambia las necesidades (esas viven en
  // Recursos): se refresca solo el staff de ESTA semana — una consulta,
  // no el catálogo entero de todos los eventos.
  const refrescar = () => {
    qc.invalidateQueries({
      queryKey: ["people", "staff-semana", domingo, RANGO_DATOS],
    });
    void qc.invalidateQueries({ queryKey: CONFIRMACIONES });
  };

  const poner = useMutation({
    // EL CRUCE (Felipe, 15-08): si esa persona ya viene de planta ese
    // día, no puede estar además en un evento — ya está comprometida.
    // Y al revés: si está en un evento, no se le agrega jornada de
    // planta el mismo día.
    mutationFn: (p: {
      personId: number;
      dia: string;
      fila: FilaSemana;
      eleccion?: EleccionDiaExtra;
    }) => {
      const suyas = staff.filter(
        (a) => a.person_id === p.personId && iso(a.day) === p.dia,
      );
      const enPlanta = suyas.some((a) => a.quotation_id === null);
      const enEvento = suyas.some((a) => a.quotation_id !== null);
      if (p.fila.quotationId !== null && enPlanta) {
        throw new Error(
          "Ese día viene de planta: no se le puede asignar además un evento.",
        );
      }
      if (p.fila.quotationId === null && enEvento) {
        throw new Error(
          "Ese día está en un evento: no se le puede agregar además la planta.",
        );
      }
      const persona = personas.find((x) => x.id === p.personId);
      if (p.fila.quotationId !== null && persona?.default_kind === "planta") {
        // Se avisa, no se impide: traerlo es legítimo, pero hay que
        // saber que ese día se le paga aparte de su sueldo.
        toast.warn(
          `Es un día extra para ${persona.name}: se le paga aparte de su sueldo. Ponle el monto.`,
        );
      }
      return addStaff({
        quotation_id: p.fila.quotationId,
        person_id: p.personId,
        day: p.dia,
        // El restaurante no impone cargo: queda el habitual de la persona.
        role_id: p.fila.cargoId || undefined,
        // Solo después de «¿agregar igual?» (doc 10 §19): sin esto el
        // motor rechaza agregar a un evento realizado.
        ...(p.fila.quotationId !== null && confirmados.has(p.fila.quotationId)
          ? { confirmar_realizado: true }
          : {}),
        // LA PREGUNTA DEL DÍA EXTRA (Felipe, 04-09, capítulo 11): si el
        // día no le correspondía, el tipo lo eligió el usuario en la
        // ventana y viaja explícito — planta sin monto y pegado con
        // 'trabaja', o freelance que nace por confirmar. El monto nunca
        // viaja en el alta: en un evento la SILLA ya trae el suyo y en
        // el restaurante se pone al confirmar (candado del 15-08).
        ...(p.eleccion?.kind === "planta"
          ? { kind: "planta", ajuste: "trabaja" as const }
          : (p.eleccion ?? {})),
        amount: null,
      });
    },
    // LA PANTALLA SE MUEVE AL INSTANTE (17-08, "asignar garzones está
    // lento"): la persona aparece en la casilla en el acto con una fila
    // provisoria, y el servidor se reconcilia después. Si rechaza, se
    // devuelve sola. Es el mismo patrón de la grilla de Gestión y del
    // calendario de la ficha.
    onMutate: async (p) => {
      const clave = ["people", "staff-semana", domingo, RANGO_DATOS];
      await qc.cancelQueries({ queryKey: clave });
      const antes = qc.getQueryData<Asignacion[]>(clave);
      const persona = personas.find((x) => x.id === p.personId);
      const idOptimista = -Math.floor(Math.random() * 1e9);
      qc.setQueryData<Asignacion[]>(clave, (viejo = []) => [
        ...viejo,
        {
          id: idOptimista,
          quotation_id: p.fila.quotationId,
          person_id: p.personId,
          day: p.dia,
          role_id: p.fila.cargoId || null,
          // EN UN EVENTO LA FILA OPTIMISTA NACE FREELANCE (Felipe,
          // 25-08: "se demoran en cargar los de planta libre"). Con el
          // kind de la persona (planta), esPlanificacion la escondía y
          // el "al instante" quedaba invisible hasta el refresco. En un
          // evento lo planificado es SIEMPRE freelance — igual que hará
          // el backend con el día extra.
          kind:
            p.eleccion?.kind ??
            (p.fila.quotationId !== null
              ? "freelance"
              : (persona?.default_kind ?? "freelance")),
          status:
            p.eleccion?.kind === "planta" ? "confirmado" : "por_confirmar",
          amount: null,
          starts_at: null,
          ends_at: null,
          break_minutes: null,
          people: persona
            ? { id: persona.id, name: persona.name, rut: persona.rut ?? null }
            : null,
          management_resources: null,
        } as unknown as Asignacion,
      ]);
      return { antes, idOptimista };
    },
    // SIN REFRESCO MASIVO AL PONER (Felipe, 25-08: "se vuelven a
    // desordenar, pestañea, no entran limpios"). Cada agregado disparaba
    // un re-pedido de TODA la semana; agregando rápido, un refresco
    // viejo aterrizaba a destiempo y pisaba por un instante a los
    // provisorios. Ahora la respuesta del servidor (la fila real, con
    // su puesto_en) reemplaza a la provisoria EN SU LUGAR — sin
    // re-pedir nada, no hay carrera posible.
    onSuccess: (real, p, ctx) => {
      const clave = ["people", "staff-semana", domingo, RANGO_DATOS];
      const persona = personas.find((x) => x.id === p.personId);
      qc.setQueryData<Asignacion[]>(clave, (viejo = []) =>
        viejo
          // LA SILLA NO SE CUENTA DOS VECES (28-11-2026, Joker: «eran 2
          // por día y ahora salen 4»). Si la persona se sentó en una silla
          // vacía, el servidor devuelve ESA silla (su mismo id): la vacía
          // vieja se va y queda solo la llena. Antes seguían las dos hasta
          // recargar, y el día mostraba 2/4 en vez de 2/2.
          .filter((a) => a.id !== real.id || a.id === ctx?.idOptimista)
          .map((a) =>
            a.id === ctx?.idOptimista
              ? ({
                  ...real,
                  people:
                    real.people ??
                    (persona
                      ? {
                          id: persona.id,
                          name: persona.name,
                          rut: persona.rut ?? null,
                        }
                      : null),
                } as Asignacion)
              : a,
          ),
      );
    },
    onError: (e: unknown, _p, ctx) => {
      if (ctx?.antes)
        qc.setQueryData(
          ["people", "staff-semana", domingo, RANGO_DATOS],
          ctx.antes,
        );
      toast.error(humanizeApiError(e));
    },
  });
  const sacar = useMutation({
    // En un evento, sacar a alguien LIBERA su silla: el cupo queda con
    // su cargo, su día y su valor, esperando otro nombre (migración 84).
    // En el restaurante no hay sillas: se borra la fila.
    mutationFn: (id: number) => {
      if (id < 0) throw new Error("Esa fila se está guardando todavía");
      const fila = staff.find((a) => a.id === id);
      return removeStaff(id, !!fila?.quotation_id);
    },
    // Al instante, igual que poner: la fila desaparece (restaurante) o
    // queda como silla vacía (evento) sin esperar al servidor.
    onMutate: async (id) => {
      const clave = ["people", "staff-semana", domingo, RANGO_DATOS];
      await qc.cancelQueries({ queryKey: clave });
      const antes = qc.getQueryData<Asignacion[]>(clave);
      const laFila = antes?.find((a) => a.id === id) ?? null;
      const persona = personas.find((p) => p.id === laFila?.person_id);
      qc.setQueryData<Asignacion[]>(clave, (viejo = []) =>
        viejo.flatMap((a) => {
          if (a.id !== id) return [a];
          if (a.quotation_id)
            return [
              {
                ...a,
                person_id: null,
                people: null,
                status: "por_confirmar",
              } as Asignacion,
            ];
          // Lo que el motor DUERME no se borra de la memoria: queda como
          // día quitado, que es lo que mira el buscador del evento (doc 10
          // §26). Si se borrara, la persona no aparecería en el evento
          // hasta recargar la semana.
          return quedaDormida(a, persona)
            ? [
                {
                  ...a,
                  kind: "planta",
                  ajuste: "descansa",
                  amount: null,
                } as Asignacion,
              ]
            : [];
        }),
      );
      return { antes, laFila };
    },
    onError: (e: unknown, _id, ctx) => {
      if (ctx?.antes)
        qc.setQueryData(
          ["people", "staff-semana", domingo, RANGO_DATOS],
          ctx.antes,
        );
      toast.error(humanizeApiError(e));
    },
    // SIN REFRESCO MASIVO AL SACAR (Felipe, 04-09: "parpadeó un día que
    // saqué") — la misma enfermedad del 25-08 en poner, misma cura: la
    // pantalla ya quedó bien con el optimista y no se re-pide la
    // semana. SÍ se re-pide cuando el motor tocó más que esta fila:
    // una silla de evento liberada, o una jornada con propina (el pozo
    // vuelve a repartirse y limpia otras filas). Y ante un error, para
    // volver a la verdad del servidor.
    onSettled: (_r, e, _id, ctx) => {
      const f = ctx?.laFila;
      if (
        e ||
        !f ||
        f.quotation_id ||
        Number(f.tip_amount ?? 0) > 0 ||
        f.tip_pool_id != null
      ) {
        refrescar();
      }
    },
  });
  // QUITAR UN PUESTO (Felipe, 30-11-2026: «¿cómo elimino el 1?»). El
  // «0/1» es una silla vacía que puso Gestión; acá se borra una (sin
  // `liberar`: no queda nada), igual que el «−» de Gestión. Solo
  // sillas vacías: a la gente se la saca con su basurero.
  const sillasVacias = (f: FilaSemana, d: string) =>
    f.quotationId === null
      ? []
      : staff.filter(
          (a) =>
            a.person_id == null &&
            a.id > 0 &&
            String(a.quotation_id) === f.quotationId &&
            (a.role_id ?? 0) === f.cargoId &&
            iso(a.day) === d,
        );
  const quitarPuesto = useMutation({
    mutationFn: (id: number) => removeStaff(id),
    onMutate: async (id) => {
      const clave = ["people", "staff-semana", domingo, RANGO_DATOS];
      await qc.cancelQueries({ queryKey: clave });
      const antes = qc.getQueryData<Asignacion[]>(clave);
      qc.setQueryData<Asignacion[]>(clave, (viejo = []) =>
        viejo.filter((a) => a.id !== id),
      );
      return { antes };
    },
    onError: (e: unknown, _id, ctx) => {
      if (ctx?.antes)
        qc.setQueryData(
          ["people", "staff-semana", domingo, RANGO_DATOS],
          ctx.antes,
        );
      toast.error(humanizeApiError(e));
    },
    onSettled: () => refrescar(),
  });
  // LA PLANTA SE PROYECTA A 12 MESES, UNA VEZ POR SESIÓN (Felipe,
  // 15-08: "no estar cargando y metiéndole sobrecarga cada vez que
  // pincho"; y 18-08: "la navegabilidad está más lenta" — el useRef
  // vivía con el componente, así que CADA entrada a la pestaña volvía a
  // proyectar: 3 segundos de base de datos por paseo. sessionStorage
  // sobrevive a la navegación; se proyecta al primer Personal del día y
  // listo. Crear o editar una persona reproyecta lo suyo por su lado,
  // así que no se pierde nada.
  const yaProyectado = useRef(false);
  useEffect(() => {
    const LLAVE = "planta-proyectada";
    if (yaProyectado.current || sessionStorage.getItem(LLAVE)) return;
    yaProyectado.current = true;
    sessionStorage.setItem(LLAVE, "1");
    proyectarPlanta()
      .then((r) => {
        if (r.creadas > 0) refrescar();
      })
      .catch(() => {
        yaProyectado.current = false;
        sessionStorage.removeItem(LLAVE);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cambiar = useMutation({
    // EL FRENO DE LA FILA PROVISORIA (Felipe, 16-09: "metimos a Matías
    // como freelance el 19 y arroja error"). Poner a alguien muestra la
    // fila al instante con un id negativo mientras el servidor la crea,
    // y ese alta puede tardar segundos (medido: 2 a 4 s con Supabase
    // lento). Si en ese rato se tocaba el horario o el monto, el PATCH
    // viajaba con el id provisorio y el motor respondía "No existe esa
    // asignación". Sacar ya tenía este freno; editar no.
    mutationFn: (p: {
      id: number;
      cambios: Parameters<typeof updateStaff>[1];
    }) => {
      if (p.id < 0) {
        throw new Error(
          "Esa fila se está guardando todavía: espera un segundo y vuelve a intentarlo",
        );
      }
      return updateStaff(p.id, p.cambios);
    },
    // AL INSTANTE, como poner y sacar. Sin esto, el monto recién
    // escrito viajaba al servidor pero la casilla seguía viendo el
    // dato viejo hasta el refresco — y el freno del monto vibraba con
    // los $25.000 ya puestos (Felipe, 04-09, probándolo). Si el
    // servidor rechaza (p. ej. confirmar sin monto), se devuelve solo.
    onMutate: async (p) => {
      const clave = ["people", "staff-semana", domingo, RANGO_DATOS];
      await qc.cancelQueries({ queryKey: clave });
      const antes = qc.getQueryData<Asignacion[]>(clave);
      qc.setQueryData<Asignacion[]>(clave, (viejo = []) =>
        viejo.map((a) =>
          a.id === p.id ? ({ ...a, ...p.cambios } as Asignacion) : a,
        ),
      );
      return { antes };
    },
    onSuccess: refrescar,
    // Ante un error se vuelve a la verdad del servidor, no solo a la
    // foto de antes: si el alta terminó mientras este cambio viajaba,
    // la foto vieja traía la fila provisoria y borraba la real (16-09).
    onError: (e: unknown, _p, ctx) => {
      if (ctx?.antes)
        qc.setQueryData(
          ["people", "staff-semana", domingo, RANGO_DATOS],
          ctx.antes,
        );
      refrescar();
      // Lo que responde el motor (como el candado a lo pagado, doc 10
      // §15) viene en la respuesta; el texto del error de axios no dice
      // nada. Solo el freno propio de la pantalla es un Error sin respuesta.
      const delMotor = !!(e as { response?: unknown })?.response;
      const msg =
        !delMotor && e instanceof Error ? e.message : humanizeApiError(e);
      if (msg.startsWith("Esa fila se está guardando")) toast.warn(msg);
      else toast.error(msg);
    },
  });

  // Las filas de la semana: cada (evento, cargo) que necesita gente en
  // estos siete días — o que ya tiene a alguien puesto.
  const filas = useMemo(() => {
    const porRecurso = new Map(catalogo.map((r) => [r.id, r]));
    const porEvento = new Map(eventos.map((e) => [e.id, e]));
    const m = new Map<string, FilaSemana>();

    // LAS NECESIDADES SON LAS SILLAS (migración 84): cada fila de
    // event_staff de un evento es un cupo — con nombre o vacío. La
    // casilla muestra a los sentados; "necesita" cuenta TODAS las
    // sillas. Antes venían de event_resources, y poner un cuarto garzón
    // no movía la necesidad: eran dos mundos sin cable.
    // Solo lo de los días que se ven: se piden al menos 28 aunque se vean
    // dos semanas (09-11-2026).
    const visibles = staff.filter((a) => {
      const d = iso(a.day);
      return d !== null && d >= domingo && d <= hasta;
    });
    for (const a of visibles) {
      if (a.quotation_id === null) continue;
      const e = porEvento.get(String(a.quotation_id));
      const r = a.role_id ? porRecurso.get(a.role_id) : null;
      if (!e) continue;
      const d = iso(a.day);
      const enSemana = d !== null && d >= domingo && d <= hasta;
      // Las sillas sin día se avisan cuando el EVENTO cae en la semana.
      const eventoEnSemana =
        !!e.inicio && e.inicio <= hasta && (e.termino || e.inicio) >= domingo;
      if (!enSemana && !(d === null && eventoEnSemana)) continue;

      const k = `${e.id}|${a.role_id ?? 0}`;
      if (!m.has(k)) {
        m.set(k, {
          quotationId: e.id,
          evento: rotuloEvento(e),
          cargoId: a.role_id ?? 0,
          cargo: r?.name ?? a.management_resources?.name ?? "Sin cargo",
          necesita: new Map(),
          sinRepartir: 0,
          diasDelEvento: diasDe(e),
          diasConMas: diasConMas(e),
        });
      }
      const f = m.get(k)!;
      if (d && enSemana) f.necesita.set(d, (f.necesita.get(d) || 0) + 1);
      else if (a.person_id == null) f.sinRepartir += 1;
    }

    // Gente puesta en una casilla cuyo cargo ya no está costeado: la fila
    // igual se muestra, para que nadie quede invisible.
    for (const a of visibles) {
      // La gente sin evento vive en el Staff, más abajo: si
      // entrara acá crearía un grupo fantasma "Evento" (bug del 15-08).
      if (a.quotation_id === null) continue;
      const e = porEvento.get(String(a.quotation_id));
      const r = a.role_id ? porRecurso.get(a.role_id) : null;
      const k = `${a.quotation_id}|${a.role_id ?? 0}`;
      if (!m.has(k)) {
        m.set(k, {
          quotationId: String(a.quotation_id),
          evento: e ? rotuloEvento(e) : "Evento",
          cargoId: a.role_id ?? 0,
          cargo: r?.name ?? a.management_resources?.name ?? "Sin cargo",
          necesita: new Map(),
          sinRepartir: 0,
          diasDelEvento: e ? diasDe(e) : new Set<string>(),
          diasConMas: e ? diasConMas(e) : new Set<string>(),
        });
      }
    }

    // TODO EVENTO DEL RANGO SE VE, TENGA O NO GENTE (Felipe, 09-11-2026).
    // Antes la fila nacía solo de las sillas: un evento sin cupos en
    // Gestión no aparecía, y el único «+» a la vista era el de Staff — ahí
    // fue a dar la gente de la #460 el 29-10. Ahora cada evento trae los
    // cargos que se le sumaron con su «+ cargo» y, si no tiene ninguno,
    // una fila «Elige el cargo» cuyo «+» pregunta el cargo primero.
    const conFila = new Set(
      [...m.values()].map((f) => f.quotationId).filter(Boolean),
    );
    for (const e of eventos) {
      if (!eventoEnRango(e, domingo, hasta)) continue;
      const base = {
        quotationId: e.id,
        evento: rotuloEvento(e),
        necesita: new Map<string, number>(),
        sinRepartir: 0,
        diasDelEvento: diasDe(e),
        diasConMas: diasConMas(e),
      };
      for (const cargoId of cargosDeEvento[e.id] ?? []) {
        const k = `${e.id}|${String(cargoId)}`;
        if (!m.has(k))
          m.set(k, {
            ...base,
            cargoId,
            cargo: porRecurso.get(cargoId)?.name ?? "Sin cargo",
          });
        conFila.add(e.id);
      }
      if (!conFila.has(e.id))
        m.set(`${e.id}|-1`, { ...base, cargoId: -1, cargo: "Elige el cargo" });
    }

    // EN CASCADA (Felipe, 09-11-2026): del evento que parte antes al
    // último; dentro de cada evento, sus cargos por nombre.
    const deEventos = [...m.values()].sort(
      (a, b) =>
        compararEventos(
          porEvento.get(String(a.quotationId)),
          porEvento.get(String(b.quotationId)),
        ) ||
        a.evento.localeCompare(b.evento) ||
        a.cargo.localeCompare(b.cargo),
    );

    // EL PERSONAL SIN EVENTO va AL FINAL y separado con su línea
    // (15-08): no es solo el restaurante, también patio, recepción, lo
    // que sea. Dos bandas, que decide el TIPO de cada jornada (Felipe,
    // 21-10-2026): planta arriba, staff abajo. Ver bandasDelStaff.ts.
    const sinEvento = visibles.filter((a) => a.quotation_id === null);
    return [...deEventos, ...filasSinEvento(catalogo, sinEvento, cargosPlanta)];
  }, [catalogo, eventos, staff, domingo, hasta, cargosPlanta, cargosDeEvento]);

  // UN COLOR POR EVENTO, EN ORDEN (09-11-2026): por su posición en la
  // cascada, así dos eventos seguidos nunca llevan el mismo.
  const colorPorEvento = useMemo(() => {
    const m = new Map<string, ColorDeEvento>();
    for (const f of filas)
      if (f.quotationId !== null && !m.has(f.quotationId))
        m.set(f.quotationId, colorDelEvento(m.size));
    return m;
  }, [filas]);
  const colorDeFila = (f: FilaSemana) =>
    colorPorEvento.get(String(f.quotationId)) ?? colorDelEvento(0);

  // CUÁNTOS SE NECESITAN de cada cargo ese día, para que el resumen
  // pueda decir "2 de 4" en vez de solo "2". El cálculo ya existía en la
  // sábana: acá solo se le pasa al resumen (Felipe, 15-08).
  // Los días del mes en que una persona ya viene de PLANTA (sin evento).
  const diasDePlanta = (personId: number) =>
    new Set(
      staff
        .filter((a) => a.person_id === personId && a.quotation_id === null)
        .map((a) => iso(a.day) ?? ""),
    );
  const diasEnEvento = (personId: number) =>
    new Set(
      staff
        .filter((a) => a.person_id === personId && a.quotation_id !== null)
        .map((a) => iso(a.day) ?? ""),
    );

  const coberturaDelDia = (d: string) => {
    const m = new Map<string, { cargo: string; necesita: number }>();
    for (const f of filas) {
      if (f.quotationId === null) continue;
      const n = f.necesita.get(d) || 0;
      if (n > 0)
        m.set(`${f.quotationId}|${String(f.cargoId)}`, {
          cargo: f.cargo,
          necesita: n,
        });
    }
    return m;
  };

  const puestos = useMemo(() => {
    const m = new Map<string, Asignacion[]>();
    for (const a of staff) {
      // La casilla muestra a los SENTADOS; una silla vacía no es nadie
      // todavía — es el "necesita" contra el que se compara.
      if (a.person_id == null) continue;
      const k = `${a.quotation_id}|${a.role_id ?? 0}|${iso(a.day)}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(a);
    }
    return m;
  }, [staff]);

  const enCasilla = (f: FilaSemana, d: string) => {
    const xs =
      f.quotationId === null
        ? staff.filter((a) => iso(a.day) === d && vaEnLaFila(a, f, catalogo))
        : (puestos.get(`${f.quotationId}|${f.cargoId}|${d}`) ?? []);
    // LISTA DE AGREGADO (Felipe, 25-08, tercera y definitiva): "que el
    // personal que voy agregando vaya quedando en el último lugar". Se
    // ordena por el sello puesto_en (migración 90: cuándo se sentó a la
    // persona — la silla reusada ya no engaña); lo anterior a la
    // migración usa su created_at, y la fila optimista (id negativo) va
    // al final, que es donde quedará al guardarse.
    const llegada = (a: Asignacion) => {
      if (a.id < 0) return Number.MAX_SAFE_INTEGER;
      const sello = a.puesto_en ?? a.created_at;
      return sello ? new Date(sello).getTime() : a.id;
    };
    return xs.slice().sort((a, b) => llegada(a) - llegada(b));
  };

  // VARIOS DÍAS DE UNA FILA (28-11-2026). Solo en los eventos: ahí no
  // hay preguntas por día (el seguro de Staff y el día extra son del
  // restaurante). Se puede elegir un día del evento, uno de los de antes
  // o después, o uno que ya tenga gente; los demás no tienen casilla.
  const seElige = (f: FilaSemana, d: string) =>
    f.quotationId !== null &&
    f.cargoId !== -1 &&
    !esCerrado(f) &&
    (f.diasDelEvento.has(d) ||
      !!f.diasConMas?.has(d) ||
      (f.necesita.get(d) || 0) > 0 ||
      enCasilla(f, d).length > 0);
  const diasDelArrastre = (a: {
    fila: FilaSemana;
    desde: string;
    hasta: string;
  }) => {
    const [x, y] = a.desde <= a.hasta ? [a.desde, a.hasta] : [a.hasta, a.desde];
    return dias.filter((d) => d >= x && d <= y && seElige(a.fila, d));
  };
  // Al soltar el mouse, donde sea: con dos o más días, una sola casilla.
  useEffect(() => {
    if (!arrastre) return;
    const soltar = () => {
      const elegidos = diasDelArrastre(arrastre);
      setArrastre(null);
      if (elegidos.length > 1) {
        setDiaAbierto(null);
        setCasilla({ dia: elegidos[0], fila: arrastre.fila, dias: elegidos });
      }
    };
    window.addEventListener("mouseup", soltar);
    return () => window.removeEventListener("mouseup", soltar);
  });
  const enArrastre = (f: FilaSemana, d: string) =>
    !!arrastre &&
    claveDeFila(arrastre.fila) === claveDeFila(f) &&
    diasDelArrastre(arrastre).includes(d);
  // Lo que cada casilla de evento escucha para el arrastre.
  const manejoDeArrastre = (f: FilaSemana, d: string) =>
    seElige(f, d)
      ? {
          onMouseDown: (e: React.MouseEvent) => {
            if (e.button !== 0) return;
            huboArrastre.current = false;
            setArrastre({ fila: f, desde: d, hasta: d });
          },
          onMouseEnter: () => {
            if (
              arrastre &&
              claveDeFila(arrastre.fila) === claveDeFila(f) &&
              arrastre.hasta !== d
            ) {
              huboArrastre.current = true;
              setArrastre({ ...arrastre, hasta: d });
            }
          },
        }
      : {};
  // Un clic que terminó un arrastre no abre la casilla de un solo día.
  const fueArrastre = () => {
    if (!huboArrastre.current) return false;
    huboArrastre.current = false;
    return true;
  };

  // Lo de un evento realizado o liquidado ya no se consigue: no suma en
  // «Faltan».
  const faltan = filas.reduce(
    (s, f) =>
      esRealizado(f) || esCerrado(f)
        ? s
        : s +
          dias.reduce(
            (t, d) =>
              t +
              Math.max(0, (f.necesita.get(d) || 0) - enCasilla(f, d).length),
            0,
          ),
    0,
  );
  const sinRepartir = filas.reduce((s, f) => s + f.sinRepartir, 0);

  const r0 = rotulo(domingo);
  const r6 = rotulo(hasta);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDomingo(sumarDias(domingo, -PASO_DE_LAS_FLECHAS))}
            aria-label="Semana anterior"
            className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold text-gray-900 min-w-[13rem] text-center">
            {r0.dia} {r0.num} {r0.mes} — {r6.dia} {r6.num} {r6.mes}
          </span>
          <button
            type="button"
            onClick={() => setDomingo(sumarDias(domingo, PASO_DE_LAS_FLECHAS))}
            aria-label="Semana siguiente"
            className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDomingo(domingoDe(hoyEnChile()))}
            className="ml-1 px-2 py-1 text-xs text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            hoy
          </button>
          {/* 2 semanas por defecto, o los próximos 30 días (09-11-2026). */}
          <div className="ml-2 inline-flex rounded-md border border-gray-300 overflow-hidden text-xs">
            {(
              [
                ["dos-semanas", "2 semanas"],
                ["treinta-dias", "30 días"],
              ] as const
            ).map(([v, texto]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVista(v)}
                aria-pressed={vista === v}
                className={`px-2 py-1 ${
                  vista === v
                    ? "bg-blue-50 text-blue-700 font-medium"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {faltan > 0 && (
            <span className="flex items-center gap-1.5 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
              <AlertTriangle className="w-4 h-4" />
              Faltan <strong>{faltan}</strong> por conseguir
            </span>
          )}
          <ConfirmacionesDePlanificacion
            personas={confirmaciones.personas}
            sinLink={confirmaciones.sinLink}
            preparar={confirmaciones.preparar}
            periodo={`${r0.dia} ${String(r0.num)} ${r0.mes} — ${r6.dia} ${String(r6.num)} ${r6.mes}`}
          />
        </div>
      </div>

      {sinRepartir > 0 && (
        <p className="text-xs text-amber-700">
          ⚠ Hay {sinRepartir} {sinRepartir === 1 ? "cupo" : "cupos"} sin día
          asignado en eventos de este mes: repártelos en la grilla de Personal
          del evento (Post-Venta → Gestión).
        </p>
      )}

      {
        <GrillaDeDias
          dias={dias}
          diasFijos={new Set(dias)}
          onQuitarDia={() => {}}
          columnaTitulo="Evento · cargo"
          // Más ancha que en Gestión: cada evento en una sola línea. Medido
          // en el laboratorio: con 20rem, «#473 · Cliente demo · jue 19 nov»
          // se partía por 2 px al lado de su «+ cargo».
          anchoTitulo="w-[22rem]"
          // LOS DÍAS SIEMPRE A LA VISTA (Felipe, 04-12-2026: «puede ser que
          // el scroll sea en los eventos»): la grilla se desplaza por dentro
          // y la fila de los días queda fija arriba, con la barra de semana
          // encima a la vista. El alto calza con la pantalla bajo la cabecera
          // y la barra de semana (medido en el lab a 1440×850: la grilla parte
          // a 301 px); nunca menos de 20rem en una pantalla chica.
          altoMaximo="max-h-[max(20rem,calc(100vh-21rem))] lg:max-h-[max(20rem,calc(100vh-17rem))]"
          // Sobre blanco y con el mes una sola vez.
          calendario
          resaltarDia={hoyEnChile()}
          diaElegido={diaAbierto ?? undefined}
          onDiaClick={(d) => {
            setCasilla(null);
            setDiaAbierto(diaAbierto === d ? null : d);
          }}
          filas={filas.map(
            (f): FilaGrillaDias => ({
              id: claveDeFila(f),
              // Tres secciones (09-11-2026): la de Staff lleva su «+ cargo»
              // en el título; cada evento, el suyo en su banda.
              seccion:
                f.quotationId === null
                  ? f.ocasional
                    ? {
                        titulo: "Personal Staff",
                        color: "violeta",
                        accion: (
                          // Botoncito lila pegado al título, como el «+ cargo»
                          // de cada evento (09-11-2026: con el título en
                          // pestaña, la caja ancha de antes desentonaba).
                          <div className="inline-flex items-center rounded-md border border-violet-300 bg-white px-2 py-0.5 text-xs font-normal normal-case hover:bg-violet-50">
                            <SelectorDeCargo
                              catalogo={catalogo}
                              yaVisibles={filas
                                .filter(
                                  (x) => x.quotationId === null && x.ocasional,
                                )
                                .map((x) => x.cargoId)}
                              onAgregar={(id) =>
                                setCargosPlanta((a) => [...a, id])
                              }
                              aspecto="texto"
                              claseTexto="text-violet-800"
                            />
                          </div>
                        ),
                      }
                    : SECCION_PLANTA
                  : SECCION_EVENTOS,
              grupo: f.quotationId === null ? undefined : f.evento,
              // MÁS COLOR (Felipe, 09-11-2026, maqueta aprobada): cada evento
              // con su color, su número y una barra sobre sus días.
              // Sin fecha y con personas (Felipe, 04-12-2026): la fecha
              // queda en el globo del nombre.
              grupoBarra: barraDelEvento(
                f,
                colorDeFila(f),
                puedeVerPostVenta,
                f.quotationId ? eventoPorId.get(f.quotationId) : undefined,
              ),
              grupoAccion:
                f.quotationId !== null && esCerrado(f) ? (
                  <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs font-normal normal-case text-gray-500">
                    {eventosCerrados.get(f.quotationId) === "pagado"
                      ? "Pagado"
                      : "Liquidado"}
                  </span>
                ) : f.quotationId !== null ? (
                  // El «+ cargo» como botoncito del color de su evento.
                  <div
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-normal normal-case ${colorDeFila(f).boton}`}
                  >
                    <SelectorDeCargo
                      catalogo={catalogo}
                      yaVisibles={filas
                        .filter((x) => x.quotationId === f.quotationId)
                        .map((x) => x.cargoId)}
                      onAgregar={(id) => sumarCargoAlEvento(f.quotationId!, id)}
                      aspecto="texto"
                      claseTexto={colorDeFila(f).texto}
                    />
                  </div>
                ) : undefined,
              titulo: (
                <>
                  {f.cargoId === -1 && f.quotationId !== null ? (
                    <span className="italic text-gray-400">{f.cargo}</span>
                  ) : (
                    f.cargo
                  )}
                  {/* Un cargo ocasional SIN NADIE se puede sacar de la
                    vista al toque (Felipe, 15-08). Con gente puesta la
                    ✕ no aparece: primero se saca a la gente. Igual el
                    que se le sumó a un evento con su «+ cargo». */}
                  {((f.ocasional && cargosPlanta.includes(f.cargoId)) ||
                    (f.quotationId !== null &&
                      (cargosDeEvento[f.quotationId] ?? []).includes(
                        f.cargoId,
                      ))) &&
                    !staff.some((a) => vaEnLaFila(a, f, catalogo)) && (
                      <button
                        type="button"
                        onClick={() =>
                          f.quotationId === null
                            ? setCargosPlanta((a) =>
                                a.filter((x) => x !== f.cargoId),
                              )
                            : setCargosDeEvento((c) => ({
                                ...c,
                                [f.quotationId!]: (
                                  c[f.quotationId!] ?? []
                                ).filter((x) => x !== f.cargoId),
                              }))
                        }
                        aria-label={`Quitar el cargo ${f.cargo}`}
                        title="Quitar este cargo de la vista"
                        className="ml-1.5 text-gray-300 hover:text-red-600 align-middle"
                      >
                        <X className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  {f.sinRepartir > 0 && (
                    <span
                      className="ml-2 text-[11px] text-amber-700"
                      title="Cupos sin día asignado: repártelos en la grilla del evento (Post-Venta → Gestión)"
                    >
                      +{f.sinRepartir} sin día
                    </span>
                  )}
                </>
              ),
              cantidadEn: (d) => f.necesita.get(d) || 0,
              onCambiar: () => {},
              // La celda de la sábana: tiene/necesita, ámbar donde falta,
              // verde donde está cubierto. Pincha y se abre la casilla.
              renderCelda: (d) => {
                // La fila vacía de Personal Staff solo sostiene su «+ cargo».
                if (f.cargoId === -1 && f.quotationId === null)
                  return <span className="text-gray-200"> </span>;
                const gente = enCasilla(f, d);
                const necesita = f.necesita.get(d) || 0;
                const tiene = gente.length;
                const abierta =
                  !!casilla &&
                  claveDeFila(casilla.fila) === claveDeFila(f) &&
                  (casilla.dias ? casilla.dias.includes(d) : casilla.dia === d);
                // Pintada de azul también mientras se arrastra por ella.
                const marcada = abierta || enArrastre(f, d);
                // UNA SOLA REGLA (Felipe, 15-08): verde solo si están
                // TODOS y todos confirmados. Dos nombres puestos que no
                // han confirmado no son un día resuelto — todavía te
                // pueden fallar.
                const porConfirmar = gente.filter(
                  (a) => a.status !== "confirmado",
                ).length;
                // Alguien avisó que no puede: rojo, hay que reemplazar.
                const noPuede = gente.some((a) => noPueden.has(a.id));
                const listo =
                  tiene >= necesita && necesita > 0 && porConfirmar === 0;
                // QUIÉN, QUÉ HORARIO Y CUÁNTO, SIN PINCHAR (Felipe,
                // 04-12-2026): el globo de la casa sobre toda casilla con
                // gente. Las vacías no llevan globo.
                const conGlobo = (
                  nodo: ReactNode,
                  sillas: number,
                  aviso?: string,
                ) => (
                  <ConGlobo
                    gente={gente}
                    necesita={sillas}
                    aviso={aviso}
                    noPueden={noPueden}
                  >
                    {nodo}
                  </ConGlobo>
                );
                // DÍA LIQUIDADO O PAGADO (doc 10 §19): achurado, se ve
                // cuántos hubo y no se abre (el motor igual lo rechaza).
                if (f.quotationId === null && diasCerrados.has(d)) {
                  if (tiene === 0) return <span />;
                  return conGlobo(
                    <div
                      style={{ backgroundImage: ACHURADO }}
                      className="w-full flex items-center justify-center px-2 py-1.5 rounded-md text-sm tabular-nums border border-gray-200 text-gray-500 cursor-not-allowed select-none"
                    >
                      {tiene}
                    </div>,
                    0,
                    diasCerrados.get(d) === "pagado"
                      ? "Día ya pagado en una nómina: no se puede cambiar"
                      : "Día liquidado: para cambiarlo, devuélvelo a Liquidación",
                  );
                }
                // El restaurante no tiene cuota: muestra cuántos van, o un
                // + para empezar a poner gente.
                if (f.quotationId === null)
                  return conGlobo(
                    <button
                      type="button"
                      onClick={() =>
                        setCasilla(abierta ? null : { dia: d, fila: f })
                      }
                      title={
                        // Con gente, lo dice el globo; vacía, cuántas sillas hay.
                        tiene === 0 && necesita > 0
                          ? `0 de ${String(necesita)}`
                          : undefined
                      }
                      className={`w-full flex items-center justify-center px-2 py-1.5 rounded-md text-sm tabular-nums transition-colors ${
                        abierta
                          ? "bg-blue-600 text-white"
                          : tiene === 0
                            ? // El «+» vacío en el color de su sección
                              // (09-11-2026): lila el Staff, azul la planta.
                              f.ocasional
                              ? "text-violet-300 hover:bg-violet-50 hover:text-violet-600"
                              : "text-blue-300 hover:bg-blue-50 hover:text-blue-600"
                            : // LA MISMA REGLA QUE ARRIBA (Felipe, 17-08):
                              // ámbar mientras alguien esté por confirmar,
                              // y recién con todos confirmados el color
                              // propio — LILA el refuerzo por día, AZUL la
                              // planta. Antes el Staff no distinguía nada.
                              noPuede
                              ? "bg-red-50 text-red-800 hover:bg-red-100"
                              : porConfirmar > 0
                                ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                                : f.ocasional
                                  ? "bg-violet-50 text-violet-800 hover:bg-violet-100"
                                  : "bg-blue-50 text-blue-800 hover:bg-blue-100"
                      }`}
                    >
                      {tiene > 0 ? tiene : "+"}
                    </button>,
                    necesita,
                  );
                // EVENTO LIQUIDADO O PAGADO (Felipe, 03-12-2026: «el evento
                // se liquida y se achura»): se ve lo que hubo, achurado, y no
                // se abre. Sin nada, en blanco: no hay «+». El realizado sin
                // liquidar sigue abierto y pregunta al abrir la casilla.
                if (esCerrado(f)) {
                  if (necesita === 0 && tiene === 0) return <span />;
                  const motivo =
                    eventosCerrados.get(f.quotationId!) === "pagado"
                      ? "Evento ya pagado en una nómina: no se puede cambiar"
                      : "Evento liquidado: para cambiarlo, devuélvelo a Liquidación";
                  return conGlobo(
                    <div
                      title={tiene > 0 ? undefined : motivo}
                      style={{ backgroundImage: ACHURADO }}
                      className="w-full flex items-center justify-center px-2 py-1.5 rounded-md text-sm tabular-nums border border-gray-200 text-gray-500 cursor-not-allowed select-none"
                    >
                      {necesita === 0
                        ? tiene
                        : `${String(tiene)}/${String(necesita)}`}
                    </div>,
                    0,
                    motivo,
                  );
                }
                // UN DÍA DEL EVENTO SIEMPRE SE PUEDE USAR, tenga o no
                // cupo asignado (Felipe, 15-08: "tampoco puedo agregarle
                // acá personal"). Antes, si el cupo había quedado "sin
                // día", la casilla era un punto muerto.
                const esDelEvento = f.diasDelEvento.has(d);
                // Y TAMBIÉN ANTES Y DESPUÉS (Felipe, 09-11-2026: "¿no
                // deberíamos poner más en todas las filas? así si llamé
                // gente antes vinculada a un evento se puede"): hasta 4
                // días antes y 4 después, el mismo tope que Gestión. Esa
                // gente queda en el evento y en su costo.
                const esDiaDeMas = !esDelEvento && !!f.diasConMas?.has(d);
                if (necesita === 0 && tiene === 0) {
                  // Fuera del evento, en blanco (09-11-2026: sin puntitos).
                  if (!esDelEvento && !esDiaDeMas) return <span />;
                  return (
                    <button
                      type="button"
                      {...manejoDeArrastre(f, d)}
                      onClick={() => {
                        if (fueArrastre()) return;
                        setDiaAbierto(null);
                        // Un evento sin cargos pregunta primero cuál.
                        if (f.cargoId === -1 && f.quotationId !== null) {
                          setCasilla(null);
                          setEligiendoCargo({
                            quotationId: f.quotationId,
                            dia: d,
                          });
                          return;
                        }
                        setCasilla(abierta ? null : { dia: d, fila: f });
                      }}
                      title={
                        esDelEvento
                          ? `Es día del evento — poner gente el ${d}`
                          : `Antes o después del evento — poner gente el ${d}`
                      }
                      // Recuadro ÁMBAR: es el día del evento y no hay
                      // nadie puesto. Salta a la vista sin leer nada
                      // (Felipe, 15-08). Un día antes o después lleva un «+»
                      // callado en el color del evento, y su cajita punteada
                      // aparece al pasar el mouse (09-11-2026: la hilera de
                      // cajitas pesaba más que lo importante).
                      className={`w-full flex items-center justify-center px-2 py-1.5 rounded-md text-sm border transition-colors select-none ${
                        marcada
                          ? "bg-blue-600 text-white border-blue-600"
                          : esDelEvento
                            ? "bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100"
                            : `border-dashed ${colorDeFila(f).mas}`
                      }`}
                    >
                      +
                    </button>
                  );
                }
                return conGlobo(
                  <button
                    type="button"
                    {...manejoDeArrastre(f, d)}
                    onClick={() => {
                      if (fueArrastre()) return;
                      setDiaAbierto(null);
                      setCasilla(abierta ? null : { dia: d, fila: f });
                    }}
                    title={
                      // Con gente, lo dice el globo; vacía, cuántas sillas hay.
                      tiene === 0 && necesita > 0
                        ? `0 de ${String(necesita)}`
                        : undefined
                    }
                    // Sin cupos que cubrir no hay contra qué comparar: se
                    // muestra solo cuánta gente hay, sin el "/0" que
                    // parecía un error.
                    className={`w-full flex items-center justify-center px-2 py-1.5 rounded-md text-sm tabular-nums transition-colors border select-none ${
                      marcada
                        ? "bg-blue-600 text-white border-blue-600"
                        : listo
                          ? `bg-emerald-50 text-emerald-800 hover:bg-emerald-100 ${
                              esDelEvento
                                ? "border-emerald-300"
                                : "border-transparent"
                            }`
                          : noPuede
                            ? "bg-red-50 text-red-800 border-red-300 hover:bg-red-100"
                            : // Todo lo que no está resuelto va ámbar: suave
                              // por dentro y el borde más fuerte.
                              "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                    }`}
                  >
                    {necesita === 0
                      ? tiene
                      : `${String(tiene)}/${String(necesita)}`}
                  </button>,
                  // Lo realizado no cuenta en «Faltan» (doc 10 §19).
                  esRealizado(f) ? 0 : necesita,
                );
              },
            }),
          )}
        />
      }

      {diaAbierto && (
        <ResumenDelDia
          dia={diaAbierto}
          eventos={eventos}
          staff={staff}
          companyId={companyId}
          cobertura={coberturaDelDia(diaAbierto)}
          onCerrar={() => setDiaAbierto(null)}
        />
      )}

      {eligiendoCargo &&
        (() => {
          const e = eventos.find((x) => x.id === eligiendoCargo.quotationId);
          if (!e) return null;
          return (
            <ElegirCargoDelEvento
              catalogo={catalogo}
              evento={rotuloEvento(e)}
              dia={eligiendoCargo.dia}
              onCerrar={() => setEligiendoCargo(null)}
              onElegir={(cargoId) => {
                const { dia } = eligiendoCargo;
                setEligiendoCargo(null);
                sumarCargoAlEvento(e.id, cargoId);
                setCasilla({
                  dia,
                  fila: {
                    quotationId: e.id,
                    evento: rotuloEvento(e),
                    cargoId,
                    cargo:
                      catalogo.find((r) => r.id === cargoId)?.name ??
                      "Sin cargo",
                    necesita: new Map(),
                    sinRepartir: 0,
                    diasDelEvento: diasDe(e),
                    diasConMas: diasConMas(e),
                  },
                });
              }}
            />
          );
        })()}

      {casilla &&
        (() => {
          // La fila VIVA: la de la sábana recién rearmada, con su
          // "necesita" al día (la recién creada por el seguro o por
          // «Elige el cargo» llega sola cuando aparece su primera silla).
          const fila =
            filas.find((f) => claveDeFila(f) === claveDeFila(casilla.fila)) ??
            casilla.fila;
          // Quiénes YA tienen jornada ese día en otra parte. Por día:
          // con varios días elegidos se pregunta por cada uno.
          const ocupadosDelDia = (d: string): ReadonlySet<number> =>
            new Set(
              staff
                .filter((a) => {
                  if (iso(a.day) !== d) return false;
                  // Los de ESTA casilla no cuentan: ya salen abajo. La
                  // casilla es evento + cargo, no solo el evento — si no,
                  // en la planta (null contra null) no se excluía a
                  // nadie y salían todos. Sin evento es cargo + banda
                  // (21-10-2026): el de planta del mismo cargo SÍ ocupa.
                  return !vaEnLaFila(a, fila, catalogo);
                })
                .map((a) => a.person_id)
                // Una silla vacía no ocupa a nadie.
                .filter((id): id is number => id != null),
            );
          // EL RESGUARDO DE LA #199 (doc 10 §19): un evento realizado y sin
          // liquidar se sigue corrigiendo, pero antes se pregunta. Con el sí,
          // la casilla se abre y el alta viaja con `confirmar_realizado`.
          if (
            fila.quotationId !== null &&
            esRealizado(fila) &&
            !confirmados.has(fila.quotationId)
          ) {
            const qid = fila.quotationId;
            return (
              <Modal
                titulo={fila.evento}
                onCerrar={() => setCasilla(null)}
                ancho="max-w-md"
              >
                <ConfirmInline
                  question="Este evento ya se realizó: ¿agregar igual?"
                  yesLabel="Sí, agregar"
                  tono="normal"
                  onYes={() => setConfirmados((c) => new Set(c).add(qid))}
                  onNo={() => setCasilla(null)}
                />
              </Modal>
            );
          }
          return (
            <CasillaAbierta
              key={`${claveDeFila(fila)}|${casilla.dia}|${(casilla.dias ?? []).join(",")}`}
              dia={casilla.dia}
              dias={dias}
              fila={fila}
              asignados={enCasilla(fila, casilla.dia)}
              noPueden={noPueden}
              personas={personas}
              onCerrar={() => setCasilla(null)}
              onPoner={(personId, eleccion) =>
                poner.mutate({
                  personId,
                  dia: casilla.dia,
                  fila,
                  eleccion,
                })
              }
              onSacar={(id) => sacar.mutate(id)}
              puestosVacios={
                casilla.dias && casilla.dias.length > 1
                  ? 0
                  : sillasVacias(fila, casilla.dia).length
              }
              onQuitarPuesto={() => {
                const silla = sillasVacias(fila, casilla.dia)[0];
                if (silla) quitarPuesto.mutate(silla.id);
              }}
              onCambiar={(id, cambios) => cambiar.mutate({ id, cambios })}
              ocupados={ocupadosDelDia(casilla.dia)}
              diasElegidos={casilla.dias}
              asignadosEn={(d) => enCasilla(fila, d)}
              ocupadosEn={ocupadosDelDia}
              diasDePlanta={diasDePlanta}
              diasEnEvento={diasEnEvento}
              todoElStaff={staff}
              todoElStaffCrudo={staffCrudo}
              onPonerEnDia={(personId, d, eleccion) =>
                poner.mutate({ personId, dia: d, fila, eleccion })
              }
              onSacarDelDia={(personId, d) => {
                const suya = staff.find(
                  (x) =>
                    x.person_id === personId &&
                    iso(x.day) === d &&
                    x.quotation_id === null,
                );
                if (suya) sacar.mutate(suya.id);
              }}
              eventosDelDia={(d) =>
                eventosDelDia(
                  eventos.filter((e) => !e.realizado),
                  d,
                )
              }
              onPonerEnEvento={(personId, d, quotationId) => {
                // EL SEGURO DE STAFF (09-11-2026): era para un evento. Va
                // a ese evento con el cargo de su fila, y la casilla salta
                // a la del evento: ahí se le pone el monto (el freno del
                // monto vive en la casilla).
                const e = eventos.find((x) => x.id === quotationId);
                if (!e) return;
                const filaEvento: FilaSemana = filas.find(
                  (x) =>
                    x.quotationId === quotationId && x.cargoId === fila.cargoId,
                ) ?? {
                  quotationId,
                  evento: rotuloEvento(e),
                  cargoId: fila.cargoId,
                  cargo: fila.cargo,
                  necesita: new Map(),
                  sinRepartir: 0,
                  diasDelEvento: diasDe(e),
                  diasConMas: diasConMas(e),
                };
                setCasilla({ dia: d, fila: filaEvento });
                poner.mutate({ personId, dia: d, fila: filaEvento });
              }}
            />
          );
        })()}
    </div>
  );
}

/** El horario de una asignación: en reposo, UNA línea de texto; los
 *  relojes solo se abren al pinchar el lápiz ("visualmente enredado",
 *  Felipe 15-08). */
function HorarioDelDia({
  asignacion: a,
  onCambiar,
}: {
  readonly asignacion: Asignacion;
  readonly onCambiar: (
    id: number,
    cambios: Parameters<typeof updateStaff>[1],
  ) => void;
}) {
  // SIEMPRE EDITABLE (Felipe, 28-11-2026: «¿se puede dejar siempre
  // como editable, sin la necesidad del lápiz?»). Antes se veía el
  // resumen con un lápiz que abría estas mismas cajas con «Listo».
  const horas = horasTrabajadas(a.starts_at, a.ends_at, a.break_minutes);
  const TOPE_INFORMATIVO = 12;

  return (
    <div className="flex items-center gap-2 flex-wrap text-xs text-gray-600">
      <HoraInput
        value={a.starts_at}
        onChange={(v) => onCambiar(a.id, { starts_at: v })}
        compacta
        aria-label={`Entrada de ${a.people?.name}`}
      />
      <span className="text-gray-400">a</span>
      <HoraInput
        value={a.ends_at}
        onChange={(v) => onCambiar(a.id, { ends_at: v })}
        compacta
        aria-label={`Salida de ${a.people?.name}`}
      />
      <span className="text-gray-400">· colación</span>
      <SelectorColacion
        value={a.break_minutes}
        onChange={(min) => onCambiar(a.id, { break_minutes: min })}
      />
      {horas !== null && (
        <span
          className={`ml-auto tabular-nums font-medium ${
            horas > TOPE_INFORMATIVO ? "text-amber-700" : "text-gray-700"
          }`}
          title={
            horas > TOPE_INFORMATIVO
              ? `Más de ${TOPE_INFORMATIVO} horas — está bien si así se pactó; a veces convienen dos turnos`
              : "Horas trabajadas, con la colación descontada"
          }
        >
          {formatoHoras(horas)}
          {horas > TOPE_INFORMATIVO && " ⚠"}
        </span>
      )}
    </div>
  );
}

/** La casilla abierta: quiénes van ese día, en ese cargo, en ese evento. */
function CasillaAbierta({
  noPueden,
  dia,
  dias,
  fila,
  asignados,
  personas,
  onCerrar,
  onPoner,
  onSacar,
  onCambiar,
  ocupados,
  diasDePlanta,
  diasEnEvento,
  todoElStaff,
  todoElStaffCrudo,
  onPonerEnDia,
  onSacarDelDia,
  eventosDelDia,
  onPonerEnEvento,
  diasElegidos,
  asignadosEn,
  ocupadosEn,
  puestosVacios,
  onQuitarPuesto,
}: {
  /** Las jornadas en que avisaron que no pueden (doc 10 §27). */
  readonly noPueden: ReadonlySet<number>;
  /** Las sillas vacías de este día (el «Faltan»): se pueden quitar de a
   *  una (30-11-2026). Con varios días elegidos no se ofrece. */
  readonly puestosVacios: number;
  readonly onQuitarPuesto: () => void;
  readonly dia: string;
  /** Varios días elegidos arrastrando por la fila (28-11-2026): lo que
   *  se pone, se cambia o se saca acá va a todos ellos. */
  readonly diasElegidos?: readonly string[];
  readonly asignadosEn: (dia: string) => Asignacion[];
  readonly ocupadosEn: (dia: string) => ReadonlySet<number>;
  /** Los eventos que tienen ese día entre sus fechas: los que nombra el
   *  seguro de Staff (09-11-2026). */
  readonly eventosDelDia: (dia: string) => readonly EventoDeLaPregunta[];
  /** El seguro respondió «Para la #N»: la persona va a ese evento. */
  readonly onPonerEnEvento: (
    personId: number,
    dia: string,
    quotationId: string,
  ) => void;
  /** El rango visible de la sábana, para mover a otro día. */
  readonly dias: readonly string[];
  readonly fila: FilaSemana;
  readonly asignados: Asignacion[];
  readonly personas: readonly Persona[];
  readonly onCerrar: () => void;
  readonly onPoner: (personId: number, eleccion?: EleccionDiaExtra) => void;
  readonly onSacar: (id: number) => void;
  readonly onCambiar: (
    id: number,
    cambios: Parameters<typeof updateStaff>[1],
  ) => void;
  /** Los días del mes en que esa persona ya viene de planta. */
  /** Quiénes YA tienen jornada ese día en otra parte (su planta, u
   *  otro evento). No se ofrecen: ya están ocupados. */
  readonly ocupados: ReadonlySet<number>;
  readonly diasDePlanta: (personId: number) => ReadonlySet<string>;
  /** Los días del mes en que esa persona está en un evento. */
  readonly diasEnEvento: (personId: number) => ReadonlySet<string>;
  /** Todas las jornadas del rango, para que el mini calendario muestre
   *  cargo, horas y estado de cada día de la persona. */
  readonly todoElStaff: readonly Asignacion[];
  /** Las jornadas SIN filtro de pantalla: para sumar horas de semana
   *  igual que la ficha (la planta en eventos también cuenta). */
  readonly todoElStaffCrudo: readonly Asignacion[];
  readonly onPonerEnDia: (
    personId: number,
    dia: string,
    eleccion?: EleccionDiaExtra,
  ) => void;
  readonly onSacarDelDia: (personId: number, dia: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [moviendo, setMoviendo] = useState<number | null>(null);
  // La pregunta del día extra abierta (a quién y qué día), si hay una.
  const [pregunta, setPregunta] = useState<{
    personId: number;
    dia: string;
  } | null>(null);
  // EL SEGURO DE STAFF (Felipe, 09-11-2026): al poner a alguien en
  // Personal Staff un día con evento, primero se pregunta si va para un
  // evento. A quién y qué día, si está abierto.
  const [seguro, setSeguro] = useState<{
    personId: number;
    dia: string;
  } | null>(null);
  const esStaff = fila.quotationId === null && !!fila.ocasional;
  // EL FRENO DEL MONTO (Felipe, 04-09: "no debería dejarme salir del
  // modal sin que coloque un monto... ¿podría vibrar la cajita?" — y
  // al probarlo pidió que fuera SIN salida). Mientras haya un
  // freelance sin monto, la casilla no se cierra: cada intento hace
  // vibrar la cajita, y el aviso explica la primera vez. Las salidas
  // legítimas son ponerle el monto — o sacarlo con el basurero si al
  // final no va.
  const [vibrando, setVibrando] = useState(false);
  const [avisado, setAvisado] = useState(false);
  // MIENTRAS SE GUARDA, LA CASILLA QUEDA GRIS (Felipe, 16-09: "quizás
  // debería quedar como en gris todo mientras carga, que solo funcione
  // el botón cerrar, y que diga cargando"). Una fila con id negativo es
  // la provisoria que `poner` pintó al instante; el servidor puede
  // tardar segundos en confirmarla (medido: 2 a 4 s con Supabase
  // lento). Hasta que vuelva, nada se toca: ni montos, ni horarios, ni
  // poner a otro (evita el doble clic que choca con "ya está puesta ese
  // día"). Solo cerrar, sin el freno del monto: la fila aún no es real.
  // VARIOS DÍAS (28-11-2026). La lista muestra a la gente del primero;
  // cada cambio a una persona viaja a sus jornadas de los demás días
  // elegidos en esta misma fila. Solo en los eventos (ahí no hay
  // preguntas por día).
  const variosDias =
    diasElegidos && diasElegidos.length > 1 ? diasElegidos : null;
  const todasLasDeLosDias = variosDias
    ? variosDias.flatMap((d) => asignadosEn(d))
    : asignados;
  // La lista: cada persona una vez, con su jornada del primer día en
  // que aparece (la que está solo el jueves también se ve).
  const enLista = variosDias
    ? todasLasDeLosDias.filter(
        (a, i, xs) =>
          a.person_id == null ||
          xs.findIndex((x) => x.person_id === a.person_id) === i,
      )
    : asignados;
  const suyasEnLosDias = (a: Asignacion) =>
    variosDias && a.person_id != null
      ? todasLasDeLosDias.filter((x) => x.person_id === a.person_id)
      : [a];
  const cambiarEnLosDias = (
    id: number,
    cambios: Parameters<typeof updateStaff>[1],
  ) => {
    const a = todasLasDeLosDias.find((x) => x.id === id);
    const suyas = a ? suyasEnLosDias(a) : [];
    if (suyas.length === 0) {
      onCambiar(id, cambios);
      return;
    }
    for (const x of suyas) if (x.id > 0) onCambiar(x.id, cambios);
  };
  const sacarDeLosDias = (a: Asignacion) => {
    for (const x of suyasEnLosDias(a)) if (x.id > 0) onSacar(x.id);
  };
  const guardando = todasLasDeLosDias.some((a) => a.id < 0);
  const intentarCerrar = () => {
    if (guardando) {
      onCerrar();
      return;
    }
    const sinMonto = todasLasDeLosDias.some(
      (x) => x.kind === "freelance" && !x.amount && x.person_id != null,
    );
    if (sinMonto) {
      setVibrando(true);
      setTimeout(() => setVibrando(false), 1400);
      if (!avisado) {
        setAvisado(true);
        toast.warn(
          "Ese día freelance necesita su monto para salir. " +
            "Pónselo — o sácalo de la casilla si al final no va.",
        );
      }
      return;
    }
    onCerrar();
  };
  const r = rotulo(dia);
  const necesita = fila.necesita.get(dia) || 0;
  const puestos = new Set(asignados.map((a) => a.person_id));

  // Los bloqueados y los no disponibles no se ofrecen — pero no se borran:
  // siguen en la libreta, y en la nómina si se les debe.
  // EN SECCIONES, como los menús variables (Felipe, 15-08): la planta
  // arriba y el staff abajo. Con la sección puesta, repetir "planta" en
  // cada línea sobra — y el RUT acá no ayuda a decidir a quién poner.
  // EN LA PLANTA SOLO SU PROPIA GENTE Y SU PROPIO CARGO (Felipe,
  // 15-08): esa sección administra la jornada del equipo fijo, no es
  // para traer gente. Sin esto se podía tomar a una cocinera y meterla
  // en "Personal aseo", donde quedaba con el color de la planta y
  // escondida dentro de su formato, como si fuera su jornada normal.
  // Para traer a alguien está la sección de Personal Staff.
  const soloPlantaDeEsteCargo = fila.quotationId === null && !fila.ocasional;

  // LA LISTA ES SOLO DE DISPONIBLES (Felipe, 18-08): "si el de planta
  // tiene turno no debería mostrármelo, y si viene como staff tampoco".
  // Ocupado ese día —en el restaurante, en otro evento o ya en esta
  // casilla— no aparece. En un EVENTO, la planta con turno de
  // restaurante está ocupada aunque su fila no se haya proyectado
  // todavía: se mira su semana laboral, no solo las filas que hay.
  // SALVO EL DÍA QUE LE QUITARON (Felipe, 10-12-2026, doc 10 §26): manda
  // su calendario de planta. Sin jornada ese día está libre, y entra al
  // evento como freelance.
  const esEvento = fila.quotationId !== null;
  const conTurnoEl = (p: Persona, d: string) =>
    p.default_kind === "planta" &&
    !esDiaLibre(p, d) &&
    !tieneElDiaQuitado(todoElStaffCrudo, p.id, d);
  const conTurnoDeRestaurante = (p: Persona) => conTurnoEl(p, dia);
  // Con varios días: libre en TODOS ellos (en ninguno ocupada ni con
  // turno de restaurante). La que ya está en algunos de esos días se
  // ofrece igual: al ponerla se completan los que le faltan.
  const estaElDia = (personId: number, d: string) =>
    asignadosEn(d).some((x) => x.person_id === personId);
  const sePuedeOfrecer = (p: Persona) => {
    if (!variosDias)
      return (
        !puestos.has(p.id) &&
        !ocupados.has(p.id) &&
        !(esEvento && conTurnoDeRestaurante(p))
      );
    return (
      !variosDias.every((d) => estaElDia(p.id, d)) &&
      variosDias.every((d) => !ocupadosEn(d).has(p.id) && !conTurnoEl(p, d))
    );
  };

  const disponibles: SelectOption[] = personas
    .filter(
      (p) =>
        p.status === "activa" &&
        sePuedeOfrecer(p) &&
        (!soloPlantaDeEsteCargo ||
          (p.default_kind === "planta" &&
            (p.default_role_id ?? 0) === fila.cargoId)),
    )
    .map((p) => ({
      value: String(p.id),
      label: p.name,
      group:
        p.default_kind === "planta" ? "Personal de planta" : "Personal Staff",
      hint: p.management_resources?.name,
      // El buscador también mira el cargo (Felipe, 28-11-2026): escribir
      // «aseo» o «garzón» trae a todos los de ese cargo, de planta y
      // staff. El agregador no busca en el apunte gris (ahí suele ir un
      // precio), por eso el cargo va también como texto de búsqueda.
      buscar: p.management_resources?.name,
      // En el RESTAURANTE, poner a alguien en su día libre se puede pero
      // a sabiendas (a veces se le paga aparte). En un evento no hace
      // falta el chip: la planta que aparece está libre por definición.
      chip:
        !esEvento && esDiaLibre(p, dia)
          ? { texto: "libre este día", clases: "bg-amber-100 text-amber-800" }
          : undefined,
    }))
    .sort((a, b) => {
      if (a.group !== b.group) return a.group === "Personal de planta" ? -1 : 1;
      return a.label.localeCompare(b.label);
    });

  // Poner a alguien en un día (el de la casilla o uno del mini
  // calendario). En Personal Staff, si ese día hay evento, primero el
  // seguro; después, como siempre: la pregunta del día extra si es un
  // planta en un día que no le toca.
  const seguirPoniendo = (personId: number, d: string) => {
    const p = personas.find((x) => x.id === personId);
    // También se pregunta cuando vuelve a un día suyo y la semana queda
    // con un día de más (doc 10 §26): eso decide cómo se le paga.
    if (
      !esEvento &&
      (esDiaExtra(p, d, fila.cargoId || null) ||
        semanaConUnDiaDeMas(p, d, todoElStaffCrudo))
    ) {
      setPregunta({ personId, dia: d });
    } else if (d === dia) {
      onPoner(personId);
    } else {
      onPonerEnDia(personId, d);
    }
  };
  const intentarPoner = (personId: number, d: string) => {
    if (esStaff && eventosDelDia(d).length > 0) {
      setSeguro({ personId, dia: d });
      return;
    }
    seguirPoniendo(personId, d);
  };

  return (
    <Modal
      titulo={
        variosDias
          ? (() => {
              const u = rotulo(variosDias[variosDias.length - 1]);
              return `${fila.cargo} · ${r.dia} ${String(r.num)} ${r.mes} al ${u.dia} ${String(u.num)} ${u.mes} · ${String(variosDias.length)} días`;
            })()
          : `${fila.cargo} · ${r.dia} ${String(r.num)} de ${r.mes}`
      }
      subtitulo={
        <>
          {fila.evento}
          <span className="mx-1 text-gray-300">·</span>
          {variosDias
            ? `lo que hagas aquí va a los ${String(variosDias.length)} días`
            : fila.quotationId === null
              ? `${String(asignados.length)} en el día`
              : `${String(asignados.length)} de ${String(necesita)}`}
        </>
      }
      ancho="max-w-3xl"
      bloquearEscape={abierto || pregunta !== null || seguro !== null}
      sinTope
      onCerrar={intentarCerrar}
    >
      <div className="space-y-3">
        {/* LA CASILLA NO BAILA (Felipe, 28-11-2026: «como que baila el
          modal, no es solo que se pone gris»). Antes, mientras se
          guardaba, aparecía un aviso arriba, todo quedaba gris y la fila
          nueva nacía chica y después crecía. Ahora la fila nueva nace de
          su tamaño final, con «guardando…» y sus controles quietos hasta
          que el servidor la confirma; lo demás sigue funcionando. */}
        <div aria-busy={guardando} className="space-y-3">
          {/* QUITAR UN PUESTO (30-11-2026): lo que falta es una silla vacía
          de Gestión; si al final no se necesita, se quita acá de a una. */}
          {puestosVacios > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
              <span className="text-amber-800">
                {puestosVacios === 1
                  ? "Falta 1 por conseguir"
                  : `Faltan ${String(puestosVacios)} por conseguir`}
              </span>
              <button
                type="button"
                onClick={onQuitarPuesto}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-xs text-amber-800 hover:bg-amber-100"
              >
                <X className="w-3.5 h-3.5" />
                Quitar un puesto
              </button>
            </div>
          )}

          {enLista.length > 0 && (
            <ul className="space-y-1.5">
              {enLista.map((a) => (
                <li
                  key={a.id}
                  className="bg-white border border-gray-200 rounded-lg px-3 py-2"
                >
                  {/* La fila que se está guardando (id negativo) es la misma
                fila, con sus controles apagados: no hay nada que mandar
                al servidor hasta que exista. */}
                  {/* La jornada pagada como anticipo queda quieta (doc 10 §18). */}
                  <fieldset
                    disabled={a.id < 0 || a.payroll_id != null}
                    className="space-y-1.5 min-w-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-gray-900">
                        {a.people?.name ?? "—"}
                      </span>
                      {a.payroll_id != null && (
                        <span
                          className="text-xs px-2 py-0.5 rounded-full bg-violet-100 text-violet-800"
                          title="Su jornada ya se pagó como anticipo: horario y monto quedan fijos"
                        >
                          anticipo
                        </span>
                      )}
                      {/* El tipo es una ETIQUETA, no un botón (Felipe, 15-08:
                  "tampoco se nota que se puede cambiar"). Lo que sí se
                  toca es el monto, que ahora está SIEMPRE — así se le
                  puede pagar un día suelto a alguien de planta sin
                  cambiarle el tipo. */}
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${chipTipoPersona(a.kind)}`}
                      >
                        {etiquetaTipoPersona(a.kind)}
                      </span>
                      {a.id < 0 && (
                        <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          guardando…
                        </span>
                      )}
                      {variosDias &&
                        suyasEnLosDias(a).length < variosDias.length && (
                          <span className="text-xs text-amber-700">
                            en {suyasEnLosDias(a).length} de {variosDias.length}{" "}
                            días
                          </span>
                        )}
                      <span className="flex-1" />
                      {/* LA PLANTA NO LLEVA MONTO EN SU JORNADA (Felipe,
                  15-08): su sueldo ya la cubre. La caja aparece solo
                  donde el día SÍ se paga —el staff, y el planta que
                  viene a un evento, que ese día entra como freelance. */}
                      {a.kind === "planta" ? (
                        <span className="w-24" />
                      ) : (
                        <div
                          className={`w-24 relative ${
                            vibrando && !a.amount ? "animate-vibrar" : ""
                          }`}
                        >
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm text-gray-400 pointer-events-none">
                            $
                          </span>
                          <NumberInput
                            value={a.amount ?? undefined}
                            onChange={(v: number | undefined) =>
                              cambiarEnLosDias(a.id, { amount: v ?? null })
                            }
                            placeholder="0"
                            aria-label={`Monto del día de ${a.people?.name ?? "la persona"}`}
                            className={`w-full border rounded-lg pl-5 pr-2 py-1 text-sm text-right ${
                              !a.amount
                                ? "border-amber-400 bg-amber-50"
                                : "border-gray-300"
                            }`}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          // Sin monto no se confirma: el backend lo rechaza
                          // igual, pero acá se dice antes de intentarlo.
                          if (
                            a.status !== "confirmado" &&
                            a.kind !== "planta" &&
                            !a.amount
                          ) {
                            toast.warn(
                              "Ponle el monto del día antes de confirmarla.",
                            );
                            return;
                          }
                          cambiarEnLosDias(a.id, {
                            status:
                              a.status === "confirmado"
                                ? "por_confirmar"
                                : "confirmado",
                          });
                        }}
                        className={`text-xs px-2 py-1 rounded ${
                          a.status === "confirmado"
                            ? "text-emerald-700 hover:bg-emerald-50"
                            : noPueden.has(a.id)
                              ? "text-red-700 font-semibold hover:bg-red-50"
                              : "text-amber-700 hover:bg-amber-50"
                        }`}
                      >
                        {a.status === "confirmado" ? (
                          <span className="inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> confirmada
                          </span>
                        ) : noPueden.has(a.id) ? (
                          "no puede"
                        ) : (
                          "por confirmar"
                        )}
                      </button>
                      {/* EL MINI CALENDARIO: en la PLANTA se marca y se mueve
                  (15-08). En un EVENTO se abre de SOLO LECTURA (Felipe,
                  17-08: "tampoco puedo ver su calendario desde la
                  sección eventos") — se ve en qué anda la persona ese
                  mes, pero los días de evento se cambian en la
                  planificación del evento, como se acordó el 15-08. */}
                      {a.person_id != null && (
                        <button
                          type="button"
                          onClick={() =>
                            setMoviendo(moviendo === a.id ? null : a.id)
                          }
                          title={
                            fila.quotationId === null
                              ? "Marcar en qué días viene"
                              : "Ver en qué anda ese mes"
                          }
                          aria-label={`Días de ${a.people?.name ?? "la persona"}`}
                          className={`p-1 rounded ${
                            moviendo === a.id
                              ? "text-blue-700 bg-blue-50"
                              : "text-gray-400 hover:text-blue-700 hover:bg-blue-50"
                          }`}
                        >
                          <CalendarDays className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => sacarDeLosDias(a)}
                        aria-label={`Sacar a ${a.people?.name}`}
                        className="p-1 text-gray-300 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* MOVER DE DÍA (Felipe, 15-08: "pasa mucho que cambiamos
                días para adecuarnos al trabajo"): se elige el día nuevo
                del rango visible y la asignación se muda con su horario
                y todo. Si allá ya estaba, el backend lo dice y no pasa
                nada. Los libres de la persona salen en ámbar. */}
                    {moviendo === a.id && a.person_id != null && (
                      <MiniCalendario
                        dias={dias}
                        persona={
                          personas.find((p) => p.id === a.person_id) ?? null
                        }
                        diasQueViene={diasDePlanta(a.person_id)}
                        asignaciones={todoElStaff.filter(
                          (s) => s.person_id === a.person_id,
                        )}
                        jornadasParaHoras={todoElStaffCrudo.filter(
                          (s) => s.person_id === a.person_id,
                        )}
                        diasEnEvento={diasEnEvento(a.person_id)}
                        soloLectura={fila.quotationId !== null}
                        onMarcar={(d) => intentarPoner(a.person_id!, d)}
                        onDesmarcar={(d) => onSacarDelDia(a.person_id!, d)}
                        onCerrar={() => setMoviendo(null)}
                      />
                    )}

                    {/* El horario del DÍA (etapa 4): editable para todos — planta
                y freelance — porque cuando el cliente parte antes, se
                conversa y se ajusta. La colación se descuenta (30 min o
                1 h) y las horas se calculan solas. El tope es INFORMATIVO:
                un freelance de 12 horas está bien pagado; el aviso sirve
                para pensar si convenían dos turnos. */}
                    <HorarioDelDia
                      asignacion={a}
                      onCambiar={cambiarEnLosDias}
                    />
                    {/* La advertencia de horas, donde se asignan las horas
                (capítulo 11): solo jornadas de planta — en un evento lo
                planificado siempre es freelance, así que acá solo puede
                aparecer en la fila del restaurante. */}
                    {a.kind === "planta" &&
                      a.person_id != null &&
                      (() => {
                        const p = personas.find((x) => x.id === a.person_id);
                        return p ? (
                          <AdvertenciaHorasSemana
                            persona={p}
                            dia={dia}
                            jornadas={todoElStaffCrudo.filter(
                              (s) => s.person_id === a.person_id,
                            )}
                          />
                        ) : null;
                      })()}
                  </fieldset>
                </li>
              ))}
            </ul>
          )}

          {/* El buscador va ABAJO (Felipe, 15-08): arriba la gente que ya
          está, para que la lista desplegada no la tape. */}
          <AgregadorDeItems
            opciones={disponibles}
            onAgregar={(v) => {
              const personId = Number(v);
              if (!variosDias) {
                intentarPoner(personId, dia);
                return;
              }
              // A cada día elegido que todavía no la tenga.
              for (const d of variosDias)
                if (!estaElDia(personId, d)) intentarPoner(personId, d);
            }}
            abierto={abierto}
            onAbiertoChange={setAbierto}
            placeholder={
              disponibles.length === 0
                ? variosDias
                  ? "Nadie libre en todos esos días"
                  : "Nadie disponible ese día"
                : soloPlantaDeEsteCargo
                  ? `Traer a alguien de planta de ${fila.cargo}…`
                  : "Buscar y poner a alguien…"
            }
          />
          {esEvento && disponibles.length === 0 && (
            <p className="text-xs text-amber-700">
              {variosDias
                ? "Nadie está libre en todos esos días. Elige menos días, o pon a cada uno en su día."
                : "Todos están ocupados ese día: en el staff, en otro evento o ya en esta casilla. Solo se ofrece gente disponible."}
            </p>
          )}

          <p className="text-xs text-gray-500">
            {soloPlantaDeEsteCargo ? (
              <>
                Acá se administra la <strong>jornada de la planta</strong>: su
                horario y en qué días viene. Para traer a alguien de fuera —o a
                un planta en otro cargo— está <strong>Personal Staff</strong>.
              </>
            ) : (
              <>
                El tipo y el monto son{" "}
                <strong>
                  {variosDias
                    ? `de estos ${String(variosDias.length)} días`
                    : "de este día"}
                </strong>
                : cambiarlos acá no toca la ficha de la persona. Un planta que
                viene a un evento se marca freelance y esa jornada sí se paga.
              </>
            )}
          </p>

          {pregunta &&
            (() => {
              const p = personas.find((x) => x.id === pregunta.personId);
              if (!p) return null;
              return (
                <PreguntaDiaExtra
                  persona={p}
                  dia={pregunta.dia}
                  diaDeMas={!esDiaExtra(p, pregunta.dia, fila.cargoId || null)}
                  onCerrar={() => setPregunta(null)}
                  onElegir={(eleccion) => {
                    setPregunta(null);
                    onPonerEnDia(pregunta.personId, pregunta.dia, eleccion);
                  }}
                />
              );
            })()}

          {seguro &&
            (() => {
              const p = personas.find((x) => x.id === seguro.personId);
              if (!p) return null;
              return (
                <PreguntaDelEvento
                  persona={p}
                  cargo={fila.cargo}
                  dia={seguro.dia}
                  eventos={eventosDelDia(seguro.dia)}
                  onCerrar={() => setSeguro(null)}
                  onEvento={(quotationId) => {
                    setSeguro(null);
                    onPonerEnEvento(seguro.personId, seguro.dia, quotationId);
                  }}
                  onStaff={() => {
                    setSeguro(null);
                    seguirPoniendo(seguro.personId, seguro.dia);
                  }}
                />
              );
            })()}
        </div>
      </div>
    </Modal>
  );
}
