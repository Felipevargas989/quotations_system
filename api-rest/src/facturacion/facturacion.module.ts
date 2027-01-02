import { Module } from '@nestjs/common';
import { AlohaModule } from 'src/aloha/aloha.module';
import { ClientsModule } from 'src/clients/clients.module';
import { EmailModule } from 'src/email/email.module';
import { QuotationFollowupsModule } from 'src/quotation-followups/quotation-followups.module';
import { BoletasDeAlohaController } from './aloha/boletas-de-aloha.controller';
import { BoletasDeAlohaService } from './aloha/boletas-de-aloha.service';
import { BoleteadoDeAlohaRepository } from './aloha/boleteado.repository';
import { CobrosController } from './aloha/cobros.controller';
import { CobrosRepository } from './aloha/cobros.repository';
import { CobrosService } from './aloha/cobros.service';
import { EntradaAutomaticaRepository } from './aloha/entrada-automatica.repository';
import { EntradaAutomaticaService } from './aloha/entrada-automatica.service';
import { FacturasAprobadasController } from './aprobadas/facturas-aprobadas.controller';
import { FacturasAprobadasRepository } from './aprobadas/facturas-aprobadas.repository';
import { FacturasAprobadasService } from './aprobadas/facturas-aprobadas.service';
import { BoletasController } from './boletas/boletas.controller';
import { BoletasRepository } from './boletas/boletas.repository';
import { BoletasService } from './boletas/boletas.service';
import { CajaController } from './caja/caja.controller';
import { CajaRepository } from './caja/caja.repository';
import { CajaService } from './caja/caja.service';
import { CorreccionesDeMedioService } from './caja/correcciones-de-medio.service';
import { EntradasDelTurnoService } from './caja/entradas.service';
import { MovimientosDelCierreService } from './caja/movimientos-del-cierre.service';
import { FacturasAnterioresController } from './facturas-anteriores/facturas-anteriores.controller';
import { FacturasAnterioresRepository } from './facturas-anteriores/facturas-anteriores.repository';
import { FacturasAnterioresService } from './facturas-anteriores/facturas-anteriores.service';
import { ValidacionDelCierreService } from './caja/validacion-del-cierre.service';
import { CuentaDelClienteController } from './cuenta-del-cliente/cuenta-del-cliente.controller';
import { CuentaDelClienteRepository } from './cuenta-del-cliente/cuenta-del-cliente.repository';
import { CuentaDelClienteService } from './cuenta-del-cliente/cuenta-del-cliente.service';
import { FacturasTraidasController } from './facturas-traidas/facturas-traidas.controller';
import { FacturasTraidasRepository } from './facturas-traidas/facturas-traidas.repository';
import { FacturasTraidasService } from './facturas-traidas/facturas-traidas.service';
import { ConexionConFacturacionCl } from './facturas/conexion';
import { CopiasEnElEventoRepository } from './facturas/copias-en-el-evento.repository';
import { DocumentosTributariosRepository } from './facturas/documentos-tributarios.repository';
import { FacturaSinEventoController } from './facturas/factura-sin-evento.controller';
import { FacturasDelEventoService } from './facturas/facturas-del-evento.service';
import { FacturasController } from './facturas/facturas.controller';
import { FacturasService } from './facturas/facturas.service';
import { PorFacturarController } from './facturas/por-facturar.controller';
import { PorFacturarService } from './facturas/por-facturar.service';
import { RetomarPdfsAlEncender } from './facturas/retomar-pdfs-al-encender';
import { NominaSiiCronService } from './nomina-sii/nomina-sii-cron.service';
import { NominaSiiController } from './nomina-sii/nomina-sii.controller';
import { NominaSiiRepository } from './nomina-sii/nomina-sii.repository';
import { NominaSiiService } from './nomina-sii/nomina-sii.service';
import { NotasDeVentaController } from './notas-de-venta/notas-de-venta.controller';
import { NotasDeVentaRepository } from './notas-de-venta/notas-de-venta.repository';
import { NotasDeVentaService } from './notas-de-venta/notas-de-venta.service';
import { NotasController } from './notas/notas.controller';
import { NotasService } from './notas/notas.service';
import { LeerOrdenDeCompraService } from './ordenes-de-compra/leer-orden-de-compra.service';
import { OrdenesDeCompraController } from './ordenes-de-compra/ordenes-de-compra.controller';
import { OrdenesDeCompraRepository } from './ordenes-de-compra/ordenes-de-compra.repository';
import { OrdenesDeCompraService } from './ordenes-de-compra/ordenes-de-compra.service';
import { ImpresoraDeProFormas } from './pro-forma/impresora-de-pro-formas';
import { ProFormaRepository } from './pro-forma/pro-forma.repository';
import { ProFormaService } from './pro-forma/pro-forma.service';
import { PulserasController } from './pulseras/pulseras.controller';
import { PulserasRepository } from './pulseras/pulseras.repository';
import { PulserasService } from './pulseras/pulseras.service';
import { RecibidosController } from './recibidos/recibidos.controller';
import { RecibidosRepository } from './recibidos/recibidos.repository';
import { RecibidosService } from './recibidos/recibidos.service';
import { SolicitudesController } from './solicitudes/solicitudes.controller';
import { SolicitudesRepository } from './solicitudes/solicitudes.repository';
import { SolicitudesService } from './solicitudes/solicitudes.service';

/**
 * LA FACTURACIÓN ELECTRÓNICA (doc 19). Las órdenes de compra de cada evento
 * (paso 2a), su lectura con BelIA (paso 2b) y la factura del evento (paso
 * 2c): el borrador, la vista previa y la emisión contra facturacion.cl
 * SIMULADO (`facturas/conexion.ts`; la conexión de verdad es el paso 5), y
 * las boletas de recepción (paso 3, `boletas/`), y la lista de Facturación
 * con la cadena de anulaciones y las notas de crédito y de débito (paso 4,
 * `notas/`). Es el módulo propio `facturacion`: solo Valle del Sol.
 */
@Module({
  // El correo: el resumen del cierre de la caja (doc 19 §9.43).
  // Aloha: «Por boletear» de las cabañas (doc 26 §4).
  imports: [ClientsModule, QuotationFollowupsModule, EmailModule, AlohaModule],
  controllers: [
    OrdenesDeCompraController,
    FacturasController,
    BoletasController,
    NotasController,
    PorFacturarController,
    // La cuenta del cliente, en su ficha (doc 19 §9.97).
    CuentaDelClienteController,
    FacturaSinEventoController,
    NominaSiiController,
    FacturasAnterioresController,
    FacturasTraidasController,
    RecibidosController,
    CajaController,
    // Las solicitudes de recepción (doc 19 §9.45).
    SolicitudesController,
    // Las facturas aprobadas que esperan (doc 19 §9.48).
    FacturasAprobadasController,
    // Las pulseras de recepción (doc 19 §9.49).
    PulserasController,
    // «Por boletear» desde Aloha (doc 26 §4).
    BoletasDeAlohaController,
    // El cobro de las cabañas en recepción (doc 26 §7).
    CobrosController,
    // Las notas de venta de «Emitidos» (doc 19 §9.84).
    NotasDeVentaController,
  ],
  providers: [
    CuentaDelClienteService,
    CuentaDelClienteRepository,
    BoletasDeAlohaService,
    BoleteadoDeAlohaRepository,
    CobrosService,
    CobrosRepository,
    // Los pagos de Aloha entran solos a la caja (doc 26 §7.5).
    EntradaAutomaticaService,
    EntradaAutomaticaRepository,
    CajaService,
    EntradasDelTurnoService,
    CorreccionesDeMedioService,
    MovimientosDelCierreService,
    ValidacionDelCierreService,
    CajaRepository,
    PulserasService,
    PulserasRepository,
    SolicitudesService,
    SolicitudesRepository,
    FacturasAprobadasService,
    FacturasAprobadasRepository,
    OrdenesDeCompraService,
    OrdenesDeCompraRepository,
    LeerOrdenDeCompraService,
    FacturasService,
    PorFacturarService,
    // Lo facturado de un evento, para BelIA (doc 20 §21): solo lee.
    FacturasDelEventoService,
    DocumentosTributariosRepository,
    ConexionConFacturacionCl,
    BoletasService,
    BoletasRepository,
    NotasService,
    NominaSiiService,
    NominaSiiCronService,
    NominaSiiRepository,
    FacturasAnterioresService,
    FacturasAnterioresRepository,
    FacturasTraidasService,
    FacturasTraidasRepository,
    RecibidosService,
    RecibidosRepository,
    // La factura pro forma (doc 19 §9.63).
    ProFormaService,
    ProFormaRepository,
    ImpresoraDeProFormas,
    // Las notas de venta de «Emitidos» (doc 19 §9.84).
    NotasDeVentaService,
    NotasDeVentaRepository,
    // Al encender, las facturas que esperan su PDF siguen esperando
    // (doc 19 §9.64).
    RetomarPdfsAlEncender,
    CopiasEnElEventoRepository,
  ],
  exports: [
    OrdenesDeCompraService,
    FacturasDelEventoService,
    // Lo que falta por facturar, para el forecast (doc 29 §3.1).
    PorFacturarService,
  ],
})
export class FacturacionModule {}
