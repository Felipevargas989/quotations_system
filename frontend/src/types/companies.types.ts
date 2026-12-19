import { EmailStructure } from "./notifications";

// Datos de cobro de la empresa (migración 46): los leen los correos de
// cobranza y el portal del cliente (Fase 2).
export interface BankDetails {
  titular?: string;
  rut?: string;
  banco?: string;
  tipo_cuenta?: string;
  numero?: string;
  correo_pagos?: string;
}

/** Un punto de la hoja «Condiciones de la reserva» (migración 252). */
export interface PuntoDeCondiciones {
  titulo: string;
  texto: string;
}
export interface CondicionesDeLaReserva {
  puntos: PuntoDeCondiciones[];
  cierre: PuntoDeCondiciones | null;
}

export interface Company {
  id: number;
  name: string;
  created_at: string;
  logo_url?: string;
  // Subtítulo de marca bajo el nombre (ej: "Eventos & Banquetería").
  tagline?: string | null;
  colors?: {
    primary: string;
    secondary: string;
  };
  bank_details?: BankDetails | null;
  // Migración 60: umbral de cotización de alto valor (💎 en el tablero).
  high_value_threshold?: number | null;
  // Migración 160 (22-10-2026): % de abono para reservar la fecha. Sale
  // bajo el TOTAL de la hoja de la cotización; vacío o 0 = no sale. Llega
  // como texto desde la base: se lee con pctDeAbono (utils/abonoParaReservar).
  abono_reserva_pct?: number | string | null;
  // Migración 252 (16-12-2026): la hoja que va al final de cada cotización.
  // Vacío = no sale.
  condiciones_reserva?: CondicionesDeLaReserva | null;
  // Migraciones 95-96: marca de los correos de marketing (WhatsApp,
  // redes y banner). Vacío = no aparece; el banner reemplaza el
  // encabezado del correo cuando existe.
  banner_url?: string | null;
  whatsapp?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  sitio_web?: string | null;
  // Migración 255 (19-12-2026): bajo este total de personas el formulario
  // público no envía y muestra el aviso de grupos chicos con sus botones.
  minimo_personas_formulario?: number | null;
  enlace_reservas?: string | null;
  enlace_carta?: string | null;
  is_premium: boolean;
  // Migración 111 (14-09-2026): módulos que no se venden y que esta
  // empresa tiene encendidos ("personal", "marketing"). Solo Valle del Sol.
  modulos_propios?: string[] | null;
  // Migración 112 (14-09-2026): el plan y su estado. La app NO los usa
  // para decidir nada — para eso está `derechos`, que el motor calcula y
  // manda hecho. Estos dos viajan solo para mostrarlos (el banner de la
  // prueba, la pantalla de "mejora tu plan" y la Torre de Control).
  plan?: string | null;
  estado_plan?: string | null;
  prueba_vence?: string | null;
  /** Lo que esta empresa puede usar. Lo calcula el motor. */
  derechos?: string[] | null;
  usuarios_max?: number | null;
  cotizaciones_mes?: number | null;
  notifications?: {
    emails?: {
      [key in EmailStructure]?: boolean;
    };
    // "Responder a" de los correos al cliente (punto medio 30-07).
    replyTo?: string | null;
  };
  currency: string;
}

export interface CompaniesResponse {
  data: Company[] | null;
  error: string | null;
}
