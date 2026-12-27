import { seguimientosDe } from '../../../seguimiento/cuantos-van';

// Las notas son las que escribió el equipo en noviembre y diciembre de 2026.
const de = (...notas: [dia: string, texto: string][]) =>
  notas.map(([dia, note]) => ({
    created_at: `2026-${dia}T15:00:00Z`,
    tipo: 'whatsapp',
    note,
  }));
const van = (...notas: [string, string][]) => seguimientosDe(de(...notas)).van;

const BELA =
  'A pedido de Felipe Vargas: seguimiento con IA enviado desde contacto@ el 15-12. Próximo contacto por correo el 29-12, en 14 días. Lo hablado: Recibió la cotización; antes la clienta preguntó por la piscina.';
const ENVIADA =
  'Cotización enviada por correo a ana@example.com, con el PDF adjunto.';

describe('cuántos seguimientos van sin respuesta', () => {
  it('la 822: cinco, por los dos canales', () =>
    expect(
      seguimientosDe(
        de(
          ['11-28', ENVIADA],
          ['11-30', 'Mensaje de seguimiento realizado, se agenda revisión'],
          [
            '12-06',
            'Se envía mensaje para conocer cual fue la decisión del curso o si necesitan mas plazo para pensarlo',
          ],
          [
            '12-13',
            'Se envía ultimo mensaje para saber si tomara la cotización',
          ],
          ['12-15', BELA],
          [
            '12-25',
            'Se envía mensaje para dar rechazo a su cotización debido a no contar con respuesta alguna del cliente.',
          ],
        ),
      ),
    ).toEqual({ van: 5, ultimo: '2026-12-25', pidioCambio: false }));

  it('la 818: tres', () =>
    expect(
      van(
        ['11-27', ENVIADA],
        ['12-06', 'Se envía mensaje de seguimiento al whatsapp'],
        ['12-15', BELA],
        ['12-25', 'Se  realiza seguimiento.'],
      ),
    ).toBe(3));

  it('la 815: contestó el 02-12 y va uno', () =>
    expect(
      van(
        ['11-30', 'Seguimiento realizada por correo. Se agenda revisión'],
        [
          '12-02',
          'Se realiza seguimiento, cliente indica que la próxima semana tendrían claro el destino.',
        ],
        [
          '12-25',
          'Se envía mensaje de seguimiento esperando saber si el cliente acepto la cotización o no.',
        ],
      ),
    ).toBe(1));

  it.each([
    'Cotización enviada. Se agenda seguimiento',
    'Se envía cotización, se agenda seguimiento.',
    'Cotización enviada. Dar seguimiento.',
    'Seguimiento en un mese',
    'Un seguimiento más y fuera',
    'Borrador de seguimiento con IA listo en el hilo de contacto@: pregunta la fecha',
    'Se agenda revisión',
    'Se agenda una llamada para hoy.',
    'Se agenda una llamada para hoy: Lleva 3 seguimientos y no responde.',
    'Se agenda una llamada para hoy: Se le escribió el 25-12 y su evento es el 28-12.',
  ])('no es un seguimiento: %s', (nota) =>
    expect(van(['12-20', nota])).toBe(0),
  );

  it.each([
    'Se envió un seguimiento en el hilo de contacto@ el 15-12 (el borrador de la IA no se usó). Próximo contacto por correo el 29-12, en 14 días.',
    'Se envia el seguimiento, no hay numero para llamar, mandar correo en 3 semanas más',
    'Se envía segundo mensaje de seguimiento de la cotización, a la espera de la respuesta del cliente.',
    'Se realiza seguimiento enviando mensaje de rechazo al cliente, para presionar y recibir una respuesta positiva o negativa.',
    'A pedido de Ana: seguimiento por WhatsApp enviado desde 8585. Si no contesta, toca llamarlo o darlo de baja.',
    'Se realiza seguimiento, el cliente no responde',
  ])('sí lo es: %s', (nota) => expect(van(['12-20', nota])).toBe(1));

  it.each([
    'Cliente indica que aún no tienen confirmación',
    'Se responden las consultas del cliente y se actualiza fecha',
    'Están a la espera de la confirmación del bus en cuanto confirmen haran la reserva',
    'Clienta pregunta si es posible cambiar de fecha al 29 de diciembre .',
    'Se pide cambio de fecha para enero , darán respuesta para mediados de diciembre',
    'Aun no tienen información sobre la postulación.',
  ])('contestó, parte de cero: %s', (nota) =>
    expect(van(['12-10', 'Se realiza seguimiento.'], ['12-20', nota])).toBe(0),
  );

  it('el mismo día cuenta una vez, y el que no llegó no cuenta', () => {
    expect(
      van(
        ['12-20', 'Se realiza seguimiento.'],
        ['12-20', 'Se envía mensaje de seguimiento'],
      ),
    ).toBe(1);
    expect(
      van(
        ['12-20', 'Seguimiento por WhatsApp enviado desde 8585.'],
        ['12-20', 'El seguimiento por WhatsApp no llegó: sin WhatsApp.'],
      ),
    ).toBe(0);
  });

  it('lo que escribió en Comunicaciones también es respuesta', () =>
    expect(
      seguimientosDe(
        de(
          ['12-10', 'Se realiza seguimiento.'],
          ['12-20', 'Se realiza seguimiento.'],
        ),
        '2026-12-12T15:00:00Z',
      ).van,
    ).toBe(1));

  it('la 889 pidió un cambio; con la versión nueva, ya no', () => {
    const pidio: [string, string] = [
      '12-25',
      'Cliente aclaro sus dudas telefónicamente con la Srta. Sofía, modificar cotización ya que cliente solo necesita hospedaje para 15 personas.',
    ];
    expect(seguimientosDe(de(pidio)).pidioCambio).toBe(true);
    expect(seguimientosDe(de(pidio, ['12-26', ENVIADA])).pidioCambio).toBe(
      false,
    );
  });
});
