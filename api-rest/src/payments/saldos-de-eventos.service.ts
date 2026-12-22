import { Injectable } from '@nestjs/common';
import { RefundsService } from 'src/refunds/refunds.service';
import { PaymentsRepository } from './payments.repository';
import { saldoDelEvento, type SaldoDelEvento } from './saldo-del-evento';

/** Cuánto se ha pagado y cuánto falta de varios eventos de la empresa, con
 *  la cuenta única (`saldoDelEvento`): lo mismo que la lista de Post-Venta.
 *  Nació para la ficha del chat (doc 28 §16). Solo lee. */
@Injectable()
export class SaldosDeEventosService {
  constructor(
    private readonly pagos: PaymentsRepository,
    private readonly reembolsos: RefundsService,
  ) {}

  async de(
    companyId: number,
    eventos: { id: string; total: number }[],
  ): Promise<Map<string, SaldoDelEvento>> {
    if (!eventos.length) return new Map();
    const [{ data, error }, adicionales, reembolsados] = await Promise.all([
      this.pagos.findAllPaymentsFromQuotation(
        eventos.map((e) => e.id),
        companyId,
      ),
      this.pagos.adicionalesPorEvento(companyId),
      this.reembolsos.paidMapByCompany(companyId),
    ]);
    if (error) throw error;
    const suma = (
      id: string,
      de: (c: NonNullable<typeof data>[number]) => number,
    ) =>
      (data ?? [])
        .filter((c) => c.quotation_id === id)
        .reduce((s, c) => s + de(c), 0);
    return new Map(
      eventos.map(({ id, total }) => [
        id,
        saldoDelEvento({
          total: total || suma(id, (c) => Number(c.amount) || 0),
          pagado: suma(id, (c) =>
            (c.payment_transactions ?? []).reduce(
              (s, t) => s + (Number(t.amount) || 0),
              0,
            ),
          ),
          reembolsado: reembolsados[id] ?? 0,
          adicional: adicionales[id] ?? 0,
        }),
      ]),
    );
  }
}
