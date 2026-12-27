import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import { textoLimpio } from '../archivo/texto';
import type { MedioDePago } from '../facturas/pago-de-la-factura';
import type { MovimientoDelCierreDto, PagoDeEventoDto } from './caja.dto';
import {
  CajaRepository,
  type ParteDePago,
  type TurnoDeCaja,
} from './caja.repository';
import { CajaService, nombreDelPerfil } from './caja.service';
import { volverARevisar } from './volver-a-revisar';

/** §9.86: el medio que se propone al traer el pago de un evento. «Tarjeta»
 *  no dice si fue débito o crédito: eso se pregunta. */
const MEDIO_DEL_PAGO: Record<string, MedioDePago> = {
  Efectivo: 'efectivo',
  Transferencia: 'transferencia',
};

/**
 * LO QUE RECEPCIÓN NO SUPO, CON LA CAJA YA CERRADA (doc 19 §9.86).
 *
 * Felipe, 15-12: *"hoy pagué un evento con la caja de recepción y la chica
 * no sabía"*. Solo quien revisa. Lo declarado nunca se toca: cambia lo
 * esperado, y con él la diferencia. Nada se borra. Cada cambio responde el
 * cierre entero, ya recalculado, y si estaba aprobado vuelve a revisión
 * (§9.89).
 */
@Injectable()
export class MovimientosDelCierreService {
  constructor(
    private readonly repo: CajaRepository,
    private readonly caja: CajaService,
  ) {}

  async anotarEnElCierre(user: User, id: number, dto: MovimientoDelCierreDto) {
    const turno = await this.cerradaO409(user.company_id, id);
    await this.repo.agregarMovimiento({
      company_id: user.company_id,
      turno_id: id,
      ...datosDelMovimiento(dto),
      creado_por: user.id ?? null,
      creado_por_nombre: nombreDelPerfil(user),
      despues_del_cierre: true,
    });
    await volverARevisar(this.repo, user, turno);
    return this.caja.cierre(user, id);
  }

  /** Corrige un movimiento del turno, también los de recepción. Del pago de
   *  un evento se corrige solo el medio: el monto y el evento son los del
   *  pago. */
  async corregirMovimiento(
    user: User,
    id: number,
    movimientoId: number,
    dto: MovimientoDelCierreDto,
  ) {
    const turno = await this.cerradaO409(user.company_id, id);
    const m = (await this.repo.movimientos(user.company_id, [id])).find(
      (x) => x.id === movimientoId,
    );
    if (!m) throw new NotFoundException('Ese movimiento no es de este cierre');
    const antes = {
      tipo: m.tipo,
      monto: m.monto,
      motivo: m.motivo,
      medio: m.medio ?? ('efectivo' as const),
    };
    const ahora = m.pago_grupo
      ? { ...antes, medio: dto.medio ?? antes.medio }
      : datosDelMovimiento(dto);
    const igual =
      ahora.tipo === antes.tipo &&
      ahora.monto === antes.monto &&
      ahora.motivo === antes.motivo &&
      ahora.medio === antes.medio;
    if (!igual) {
      const cambiado = await this.repo.cambiarMovimiento(
        user.company_id,
        id,
        movimientoId,
        {
          ...ahora,
          cambios: [
            ...(m.cambios ?? []),
            {
              antes,
              por: nombreDelPerfil(user),
              en: new Date().toISOString(),
            },
          ],
        },
      );
      if (!cambiado)
        throw new ConflictException('Ese movimiento ya se había quitado');
      await volverARevisar(this.repo, user, turno);
    }
    return this.caja.cierre(user, id);
  }

  async quitarMovimiento(user: User, id: number, movimientoId: number) {
    const turno = await this.cerradaO409(user.company_id, id);
    const quitado = await this.repo.cambiarMovimiento(
      user.company_id,
      id,
      movimientoId,
      {
        anulado_en: new Date().toISOString(),
        anulado_por: user.id ?? null,
        anulado_por_nombre: nombreDelPerfil(user),
      },
    );
    if (!quitado)
      throw new NotFoundException('Ese movimiento no es de este cierre');
    await volverARevisar(this.repo, user, turno);
    return this.caja.cierre(user, id);
  }

  /** Los pagos de eventos registrados en Eventia con fecha de esos días y
   *  que todavía no están en una caja. */
  async pagosDeEventos(user: User, id: number) {
    const turno = await this.cerradaO409(user.company_id, id);
    const pagos = enPagos(
      await this.repo.pagosDeEventos(user.company_id, diasDelTurno(turno)),
    );
    const puestos = await this.repo.pagosEnCaja(
      user.company_id,
      pagos.map((p) => p.pago_grupo),
    );
    return pagos.filter((p) => !puestos.has(p.pago_grupo));
  }

  async traerPagoDeEvento(user: User, id: number, dto: PagoDeEventoDto) {
    const turno = await this.cerradaO409(user.company_id, id);
    const [pago] = enPagos(
      await this.repo.pagosDeEventos(user.company_id, {
        ...diasDelTurno(turno),
        grupo: dto.pago_grupo,
      }),
    );
    if (!pago)
      throw new NotFoundException('Ese pago no es de los días de este cierre');
    try {
      await this.repo.agregarMovimiento({
        company_id: user.company_id,
        turno_id: id,
        tipo: 'ingreso',
        monto: pago.monto,
        motivo:
          `Evento ${pago.numero ?? ''} · ${pago.cliente ?? 'sin cliente'}`.slice(
            0,
            120,
          ),
        medio: dto.medio,
        creado_por: user.id ?? null,
        creado_por_nombre: nombreDelPerfil(user),
        despues_del_cierre: true,
        pago_grupo: pago.pago_grupo,
      });
    } catch (error) {
      // El índice único de la 250: un pago entra una sola vez.
      if ((error as { code?: string } | null)?.code === '23505')
        throw new ConflictException('Ese pago ya está en una caja');
      throw error;
    }
    await volverARevisar(this.repo, user, turno);
    return this.caja.cierre(user, id);
  }

  private async cerradaO409(companyId: number, id: number) {
    const turno = await this.repo.turno(companyId, id);
    if (!turno) throw new NotFoundException('Ese cierre no existe');
    if (!turno.cerrada_en)
      throw new ConflictException(
        'La caja sigue abierta: anota el movimiento en la caja',
      );
    return turno;
  }
}

/** §9.86: el movimiento limpio; el medio, solo en un ingreso. */
const datosDelMovimiento = (dto: MovimientoDelCierreDto) => {
  const motivo = textoLimpio(dto.motivo);
  if (!motivo) throw new BadRequestException('Falta el motivo');
  return {
    tipo: dto.tipo,
    monto: dto.monto,
    motivo,
    medio:
      dto.tipo === 'ingreso'
        ? (dto.medio ?? ('efectivo' as const))
        : ('efectivo' as const),
  };
};

/** Del día en que abrió al día en que cerró, en Chile. */
const diasDelTurno = (t: TurnoDeCaja) => ({
  desde: hoyEnChile(new Date(t.abierta_en)),
  hasta: hoyEnChile(new Date(t.cerrada_en ?? t.abierta_en)),
});

/** Cada pago una vez: el que llenó varias cuotas, con su suma. */
const enPagos = (partes: ParteDePago[]) => {
  const pagos = new Map<
    string,
    Omit<ParteDePago, 'medio'> & {
      medio_en_eventia: string | null;
      /** Nulo si hay que preguntarlo (tarjeta, cheque u otro). */
      medio: MedioDePago | null;
    }
  >();
  for (const { medio, ...p } of partes) {
    const pago = pagos.get(p.pago_grupo);
    if (pago) pago.monto += p.monto;
    else
      pagos.set(p.pago_grupo, {
        ...p,
        medio_en_eventia: medio,
        medio: MEDIO_DEL_PAGO[medio ?? ''] ?? null,
      });
  }
  return [...pagos.values()]
    .map((p) => ({ ...p, monto: Math.round(p.monto) }))
    .filter((p) => p.monto > 0);
};
