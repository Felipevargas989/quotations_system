import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { createHash, randomBytes } from 'node:crypto';
import type { User } from 'src/users/entities/user.entity';
import { canalDeLaNota, esCanal } from '../canales';
import { ReservasDeAlohaRepository } from '../reservas.repository';
import { cifrar, descifrar } from './cifrado';
import {
  ConexionConAlohaRepository,
  type Conexion,
} from './conexion.repository';
import {
  abrirSesion,
  leerReservas,
  pagadoFuera,
  SinPermiso,
  TOPE_POR_LECTURA,
  type EnLaCaja,
  type Escritura,
  type Lectura,
  type Llamar,
  type ReservaDelConector,
} from './mcp';

const OAUTH = 'https://mcp.hospitality.aloha.co/oauth';
const RECURSO = 'https://mcp.hospitality.aloha.co/mcp';
const ALCANCE = 'mcp:use';
const MINUTO = 60_000;
/** Una reserva que Aloha no pudo completar no se vuelve a pedir por esto. */
const ESPERA = 5 * MINUTO;

const porque = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).slice(0, 200);

/**
 * LA LECTURA DEL CANAL EN ALOHA (doc 26 §7, 16-12-2026). La API con llave no
 * dice de qué OTA viene una reserva; el conector para asistentes sí. Una
 * persona de la empresa autoriza a Eventia con su usuario de Aloha y el
 * motor lee: el canal, y para BelIA la disponibilidad y el valor de una
 * estadía (doc 28 §21). Escribe solo por `paraReservar` (doc 28 §22). Si no está conectado o falla, la pantalla pide el
 * canal a mano: nunca frena un cobro.
 */
@Injectable()
export class ConectorDeAlohaService {
  private renovando: Promise<string | null> | null = null;
  private readonly pedidas = new Map<string, number>();

  constructor(
    private readonly config: ConfigService,
    private readonly repo: ConexionConAlohaRepository,
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConectorDeAlohaService.name);
  }

  private get secreto(): string {
    const s = (this.config.get<string>('ALOHA_API_KEY') ?? '').trim();
    if (!s)
      throw new ServiceUnavailableException(
        'Falta la llave de Aloha en el motor: sin ella no se puede conectar.',
      );
    return s;
  }

  /** Adónde vuelve la persona después de autorizar. Aloha solo acepta
   *  direcciones de su lista o del propio computador: con
   *  `ALOHA_CONECTOR_VUELTA` vuelve al computador de quien conecta, que pasa
   *  el código al motor (doc 28 §21). */
  private get vuelta(): string {
    const elegida = this.config.get<string>('ALOHA_CONECTOR_VUELTA')?.trim();
    if (elegida) return elegida;
    const propia = this.config.get<string>('PUBLIC_API_URL');
    const dominio = this.config.get<string>('RAILWAY_PUBLIC_DOMAIN');
    const base =
      propia?.replace(/\/+$/, '') || (dominio ? `https://${dominio}` : '');
    if (!base)
      throw new ServiceUnavailableException(
        'El motor no sabe su dirección pública (PUBLIC_API_URL).',
      );
    return `${base}/aloha/conector/vuelta`;
  }

  /** Solo la empresa conectada a Aloha (`ALOHA_EMPRESA`). */
  usaAloha(companyId: number): boolean {
    return Number(this.config.get<string>('ALOHA_EMPRESA') ?? '') === companyId;
  }

  /** Aloha solo acepta volver a direcciones de su lista, y la de Eventia
   *  no está (422, medido el 16-12-2026). Cuando la agreguen, se prende con
   *  `ALOHA_CONECTOR=si` y aparece «Conectar Aloha». */
  private get autorizado(): boolean {
    return (this.config.get<string>('ALOHA_CONECTOR') ?? '').trim() === 'si';
  }

  async estado(companyId: number) {
    const c = await this.repo.de(companyId);
    return {
      disponible: this.autorizado,
      conectado: !!c?.renovacion_cifrada,
      por: c?.conectado_por_nombre ?? null,
      desde: c?.conectado_en ?? null,
      error: c?.ultimo_error ?? null,
    };
  }

  /** La dirección de Aloha donde la persona autoriza a Eventia. */
  async iniciar(user: User): Promise<{ url: string }> {
    if (!this.usaAloha(user.company_id))
      throw new ForbiddenException('Esta empresa no trabaja con Aloha.');
    if (!this.autorizado)
      throw new ForbiddenException(
        'Aloha todavía no autoriza la conexión con Eventia.',
      );
    const vuelta = this.vuelta;
    const secreto = this.secreto;
    const antes = await this.repo.de(user.company_id);
    const cliente =
      antes?.vuelta === vuelta
        ? antes.cliente_id
        : await this.registrarse(vuelta);
    const verificador = randomBytes(48).toString('base64url');
    const estado = randomBytes(24).toString('base64url');
    await this.repo.guardar({
      company_id: user.company_id,
      cliente_id: cliente,
      vuelta,
      estado,
      verificador_cifrado: cifrar(verificador, secreto),
      estado_vence_en: new Date(Date.now() + 15 * MINUTO).toISOString(),
      conectado_por_nombre: (user.full_name ?? '').trim().slice(0, 60) || null,
    });
    const q = new URLSearchParams({
      response_type: 'code',
      client_id: cliente,
      redirect_uri: vuelta,
      scope: ALCANCE,
      state: estado,
      code_challenge: createHash('sha256')
        .update(verificador)
        .digest('base64url'),
      code_challenge_method: 'S256',
      resource: RECURSO,
    });
    return { url: `${OAUTH}/authorize?${q.toString()}` };
  }

  /** Aloha devuelve a la persona con un código: se cambia por el permiso.
   *  El `estado`, de un solo uso, dice de qué empresa es. */
  async terminar(estado: unknown, codigo: unknown): Promise<boolean> {
    if (typeof estado !== 'string' || estado.length < 20) return false;
    const c = await this.repo.porEstado(estado);
    if (!c?.verificador_cifrado) return false;
    await this.repo.cambiar(c.company_id, {
      estado: null,
      verificador_cifrado: null,
      estado_vence_en: null,
    });
    if (
      typeof codigo !== 'string' ||
      !codigo ||
      Date.parse(c.estado_vence_en ?? '') < Date.now()
    )
      return false;
    try {
      await this.canjear(c, {
        grant_type: 'authorization_code',
        code: codigo,
        redirect_uri: c.vuelta,
        code_verifier: descifrar(c.verificador_cifrado, this.secreto),
      });
      await this.repo.cambiar(c.company_id, {
        conectado_en: new Date().toISOString(),
      });
      this.pedidas.clear();
      this.logger.info(`conector de Aloha conectado (empresa ${c.company_id})`);
      return true;
    } catch (e) {
      this.logger.warn(`el conector de Aloha no se conectó: ${porque(e)}`);
      await this.repo.cambiar(c.company_id, { ultimo_error: porque(e) });
      return false;
    }
  }

  private async registrarse(vuelta: string): Promise<string> {
    const r = await fetch(`${OAUTH}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_name: 'Eventia',
        redirect_uris: [vuelta],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: ALCANCE,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await r.json().catch(() => ({}))) as { client_id?: string };
    if (!r.ok || !json.client_id)
      throw new ServiceUnavailableException(
        `Aloha no aceptó registrar a Eventia (${r.status}).`,
      );
    return json.client_id;
  }

  private async canjear(
    c: Conexion,
    datos: Record<string, string>,
  ): Promise<string> {
    const r = await fetch(`${OAUTH}/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        ...datos,
        client_id: c.cliente_id,
        resource: RECURSO,
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await r.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (r.status === 400 || r.status === 401)
      throw new SinPermiso(`Aloha no dio el permiso (${r.status})`);
    if (!r.ok || !json.access_token)
      throw new Error(`Aloha no dio el permiso (${r.status})`);
    await this.repo.cambiar(c.company_id, {
      permiso_cifrado: cifrar(json.access_token, this.secreto),
      // Si no manda uno nuevo, el de antes sigue sirviendo.
      ...(json.refresh_token
        ? { renovacion_cifrada: cifrar(json.refresh_token, this.secreto) }
        : {}),
      vence_en: new Date(
        Date.now() + (json.expires_in ?? 3600) * 1000,
      ).toISOString(),
      ultimo_error: null,
    });
    return json.access_token;
  }

  /** El permiso vigente; si venció, se renueva (una sola vez a la vez: la
   *  renovación de Aloha puede ser de un solo uso). */
  private async permiso(companyId: number, forzar = false) {
    if (this.renovando) return this.renovando;
    const c = await this.repo.de(companyId);
    if (!c?.renovacion_cifrada) return null;
    if (
      !forzar &&
      c.permiso_cifrado &&
      Date.parse(c.vence_en ?? '') > Date.now() + MINUTO
    )
      return descifrar(c.permiso_cifrado, this.secreto);
    this.renovando ??= this.renovar(c).finally(() => {
      this.renovando = null;
    });
    return this.renovando;
  }

  private async renovar(c: Conexion): Promise<string | null> {
    try {
      return await this.canjear(c, {
        grant_type: 'refresh_token',
        refresh_token: descifrar(c.renovacion_cifrada ?? '', this.secreto),
      });
    } catch (e) {
      if (!(e instanceof SinPermiso)) throw e;
      // Se caducó (30 días sin uso) o la quitaron en Aloha: hay que
      // conectar de nuevo.
      await this.repo.cambiar(c.company_id, {
        permiso_cifrado: null,
        renovacion_cifrada: null,
        ultimo_error:
          'Aloha ya no acepta la conexión: hay que conectar de nuevo.',
      });
      return null;
    }
  }

  /** Hace una lectura con la sesión abierta. Null si la empresa no está
   *  conectada; si el permiso venció antes de tiempo, prueba con otro. */
  async conAloha<T>(
    companyId: number,
    leer: (llamar: Llamar) => Promise<T>,
  ): Promise<T | null> {
    return this.conSesion(companyId, leer);
  }

  /** Crear reservas es aparte de leer: bloquean una cabaña de verdad y
   *  Aloha le escribe al huésped. Apagado hasta que Felipe lo prenda. */
  get puedeReservar(): boolean {
    return this.config.get<string>('ALOHA_RESERVAS')?.trim() === 'si';
  }

  /** La única puerta que escribe. Null si la empresa no está conectada. */
  async paraReservar<T>(
    companyId: number,
    hacer: (llamar: Llamar<Lectura | Escritura>) => Promise<T>,
  ): Promise<T | null> {
    if (!this.puedeReservar) return null;
    return this.conSesion(companyId, hacer);
  }

  private async conSesion<T>(
    companyId: number,
    leer: (llamar: Llamar<Lectura | Escritura>) => Promise<T>,
  ): Promise<T | null> {
    if (!this.usaAloha(companyId)) return null;
    const permiso = await this.permiso(companyId);
    if (!permiso) return null;
    try {
      return await leer(await abrirSesion(permiso));
    } catch (e) {
      if (!(e instanceof SinPermiso)) throw e;
      const otro = await this.permiso(companyId, true);
      return otro ? await leer(await abrirSesion(otro)) : null;
    }
  }

  /** Completa el canal y lo pagado fuera del mesón. Nunca lanza. */
  async completar(
    companyId: number,
    reservas: { reserva_id: string; moneda: string }[],
    {
      aunqueSeaReciente = false,
      enLaCaja,
    }: { aunqueSeaReciente?: boolean; enLaCaja?: EnLaCaja } = {},
  ): Promise<void> {
    const ahora = Date.now();
    const van = reservas
      .filter(
        (r) =>
          aunqueSeaReciente ||
          (this.pedidas.get(r.reserva_id) ?? 0) < ahora - ESPERA,
      )
      .slice(0, TOPE_POR_LECTURA);
    if (!van.length) return;
    try {
      if (!(await this.estado(companyId)).conectado) return;
      for (const r of van) this.pedidas.set(r.reserva_id, ahora);
      const leidas =
        (await this.conAloha(companyId, (llamar) =>
          leerReservas(
            llamar,
            van.map((r) => r.reserva_id),
          ),
        )) ?? [];
      for (const l of leidas) {
        const suya = van.find((r) => r.reserva_id === l.id);
        if (suya) await this.anotar(companyId, l, suya.moneda, enLaCaja);
      }
    } catch (e) {
      this.logger.warn(`el conector de Aloha no respondió: ${porque(e)}`);
    }
  }

  private async anotar(
    companyId: number,
    l: ReservaDelConector,
    moneda: string,
    enLaCaja?: EnLaCaja,
  ) {
    const canal = canalDeLaNota(l.nota) ?? l.canal;
    await this.reservas.completar(
      companyId,
      l.id,
      esCanal(canal) ? canal : null,
      pagadoFuera(l, moneda, enLaCaja),
    );
  }
}
