import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';

type Registro = Record<string, unknown>;
const registro = (v: unknown): Registro =>
  v && typeof v === 'object' ? (v as Registro) : {};
const lista = (v: unknown): Registro[] =>
  Array.isArray(v) ? v.map(registro) : [];
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

/** La misma persona puede estar repetida; más que eso ya es un dato común. */
const TOPE_DE_HUESPEDES = 5;

export interface EstadiaDelCliente {
  id: string;
  codigo: string;
  cabana: string;
  llegada: string;
  salida: string;
  noches: number;
  /** El de Aloha: pending, confirmed, checked_in, checked_out o cancelled. */
  estado: string;
}

const soloDigitos = (v: string) => v.replace(/\D/g, '');
/** Un celular chileno se compara por sus 9 dígitos, con o sin +56. */
const elNumero = (v: string) => soloDigitos(v).replace(/^56(?=9\d{8}$)/, '');

/** Aloha busca el texto tal cual, y hay teléfonos con y sin espacios. */
export const formasDelTelefono = (telefono: string): string[] => {
  const n = elNumero(telefono);
  if (n.length < 8) return [];
  return /^9\d{8}$/.test(n)
    ? [n, `${n[0]} ${n.slice(1, 5)} ${n.slice(5)}`]
    : [n];
};

/** Las reservas de `get_guest` (forma medida el 23-12-2026). */
export const estadiasDe = (contenido: unknown): EstadiaDelCliente[] =>
  lista(registro(registro(contenido).bookings).items).flatMap((r) => {
    const [id, llegada] = [texto(r.id), texto(r.start_date)];
    if (!id || !llegada) return [];
    return [
      {
        id,
        codigo: texto(r.label).split(' · ')[0],
        cabana: texto(registro(r.unit).label).replace(/\s+/g, ' '),
        llegada,
        salida: texto(r.end_date),
        noches: Number(r.nights) || 0,
        estado: texto(registro(r.status).value),
      },
    ];
  });

/**
 * SUS CABAÑAS (doc 28 §36). Lo que esta persona ha reservado en Aloha, por
 * cualquier canal. Se busca por correo y teléfono EXACTOS, nunca por nombre:
 * mostrar la historia de otra persona es peor que no mostrar nada.
 */
@Injectable()
export class CabanasDelCliente {
  constructor(
    private readonly conector: ConectorDeAlohaService,
    private readonly config: ConfigService,
  ) {}

  /** Null: la empresa no usa Aloha. */
  async de(
    companyId: number,
    correos: (string | null | undefined)[],
    telefonos: (string | null | undefined)[],
  ): Promise<EstadiaDelCliente[] | null> {
    const propiedad = this.config.get<string>('ALOHA_PROPIEDAD')?.trim();
    if (!propiedad || !this.conector.usaAloha(companyId)) return null;
    const mails = new Set(
      correos.flatMap((c) => (c?.trim() ? [c.trim().toLowerCase()] : [])),
    );
    const numeros = new Set(
      telefonos.flatMap((t) =>
        t && formasDelTelefono(t).length ? [elNumero(t)] : [],
      ),
    );
    const buscar = [...mails, ...[...numeros].flatMap(formasDelTelefono)];
    if (!buscar.length) return [];
    const leidas = await this.conector.conAloha(companyId, async (llamar) => {
      const halladas = await Promise.all(
        buscar.map((search) => llamar('list_guests', { search })),
      );
      const ids = new Set(
        halladas
          .flatMap((h) => lista(registro(h).items))
          .filter(
            (g) =>
              mails.has(texto(g.email).toLowerCase()) ||
              numeros.has(elNumero(texto(g.phone))),
          )
          .map((g) => texto(g.id)),
      );
      return Promise.all(
        [...ids]
          .slice(0, TOPE_DE_HUESPEDES)
          .map((guest_id) =>
            llamar('get_guest', { guest_id, property_id: propiedad }),
          ),
      );
    });
    if (!leidas)
      // 502: el 503 la vitrina lo avisa como falla de la base de datos.
      throw new BadGatewayException('Aloha no está conectado.');
    const porId = new Map(
      leidas.flatMap(estadiasDe).map((e) => [e.id, e] as const),
    );
    return [...porId.values()].sort((a, b) =>
      b.llegada.localeCompare(a.llegada),
    );
  }
}
