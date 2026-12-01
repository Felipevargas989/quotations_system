import { mensajeDe } from 'src/logging/mensaje-de-error';
import type { AnalisisRepository } from '../analisis/analisis.repository';
import { hoyEnChile } from '../analisis/comun';
import type { EventiaRepository } from '../eventia/eventia.repository';
import { conLoQueRespondio, respuestasDe } from '../oferente/lo-que-sabemos';
import type { OferenteRepository } from '../oferente/oferente.repository';
import { OFERENTE_VACIO } from '../oferente/oferente.service';
import type { OportunidadesRepository } from '../oportunidades.repository';
import { noSiEstaCongelada } from '../postulacion/congelada';
import { sePuedeMostrar } from '../postulacion/la-experiencia';
import type { LoPostuladoService } from '../postulacion/lo-postulado.service';
import {
  type Aclaracion,
  memoriaDeLaLicitacion,
} from '../preguntas/lo-aclarado';
import {
  type ContextoDeGeneracion,
  fechaLarga,
  loQuePidenLasBases,
} from './instrucciones';
import { laCarpetaParaLaIA } from './la-carpeta';

// LO QUE LEE LA IA AL GENERAR LOS ANEXOS, LA PROPUESTA Y LA FIRMA. Salió de
// generacion.service.ts el 22-10 (decisión 68): al sumarle la memoria de la
// licitación, el servicio cruzaba las 800 líneas del portero de la casa.
// Lo que lee: la licitación, la empresa, el último análisis listo de las
// bases con lo aclarado en «Pregúntale a la IA» (lo aclarado manda) y,
// para los anexos y la propuesta, lo que la empresa tiene en Eventia.

export type FichaParaGenerar = NonNullable<
  Awaited<ReturnType<OportunidadesRepository['ficha']>>
>;

export type FuentesDelContexto = {
  analisis: Pick<AnalisisRepository, 'ultimo'>;
  oferente: Pick<OferenteRepository, 'oferente' | 'empresa' | 'respaldos'> &
    // La carpeta de «Mi empresa» (decisión 121); sin ella, la IA no la ve.
    // El RUT de la coordinadora sale de Personas (01-12).
    Partial<Pick<OferenteRepository, 'documentos' | 'rutDeLaPersona'>>;
  eventia: Pick<EventiaRepository, 'carta' | 'eventosRealizados'>;
  loPostulado: Pick<LoPostuladoService, 'paraDocumentos'>;
  /** La memoria de la licitación (decisión 68); sin ella, nada aclarado. */
  preguntas?: {
    aclarado(companyId: number, oportunidadId: number): Promise<Aclaracion[]>;
  };
  avisar: (mensaje: string) => void;
};

/** `conEventia`: también la carta y los eventos realizados de los últimos
 *  4 años (anexos y propuesta; la firma no los necesita). */
export async function contextoDeGeneracion(
  f: FuentesDelContexto,
  companyId: number,
  oportunidadId: number,
  ficha: FichaParaGenerar,
  conEventia = false,
) {
  noSiEstaCongelada(ficha.estado); // al postular, se congela (decisión 33)
  const hoy = hoyEnChile();
  const haceCuatroAnios = `${Number(hoy.slice(0, 4)) - 4}${hoy.slice(4)}`;
  const [
    analisis,
    oferente,
    empresa,
    carta,
    eventos,
    respaldos,
    oferta,
    aclarado,
    documentos,
  ] = await Promise.all([
    f.analisis.ultimo(companyId, oportunidadId),
    f.oferente.oferente(companyId),
    f.oferente.empresa(companyId),
    conEventia ? f.eventia.carta(companyId) : Promise.resolve(null),
    conEventia
      ? f.eventia.eventosRealizados(companyId, haceCuatroAnios)
      : Promise.resolve([]),
    conEventia ? f.oferente.respaldos(companyId) : Promise.resolve([]),
    conEventia
      ? f.loPostulado.paraDocumentos(companyId, oportunidadId)
      : Promise.resolve(null),
    memoriaDeLaLicitacion(f.preguntas, companyId, oportunidadId, f.avisar),
    // Si la carpeta no se puede leer, se arma igual, sin ella.
    conEventia && f.oferente.documentos
      ? f.oferente.documentos(companyId).catch((e: unknown) => {
          f.avisar(`la carpeta de la empresa ${companyId}: ${mensajeDe(e)}`);
          return [];
        })
      : Promise.resolve([]),
  ]);
  // El RUT de la coordinadora: la ficha del oferente no lo tiene; está en
  // Personas (01-12, Felipe: «esos datos los tienes»). Nunca va a un
  // registro: si falla, se avisa sin el valor.
  const coordinadorRut =
    oferente?.coordinador_nombre && f.oferente.rutDeLaPersona
      ? await f.oferente
          .rutDeLaPersona(companyId, oferente.coordinador_nombre)
          .catch((e: unknown) => {
            f.avisar(
              `el RUT de la coordinadora de la empresa ${companyId}: ${mensajeDe(e)}`,
            );
            return null;
          })
      : null;
  const listo =
    analisis?.estado === 'listo' && analisis.resultado ? analisis : null;
  // Lo que ya respondió la empresa (decisión 119, parte 3): lo respondido
  // ya no queda [POR CONFIRMAR].
  const bases = conLoQueRespondio(
    loQuePidenLasBases(listo?.resultado ?? null),
    ficha.exigencias_marcadas,
    respuestasDe(companyId),
  );
  const datos: ContextoDeGeneracion = {
    codigo: ficha.codigo,
    nombre: ficha.proceso.nombre,
    organismo: ficha.proceso.organismo,
    fecha_cierre: ficha.proceso.fecha_cierre,
    hoy,
    hoyLargo: fechaLarga(),
    oferente: { ...OFERENTE_VACIO, ...(oferente ?? {}) },
    empresa,
    coordinador_rut: coordinadorRut,
    // La memoria de la licitación (decisión 68): lo aclarado manda.
    bases: bases ? { ...bases, aclarado } : null,
    carta,
    // Solo los clientes que se pueden mostrar (decisión 76): la IA no
    // nombra a un privado que la empresa no quiere mostrar.
    eventos: eventos.filter((e) =>
      sePuedeMostrar(
        { id: e.cliente_id, tipo: e.tipo_de_cliente },
        oferente?.clientes_que_se_muestran ?? [],
      ),
    ),
    respaldos,
    carpeta: laCarpetaParaLaIA(documentos),
    oferta,
  };
  return {
    datos,
    oferente: datos.oferente,
    analisisId: listo?.id ?? null,
    logoUrl: empresa?.logo_url ?? null,
  };
}
