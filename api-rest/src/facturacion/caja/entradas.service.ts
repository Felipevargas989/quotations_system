import { Injectable } from '@nestjs/common';
import { ReservasDeAlohaRepository } from 'src/aloha/reservas.repository';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import { BoleteadoDeAlohaRepository } from '../aloha/boleteado.repository';
import { CobrosRepository } from '../aloha/cobros.repository';
import { documentoDeLaReserva } from '../aloha/por-boletear';
import { CajaRepository } from './caja.repository';
import type { DocumentoDelTurno } from './cuadre';
import {
  entradasDelTurno,
  estadoDeLaCabana,
  type EntradaDelTurno,
} from './entradas';

/** Lo registrado en un turno, con el documento de cada cabaña (§9.87). */
@Injectable()
export class EntradasDelTurnoService {
  constructor(
    private readonly caja: CajaRepository,
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly boleteado: BoleteadoDeAlohaRepository,
    private readonly cobros: CobrosRepository,
  ) {}

  async delTurno(
    companyId: number,
    turnoId: number,
    documentos: () => Promise<DocumentoDelTurno[]>,
  ): Promise<EntradaDelTurno[]> {
    const [pagos, docs] = await Promise.all([
      this.caja.pagosDeAloha(companyId, [turnoId]),
      documentos(),
    ]);
    const ids = [
      ...new Set(
        pagos.map((p) => p.reserva_id).filter((x): x is string => !!x),
      ),
    ];
    // Todos los pagos de esas reservas, también los de otro turno: el
    // documento es uno por reserva.
    const [reservas, boleteado, suyos] = await Promise.all([
      Promise.all(ids.map((id) => this.reservas.una(companyId, id))),
      this.boleteado.deLasReservas(companyId, ids),
      this.cobros.pagos(companyId, ids),
    ]);
    const hoy = hoyEnChile();
    const de = new Map(
      reservas.flatMap((r) =>
        r
          ? [
              [
                r.reserva_id,
                estadoDeLaCabana(
                  documentoDeLaReserva(
                    r,
                    suyos,
                    boleteado.get(r.reserva_id),
                    hoy,
                  ),
                ),
              ] as const,
            ]
          : [],
      ),
    );
    return entradasDelTurno(
      pagos,
      docs,
      (p) => de.get(p.reserva_id ?? '') ?? 'sin_pedir',
    );
  }
}
