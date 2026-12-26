import type { Documento } from '../documento';
/** Un correo como lo lee Eventia, venga de Outlook o de Gmail. */
export interface CorreoLeido {
  id: string;
  hilo: string;
  de: string;
  nombre: string | null;
  /** A quién se le contesta, si pidió otra dirección (los formularios). */
  responderA: string | null;
  para: string[];
  /** Los que van en copia. */
  copia?: string[];
  asunto: string;
  /** Lo nuevo de este correo: sin lo citado ni la firma. */
  texto: string;
  /** En minúsculas. */
  cabeceras: Record<string, string>;
  archivos: ArchivoDelCorreo[];
  /** ISO, en UTC. */
  fecha: string;
  sentido: 'entra' | 'sale';
}

export interface ArchivoDelCorreo {
  id: string;
  nombre: string;
  mime: string;
}

export interface Respuesta {
  /** El último correo del hilo: se contesta sobre ese. */
  sobre: CorreoLeido;
  para: string;
  copia: string[];
  html: string;
  pdf?: Documento;
}

/** Un buzón conectado. Leer nunca marca ni mueve nada. */
export interface Buzon {
  readonly direccion: string;
  /** Lo que llegó y lo que salió desde entonces, de lo más antiguo. */
  nuevos(desde: Date): Promise<CorreoLeido[]>;
  /** El hilo entero, de lo más antiguo a lo más nuevo. */
  hilo(id: string): Promise<CorreoLeido[]>;
  /** El correo tal como llegó, en html. */
  completo(id: string): Promise<string>;
  archivo(id: string, cual: string): Promise<Buffer>;
  /** Contesta en el hilo. Devuelve el id con que queda en Enviados. */
  responder(r: Respuesta): Promise<string>;
  /** Pasa a su carpeta lo que quede del hilo en la bandeja. Devuelve la
   *  carpeta (la que ya tenía, si alguien lo guardó antes), o `null` si se queda: con bandera, categoría o fijado no se toca
   *  nada del hilo. En el laboratorio solo dice adónde iría. */
  guardar(
    hilo: string,
    persona: string,
    carpeta: string | null,
  ): Promise<string | null>;
}

/** Nuestras direcciones: lo que va entre ellas no es para un cliente. */
export const esNuestra = (direccion: string): boolean =>
  /@valledelsolquillon\.cl$|^complejovalledelsol@gmail\.com$/i.test(
    direccion.trim(),
  );

/** Falso: un correo entre nosotros dentro del hilo de un cliente. Ni se
 *  muestra en el chat ni cuenta como respuesta. */
export const esDelCliente = (c: CorreoLeido): boolean =>
  c.sentido === 'entra' || c.para.some((p) => !esNuestra(p));

export const porFecha = (a: CorreoLeido, b: CorreoLeido): number =>
  Date.parse(a.fecha) - Date.parse(b.fecha);
