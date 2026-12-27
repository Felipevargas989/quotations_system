import type { SupabaseService } from 'src/supabase/supabase.service';
import { CotizacionesDelChatRepository } from '../cotizaciones/cotizaciones-del-chat.repository';

/** La que salió por correo deja de estar «por enviar» en su chat (§93). */
describe('la tarjeta de la cotización del chat', () => {
  const abrir = async (estado: string, quotation_status: string) => {
    const cambios: object[] = [];
    const consulta: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'order', 'limit'])
      consulta[m] = () => consulta;
    consulta.maybeSingle = () =>
      Promise.resolve({
        data: { id: 4, estado, cotizacion: { quotation_status } },
        error: null,
      });
    const alCambiar: Record<string, unknown> = {
      eq: () => alCambiar,
      select: () => Promise.resolve({ data: [{ id: 4 }], error: null }),
    };
    consulta.update = (c: object) => {
      cambios.push(c);
      return alCambiar;
    };
    const repo = new CotizacionesDelChatRepository({
      client: { from: () => consulta },
    } as unknown as SupabaseService);
    return { estado: (await repo.delChat(1, 7))?.estado, cambios };
  };

  it.each(['enviada', 'en_negociacion', 'aceptada', 'rechazada'])(
    'si en Eventia está %s, ya no hay nada que enviar',
    async (st) => {
      const r = await abrir('lista', st);
      expect(r.estado).toBe('enviada');
      expect(r.cambios).toEqual([
        expect.objectContaining({ estado: 'enviada' }),
      ]);
    },
  );

  it('la que sigue solicitada se queda por enviar', async () => {
    expect(await abrir('lista', 'solicitada')).toEqual({
      estado: 'lista',
      cambios: [],
    });
  });

  it('no toca la que se está enviando', async () => {
    expect((await abrir('preparada', 'enviada')).cambios).toEqual([]);
  });
});
