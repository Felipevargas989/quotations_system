import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MODELO_HAIKU } from '../analisis/comun';
import { MercadoDeLaZonaRepository } from '../datos-abiertos/mercado-de-la-zona.repository';
import { normalizarRut } from '../historia/ganadores';
import { fichaDeCompetidor } from '../historia/mercado';
import { OferenteRepository } from '../oferente/oferente.repository';
import { OportunidadesRepository } from '../oportunidades.repository';
import {
  ActasDeLaZonaService,
  desdeTresAnios,
  type EstadoDeLasActas,
} from './actas.service';
import {
  competidoresReales,
  type CompetidorReal,
  type FichaDeMercado,
  fichaDeMercado,
  type OfertaLeida,
} from './competencia';
import { CompetenciaRepository } from './competencia.repository';
import { type HastaCuando, ULTIMAS_DE_LA_FICHA, unirOfertas } from './ganadas';
import { GanadasDelMercadoRepository } from './ganadas-del-mercado.repository';
import { etiquetaDelRubro, rankingDelRubro } from './rubro';
import { type EstadoDelRubro, RubroService } from './rubro.service';

// COMPETIDORES REALES (decisiones 70 y 71 del doc 17). La lista de «Tus
// competidores» (los que ofertaron donde ofertó la empresa, y los que
// sigue), el estudio de mercado de cada uno y «Quién gana en tu zona» (solo
// lo del rubro). Leer las actas y revisar el rubro corre solo
// (`ActasDeLaZonaService`, `RubroService`, de noche y al abrir la pestaña):
// la pantalla solo muestra cómo va.

export type EstadoDeLaCompetencia = {
  competidores: CompetidorReal[];
  /** El RUT de la empresa (de «Mi empresa»): sin él no hay «compitió». */
  rut_empresa: string | null;
  actas: EstadoDeLasActas;
  /** Hasta cuándo llega el mercado (decisión 164). */
  hasta?: HastaCuando;
  /** Decisión 164: la consulta al mercado falló (queda en el registro del
   *  motor); la lista sale como antes, sin lo ganado, y la pantalla lo dice. */
  ganadas_error?: true;
};

export type QuienGanaEnTuZona = {
  ranking: ReturnType<typeof rankingDelRubro>;
  rubro: EstadoDelRubro;
};

const RUT_VALIDO = /^\d{6,9}-[\dK]$/;

@Injectable()
export class CompetenciaService {
  constructor(
    private readonly repo: CompetenciaRepository,
    private readonly oportunidades: OportunidadesRepository,
    private readonly oferente: OferenteRepository,
    private readonly actas: ActasDeLaZonaService,
    private readonly rubro: RubroService,
    private readonly logger: PinoLogger,
    /** Decisión 109: los triunfos de la zona salen del mercado, como en
     *  «Se viene» y la lista de competidores. Opcional: las pruebas de antes
     *  no lo traen. */
    @Optional() private readonly mercado?: MercadoDeLaZonaRepository,
    /** Decisión 164: lo ganado y dónde compitió con la empresa, del mercado
     *  (licitaciones y compras ágiles). Opcional por las pruebas de antes. */
    @Optional() private readonly ganadas?: GanadasDelMercadoRepository,
  ) {
    this.logger.setContext(CompetenciaService.name);
  }

  /** Decisión 164: lo que viene del mercado no tumba la pantalla. Si la
   *  consulta falla o se corta (base lenta, PostgREST trabado, el motor sin
   *  la migración 243), queda en el registro y se responde como antes, sin
   *  lo ganado: `null` es «falló», nunca «no ganó nada». */
  private async delMercado<T>(
    que: string,
    pedir: () => Promise<T>,
  ): Promise<{ valor: T } | null> {
    try {
      return { valor: await pedir() };
    } catch (err) {
      this.logger.error({ err, que }, `No pudimos traer ${que} del mercado`);
      return null;
    }
  }

  private async rutDeLaEmpresa(companyId: number): Promise<string> {
    return normalizarRut((await this.oferente.oferente(companyId))?.rut ?? '');
  }

  /** «Tus competidores» y cómo va la lectura de actas (si falta, sigue
   *  leyendo por detrás). */
  async estado(companyId: number): Promise<EstadoDeLaCompetencia> {
    const rutEmpresa = await this.rutDeLaEmpresa(companyId);
    const g = this.ganadas;
    const [propias, cruces] = await Promise.all([
      rutEmpresa
        ? this.repo.ofertasDe(rutEmpresa)
        : Promise.resolve<OfertaLeida[]>([]),
      rutEmpresa && g
        ? this.delMercado('dónde compitió la empresa', () =>
            g.ofertasConLaEmpresa(rutEmpresa),
          )
        : Promise.resolve({ valor: [] as OfertaLeida[] }),
    ]);
    const delMercado = cruces?.valor ?? [];
    const codigos = [...new Set(propias.map((o) => o.codigo))];
    const [deLasActas, marcas, actas] = await Promise.all([
      this.repo.ofertasDeLicitaciones(codigos),
      this.repo.marcas(companyId),
      this.repo.actasDe(codigos),
    ]);
    // Decisión 164: también donde se cruzaron en el mercado (sobre todo las
    // compras ágiles, que no tienen acta); manda el acta si están las dos.
    const conLaEmpresa = unirOfertas(deLasActas, delMercado);
    const ruts = new Set(
      conLaEmpresa.filter((o) => o.rut !== rutEmpresa).map((o) => o.rut),
    );
    for (const m of marcas) if (m.seguido) ruts.add(normalizarRut(m.rut));
    const historial = await this.repo.ofertasDeRuts([...ruts]);
    const antes = await this.actas.estado(companyId);
    this.actas.leerSiHaceFalta(companyId, antes);
    // Si recién empezó a leer, que la pantalla lo sepa (y pregunte otra vez).
    const estadoDeLasActas = {
      ...antes,
      leyendo: this.actas.estaLeyendo(companyId),
    };
    const competidores = competidoresReales({
      rutEmpresa,
      ofertasConLaEmpresa: conLaEmpresa,
      historial,
      actas,
      marcas,
    });
    const ganado = g
      ? await this.delMercado('lo ganado de los competidores', () =>
          Promise.all([
            g.resumen(competidores.map((c) => c.rut)),
            g.hastaCuando(),
          ]),
        )
      : null;
    const resumen = ganado?.valor[0];
    const hasta = ganado?.valor[1];
    const fallo = Boolean(g) && (!cruces || !ganado);
    return {
      competidores: competidores.map((c) =>
        resumen ? { ...c, mercado: resumen.get(c.rut) ?? null } : c,
      ),
      rut_empresa: rutEmpresa || null,
      actas: estadoDeLasActas,
      ...(hasta ? { hasta } : {}),
      ...(fallo ? { ganadas_error: true as const } : {}),
    };
  }

  /** Lo de la zona: el mercado de ChileCompra (decisión 109); si todavía no
   *  tiene nada, la historia que bajó el radar. */
  private async procesosDeLaZona(regiones: string[]) {
    const delMercado = this.mercado
      ? await this.mercado.procesosDeLaZona(regiones)
      : [];
    return delMercado.length > 0
      ? delMercado
      : this.oportunidades.procesosDeLaZona(regiones);
  }

  /** El estudio de mercado de un competidor. */
  async ficha(companyId: number, rut: string): Promise<FichaDeMercado> {
    const limpio = normalizarRut(rut);
    if (!RUT_VALIDO.test(limpio)) {
      throw new BadRequestException('Ese RUT no es válido.');
    }
    const [rutEmpresa, deLasActas, marcas, config] = await Promise.all([
      this.rutDeLaEmpresa(companyId),
      this.repo.ofertasDe(limpio),
      this.repo.marcas(companyId),
      this.oportunidades.configDe(companyId),
    ]);
    // Decisión 164: donde se cruzó con la empresa en el mercado (también
    // las compras ágiles) y lo que ganó, licitaciones y compras ágiles.
    const g = this.ganadas;
    const [cruzadas, ganado] = await Promise.all([
      rutEmpresa && g
        ? this.delMercado('dónde compitió la empresa', () =>
            g.ofertasConLaEmpresa(rutEmpresa),
          )
        : Promise.resolve({ valor: [] as OfertaLeida[] }),
      g
        ? this.delMercado('lo ganado del competidor', () =>
            Promise.all([
              g.resumen([limpio]),
              g.ultimas(limpio, ULTIMAS_DE_LA_FICHA),
              g.hastaCuando(),
            ]),
          )
        : Promise.resolve(null),
    ]);
    const conLaEmpresaEnElMercado = cruzadas?.valor ?? [];
    const ganadas = ganado?.valor ?? null;
    const fallo = Boolean(g) && (!cruzadas || !ganado);
    const cruces = new Set(
      conLaEmpresaEnElMercado
        .filter((o) => o.rut === limpio)
        .map((o) => o.codigo),
    );
    const ofertas = unirOfertas(
      deLasActas,
      conLaEmpresaEnElMercado.filter((o) => o.rut === limpio),
    );
    const enSusLicitaciones = unirOfertas(
      await this.repo.ofertasDeLicitaciones(deLasActas.map((o) => o.codigo)),
      conLaEmpresaEnElMercado.filter((o) => cruces.has(o.codigo)),
    );
    const conLaEmpresa = [
      ...new Set(
        enSusLicitaciones
          .filter((o) => rutEmpresa && o.rut === rutEmpresa)
          .map((o) => o.codigo),
      ),
    ];
    const [actas, procesos] = await Promise.all([
      this.repo.actasDe(conLaEmpresa),
      this.procesosDeLaZona(config?.regiones ?? []),
    ]);
    const deLaZona = fichaDeCompetidor(procesos, limpio);
    const ficha = fichaDeMercado({
      rut: limpio,
      rutEmpresa,
      ofertas,
      enSusLicitaciones,
      triunfosDeLaZona: deLaZona?.triunfos_detalle ?? [],
      actas,
      marca: marcas.find((m) => normalizarRut(m.rut) === limpio) ?? null,
      nombreDeLaZona: deLaZona?.nombre ?? null,
      nombreDelMercado: ganadas?.[1].proveedor ?? null,
      ganoEnElMercado: Boolean(ganadas?.[1].ganadas.length),
    });
    if (!ficha) {
      throw new NotFoundException(
        'No encontramos a ese proveedor en las actas ni en lo adjudicado en tu zona.',
      );
    }
    if (fallo) ficha.ganadas_error = true;
    if (ganadas) {
      const [resumen, ultimas, hasta] = ganadas;
      ficha.ganadas = {
        resumen: resumen.get(limpio) ?? null,
        ultimas: ultimas.ganadas,
        hasta,
      };
    }
    return ficha;
  }

  /** «Quién gana en tu zona», solo lo del rubro (si falta revisar, sigue
   *  por detrás). */
  async zona(companyId: number): Promise<QuienGanaEnTuZona> {
    const [filas, rubro] = await Promise.all([
      this.repo.filasDelRubro(
        companyId,
        desdeTresAnios(),
        etiquetaDelRubro(MODELO_HAIKU),
      ),
      this.rubro.estado(companyId),
    ]);
    this.rubro.clasificarSiHaceFalta(companyId, rubro);
    return {
      ranking: rankingDelRubro(filas),
      rubro: { ...rubro, revisando: this.rubro.estaRevisando(companyId) },
    };
  }

  /** «Seguir» o «No es mi competidor» (o deshacerlo). */
  async marcar(
    companyId: number,
    rut: string,
    cambios: { seguido?: boolean; descartado?: boolean },
  ) {
    const limpio = normalizarRut(rut);
    if (!RUT_VALIDO.test(limpio)) {
      throw new BadRequestException('Ese RUT no es válido.');
    }
    if (cambios.seguido === undefined && cambios.descartado === undefined) {
      throw new BadRequestException('No hay nada que cambiar.');
    }
    const nombre =
      (await this.repo.ofertasDe(limpio))[0]?.proveedor?.trim() ?? null;
    return this.repo.marcar(companyId, limpio, nombre, cambios);
  }
}
