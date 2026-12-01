import {
  type ArchivoDelSet,
  armarElSet,
  type DatosDelSet,
} from '../postulacion/el-set';

// EL ZIP LLEVA TODOS LOS FIRMADOS (01-12, 4364-621-COT26). Los tres
// formularios firmados venían del mismo Word del comprador y sin número en
// el nombre: se tomaban por un Word lleno entero y quedaba solo el más
// nuevo (el de Identificación); el Técnico y la Oferta Económica quedaban
// fuera. Además entraba la propuesta técnica propia, que esa compra ágil no
// pedía (decisión 118).

const archivo = (
  id: number,
  nombre: string,
  extra: Partial<ArchivoDelSet> = {},
): ArchivoDelSet => ({
  id,
  nombre,
  ruta: `c1/oportunidades/22935/x_${id}`,
  bytes: 1000,
  seccion: 'postulacion',
  origen: 'firmado',
  viene_de: 947,
  generacion_id: 150,
  creado_en: '2026-12-01T13:44:00.000Z',
  ...extra,
});

const FORMULARIOS = [
  'Formulario Identificación del Oferente',
  'Formulario Plazo de Entrega',
  'Formulario Técnico (Detalle técnico)',
  'Formulario Oferta Económica',
].map((nombre) => ({
  nombre,
  archivo: 'Formularios_del_Oferente..docx',
  aplica: true,
  se_entrega_en: 'administrativa',
}));

const ARCHIVOS: ArchivoDelSet[] = [
  archivo(947, 'Formularios_del_Oferente..docx', {
    seccion: 'bases',
    origen: 'subido',
    viene_de: null,
    generacion_id: null,
    creado_en: '2026-11-30T15:19:37.000Z',
  }),
  archivo(984, 'Formulario Oferta Económica - firmado.pdf'),
  archivo(985, 'Formulario Técnico (Detalle técnico) - firmado.pdf', {
    creado_en: '2026-12-01T13:46:58.000Z',
  }),
  archivo(986, 'Formulario Identificación del Oferente - firmado.pdf', {
    creado_en: '2026-12-01T13:58:49.000Z',
  }),
  archivo(987, 'Propuesta técnica 4364-621-COT26 - firmado.pdf', {
    viene_de: null,
    generacion_id: 151,
    creado_en: '2026-12-01T13:59:55.000Z',
  }),
  archivo(989, 'Formulario Plazo de Entrega - firmado.pdf', {
    origen: 'subido',
    viene_de: null,
    generacion_id: null,
    creado_en: '2026-12-01T14:16:02.000Z',
  }),
];

const datos = (extra: Partial<DatosDelSet> = {}): DatosDelSet => ({
  archivos: ARCHIVOS,
  formularios: FORMULARIOS,
  requisitos: [
    { que: 'Formulario de identificación del oferente, firmado' },
    { que: 'Formulario técnico con el detalle del servicio, firmado' },
    { que: 'Formulario de oferta económica, firmado' },
  ],
  carpeta: [],
  inicioDe: new Map(),
  ofertaLista: '2026-12-01T02:00:00.000Z',
  corte: '2026-12-01',
  compraAgil: true,
  ...extra,
});

const nombres = (d: DatosDelSet) => armarElSet(d).piezas.map((p) => p.nombre);

describe('el ZIP lleva todos los firmados (4364-621-COT26)', () => {
  it('van los cuatro formularios firmados, también los sin número en el nombre', () => {
    expect(nombres(datos())).toEqual(
      expect.arrayContaining([
        'Formulario Oferta Económica - firmado.pdf',
        'Formulario Técnico (Detalle técnico) - firmado.pdf',
        'Formulario Identificación del Oferente - firmado.pdf',
        'Formulario Plazo de Entrega - firmado.pdf',
      ]),
    );
  });

  it('en una compra ágil que no la pide, la propuesta técnica propia no va', () => {
    expect(nombres(datos())).not.toContain(
      'Propuesta técnica 4364-621-COT26 - firmado.pdf',
    );
  });

  it('si las bases piden una propuesta técnica sin formulario, sí va', () => {
    expect(
      nombres(
        datos({
          requisitos: [
            { que: 'Propuesta técnica con el detalle del servicio' },
          ],
        }),
      ),
    ).toContain('Propuesta técnica 4364-621-COT26 - firmado.pdf');
  });

  it('en una licitación la propuesta sigue yendo como antes', () => {
    expect(nombres(datos({ compraAgil: false }))).toContain(
      'Propuesta técnica 4364-621-COT26 - firmado.pdf',
    );
  });
});
