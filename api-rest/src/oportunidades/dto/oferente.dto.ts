import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { TIPOS_DE_DOCUMENTO } from '../oferente/oferente.service';

/** Los datos de la empresa como oferente (doc 17 §5.5). Vacío = borrar el
 *  dato. El nombre y los datos bancarios NO van aquí: viven en
 *  Configuración de empresa. */
export class GuardarOferenteDto {
  @IsOptional() @IsString() @MaxLength(200) razon_social?: string;
  @IsOptional() @IsString() @MaxLength(20) rut?: string;
  @IsOptional() @IsString() @MaxLength(200) giro?: string;
  @IsOptional() @IsString() @MaxLength(300) direccion?: string;
  @IsOptional() @IsString() @MaxLength(100) comuna?: string;
  @IsOptional() @IsString() @MaxLength(100) region?: string;
  @IsOptional() @IsString() @MaxLength(40) telefono?: string;
  @IsOptional() @IsString() @MaxLength(200) correo?: string;
  @IsOptional() @IsString() @MaxLength(200) representante_nombre?: string;
  @IsOptional() @IsString() @MaxLength(20) representante_rut?: string;
  @IsOptional() @IsString() @MaxLength(100) representante_cargo?: string;
  // La nacionalidad y la profesión del representante (migración 197).
  @IsOptional() @IsString() @MaxLength(100) representante_nacionalidad?: string;
  @IsOptional() @IsString() @MaxLength(100) representante_profesion?: string;
  // El contacto del representante y del coordinador (migración 154).
  @IsOptional() @IsString() @MaxLength(200) representante_correo?: string;
  @IsOptional() @IsString() @MaxLength(40) representante_telefono?: string;
  @IsOptional() @IsString() @MaxLength(300) representante_direccion?: string;
  @IsOptional() @IsString() @MaxLength(200) coordinador_nombre?: string;
  @IsOptional() @IsString() @MaxLength(100) coordinador_cargo?: string;
  @IsOptional() @IsString() @MaxLength(200) coordinador_correo?: string;
  @IsOptional() @IsString() @MaxLength(40) coordinador_telefono?: string;
  @IsOptional() @IsString() @MaxLength(200) sitio_web?: string;
  @IsOptional() @IsString() @MaxLength(200) nombre_fantasia?: string;
  @IsOptional() @IsString() @MaxLength(20) coordinador_rut?: string;
  @IsOptional() @IsString() @MaxLength(200) facturacion_nombre?: string;
  @IsOptional() @IsString() @MaxLength(100) facturacion_cargo?: string;
  @IsOptional() @IsString() @MaxLength(200) facturacion_correo?: string;
  @IsOptional() @IsString() @MaxLength(40) facturacion_telefono?: string;
  @IsOptional() @IsString() @MaxLength(40) pagos_celular?: string;
  @IsOptional() @IsString() @MaxLength(100) vigencia_oferta?: string;
  @IsOptional() @IsString() @MaxLength(200) plazo_entrega?: string;
  @IsOptional() @IsString() @MaxLength(5000) experiencia?: string;
  @IsOptional() @IsString() @MaxLength(5000) instalaciones?: string;
}

/** Los campos que acompañan un documento de la carpeta (multipart). */
export class SubirDocumentoDto {
  @IsIn(TIPOS_DE_DOCUMENTO)
  tipo!: string;

  /** AAAA-MM-DD; vacío = no vence. */
  @IsOptional()
  @Matches(/^(\d{4}-\d{2}-\d{2})?$/, {
    message: 'La fecha de vencimiento va como AAAA-MM-DD.',
  })
  vence?: string;

  /** Solo para un respaldo de experiencia (decisión 34): sus datos en
   *  JSON (número, mandante, contrato, año, monto, fuente). */
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  datos?: string;
}

/** Los clientes privados que se pueden mostrar como experiencia
 *  (decisión 76): sus id de Eventia. */
export class ClientesQueSeMuestranDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  ids!: string[];
}

/** «No usar» un respaldo de experiencia (decisión 56). */
export class MarcarNoUsarDto {
  @IsBoolean()
  no_usar!: boolean;
}
