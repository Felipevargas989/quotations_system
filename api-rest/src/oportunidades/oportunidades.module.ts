import { Module } from '@nestjs/common';
import { ClientsModule } from 'src/clients/clients.module';
import { PaymentsModule } from 'src/payments/payments.module';
import { QuotationFollowupsModule } from 'src/quotation-followups/quotation-followups.module';
import { QuotationsModule } from 'src/quotations/quotations.module';
import { AdjuntosRepository } from './adjuntos/adjuntos.repository';
import { AdjuntosService } from './adjuntos/adjuntos.service';
import { LicifyService } from './adjuntos/licify.service';
import {
  AnalisisRepository,
  ValidacionRepository,
} from './analisis/analisis.repository';
import { AnalisisService } from './analisis/analisis.service';
import { PrepararLaLicitacionService } from './analisis/preparar-la-licitacion.service';
import { ValidacionService } from './analisis/validacion.service';
import { AprendizajesController } from './aprendizajes/aprendizajes.controller';
import { AprendizajesRepository } from './aprendizajes/aprendizajes.repository';
import { AprendizajesService } from './aprendizajes/aprendizajes.service';
import { ComparacionController } from './comparacion/comparacion.controller';
import { ComparacionService } from './comparacion/comparacion.service';
import { PorQuePerdimosService } from './comparacion/por-que-perdimos.service';
import { ReclamosService } from './comparacion/reclamos.service';
import { ActasDeLaZonaService } from './competencia/actas.service';
import { CompetenciaCronService } from './competencia/competencia-cron.service';
import { CompetenciaController } from './competencia/competencia.controller';
import { CompetenciaRepository } from './competencia/competencia.repository';
import { CompetenciaService } from './competencia/competencia.service';
import { CotizantesService } from './competencia/cotizantes.service';
import { GanadasDelMercadoRepository } from './competencia/ganadas-del-mercado.repository';
import { OfertasDeLaCompetenciaService } from './competencia/ofertas-de-la-competencia.service';
import { ResultadosRepository } from './competencia/resultados.repository';
import { ResultadosDePostuladasService } from './competencia/resultados.service';
import { RubroService } from './competencia/rubro.service';
import { DatosAbiertosCronService } from './datos-abiertos/datos-abiertos-cron.service';
import { DatosAbiertosController } from './datos-abiertos/datos-abiertos.controller';
import { DatosAbiertosRepository } from './datos-abiertos/datos-abiertos.repository';
import { DatosAbiertosService } from './datos-abiertos/datos-abiertos.service';
import { MercadoDeLaZonaRepository } from './datos-abiertos/mercado-de-la-zona.repository';
import { CerradasSinPostularRepository } from './decisiones/cerradas-sin-postular.repository';
import { CerradasSinPostularService } from './decisiones/cerradas-sin-postular.service';
import { DecisionesRepository } from './decisiones/decisiones.repository';
import { EventiaRepository } from './eventia/eventia.repository';
import { FichaRepository } from './ficha/ficha.repository';
import { GeneracionRepository } from './generacion/generacion.repository';
import { GeneracionService } from './generacion/generacion.service';
import { HistoriaRepository } from './historia/historia.repository';
import { HistoriaService } from './historia/historia.service';
import { SeVieneRepository } from './historia/se-viene.repository';
import { SeVieneService } from './historia/se-viene.service';
import { LecturaCortaRepository } from './lectura-corta/lectura-corta.repository';
import { LecturaCortaService } from './lectura-corta/lectura-corta.service';
import { LecturaService } from './lectura/lectura.service';
import { MercadoPublicoClient } from './mercado-publico/mercado-publico.client';
import { MisLicitacionesService } from './mias/mis-licitaciones.service';
import { LeerRespaldoService } from './oferente/leer-respaldo.service';
import { LoQueSabemosRepository } from './oferente/lo-que-sabemos.repository';
import { LoQueSabemosService } from './oferente/lo-que-sabemos.service';
import { OferenteRepository } from './oferente/oferente.repository';
import { OferenteService } from './oferente/oferente.service';
import { RespaldosDePostVentaService } from './oferente/respaldos-de-post-venta.service';
import { OportunidadesCronService } from './oportunidades-cron.service';
import { OportunidadesController } from './oportunidades.controller';
import { OportunidadesRepository } from './oportunidades.repository';
import { OportunidadesService } from './oportunidades.service';
import { AceptarLaGanadaService } from './postulacion/aceptar-la-ganada.service';
import { ArmarLaOfertaService } from './postulacion/armar-la-oferta.service';
import { ArmarPostulacionService } from './postulacion/armar-postulacion.service';
import { CotizacionDeLaPostulacionService } from './postulacion/cotizacion-de-la-postulacion.service';
import { EditorDelWordController } from './postulacion/editor-del-word.controller';
import { EditorDelWordService } from './postulacion/editor-del-word.service';
import { ElSetService } from './postulacion/el-set.service';
import { LaCotizacionDetalladaService } from './postulacion/la-cotizacion-detallada.service';
import { LaExperienciaService } from './postulacion/la-experiencia.service';
import { LasDeclaracionesService } from './postulacion/las-declaraciones.service';
import { LasPreguntasService } from './postulacion/las-preguntas.service';
import { LoPostuladoService } from './postulacion/lo-postulado.service';
import { PostulacionController } from './postulacion/postulacion.controller';
import { PostulacionRepository } from './postulacion/postulacion.repository';
import { PreguntasController } from './preguntas/preguntas.controller';
import { PreguntasRepository } from './preguntas/preguntas.repository';
import { PreguntasService } from './preguntas/preguntas.service';
import { RadarMunicipalController } from './radar-municipal/radar-municipal.controller';
import { RadarMunicipalRepository } from './radar-municipal/radar-municipal.repository';
import { RadarMunicipalService } from './radar-municipal/radar-municipal.service';
import { RadarService } from './radar.service';
import { ResumenDeNegocioService } from './seguimiento/resumen-de-negocio.service';
import { SeguimientoController } from './seguimiento/seguimiento.controller';
import { SemaforoController } from './semaforo/semaforo.controller';
import { SemaforoRepository } from './semaforo/semaforo.repository';
import { SemaforoService } from './semaforo/semaforo.service';

// El módulo de Oportunidades (doc 17). Sprint 1: el radar; sprint 2: la
// pantalla (bandeja, ficha y configuración); después, las bases y anexos
// que sube la empresa (adjuntos/), lo que lee de ellas la IA (analisis/) y
// los documentos que hace la IA (generacion/: anexos, firma, propuesta).
// Desde el 19-10, la cotización de la postulación (postulacion/, decisión
// 29): usa el cotizador, los clientes y la bitácora.
@Module({
  imports: [
    QuotationsModule,
    ClientsModule,
    QuotationFollowupsModule,
    // Decisión 104: la cotización de una ganada queda aceptada con su plan.
    PaymentsModule,
  ],
  controllers: [
    SemaforoController,
    CompetenciaController,
    DatosAbiertosController,
    RadarMunicipalController,
    PreguntasController,
    OportunidadesController,
    PostulacionController,
    EditorDelWordController,
    SeguimientoController,
    ComparacionController,
    AprendizajesController,
  ],
  providers: [
    SemaforoRepository,
    SemaforoService,
    CompetenciaRepository,
    GanadasDelMercadoRepository,
    CompetenciaService,
    ActasDeLaZonaService,
    RubroService,
    CotizantesService,
    ResultadosRepository,
    ResultadosDePostuladasService,
    OfertasDeLaCompetenciaService,
    PorQuePerdimosService,
    ReclamosService,
    CompetenciaCronService,
    DatosAbiertosRepository,
    DatosAbiertosService,
    DatosAbiertosCronService,
    MercadoDeLaZonaRepository,
    RadarMunicipalRepository,
    RadarMunicipalService,
    PreguntasRepository,
    PreguntasService,
    ResumenDeNegocioService,
    ComparacionService,
    AprendizajesRepository,
    AprendizajesService,
    DecisionesRepository,
    CerradasSinPostularRepository,
    CerradasSinPostularService,
    PostulacionRepository,
    CotizacionDeLaPostulacionService,
    AceptarLaGanadaService,
    ArmarLaOfertaService,
    LoPostuladoService,
    ElSetService,
    ArmarPostulacionService,
    LaCotizacionDetalladaService,
    LasDeclaracionesService,
    LaExperienciaService,
    EditorDelWordService,
    MercadoPublicoClient,
    LecturaService,
    OportunidadesRepository,
    OportunidadesService,
    FichaRepository,
    AdjuntosRepository,
    AdjuntosService,
    LicifyService,
    AnalisisRepository,
    AnalisisService,
    PrepararLaLicitacionService,
    LecturaCortaService,
    LecturaCortaRepository,
    ValidacionRepository,
    ValidacionService,
    GeneracionRepository,
    GeneracionService,
    MisLicitacionesService,
    EventiaRepository,
    OferenteRepository,
    OferenteService,
    LeerRespaldoService,
    // Decisión 119, parte 3 (migración 190).
    LoQueSabemosRepository,
    LoQueSabemosService,
    LasPreguntasService,
    RespaldosDePostVentaService,
    HistoriaRepository,
    HistoriaService,
    SeVieneRepository,
    SeVieneService,
    RadarService,
    OportunidadesCronService,
  ],
})
export class OportunidadesModule {}
