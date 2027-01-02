// FASE VELOCIDAD (28-07) — memoria simple en RAM con vencimiento.
// Tres usos, todos con su seguro contra datos viejos:
//  - Pases (tokens) ya verificados: se recuerdan hasta que EXPIRAN
//    solos (los emite Supabase con vencimiento de 1 hora). Ahorra una
//    llamada HTTP a Supabase en CADA petición.
//  - Perfiles de usuario: 1 hora, pero si alguien edita un usuario se
//    olvida su ficha AL INSTANTE (users.service llama olvidarPerfil).
//  - Panel de análisis: 1 hora, pero CUALQUIER cambio de cotización,
//    pago o reembolso borra el panel de esa empresa al instante
//    (invalidarPanelEmpresa) — nunca se ven números viejos.
// La memoria vive en el proceso: un redeploy la parte de cero (bien).

export class CacheMemoria<V> {
  private mapa = new Map<string, { valor: V; vence: number }>();

  constructor(private readonly maxEntradas = 2000) {}

  get(clave: string): V | undefined {
    const e = this.mapa.get(clave);
    if (!e) return undefined;
    if (Date.now() > e.vence) {
      this.mapa.delete(clave);
      return undefined;
    }
    return e.valor;
  }

  set(clave: string, valor: V, ttlMs: number): void {
    // Tope de tamaño: bota lo más antiguo (los Map conservan orden).
    if (this.mapa.size >= this.maxEntradas) {
      const primera = this.mapa.keys().next().value;
      if (primera !== undefined) this.mapa.delete(primera);
    }
    this.mapa.set(clave, { valor, vence: Date.now() + ttlMs });
  }

  delete(clave: string): void {
    this.mapa.delete(clave);
  }

  borrarPorPrefijo(prefijo: string): void {
    for (const k of this.mapa.keys()) {
      if (k.startsWith(prefijo)) this.mapa.delete(k);
    }
  }
}

export const HORA_MS = 60 * 60 * 1000;

// token (huella) → identidad verificada
export const cacheTokens = new CacheMemoria<{ id: string }>(5000);
// userId → perfil completo
export const cachePerfiles = new CacheMemoria<unknown>(2000);
// `${companyId}:${rango}` → respuesta del panel
export const cachePanel = new CacheMemoria<unknown>(300);

export const olvidarPerfil = (userId: string): void =>
  cachePerfiles.delete(userId);

// Cualquier cambio de plata o cotizaciones deja el panel obsoleto:
// se borra TODO el panel de esa empresa y se recalcula a la próxima.
export const invalidarPanelEmpresa = (companyId: number): void =>
  cachePanel.borrarPorPrefijo(`${companyId}:`);

// companyId → derechos del plan de esa empresa (paso 3.2, 14-09-2026).
// Lo usan las puertas públicas (portal, encuesta, formulario) y los
// relojes, que no tienen sesión de dónde sacarlos. Vence en 5 minutos:
// un cambio de plan desde la Torre de Control lo borra al instante, y
// estos 5 minutos son solo el techo por si algo se escapa.
export const cacheDerechos = new CacheMemoria<unknown>(500);
export const CINCO_MINUTOS_MS = 5 * 60 * 1000;

export const olvidarDerechos = (companyId: number): void =>
  cacheDerechos.delete(String(companyId));

// companyId → lo que la empresa apartó de fábrica en sus permisos por cargo
// (doc 22 §4.5, 05-11-2026). Una hora, como los perfiles: guardar un cambio
// lo borra al instante, así que un interruptor rige de inmediato.
export const cachePermisos = new CacheMemoria<unknown>(500);

export const olvidarPermisos = (companyId: number): void =>
  cachePermisos.delete(String(companyId));

// companyId → los tipos de cliente de la empresa con su marca de particular
// (doc 22 §9): con ellos se sabe qué tipos trabaja cada cargo. Cinco
// minutos; cambiar un interruptor de tipo los borra al instante.
export const cacheTiposDeCliente = new CacheMemoria<unknown>(500);

export const olvidarTiposDeCliente = (companyId: number): void =>
  cacheTiposDeCliente.delete(String(companyId));

// companyId → desde qué monto una cotización lleva estrella (doc 22 §16).
// Guardar Mi empresa lo olvida al instante.
export const cacheAltoValor = new CacheMemoria<{ desde: number }>(500);
export const olvidarAltoValor = (companyId: number): void =>
  cacheAltoValor.delete(String(companyId));

// El súper administrador de cada empresa (doc 22 §10, 01-12-2026): una hora.
// `null` también se recuerda (la empresa no tiene), por eso va envuelto.
export const cacheDueno = new CacheMemoria<{ id: string | null }>(500);
export const olvidarDueno = (companyId: number): void =>
  cacheDueno.delete(String(companyId));
