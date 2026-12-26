import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MOTIVOS_DE_CIERRE, type MotivoDeCierre } from './motivos';
import {
  ETIQUETAS,
  type ACargoDe,
  type Etiqueta,
  type ModoDeBelia,
  type Orden,
  type Vista,
} from './tipos';

export class BandejaDto {
  @IsOptional()
  @IsIn(['abiertas', 'pospuestas', 'cerradas', 'todas'])
  vista?: Vista;

  @IsOptional()
  @IsIn(['nuevas', 'antiguas'])
  orden?: Orden;

  @IsOptional()
  @IsIn(['si'])
  sin_responder?: 'si';

  @IsOptional()
  @IsIn(['equipo'])
  espera?: 'equipo';

  /** `todos`, `mias`, `belia`, `sin_asignar` o el id de una persona. */
  @IsOptional()
  @Matches(/^(todos|mias|belia|sin_asignar|[0-9a-f-]{36})$/)
  de?: ACargoDe;

  @IsOptional()
  @IsIn(ETIQUETAS)
  etiqueta?: Etiqueta;
}

export class AsignarDto {
  /** Vacío: queda sin nadie a cargo. */
  @ValidateIf((o: AsignarDto) => o.persona !== null)
  @IsUUID('all')
  persona: string | null;
}

export class NotaDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  texto: string;
}

export class ArchivoSubidoDto {
  @IsString()
  @MaxLength(400)
  ruta: string;

  @IsString()
  @MaxLength(200)
  nombre: string;
}

export class ResponderDto {
  // Vacío solo si va un archivo: una foto puede ir sin texto.
  @IsString()
  // Un correo es más largo; el tope de cada canal lo pone la pantalla.
  @MaxLength(6000)
  texto: string;

  /** La sugerencia de BelIA de la que partió, si la usó. */
  @IsOptional()
  @IsInt()
  sugerencia?: number;

  /** La respuesta guardada cuyo PDF va con el mensaje. */
  @IsOptional()
  @IsInt()
  respuesta?: number;

  /** La foto o el PDF que subió para este chat (§87). */
  @IsOptional()
  @ValidateNested()
  @Type(() => ArchivoSubidoDto)
  archivo?: ArchivoSubidoDto;
}

export class CambiarEstadoDto {
  @IsIn(['persona', 'belia', 'cerrada'])
  estado: 'persona' | 'belia' | 'cerrada';

  /** Obligatorio al cerrar. */
  @ValidateIf((o: CambiarEstadoDto) => o.estado === 'cerrada')
  @IsIn(MOTIVOS_DE_CIERRE)
  motivo?: MotivoDeCierre;
}

export class ClienteDelChatDto {
  /** Vacío: el chat queda sin reconocer. */
  @ValidateIf((o: ClienteDelChatDto) => o.cliente !== null)
  @IsUUID('all')
  cliente: string | null;
}

export class PosponerDto {
  /** Vacío: vuelve a la bandeja ahora. */
  @ValidateIf((o: PosponerDto) => o.hasta !== null)
  @IsISO8601({ strict: true })
  hasta: string | null;
}

class PdfDeRespuestaDto {
  @IsString()
  @MaxLength(200)
  nombre: string;

  @IsString()
  @MaxLength(500)
  ruta: string;
}

export class RespuestaGuardadaDto {
  @IsString()
  @MaxLength(40)
  atajo: string;

  @IsString()
  @MaxLength(2000)
  texto: string;

  /** Vacío: se le quita. */
  @IsOptional()
  @ValidateNested()
  @Type(() => PdfDeRespuestaDto)
  pdf?: PdfDeRespuestaDto | null;

  /** Si BelIA la puede usar, y en qué caso. */
  @IsOptional()
  @IsBoolean()
  belia?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  cuando?: string;
}

/** Solo lo que cambia (doc 28 §31). */
export class ConfigurarCanalDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  nombre?: string;

  @IsOptional()
  @IsIn(['apagada', 'sugiere', 'sola'])
  belia?: ModoDeBelia;

  @IsOptional()
  @IsIn(['siempre', 'noche'])
  cuando?: 'siempre' | 'noche';

  @IsOptional()
  @IsBoolean()
  reserva_sola?: boolean;

  @IsOptional()
  @IsBoolean()
  cotiza_sola?: boolean;

  @IsOptional()
  @IsBoolean()
  cierra_sola?: boolean;

  @IsOptional()
  @IsBoolean()
  escribe_primero?: boolean;

  /** Una persona que ve el canal; null, sin asignar. */
  @IsOptional()
  @IsUUID()
  empresas_a?: string | null;

  /** Lo mismo, para lo que Bela no puede resolver. */
  @IsOptional()
  @IsUUID()
  pasa_a?: string | null;
}

export class ConectarWhatsappDto {
  @Matches(/^\d{6,20}$/)
  numero: string;

  /** La cuenta de WhatsApp Business dueña del número. */
  @Matches(/^\d{6,20}$/)
  cuenta: string;

  @IsString()
  @MinLength(20)
  @MaxLength(1000)
  llave: string;
}

export class ConectarDto {
  @IsString()
  @MinLength(20)
  @MaxLength(1000)
  llave: string;
}
