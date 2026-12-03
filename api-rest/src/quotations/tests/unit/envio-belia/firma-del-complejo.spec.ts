import { firmaDe } from '../../../envio-belia/buzones';
import { FIRMA_DEL_COMPLEJO } from '../../../envio-belia/firma-del-complejo';

// La firma del complejo (doc 20 §25 y §25.1): la misma que contacto@ tiene en
// Outlook (Felipe, 03-12-2026), para contacto@, reservas@ y recepcion@, de un
// solo archivo.
const COMPARTIDOS = [
  'contacto@valledelsolquillon.cl',
  'reservas@valledelsolquillon.cl',
  'recepcion@valledelsolquillon.cl',
];

const texto = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');

const cids = (html: string) =>
  [...html.matchAll(/cid:([^"'\s>]+)/g)].map((m) => m[1]);

describe('La firma de los buzones compartidos (§25)', () => {
  it.each(COMPARTIDOS)(
    '%s lleva la firma del complejo, con sus datos',
    (buzon) => {
      const f = firmaDe(buzon);
      expect(f).toBe(FIRMA_DEL_COMPLEJO);
      const t = texto(f.html);
      expect(t).toContain('Con afecto,');
      expect(t).toContain('Complejo Turistico Valle del Sol');
      expect(t).toContain('EVENTOS | ALOJAMIENTOS | PASEOS');
      expect(t).toContain('Valle del Sol Quillón');
      expect(t).toContain('+56 9 4058 8585');
      expect(t).not.toContain('7670 5424');
      expect(t).toContain('www.valledelsolquillon.cl');
    },
  );

  it('los tres buzones salen del mismo lugar, en mayúsculas o con espacios también', () => {
    expect(firmaDe(' Reservas@ValleDelSolQuillon.cl ')).toBe(
      FIRMA_DEL_COMPLEJO,
    );
    // Un buzón sin firma guardada cae en la del complejo.
    expect(firmaDe('otro@valledelsolquillon.cl')).toBe(FIRMA_DEL_COMPLEJO);
  });

  it('trae sus 7 imágenes: cada cid: del html tiene la suya y no sobra ninguna', () => {
    const pedidas = cids(FIRMA_DEL_COMPLEJO.html);
    const traidas = FIRMA_DEL_COMPLEJO.imagenes.map((i) => i.contentId);
    expect(FIRMA_DEL_COMPLEJO.imagenes).toHaveLength(7);
    expect(new Set(pedidas).size).toBe(7);
    expect([...new Set(pedidas)].sort()).toEqual([...traidas].sort());
  });

  it('cada imagen es un PNG en base64, en línea', () => {
    for (const i of FIRMA_DEL_COMPLEJO.imagenes) {
      expect(i.contentType).toBe('image/png');
      expect(i.contentId).toBeTruthy();
      const bytes = Buffer.from(i.contentBytes, 'base64');
      expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
    }
  });

  it('las personales siguen con la firma de su dueño', () => {
    expect(firmaDe('felipe@valledelsolquillon.cl')).not.toBe(
      FIRMA_DEL_COMPLEJO,
    );
    expect(firmaDe('camila@valledelsolquillon.cl')).not.toBe(
      FIRMA_DEL_COMPLEJO,
    );
  });
});
