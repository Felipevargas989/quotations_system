import { SaldosDeEventosService } from '../saldos-de-eventos.service';

it('el saldo de cada evento: abonos, devoluciones y adicional', async () => {
  const cuota = (quotation_id: string, ...abonos: number[]) => ({
    quotation_id,
    amount: 100,
    payment_transactions: abonos.map((amount) => ({ amount })),
  });
  const servicio = new SaldosDeEventosService(
    {
      findAllPaymentsFromQuotation: jest.fn().mockResolvedValue({
        data: [cuota('a', 30, 20), cuota('a', 50), cuota('b')],
        error: null,
      }),
      adicionalesPorEvento: jest.fn().mockResolvedValue({ a: 10 }),
    } as never,
    { paidMapByCompany: jest.fn().mockResolvedValue({ a: 5 }) } as never,
  );
  const r = await servicio.de(1, [
    { id: 'a', total: 200 },
    { id: 'b', total: 100 },
  ]);
  expect(r.get('a')).toMatchObject({ neto: 95, saldo: 115 });
  expect(r.get('b')).toMatchObject({ neto: 0, saldo: 100 });
  expect((await servicio.de(1, [])).size).toBe(0);
});
