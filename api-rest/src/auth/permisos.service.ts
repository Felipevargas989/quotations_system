import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  CINCO_MINUTOS_MS,
  HORA_MS,
  cacheAltoValor,
  cacheDueno,
  cachePermisos,
  cacheTiposDeCliente,
  olvidarPermisos,
  olvidarTiposDeCliente,
} from 'src/cache/memoria';
import { SupabaseService } from 'src/supabase/supabase.service';
import { UserRole } from 'src/users/entities/user.entity';
import { assertDerecho, tieneDerecho, type Derecho } from './derechos';
import { type EstrellaApagada } from './estrella';
import {
  CARGOS,
  CATALOGO_DE_PERMISOS,
  cambiaronSusTipos,
  canalPrendido,
  claveDeCanal,
  claveDeTipo,
  definicionDe,
  enElOrdenDeLaPantalla,
  permisosDelCargo,
  sinLoReservado,
  tipoDeFabrica,
  tipoPrendido,
  tiposQueTrabaja,
  trabajaElTipo,
  veElCanal,
  type Area,
  type CanalConPersonas,
  type FilaDePermiso,
  type Permiso,
  type TipoDeCliente,
  type TiposQueTrabaja,
} from './permisos';

// LOS PERMISOS POR CARGO DE CADA EMPRESA (doc 22 §4, 05-11-2026).
//
// La base guarda solo lo que la empresa apartó de fábrica
// (`permisos_por_cargo`, migración 188); la cuenta la hace
// `permisosDelCargo`. AuthGuard pide la lista del cargo en cada petición,
// de la memoria: una hora, y guardar un cambio la borra al instante, como
// el perfil al cambiar un cargo (03-11-2026). Con más de una copia del
// motor, la memoria de las otras tardaría hasta su vencimiento (mapa 16).
//
// En la misma tabla van los tipos de cliente que trabaja cada cargo (doc 22
// §9), con la clave `tipo_cliente:<id>`: la pantalla los muestra en su
// propio bloque, y `tiposDelCargo` le dice a `AlcanceDeRecepcion` (lo que
// ve cada cargo de las cotizaciones) y al perfil cuáles son.

/** ¿El canal se le puede abrir al equipo? El de ensayos y un buzón personal
 *  son de una persona. */
const seAbre = (c: CanalConPersonas & { tipo: string }): boolean =>
  !c.personal && !(c.tipo === 'prueba' && c.solo_para);

export type CeldaDePermiso = { prendido: boolean; fabrica: boolean };

export type FilaDeLaPantalla = {
  clave: Permiso;
  area: Area;
  nombre: string;
  detalle: string;
  /** 'fijo': Mi empresa y Usuarios. 'plan': el plan o los módulos de la
   *  empresa no lo traen, y va apagado de verdad. 'dueno': reservado al
   *  súper administrador de la empresa (doc 22 §10). */
  candado: 'fijo' | 'plan' | 'dueno' | null;
  celdas: Record<UserRole, CeldaDePermiso>;
};

/** Un tipo de cliente de la empresa, con sus cuatro celdas (doc 22 §9). */
export type FilaDeTipo = {
  id: number;
  nombre: string;
  celdas: Record<UserRole, CeldaDePermiso>;
};

/** Un canal de Conversaciones con sus cuatro celdas (doc 28 §14). */
export type FilaDeCanal = {
  id: number;
  tipo: string;
  nombre: string;
  celdas: Record<UserRole, CeldaDePermiso>;
  /** Recién conectado: nadie se lo ha abierto al equipo. */
  sinAbrir: boolean;
  /** ¿Quien mira la pantalla puede cambiarlo? */
  editable: boolean;
};

/** Alguien de la empresa, con su cargo. */
export type PersonaDelCanal = { id: string; nombre: string; cargo: UserRole };

export type UltimoCambio = {
  quien: string | null;
  cuando: string;
  /** 'cambio' = un interruptor; 'fabrica' = «Volver a lo de fábrica». */
  accion: 'cambio' | 'fabrica';
  cargo: string | null;
  permiso: string | null;
  prendido: boolean | null;
};

export type PantallaDePermisos = {
  cargos: readonly UserRole[];
  permisos: FilaDeLaPantalla[];
  /** Los tipos de cliente de la empresa, en su orden. */
  tipos: FilaDeTipo[];
  /** Los canales de Conversaciones; vacío sin ese módulo. */
  canales: FilaDeCanal[];
  /** Nada apartado de fábrica: «Volver a lo de fábrica» no tiene qué
   *  hacer. */
  deFabrica: boolean;
  ultimoCambio: UltimoCambio | null;
  /** El nombre del súper administrador de la empresa, o null si no tiene
   *  (doc 22 §10). */
  superAdministrador: string | null;
};

/** Quien cambia, como viene en la sesión. */
export type QuienCambia = {
  id: string;
  company_id: number;
  full_name?: string | null;
  email?: string | null;
  derechos?: Derecho[];
};

const nombreDe = (q: QuienCambia): string | null =>
  q.full_name?.trim() || q.email || null;

const mensajeDe = (e: unknown): string =>
  (e as { message?: string } | null)?.message ?? String(e);

@Injectable()
export class PermisosService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PermisosService.name);
  }

  /** Los permisos prendidos de un cargo en su empresa: lo que AuthGuard
   *  deja en la sesión y lo que el perfil le dice a la app. */
  async delCargo(
    companyId: number,
    cargo: string | null | undefined,
  ): Promise<Permiso[]> {
    return permisosDelCargo(cargo, await this.apartados(companyId));
  }

  /** Los permisos de UNA persona: los de su cargo, sin lo reservado al
   *  súper administrador si la empresa tiene uno y no es ella (doc 22
   *  §10). Es lo que va a la sesión y al perfil. */
  async delUsuario(
    companyId: number,
    cargo: string | null | undefined,
    usuarioId: string | null | undefined,
  ): Promise<Permiso[]> {
    const [permisos, dueno] = await Promise.all([
      this.delCargo(companyId, cargo),
      this.duenoDe(companyId),
    ]);
    return sinLoReservado(permisos, dueno, usuarioId);
  }

  /** El súper administrador de la empresa (su `user_id`), o null. De la
   *  memoria, una hora. Si no se puede leer (la migración 227 sin aplicar),
   *  null: nadie pierde nada. */
  async duenoDe(companyId: number): Promise<string | null> {
    const ya = cacheDueno.get(String(companyId));
    if (ya) return ya.id;
    const { data, error } = await this.supabase.client
      .from('companies')
      .select('dueno_user_id')
      .eq('id', companyId)
      .maybeSingle();
    if (error) {
      this.logger.warn(
        `no pude leer el súper administrador de la empresa ${companyId}: ${mensajeDe(error)}`,
      );
      return null;
    }
    const id =
      (data as { dueno_user_id?: string | null } | null)?.dueno_user_id ?? null;
    cacheDueno.set(String(companyId), { id }, HORA_MS);
    return id;
  }

  private async nombreDelDueno(companyId: number): Promise<string | null> {
    const id = await this.duenoDe(companyId);
    if (!id) return null;
    const { data } = await this.supabase.client
      .from('user_profiles')
      .select('full_name')
      .eq('user_id', id)
      .eq('company_id', companyId)
      .maybeSingle();
    return (
      (data as { full_name?: string | null } | null)?.full_name?.trim() ||
      'Súper administrador'
    );
  }

  /** Los tipos de cliente de la empresa con su marca de particular, de la
   *  memoria: cinco minutos, y cambiar un interruptor de tipo, o crear o
   *  borrar un tipo, los olvida. */
  async tiposDe(companyId: number): Promise<TipoDeCliente[]> {
    const ya = cacheTiposDeCliente.get(String(companyId));
    if (ya) return ya as TipoDeCliente[];
    const tipos = await this.leerTipos(companyId);
    cacheTiposDeCliente.set(String(companyId), tipos, CINCO_MINUTOS_MS);
    return tipos;
  }

  /** Los tipos de cliente que trabaja un cargo en su empresa (doc 22 §9);
   *  null si los trabaja todos. Vendedor para arriba sin ningún interruptor
   *  de tipo cambiado: null, sin leer los tipos (lo de siempre). */
  async tiposDelCargo(
    companyId: number,
    cargo: string | null | undefined,
  ): Promise<TiposQueTrabaja> {
    const filas = await this.apartados(companyId);
    if (
      cargo !== UserRole.RECEPCION &&
      !cambiaronSusTipos(cargo ?? '', filas)
    ) {
      return null;
    }
    return tiposQueTrabaja(cargo, await this.tiposDe(companyId), filas);
  }

  /** «Cotizaciones con estrella» de un cargo (doc 22 §16): null si las ve
   *  todas, porque está prendido o la empresa no puso el monto. */
  async estrellaApagada(
    companyId: number,
    cargo: string | null | undefined,
  ): Promise<EstrellaApagada | null> {
    if (!cargo) return null;
    const prendidos = await this.delCargo(companyId, cargo);
    if (prendidos.includes('cotizaciones_estrella')) return null;
    const desde = await this.altoValorDesde(companyId);
    return desde > 0
      ? { desde, veLasVendidas: prendidos.includes('postventa') }
      : null;
  }

  private async altoValorDesde(companyId: number): Promise<number> {
    const ya = cacheAltoValor.get(String(companyId));
    if (ya) return ya.desde;
    const { data, error } = await this.supabase.client
      .from('companies')
      .select('high_value_threshold')
      .eq('id', companyId)
      .maybeSingle();
    if (error) throw error;
    const desde = Number(
      (data as { high_value_threshold?: number | null } | null)
        ?.high_value_threshold ?? 0,
    );
    cacheAltoValor.set(String(companyId), { desde }, CINCO_MINUTOS_MS);
    return desde;
  }

  /** Para el perfil (la app): los nombres de los tipos que trabaja el
   *  cargo, en su orden; null si los trabaja todos. */
  async nombresDeSusTipos(
    companyId: number,
    cargo: string | null | undefined,
  ): Promise<string[] | null> {
    const tipos = await this.tiposDelCargo(companyId, cargo);
    if (!tipos) return null;
    return (await this.tiposDe(companyId))
      .filter((t) => trabajaElTipo(tipos, t.name))
      .map((t) => t.name);
  }

  /** La pantalla: cada permiso y cada tipo de cliente con sus cuatro
   *  celdas, y el último cambio. Lee de la base, no de la memoria: muestra
   *  lo guardado. */
  async pantalla(
    companyId: number,
    derechos: Derecho[] | undefined,
    quienMira: string,
  ): Promise<PantallaDePermisos> {
    const conCanales = tieneDerecho(derechos, 'conversaciones');
    const [
      filas,
      tiposDeLaEmpresa,
      ultimoCambio,
      superAdministrador,
      dueno,
      canalesDeLaEmpresa,
    ] = await Promise.all([
      this.leer(companyId),
      this.leerTipos(companyId),
      this.ultimoCambio(companyId),
      this.nombreDelDueno(companyId),
      this.duenoDe(companyId),
      conCanales ? this.leerCanales(companyId) : Promise.resolve([]),
    ]);
    const deLaEmpresa = new Map(
      CARGOS.map((c) => [c, permisosDelCargo(c, filas)]),
    );
    const deFabrica = new Map(CARGOS.map((c) => [c, permisosDelCargo(c)]));
    const permisos = enElOrdenDeLaPantalla(CATALOGO_DE_PERMISOS).map(
      (p): FilaDeLaPantalla => {
        const candado = p.fijo
          ? 'fijo'
          : p.derecho && !tieneDerecho(derechos, p.derecho)
            ? 'plan'
            : p.reservado && superAdministrador
              ? 'dueno'
              : null;
        const celdas = Object.fromEntries(
          CARGOS.map((c) => [
            c,
            {
              prendido:
                candado !== 'plan' && deLaEmpresa.get(c)!.includes(p.clave),
              fabrica: deFabrica.get(c)!.includes(p.clave),
            },
          ]),
        ) as Record<UserRole, CeldaDePermiso>;
        return {
          clave: p.clave,
          area: p.area,
          nombre: p.nombre,
          detalle: p.detalle,
          candado,
          celdas,
        };
      },
    );
    const tipos = tiposDeLaEmpresa.map(
      (t): FilaDeTipo => ({
        id: t.id,
        nombre: t.name,
        celdas: Object.fromEntries(
          CARGOS.map((c) => [
            c,
            {
              prendido: tipoPrendido(c, t, filas),
              fabrica: tipoDeFabrica(c, t),
            },
          ]),
        ) as Record<UserRole, CeldaDePermiso>,
      }),
    );
    // Los ensayos son de quien los hace: no se abren (doc 28 §61).
    const canales = canalesDeLaEmpresa.filter(seAbre).map(
      (c): FilaDeCanal => ({
        id: c.id,
        tipo: c.tipo,
        nombre: c.nombre,
        celdas: Object.fromEntries(
          CARGOS.map((cargo) => [
            cargo,
            {
              prendido: !c.solo_para && canalPrendido(cargo, c.id, filas),
              fabrica: !c.solo_para,
            },
          ]),
        ) as Record<UserRole, CeldaDePermiso>,
        sinAbrir: Boolean(c.solo_para),
        editable: this.puedeAbrirlo(c, quienMira, dueno),
      }),
    );
    return {
      cargos: CARGOS,
      permisos,
      tipos,
      canales,
      deFabrica:
        CARGOS.every(
          (c) => deLaEmpresa.get(c)!.join() === deFabrica.get(c)!.join(),
        ) &&
        [...tipos, ...canales].every((t) =>
          CARGOS.every((c) => t.celdas[c].prendido === t.celdas[c].fabrica),
        ),
      ultimoCambio,
      superAdministrador,
    };
  }

  /** Prende o apaga un permiso de un cargo. Rige al instante y queda
   *  anotado quién, qué y cuándo. Si ya estaba así, no anota nada. */
  async cambiar(
    quien: QuienCambia,
    cargo: UserRole,
    permiso: Permiso,
    prendido: boolean,
  ): Promise<PantallaDePermisos> {
    const p = definicionDe(permiso);
    if (!p || !CARGOS.includes(cargo)) {
      throw new BadRequestException('Ese permiso o ese cargo no existe.');
    }
    // El administrador nunca queda afuera (doc 22 §4.6).
    if (p.fijo) {
      throw new BadRequestException(
        `${p.nombre} es fijo: lo tiene el administrador y nadie más.`,
      );
    }
    // Lo reservado al súper administrador no se reparte por cargo mientras
    // la empresa tenga uno (doc 22 §10).
    if (p.reservado && (await this.duenoDe(quien.company_id))) {
      throw new BadRequestException(
        `${p.nombre} es solo del súper administrador de la empresa.`,
      );
    }
    // El plan manda arriba (doc 22 §4.7): lo que no trae no se prende.
    if (prendido && p.derecho) assertDerecho(quien.derechos, p.derecho);

    const filas = await this.leer(quien.company_id);
    if (permisosDelCargo(cargo, filas).includes(permiso) !== prendido) {
      const { error } = await this.supabase.client.rpc(
        'permisos_por_cargo_cambiar',
        {
          p_company_id: quien.company_id,
          p_cargo: cargo,
          p_permiso: permiso,
          p_prendido: prendido,
          p_de_fabrica: (p.fabrica as readonly string[]).includes(cargo),
          p_usuario_id: quien.id,
          p_usuario_nombre: nombreDe(quien),
        },
      );
      if (error) throw error;
      olvidarPermisos(quien.company_id);
    }
    return this.pantalla(quien.company_id, quien.derechos, quien.id);
  }

  /** Prende o apaga un tipo de cliente a un cargo (doc 22 §9). Sin
   *  candados: los cuatro cargos se pueden editar (Felipe, 05-11-2026:
   *  "podrían quedar todos abiertos"). Rige al instante y queda anotado,
   *  como un permiso. */
  async cambiarTipo(
    quien: QuienCambia,
    cargo: UserRole,
    tipoId: number,
    prendido: boolean,
  ): Promise<PantallaDePermisos> {
    if (!CARGOS.includes(cargo)) {
      throw new BadRequestException('Ese cargo no existe.');
    }
    const [filas, tipos] = await Promise.all([
      this.leer(quien.company_id),
      this.leerTipos(quien.company_id),
    ]);
    const tipo = tipos.find((t) => t.id === tipoId);
    if (!tipo) {
      throw new BadRequestException('Ese tipo de cliente no es de tu empresa.');
    }
    if (tipoPrendido(cargo, tipo, filas) !== prendido) {
      const { error } = await this.supabase.client.rpc(
        'permisos_por_cargo_cambiar',
        {
          p_company_id: quien.company_id,
          p_cargo: cargo,
          p_permiso: claveDeTipo(tipo.id),
          p_prendido: prendido,
          p_de_fabrica: tipoDeFabrica(cargo, tipo),
          p_usuario_id: quien.id,
          p_usuario_nombre: nombreDe(quien),
        },
      );
      if (error) throw error;
      olvidarPermisos(quien.company_id);
      olvidarTiposDeCliente(quien.company_id);
    }
    return this.pantalla(quien.company_id, quien.derechos, quien.id);
  }

  // ---- Quién ve cada canal de Conversaciones (doc 28 §14) ----

  /** De esos canales, los que ve esta persona. Si los permisos no se
   *  pueden leer, el error sube: aquí no vale «lo de fábrica», que es
   *  mostrarlos todos. El súper administrador los ve todos, porque es quien
   *  los abre, salvo el buzón personal de otro. */
  async canalesQueVe<T extends CanalConPersonas>(
    quien: { id: string; company_id: number; role: string },
    canales: T[],
  ): Promise<T[]> {
    const ya = cachePermisos.get(String(quien.company_id));
    const filas =
      (ya as FilaDePermiso[] | undefined) ??
      (await this.leer(quien.company_id));
    const esDueno = quien.id === (await this.duenoDe(quien.company_id));
    return canales.filter(
      (c) => (esDueno && !c.personal) || veElCanal(quien, c, filas),
    );
  }

  /** Quiénes de la empresa ven ese canal: con «Conversaciones» y el canal. */
  async quienesVenElCanal(
    companyId: number,
    canal: CanalConPersonas,
  ): Promise<PersonaDelCanal[]> {
    const [equipo, filas, dueno] = await Promise.all([
      this.leerEquipo(companyId),
      this.leer(companyId),
      this.duenoDe(companyId),
    ]);
    return equipo.filter(
      (p) =>
        permisosDelCargo(p.cargo, filas).includes('conversaciones') &&
        ((p.id === dueno && !canal.personal) ||
          veElCanal({ id: p.id, role: p.cargo }, canal, filas)),
    );
  }

  /** Quienes ven alguno de esos canales, una vez cada uno. */
  async quienesVenAlguno(companyId: number, canales: CanalConPersonas[]) {
    const porCanal = await Promise.all(
      canales.map((c) => this.quienesVenElCanal(companyId, c)),
    );
    const todos = new Map(porCanal.flat().map((p) => [p.id, p.nombre]));
    return [...todos].map(([id, nombre]) => ({ id, nombre }));
  }

  /** Quién ve un canal lo decide el súper administrador, como lo demás de
   *  «Configurar canales y avisos». Sin él en la empresa, uno sin abrir lo
   *  abre quien lo conectó: otro administrador no se lo abre solo. */
  private puedeAbrirlo(
    canal: CanalConPersonas,
    quien: string,
    dueno: string | null,
  ): boolean {
    if (dueno) return quien === dueno;
    return !canal.solo_para || canal.solo_para.includes(quien);
  }

  private async exigirCanal(
    quien: QuienCambia,
    canalId: number,
  ): Promise<CanalConPersonas> {
    const canal = (await this.leerCanales(quien.company_id)).find(
      (c) => c.id === canalId && seAbre(c),
    );
    if (!canal) {
      throw new BadRequestException('Ese canal no es de tu empresa.');
    }
    if (
      !this.puedeAbrirlo(canal, quien.id, await this.duenoDe(quien.company_id))
    ) {
      throw new ForbiddenException(
        'Quién ve este canal lo decide el súper administrador.',
      );
    }
    return canal;
  }

  async cambiarCanal(
    quien: QuienCambia,
    cargo: UserRole,
    canalId: number,
    prendido: boolean,
  ): Promise<PantallaDePermisos> {
    assertDerecho(quien.derechos, 'conversaciones');
    const canal = await this.exigirCanal(quien, canalId);
    const filas = await this.leer(quien.company_id);
    if (canal.solo_para) {
      if (prendido) await this.abrirCanal(quien, cargo, canal.id);
    } else if (canalPrendido(cargo, canal.id, filas) !== prendido) {
      await this.guardarCanal(quien, cargo, canal.id, prendido);
    }
    olvidarPermisos(quien.company_id);
    return this.pantalla(quien.company_id, quien.derechos, quien.id);
  }

  /** El primer interruptor de un canal recién conectado: se abre solo a ese
   *  cargo. Los demás se apagan ANTES de abrirlo, para que ninguno lo vea
   *  si algo falla a medias. */
  private async abrirCanal(
    quien: QuienCambia,
    cargo: UserRole,
    canalId: number,
  ): Promise<void> {
    for (const otro of CARGOS)
      if (otro !== cargo) await this.guardarCanal(quien, otro, canalId, false);
    const { error } = await this.supabase.client.rpc('canal_privado_cambiar', {
      p_company_id: quien.company_id,
      p_canal_id: canalId,
      p_personas: null,
      p_usuario_id: quien.id,
      p_usuario_nombre: nombreDe(quien),
    });
    if (error) throw error;
    await this.guardarCanal(quien, cargo, canalId, true);
  }

  private async guardarCanal(
    quien: QuienCambia,
    cargo: UserRole,
    canalId: number,
    prendido: boolean,
  ): Promise<void> {
    const { error } = await this.supabase.client.rpc(
      'permisos_por_cargo_cambiar',
      {
        p_company_id: quien.company_id,
        p_cargo: cargo,
        p_permiso: claveDeCanal(canalId),
        p_prendido: prendido,
        p_de_fabrica: true,
        p_usuario_id: quien.id,
        p_usuario_nombre: nombreDe(quien),
      },
    );
    if (error) throw error;
  }

  private async leerCanales(
    companyId: number,
  ): Promise<(CanalConPersonas & { tipo: string; nombre: string })[]> {
    const { data, error } = await this.supabase.client
      .from('canales_de_conversacion')
      .select('id, tipo, nombre, solo_para, personal')
      .eq('company_id', companyId)
      .order('id');
    if (error) throw error;
    return (data ?? []) as (CanalConPersonas & {
      tipo: string;
      nombre: string;
    })[];
  }

  private async leerEquipo(companyId: number): Promise<PersonaDelCanal[]> {
    const { data, error } = await this.supabase.client
      .from('user_profiles')
      .select('user_id, full_name, email, role')
      .eq('company_id', companyId)
      .order('full_name');
    if (error) throw error;
    return (
      (data ?? []) as {
        user_id: string;
        full_name: string | null;
        email: string;
        role: UserRole;
      }[]
    ).map((p) => ({
      id: p.user_id,
      nombre: p.full_name?.trim() || p.email,
      cargo: p.role,
    }));
  }

  /** «Volver a lo de fábrica»: borra lo que la empresa apartó, y queda
   *  anotado como un cambio más. */
  async volverAFabrica(quien: QuienCambia): Promise<PantallaDePermisos> {
    const filas = await this.leer(quien.company_id);
    if (filas.length) {
      const { error } = await this.supabase.client.rpc(
        'permisos_por_cargo_a_fabrica',
        {
          p_company_id: quien.company_id,
          p_usuario_id: quien.id,
          p_usuario_nombre: nombreDe(quien),
        },
      );
      if (error) throw error;
      olvidarPermisos(quien.company_id);
    }
    return this.pantalla(quien.company_id, quien.derechos, quien.id);
  }

  /** De la memoria. Si la base no responde (o la migración 188 no está
   *  aplicada), lo de fábrica, que es lo de hoy, sin recordarlo: la próxima
   *  petición vuelve a leer. */
  private async apartados(companyId: number): Promise<FilaDePermiso[]> {
    const ya = cachePermisos.get(String(companyId));
    if (ya) return ya as FilaDePermiso[];
    try {
      return await this.leer(companyId);
    } catch (e) {
      this.logger.warn(
        `no pude leer los permisos de la empresa ${companyId}: ${mensajeDe(e)}`,
      );
      return [];
    }
  }

  /** De la base, y queda en la memoria una hora. */
  private async leer(companyId: number): Promise<FilaDePermiso[]> {
    const { data, error } = await this.supabase.client
      .from('permisos_por_cargo')
      .select('cargo, permiso, prendido')
      .eq('company_id', companyId);
    if (error) throw error;
    const filas = (data ?? []) as FilaDePermiso[];
    cachePermisos.set(String(companyId), filas, HORA_MS);
    return filas;
  }

  /** Los tipos de cliente de la empresa, de la base, en el orden de
   *  «Gestionar tipos», con su marca de particular (doc 21, migración 186).
   *  Sin la columna todavía, son particulares los que se llaman así, como
   *  en `ClientsRepository.tiposConMarca`. */
  private async leerTipos(companyId: number): Promise<TipoDeCliente[]> {
    const leer = (columnas: string) =>
      this.supabase.client
        .from('client_types')
        .select(columnas)
        .eq('company_id', companyId)
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('name');
    const conMarca = await leer('id, name, es_particular');
    if (!conMarca.error) {
      return (conMarca.data ?? []) as unknown as TipoDeCliente[];
    }
    const { data, error } = await leer('id, name');
    if (error) throw error;
    return ((data ?? []) as unknown as TipoDeCliente[]).map((t) => ({
      ...t,
      es_particular: /^\s*(particular|persona\S*\s+natural)/i.test(t.name),
    }));
  }

  private async ultimoCambio(companyId: number): Promise<UltimoCambio | null> {
    const { data, error } = await this.supabase.client
      .from('permisos_por_cargo_cambios')
      .select('usuario_nombre, creado_en, accion, cargo, permiso, prendido')
      .eq('company_id', companyId)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const f = data as {
      usuario_nombre: string | null;
      creado_en: string;
      accion: 'cambio' | 'fabrica';
      cargo: string | null;
      permiso: string | null;
      prendido: boolean | null;
    };
    return {
      quien: f.usuario_nombre,
      cuando: f.creado_en,
      accion: f.accion,
      cargo: f.cargo,
      permiso: f.permiso,
      prendido: f.prendido,
    };
  }
}
