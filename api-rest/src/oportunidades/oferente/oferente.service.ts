import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { sanitize } from 'src/storage/storage.service';
import { AdjuntosRepository } from '../adjuntos/adjuntos.repository';
import {
  extensionDe,
  nombreLimpio,
  sello,
  TIPOS_POR_EXTENSION,
} from '../adjuntos/adjuntos.service';
import { EventiaRepository } from '../eventia/eventia.repository';
import {
  type DocumentoDeEmpresa,
  type Oferente,
  OferenteRepository,
} from './oferente.repository';
import {
  bajarOrdenDeCompra,
  CODIGO_DE_ORDEN,
  leerOrdenDeCompra,
  type OrdenDeCompra,
} from './orden-de-compra';
import {
  datosDeRespaldo,
  type DatosDeRespaldo,
  TIPO_RESPALDO,
} from './respaldo';
import { eventoConElNumero, mismoNumero } from './respaldos-de-post-venta';

// LA EMPRESA COMO OFERENTE (doc 17, sprint 3, paso 2; §5.5; migración 126).
// Felipe, 17-10: "el rellenado de documentos debe tener primero una forma
// de meter la información de la empresa, la firma (una foto de la firma)".
//
// Los datos con que la empresa se presenta (razón social, RUT, domicilio,
// representante legal), lo que la IA usa para escribir (experiencia,
// instalaciones), la foto de la firma y la carpeta de documentos con su
// vencimiento. El nombre y los datos bancarios se leen de Configuración de
// empresa: aquí solo se muestran. Los archivos van al balde privado, en
// c<empresa>/oferente/, por la misma puerta que el resto (misión storage).

export const TIPOS_DE_DOCUMENTO = [
  'patente',
  'inicio_actividades',
  'programa_integridad',
  'f30',
  // El F30-1 (cumplimiento de obligaciones laborales); Felipe lo usa
  // también para el certificado de la Inspección del Trabajo de no tener
  // reclamos laborales que piden para cobrar (19-10).
  'f30_1',
  'vigencia',
  'resolucion_sanitaria',
  'dj_trabajadores',
  // Lo general para contratar (decisión 38): va en «4. Otros» del set.
  'erut',
  'no_quiebra',
  // Lo que se pide para contratar o pagar y revisa «Validar todo»
  // (decisión 89): la deuda fiscal y el informe comercial.
  'tgr',
  'dicom',
  'estatutos',
  'respaldo_experiencia',
  // El contrato de arriendo o comodato de una patente de otro, y lo que lo
  // valida: va siempre en el set detrás de la patente (decisión 61).
  'respaldo_patente',
  // Las fotos del recinto (decisión 143): van al ZIP cuando las bases
  // piden fotos.
  'fotos_recinto',
  'otro',
] as const;

/** La firma: una imagen chica, idealmente con fondo blanco o
 *  transparente. */
const TIPOS_DE_FIRMA: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};
export const MAX_BYTES_FIRMA = 2 * 1024 * 1024;

/** Los documentos de la carpeta: PDF, imágenes y Word. */
const EXTENSIONES_DE_DOCUMENTO = new Set([
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'doc',
  'docx',
]);
export const MAX_BYTES_DOCUMENTO = 15 * 1024 * 1024;

/** Lo que se usa de un archivo subido: lo que llega de la pantalla o lo que
 *  se trae de Eventia (decisión 45). */
export type ArchivoRecibido = Pick<
  Express.Multer.File,
  'originalname' | 'size' | 'buffer'
>;

const RUT = /^\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]$/;

const CAMPOS: ReadonlyArray<keyof Oferente> = [
  'razon_social',
  'rut',
  'giro',
  'direccion',
  'comuna',
  'region',
  'telefono',
  'correo',
  'representante_nombre',
  'representante_rut',
  'representante_cargo',
  'representante_nacionalidad',
  'representante_profesion',
  'representante_correo',
  'representante_telefono',
  'representante_direccion',
  'coordinador_nombre',
  'coordinador_cargo',
  'coordinador_correo',
  'coordinador_telefono',
  'sitio_web',
  'nombre_fantasia',
  'coordinador_rut',
  'facturacion_nombre',
  'facturacion_cargo',
  'facturacion_correo',
  'facturacion_telefono',
  'pagos_celular',
  'vigencia_oferta',
  'plazo_entrega',
  'experiencia',
  'instalaciones',
];

export const OFERENTE_VACIO: Oferente = {
  razon_social: null,
  rut: null,
  giro: null,
  direccion: null,
  comuna: null,
  region: null,
  telefono: null,
  correo: null,
  representante_nombre: null,
  representante_rut: null,
  representante_cargo: null,
  representante_nacionalidad: null,
  representante_profesion: null,
  representante_correo: null,
  representante_telefono: null,
  representante_direccion: null,
  coordinador_nombre: null,
  coordinador_cargo: null,
  coordinador_correo: null,
  coordinador_telefono: null,
  sitio_web: null,
  nombre_fantasia: null,
  coordinador_rut: null,
  facturacion_nombre: null,
  facturacion_cargo: null,
  facturacion_correo: null,
  facturacion_telefono: null,
  pagos_celular: null,
  vigencia_oferta: null,
  plazo_entrega: null,
  experiencia: null,
  instalaciones: null,
  firma_ruta: null,
  firma_subida_en: null,
  clientes_que_se_muestran: [],
};

export type VistaDelOferente = {
  oferente: Oferente;
  /** De Configuración de empresa, solo a la vista. */
  empresa: {
    nombre: string | null;
    /** Decisión 47: la página web se cambia en Configuración. */
    sitio_web: string | null;
    banco: {
      rut: string | null;
      banco: string | null;
      tipo_cuenta: string | null;
      numero: string | null;
      titular: string | null;
    } | null;
  };
  documentos: DocumentoDeEmpresa[];
};

@Injectable()
export class OferenteService {
  constructor(
    private readonly repo: OferenteRepository,
    private readonly archivos: AdjuntosRepository,
    private readonly eventia: EventiaRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OferenteService.name);
  }

  /** ¿Ese respaldo ya está en el sistema? (decisión 77; Felipe: "al momento
   *  de subir una experiencia, valide si ya existe en el sistema, para no
   *  generar duplicidades"). Primero en «Mi empresa», por el número leído
   *  (sin espacios, mayúsculas ni ceros adelante); después en los
   *  documentos de los eventos de Post-venta, por el nombre del archivo,
   *  porque esos no están leídos. null = no está. */
  async dondeYaEsta(companyId: number, numero: string): Promise<string | null> {
    if (!numero.trim()) return null;
    const [documentos, eventos] = await Promise.all([
      this.repo.documentos(companyId),
      this.eventia.documentosDeExperiencia(companyId, '9999-12-31'),
    ]);
    const enLaCarpeta = documentos.find(
      (d) =>
        d.tipo === TIPO_RESPALDO &&
        typeof d.datos?.numero === 'string' &&
        mismoNumero(d.datos.numero, numero),
    );
    if (enLaCarpeta) {
      const dia = new Date(enLaCarpeta.creado_en).toLocaleDateString('es-CL', {
        timeZone: 'America/Santiago',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      return `Ya está en «Mi empresa»: ${enLaCarpeta.nombre}, subida el ${dia}.`;
    }
    const evento = eventoConElNumero(eventos, numero);
    return evento
      ? `Ya está en Post-venta, en el evento N° ${evento.numero}${evento.cliente ? ` (${evento.cliente})` : ''}.`
      : null;
  }

  async ver(companyId: number): Promise<VistaDelOferente> {
    const [oferente, empresa, documentos] = await Promise.all([
      this.repo.oferente(companyId),
      this.repo.empresa(companyId),
      this.repo.documentos(companyId),
    ]);
    const b = empresa?.bank_details;
    return {
      oferente: { ...OFERENTE_VACIO, ...(oferente ?? {}) },
      empresa: {
        nombre: empresa?.name ?? null,
        sitio_web: empresa?.sitio_web?.trim() || null,
        banco: b
          ? {
              rut: b.rut ?? null,
              banco: b.banco ?? null,
              tipo_cuenta: b.tipo_cuenta ?? null,
              numero: b.numero ?? null,
              titular: b.titular ?? null,
            }
          : null,
      },
      documentos,
    };
  }

  /** Guarda lo que viene: sin espacios de más, y vacío = sin dato. Los RUT
   *  tienen que tener forma de RUT. */
  /** Los clientes privados que se pueden mostrar como experiencia
   *  (decisión 76; Felipe: "CCU es buena opción porque es un cliente
   *  fidelizado... Fepasa no tanto, prefiero esconderlo"). Solo clientes de
   *  la empresa; los públicos se muestran solos y los particulares nunca
   *  (`sePuedeMostrar`). */
  async guardarClientesQueSeMuestran(
    companyId: number,
    ids: readonly string[],
  ): Promise<VistaDelOferente> {
    const pedidos = [...new Set(ids)];
    const propios = new Set(
      await this.repo.clientesDeLaEmpresa(companyId, pedidos),
    );
    await this.repo.guardar(companyId, {
      clientes_que_se_muestran: pedidos.filter((id) => propios.has(id)),
    });
    return this.ver(companyId);
  }

  async guardar(
    companyId: number,
    dto: Partial<Record<keyof Oferente, string>>,
  ): Promise<VistaDelOferente> {
    const cambios: Partial<Oferente> = {};
    for (const campo of CAMPOS) {
      const valor = dto[campo];
      if (valor === undefined) continue;
      const limpio = valor.replace(/[ \t]+/g, ' ').trim();
      (cambios as Record<string, string | null>)[campo] = limpio || null;
    }
    if (Object.keys(cambios).length === 0) {
      throw new BadRequestException('No hay nada que guardar.');
    }
    for (const campo of ['rut', 'representante_rut'] as const) {
      const rut = cambios[campo];
      if (rut && !RUT.test(rut)) {
        throw new BadRequestException(
          `"${rut}" no tiene forma de RUT (12.345.678-9).`,
        );
      }
    }
    await this.repo.guardar(companyId, cambios);
    return this.ver(companyId);
  }

  /** La foto de la firma: reemplaza la anterior (y la borra del balde). */
  async subirFirma(
    companyId: number,
    archivo: Express.Multer.File | undefined,
  ): Promise<VistaDelOferente> {
    if (!archivo) throw new BadRequestException('No llegó ninguna imagen.');
    const ext = extensionDe(nombreLimpio(archivo.originalname));
    const tipo = TIPOS_DE_FIRMA[ext];
    if (!tipo) {
      throw new BadRequestException(
        'La firma va como imagen: PNG, JPG o WebP.',
      );
    }
    if (archivo.size <= 0 || archivo.size > MAX_BYTES_FIRMA) {
      throw new BadRequestException('La imagen de la firma pesa más de 2 MB.');
    }
    const anterior = (await this.repo.oferente(companyId))?.firma_ruta ?? null;
    const ruta = `c${companyId}/oferente/firma_${sello()}.${ext}`;
    await this.archivos.subirArchivo(ruta, archivo.buffer, tipo);
    try {
      await this.repo.guardar(companyId, {
        firma_ruta: ruta,
        firma_subida_en: new Date().toISOString(),
      });
    } catch (error) {
      await this.archivos.borrarArchivo(ruta);
      throw error;
    }
    if (anterior) await this.borrarSinRomper(anterior);
    return this.ver(companyId);
  }

  async borrarFirma(companyId: number): Promise<VistaDelOferente> {
    const anterior = (await this.repo.oferente(companyId))?.firma_ruta ?? null;
    if (!anterior) throw new NotFoundException('No hay firma guardada.');
    await this.repo.guardar(companyId, {
      firma_ruta: null,
      firma_subida_en: null,
    });
    await this.borrarSinRomper(anterior);
    return this.ver(companyId);
  }

  async subirDocumento(
    companyId: number,
    cuentaId: string,
    archivo: ArchivoRecibido | undefined,
    dto: { tipo: string; vence?: string; datos?: string },
  ): Promise<DocumentoDeEmpresa> {
    if (!archivo) throw new BadRequestException('No llegó ningún archivo.');
    // Un respaldo de experiencia lleva sus datos para el anexo (decisión
    // 34) y no vence.
    let datos: DatosDeRespaldo | null = null;
    if (dto.tipo === TIPO_RESPALDO) {
      const leidos = datosDeRespaldo(dto.datos);
      if ('problema' in leidos) throw new BadRequestException(leidos.problema);
      datos = leidos;
      // Sin duplicados (decisión 77): lo mismo no se guarda dos veces.
      const yaEsta = await this.dondeYaEsta(companyId, datos.numero);
      if (yaEsta) {
        throw new ConflictException(`${yaEsta} No se guarda otra vez.`);
      }
    }
    const nombre = nombreLimpio(archivo.originalname);
    const ext = extensionDe(nombre);
    if (!EXTENSIONES_DE_DOCUMENTO.has(ext)) {
      throw new BadRequestException(
        `"${nombre}" no se puede subir: sirven PDF, Word e imágenes.`,
      );
    }
    if (archivo.size <= 0) {
      throw new BadRequestException(`"${nombre}" está vacío.`);
    }
    if (archivo.size > MAX_BYTES_DOCUMENTO) {
      throw new BadRequestException(`"${nombre}" pesa más de 15 MB.`);
    }
    const ruta = `c${companyId}/oferente/documentos/${sello()}_${sanitize(nombre)}`;
    const tipoArchivo = TIPOS_POR_EXTENSION[ext];
    await this.archivos.subirArchivo(ruta, archivo.buffer, tipoArchivo);
    try {
      return await this.repo.guardarDocumento({
        company_id: companyId,
        tipo: dto.tipo,
        nombre,
        ruta,
        tipo_archivo: tipoArchivo,
        bytes: archivo.size,
        vence: datos ? null : dto.vence?.trim() || null,
        ...(datos ? { datos } : {}),
        subido_por: await this.archivos.perfilDe(companyId, cuentaId),
      });
    } catch (error) {
      await this.archivos.borrarArchivo(ruta);
      throw error;
    }
  }

  /** «No usar» (decisión 56; Felipe, 20-10: "es más fácil la mantención...
   *  si solo marco lo que no quiero mostrar"): el respaldo queda en la
   *  carpeta, pero la IA no lo ve. */
  async marcarNoUsar(
    companyId: number,
    id: number,
    noUsar: boolean,
  ): Promise<VistaDelOferente> {
    const fila = await this.repo.marcarNoUsar(companyId, id, noUsar);
    if (!fila) throw new NotFoundException('No encontramos ese respaldo.');
    return this.ver(companyId);
  }

  async borrarDocumento(
    companyId: number,
    id: number,
  ): Promise<{ borrado: true }> {
    const fila = await this.repo.borrarDocumento(companyId, id);
    if (!fila) throw new NotFoundException('No encontramos ese documento.');
    await this.borrarSinRomper(fila.ruta);
    return { borrado: true };
  }

  /** La ficha pública de una orden de compra, para completar un respaldo
   *  de experiencia (decisión 34). Avisa si la orden es de otro proveedor. */
  async ordenDeCompra(
    companyId: number,
    codigo: string,
  ): Promise<{ orden: OrdenDeCompra; aviso: string | null }> {
    const numero = codigo.trim().toUpperCase();
    if (!CODIGO_DE_ORDEN.test(numero)) {
      throw new BadRequestException(
        'Ese no es un número de orden de compra (por ejemplo, 4352-103-SE23).',
      );
    }
    let html: string;
    try {
      html = await this.bajarLaOrden(numero);
    } catch (error) {
      this.logger.warn(`orden de compra ${numero}: ${mensajeDe(error)}`);
      throw new BadRequestException(
        'Mercado Público no respondió. Inténtalo de nuevo en un rato.',
      );
    }
    const orden = leerOrdenDeCompra(html);
    if (!orden) {
      throw new NotFoundException(
        'No encontramos esa orden de compra en Mercado Público.',
      );
    }
    const propio = (await this.repo.oferente(companyId))?.rut ?? null;
    const soloRut = (r: string) => r.replace(/[^\dkK]/g, '').toUpperCase();
    const aviso =
      propio &&
      orden.rut_proveedor &&
      soloRut(propio) !== soloRut(orden.rut_proveedor)
        ? `Esta orden de compra es de otro proveedor (RUT ${orden.rut_proveedor}).`
        : null;
    return { orden, aviso };
  }

  /** Las pruebas la reemplazan: nunca salen a Mercado Público. */
  protected bajarLaOrden(codigo: string): Promise<string> {
    return bajarOrdenDeCompra(codigo);
  }

  /** Si el balde falla, queda un archivo que nadie ve (inofensivo) y se
   *  anota; lo que pidió la persona igual queda hecho. */
  private async borrarSinRomper(ruta: string): Promise<void> {
    try {
      if (!(await this.archivos.borrarArchivo(ruta))) {
        this.logger.warn(`no se pudo borrar del balde: ${ruta}`);
      }
    } catch (error) {
      this.logger.warn(
        `no se pudo borrar del balde: ${ruta} (${mensajeDe(error)})`,
      );
    }
  }
}
