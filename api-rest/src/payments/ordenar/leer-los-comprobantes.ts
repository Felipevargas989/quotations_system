import type { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { rutaDelComprobante } from '../comprobantes/leer-comprobante';
import type { LeerComprobanteService } from '../comprobantes/leer-comprobante.service';
import { diaDe, pesos } from '../cuotas-que-se-llenan';
import type { LeidoDelComprobante } from '../plan-ordenado';
import { mismoMontoYDiaSinOperacion } from '../transferencias-reales';
import { lecturaParaGuardar } from './lectura-para-guardar';
import type {
  LecturaGuardada,
  OrdenarPagosRepository,
} from './ordenar-pagos.repository';

/** Cuántos comprobantes lee la IA por cada apretón de la varita. Los que
 *  quedan salen «sin leer»; el siguiente apretón sigue con ellos (los ya
 *  leídos están en la caché). */
export const TOPE_DE_LECTURAS = 12;

interface Piezas {
  repo: OrdenarPagosRepository;
  lector: LeerComprobanteService;
  logger: PinoLogger;
}

/**
 * Lo que BelIA leyó de cada comprobante: primero la caché; los que no
 * están, se leen (hasta `TOPE_DE_LECTURAS` por apretón) y se guardan. Una
 * lectura que falla queda sin leer: nunca bota la propuesta.
 */
export async function leerComprobantes(
  piezas: Piezas,
  comprobantes: (string | null)[],
  companyId: number,
  quotationId: string,
): Promise<Map<string, LeidoDelComprobante>> {
  const rutas = [
    ...new Set(
      comprobantes
        .map((c) => rutaDelComprobante(c, companyId, quotationId))
        .filter((r): r is string => !!r),
    ),
  ];
  const leidos = new Map<string, LeidoDelComprobante>();
  let guardadas: LecturaGuardada[] = [];
  try {
    guardadas = await piezas.repo.lecturas(companyId, rutas);
  } catch (error) {
    piezas.logger.warn(`lecturas guardadas: ${mensajeDe(error)}`);
  }
  // Lo que no pareció un comprobante no se da por leído: se mira otra vez en
  // cada apretón, después de los que nunca se han leído (Felipe, 14-12-2026:
  // los pantallazos de Clay que BelIA rechazaba antes de aprender a leerlos).
  const rechazados = new Set<string>();
  for (const g of guardadas) {
    if (!g.es_comprobante) {
      rechazados.add(g.ruta);
      continue;
    }
    // Un voucher leído antes de la 245 pudo guardar el total con la propina
    // como monto: se vuelve a leer (Felipe, 11-12-2026).
    if (g.medio === 'Tarjeta' && (g.propina ?? null) === null) continue;
    leidos.set(g.ruta, {
      es_comprobante: g.es_comprobante,
      monto: g.monto === null ? null : pesos(g.monto),
      fecha: g.fecha ? diaDe(g.fecha) : null,
      operacion: g.operacion ?? null,
      hora: g.hora ?? null,
    });
  }
  const leerVarios = async (faltan: string[]) => {
    // De a cuatro: el tope de 12 no espera a que terminen todas juntas.
    for (let i = 0; i < faltan.length; i += 4) {
      await Promise.all(
        faltan
          .slice(i, i + 4)
          .map((ruta) => leerUno(piezas, ruta, leidos, companyId, quotationId)),
      );
    }
  };
  const faltan = rutas.filter((r) => !leidos.has(r));
  await leerVarios(
    [
      ...faltan.filter((r) => !rechazados.has(r)),
      ...faltan.filter((r) => rechazados.has(r)),
    ].slice(0, TOPE_DE_LECTURAS),
  );
  // Los del mismo monto y día leídos antes de la 248 se leen otra vez: falta
  // el número de operación, que dice si son el mismo pago (caso 486).
  await leerVarios(
    mismoMontoYDiaSinOperacion(leidos).slice(0, TOPE_DE_LECTURAS),
  );
  return leidos;
}

/** Lee un comprobante y lo deja en `leidos` y en la caché. Si ya estaba leído,
 *  solo suma el número de operación y la hora: ni el monto ni la fecha
 *  cambian, y si ahora falla, queda lo de antes. */
async function leerUno(
  { repo, lector, logger }: Piezas,
  ruta: string,
  leidos: Map<string, LeidoDelComprobante>,
  companyId: number,
  quotationId: string,
) {
  const antes = leidos.get(ruta);
  let archivo: Buffer;
  try {
    archivo = await repo.descargarComprobante(ruta);
  } catch (error) {
    logger.warn(`el comprobante ${ruta} no se abre: ${mensajeDe(error)}`);
    if (!antes) {
      leidos.set(ruta, {
        es_comprobante: false,
        monto: null,
        fecha: null,
        noSeAbre: true,
      });
    }
    return;
  }
  try {
    const r = await lector.leer(
      archivo,
      ruta.split('/').pop() ?? ruta,
      null,
      companyId,
      quotationId,
    );
    const { medio, ...nuevo } = lecturaParaGuardar(r);
    const leido = antes
      ? { ...antes, operacion: nuevo.operacion, hora: nuevo.hora }
      : nuevo;
    leidos.set(ruta, leido);
    const voucher = r.propuesta?.voucher;
    await repo
      .guardarLectura({
        company_id: companyId,
        quotation_id: quotationId,
        ruta,
        ...leido,
        medio,
        // En un voucher la propina nunca queda vacía (0 si no se leyó):
        // vacía marca una lectura de antes de la 245.
        propina: voucher ? (voucher.propina ?? 0) : null,
        total: voucher?.total ?? null,
        tarjeta: voucher?.tarjeta ?? null,
      })
      .catch((e: unknown) => logger.warn(`guardar lectura: ${mensajeDe(e)}`));
  } catch (error) {
    logger.warn(`leer el comprobante ${ruta}: ${mensajeDe(error)}`);
  }
}
