import { Injectable } from '@nestjs/common';
import { AlohaClient } from 'src/aloha/aloha.client';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import { filaDeLaReserva } from 'src/aloha/reservas.repository';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import {
  ContabilidadRepository,
  type LineaDelDetalle,
} from './contabilidad.repository';
import { porCabana, porCargo, type ReservaParaRepartir } from './reparto';
import { RepartoRepository } from './reparto.repository';

const MINUTO = 60 * 1000;
/** Un mes cerrado casi no cambia; el en curso y los que vienen, sí. */
const DURA_CERRADO = 12 * 60 * MINUTO;
const DURA_ABIERTO = 10 * MINUTO;
/** De a pocos meses, para no apurar a Aloha. */
const A_LA_VEZ = 4;

/** El hospedaje por cabaña y el staff por cargo (doc 29 §3.4). */
@Injectable()
export class RepartoService {
  /** Las reservas de cada mes, como las dio Aloha. Solo una empresa la usa. */
  private readonly leidas = new Map<
    string,
    { hasta: number; reservas: ReservaParaRepartir[] }
  >();

  constructor(
    private readonly contabilidad: ContabilidadRepository,
    private readonly repo: RepartoRepository,
    private readonly aloha: AlohaClient,
    private readonly conector: ConectorDeAlohaService,
  ) {}

  async de(
    companyId: number,
    por: 'cabana' | 'cargo',
    codigo: string,
  ): Promise<LineaDelDetalle[]> {
    const lineas = await this.contabilidad.detalle(
      companyId,
      'resultado',
      codigo,
    );
    if (por === 'cargo') {
      const [pagos, { personas, turnos }] = await Promise.all([
        this.repo.pagosAlStaff(companyId, codigo),
        this.repo.personasYTurnos(companyId),
      ]);
      return porCargo(
        pagos,
        lineas.filter((l) => l.proyectado),
        personas,
        turnos,
      );
    }
    // Sin Aloha no se sabe la cabaña: quedan los nombres de siempre.
    if (!this.aloha.conectado || !this.conector.usaAloha(companyId))
      return lineas;
    const meses = [...new Set(lineas.map((l) => l.mes))].sort();
    const reservas: ReservaParaRepartir[] = [];
    for (let i = 0; i < meses.length; i += A_LA_VEZ) {
      const tanda = await Promise.all(
        meses.slice(i, i + A_LA_VEZ).map((m) => this.delMes(m)),
      );
      reservas.push(...tanda.flat());
    }
    return porCabana(lineas, reservas);
  }

  private async delMes(mes: string): Promise<ReservaParaRepartir[]> {
    const guardada = this.leidas.get(mes);
    if (guardada && guardada.hasta > Date.now()) return guardada.reservas;
    const [a, m] = mes.split('-').map(Number);
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const reservas = (
      await this.aloha.llegadas(`${mes}-01`, `${mes}-${ultimo}`)
    ).map(filaDeLaReserva);
    const cerrado = mes < hoyEnChile().slice(0, 7);
    this.leidas.set(mes, {
      hasta: Date.now() + (cerrado ? DURA_CERRADO : DURA_ABIERTO),
      reservas,
    });
    return reservas;
  }
}
