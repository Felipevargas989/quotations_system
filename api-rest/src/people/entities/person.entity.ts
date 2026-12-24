import { Company } from 'src/companies/entities/company.entity';
import type { TurnoRotativo } from '../utils/dia-libre';
import type { CambioDeTipo } from '../utils/tipo-vigente';

/** Los cuatro tipos de cuenta que existen en Chile.
 *  `cuenta_rut` es en realidad una cuenta vista: se guarda aparte solo
 *  porque su número se llena solo (el RUT sin el dígito verificador). */
export type TipoCuenta = 'cuenta_rut' | 'corriente' | 'vista' | 'ahorro';

/** Planta cobra sueldo aparte; freelance cobra por jornada.
 *  Es un valor POR DEFECTO: se puede cambiar en cada día trabajado. */
export type TipoPersona = 'planta' | 'freelance';

/** `bloqueada` es una decisión ("no llamar más") y exige motivo escrito.
 *  `no_disponible` NO es una mala nota: alguien puede ser excelente y
 *  haberse ido a estudiar. */
export type EstadoPersona = 'activa' | 'no_disponible' | 'bloqueada';

export class Person {
  id: number;
  company_id: Company['id'];

  name: string;
  /** Forma limpia: sin puntos, con guion, K mayúscula. */
  rut?: string | null;
  phone?: string | null;
  email?: string | null;

  /** Código de institución de la CMF, 3 dígitos con ceros: '012'. */
  bank_code?: string | null;
  account_type?: TipoCuenta | null;
  /** TEXTO, nunca número: hay cuentas que parten en cero. */
  account_number?: string | null;

  default_role_id?: number | null;
  default_kind: TipoPersona;
  /** El horario habitual: se usa al asignarla si el día no dice otro. */
  default_starts_at?: string | null;
  default_ends_at?: string | null;
  default_break_minutes?: number | null;
  /** Días libres semanales (0=domingo..6=sábado). La carga automática de
   *  planta se los salta. */
  days_off?: number[] | null;
  /** El turno rotativo (doc 10 §24): dentro de desde..hasta manda el
   *  ciclo «trabaja N, descansa M»; fuera, los días fijos. */
  turno_rotativo?: TurnoRotativo | null;
  /** El horario habitual POR DÍA DE LA SEMANA (15-08): el sábado no se
   *  entra a la misma hora que el lunes. Clave "0".."6". Sin entrada
   *  para un día, se usa el horario único de la ficha. */
  weekly_schedule?: Record<
    string,
    { in?: string; out?: string; break?: number }
  > | null;

  status: EstadoPersona;
  blocked_reason?: string | null;
  notes?: string | null;

  created_at: Date;
  updated_at: Date;

  /** Los cambios de tipo con su «desde» (doc 10 §12). Al leer, el motor
   *  deja `default_kind` en el tipo que rige hoy. */
  historial_tipo?: CambioDeTipo[];
}

/**
 * UN CARGO.
 *
 * Vive en `management_resources` con type='personal' — la misma tabla que
 * usa Recursos. Eran dos listas hasta el 14-08 y se fusionaron.
 *
 * Un cargo NO lleva precio (Felipe, 17-08: "si eso lo asignaremos día a
 * día, caso a caso"). El monto vive en cada silla del evento. Las
 * columnas de precio siguen en la tabla porque la comparten los
 * arriendos; Personal no las lee ni las escribe.
 *
 * Lo que decide si una jornada cuesta plata es si LA PERSONA es planta o
 * freelance ese día — atributo de la persona, no del cargo. Por eso
 * TODOS los cargos aparecen en todas partes.
 */
export class Cargo {
  id: number;
  company_id: Company['id'];
  name: string;
  type: string;
  is_active: boolean;
  created_at: Date;
}

/**
 * UNA PERSONA TRABAJANDO UN DÍA DE UN EVENTO.
 *
 * Es el equivalente de la hoja "trabajadores" del Excel: una fila por
 * persona y por día. La nómina, el detalle del garzón y el costo real son
 * VISTAS de esta tabla — no guardan nada propio.
 *
 * `role_id` y `kind` se guardan acá porque son valores DEL DÍA: Camila
 * Ganga fue Recepción el 2 de agosto y Garzón el 6; Camila Carvajal, de
 * planta, cobró jornada el día que trabajó en su día libre.
 */
export class EventStaff {
  id: number;
  company_id: Company['id'];
  quotation_id: string;
  person_id: number;

  day: string;
  role_id: number | null;
  kind: TipoPersona;

  starts_at: string | null;
  ends_at: string | null;
  break_minutes: number | null;

  status: 'confirmado' | 'por_confirmar';
  /** La jornada de ese día. NULL en planta: no cuesta un peso extra. */
  amount: number | null;
  notes: string | null;

  /** Propina del día ya repartida, al peso. NULL = sin repartir. */
  tip_amount: number | null;
  /** Esa persona NO lleva propina ese día: el reparto se la salta.
   *  Su jornada se paga igual. */
  no_tip: boolean;
  tip_pool_id: number | null;
  /** LA FOTO DE LO PAGADO (migración 213): lo que se pagó al sellar la
   *  fila en su nómina. La nómina suma esto, no amount / tip_amount. */
  monto_pagado?: number | null;
  propina_pagada?: number | null;
  /** true = la foto se rellenó con el valor del día de la 213. */
  foto_reconstruida?: boolean;
  /** Fila creada por el reparto del día de restaurante para alguien
   *  que vino a un evento: solo carga su propina del día (migración
   *  88). Sin pago; no aparece en planificación ni calendario. */
  solo_propina: boolean;
  /** Cambio de día hecho a mano en el calendario de la persona
   *  (migración 89): 'trabaja' = día agregado (la proyección no lo
   *  borra); 'descansa' = día quitado (no se recrea ni se muestra). */
  ajuste: 'trabaja' | 'descansa' | null;
  /** Cuándo se sentó a la persona (migración 90): las casillas ordenan
   *  por esto — lista de agregado, el nuevo al final. */
  puesto_en: string | null;
  /** En qué nómina cayó cada cosa. NULL = pendiente — no hay que
   *  acordarse de nada (regla de la casa: la nómina es un selector). */
  payroll_id: number | null;
  tip_payroll_id: number | null;

  created_at: Date;
  updated_at: Date;
}

/** El ciclo de la ficha de un evento: armando → confirmado →
 *  trabajado → cerrada. El paso "trabajado" es el que hoy no existe
 *  y la razón de que el Excel no sepa a quién se le debe. */
export class StaffSheet {
  id: number;
  company_id: Company['id'];
  quotation_id: string;
  status: 'armando' | 'confirmado' | 'trabajado' | 'cerrada';
  closed_at: string | null;
  created_at: Date;
}

/** Un pozo de propina: de un evento (quotation_id) o de un día de la
 *  planta (day, con área opcional). Llega en DOS entregas. */
export class TipPool {
  id: number;
  company_id: Company['id'];
  quotation_id: string | null;
  day: string | null;
  area: string | null;
  first_amount: number;
  second_amount: number;
  distributed_at: string | null;
  /** Los porcentajes (valor de la hora por cargo) del último reparto,
   *  tal como se escribieron. NULL = sin repartir o reparto anterior
   *  a la migración 87. */
  porcentajes: { role_id: number | null; pct: number }[] | null;
  created_at: Date;
}

/** Una evaluación por persona por evento, al cerrar la ficha. La nota
 *  puede ir SIN estrella ("solo fines de semana", "no maneja"). */
export class PersonReview {
  id: number;
  company_id: Company['id'];
  person_id: number;
  quotation_id: string | null;
  stars: number | null;
  note: string | null;
  created_at: Date;
}

export class Payroll {
  id: number;
  company_id: Company['id'];
  label: string;
  /** 'anticipo' = la nómina de una persona con días ya trabajados, solo
   *  la jornada (migración 219, doc 10 §18). */
  tipo?: 'nomina' | 'anticipo';
  created_at: Date;
  /** Reabierta (migración 270, doc 10 §29): quién, cuándo y qué llevaba. */
  reabierta_at?: Date | string | null;
  reabierta_por?: string | null;
  reabierta_personas?: number | null;
  reabierta_total?: number | null;
}

/** El pago persona a persona de una nómina. Jornada y propina van POR
 *  SEPARADO: los eventos cruzan de semana y la propina llega al final. */
/**
 * Lo que devuelven de verdad las consultas de nómina: la fila con su
 * persona pegada por el join. El tipo pelado no la traía, así que el
 * RUT —que es la llave para subir al banco— no se veía desde el código.
 */
export type EventStaffConPersona = EventStaff & {
  people?: Person | null;
  /** El área/cargo del día (las consultas la traen con el select). */
  management_resources?: { id?: number; name?: string | null } | null;
};

export class PayrollPerson {
  id: number;
  company_id: Company['id'];
  payroll_id: number;
  person_id: number;
  jornada_paid: boolean;
  propina_paid: boolean;
  paid_at: string | null;
  /** Seleccionada en el banco, sin aprobar (doc 10 §22, migración 233). */
  selected_at?: string | null;
}

/** Un recado operativo de un día: lo que el personal tiene que hacer.
 *  quotation_id NULL = nota del día completo; con valor = de ese
 *  evento ese día. */
export class DayNote {
  id: number;
  company_id: Company['id'];
  day: string;
  quotation_id: string | null;
  text: string;
  done: boolean;
  created_at: Date;
}
