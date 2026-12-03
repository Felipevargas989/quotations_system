import {
  cambiosEnElZip,
  elVeredicto,
  estadoDeLaIA,
  huellaDe,
  type ResultadoDeLaIA,
} from '../analisis/el-veredicto';
import type { PiezaDelSet } from '../postulacion/el-set';
import {
  archivosEnElZip,
  type HechoDelArmado,
} from '../postulacion/hechos-del-armado';

// DECISIÓN 159 DEL DOC 17 (02-12): una sola regla para «Validar todo». Los
// resultados son los de producción, medidos el 02-12 (las observaciones,
// cortas).

type Q = ResultadoDeLaIA['requisitos'][number];
const req = (
  que: string,
  estado: Q['estado'],
  gravedad: Q['gravedad'] = 'menor',
  donde = '',
  observacion = '',
): Q => ({ que, estado, gravedad, donde, observacion });
const cumplen = (n: number): Q[] =>
  Array.from({ length: n }, (_, i) =>
    req(`Requisito ${i + 1}`, 'cumple', 'menor', `Doc ${i + 1}.pdf`),
  );

const pieza = (
  nombre: string,
  extra: Partial<PiezaDelSet> = {},
): PiezaDelSet => ({
  nombre,
  ruta: `c1/oportunidades/23433/postulacion/x_${nombre}`,
  bytes: 1000,
  carpetas: ['administrativa'],
  que_es: 'subido',
  aviso: null,
  ...extra,
});

const OS10 = 'AUTOIZACION RENOVAC. EMPRESA 2024.pdf';
const OS10_DE_LAS_BASES =
  'Registro de empresa de guardias o de guardias de seguridad ante OS10 de Carabineros de Chile, vigente';

// La 1532886-7-LE26 (oportunidad 23433): 35 requisitos.
const VALIDACION_49: ResultadoDeLaIA = {
  listo: 'si',
  requisitos: [
    ...cumplen(34),
    req(
      OS10_DE_LAS_BASES,
      'cumple',
      'menor',
      OS10,
      'Es la autorización OS10 de la empresa de seguridad externa Seguridad VIP Pablo Mondaca y Nicole Acuña SpA, vigente hasta noviembre de 2027.',
    ),
  ],
  otros_graves: [],
  otros_problemas: [],
};
const VALIDACION_50: ResultadoDeLaIA = {
  ...VALIDACION_49,
  listo: 'casi',
  requisitos: [
    ...cumplen(34),
    req(
      OS10_DE_LAS_BASES,
      'revisar',
      'menor',
      OS10,
      'La autorización OS10 está vigente hasta noviembre de 2027, pero es de Seguridad VIP Pablo Mondaca y Nicole Acuña SpA, no de Valle del Sol.',
    ),
  ],
};
const PIEZAS_23433 = [
  pieza('Formulario N°1 - Identificación del oferente - firmado.pdf', {
    que_es: 'formulario',
  }),
  pieza(OS10),
];

const veredicto = (
  resultado: ResultadoDeLaIA | null,
  piezas: PiezaDelSet[] = PIEZAS_23433,
  vigente = true,
) =>
  elVeredicto({
    estado: resultado ? 'listo' : null,
    resultado,
    vigente,
    cambios: ['Cambió «Anexo 1.docx».'],
    piezas,
  });

describe('decisión 159: el veredicto de «Validar todo»', () => {
  it('la validación 49: todo cumple, luz verde', () => {
    const v = veredicto(VALIDACION_49);
    expect(v.cartel).toBe('listo');
    expect(v.filas).toHaveLength(35);
    expect(v.filas.every((f) => f.estado === 'listo')).toBe(true);
  });

  it('la validación 50: el OS10 en «revisar» es una sola fila amarilla, sin «falta» y sin «Todavía no»', () => {
    const v = veredicto(VALIDACION_50);
    expect(v.cartel).toBe('avisos');
    const [primera] = v.filas;
    expect(primera).toMatchObject({
      que: OS10_DE_LAS_BASES,
      estado: 'revisar',
      donde: OS10,
    });
    expect(v.filas.filter((f) => f.que === OS10_DE_LAS_BASES)).toHaveLength(1);
    expect(v.filas.some((f) => f.estado === 'falta')).toBe(false);
  });

  it('la 4364-621-COT26 (validación 35): lo que falta y lo grave en rojo, lo peor primero', () => {
    const v = veredicto(
      {
        listo: 'no',
        requisitos: [
          req('Presentar patente municipal al día', 'cumple'),
          req(
            'Formulario de plazo de entrega, en días hábiles, firmado',
            'revisar',
            'grave',
            'Formulario Plazo de Entrega - firmado.pdf',
          ),
          req(
            'Formulario técnico con el detalle del servicio, firmado',
            'revisar',
            'grave',
            'Propuesta técnica 4364-621-COT26 - firmado.pdf',
          ),
          req(
            'Formulario de oferta económica con producto, cantidad, unidad, precio, neto, IVA y total',
            'falta',
            'grave',
          ),
          ...cumplen(6),
        ],
        otros_graves: [],
        otros_problemas: ['Compra ágil: el total de la propuesta técnica…'],
      },
      [],
    );
    expect(v.cartel).toBe('no');
    expect(v.filas.slice(0, 3).map((f) => f.estado)).toEqual([
      'falta',
      'corregir',
      'corregir',
    ]);
    // El aviso suelto, amarillo, después de lo rojo y antes de lo que cumple.
    expect(v.filas[3]).toMatchObject({ que: '', estado: 'revisar' });
    expect(v.filas.at(-1)?.estado).toBe('listo');
  });

  it('la 3904-1131-COT26 (38) y la 3567-50-LE26 (39): solo amarillo, verde con avisos', () => {
    const v38 = veredicto(
      {
        listo: 'casi',
        requisitos: [
          ...cumplen(5),
          req(
            'Fotografías reales del local, no referenciales',
            'revisar',
            'menor',
            '01 Salón Cúpula montado.jpg a 12 Interior de cabaña.jpg',
          ),
          ...cumplen(12),
        ],
        otros_graves: [],
        otros_problemas: ['a', 'b', 'c', 'd', 'e'],
      },
      [],
    );
    expect(v38.cartel).toBe('avisos');
    expect(v38.filas.filter((f) => f.estado === 'revisar')).toHaveLength(6);
    const v39 = veredicto(
      {
        listo: 'casi',
        requisitos: [
          ...cumplen(7),
          req(
            'Programa de integridad y respaldo de que el personal lo conoce (da puntaje)',
            'revisar',
            'menor',
            'Programa de integridad - firmado.pdf',
          ),
          ...cumplen(8),
        ],
        otros_graves: [],
        otros_problemas: ['dos formularios de identificación', 'vigencia'],
      },
      [],
    );
    expect(v39.cartel).toBe('avisos');
  });

  it('un hecho exacto va en la fila del archivo que nombró la IA: el formulario sin firma pasa a «Firmar»', () => {
    const anexo = pieza('Formulario N°2 - Declaración jurada.docx', {
      que_es: 'formulario',
      aviso: 'sin firma',
      hechos: [{ tipo: 'sin_firma', texto: 'sin firma' }],
    });
    const v = veredicto(
      {
        ...VALIDACION_49,
        requisitos: [
          req(
            'Declaración jurada simple, firmada',
            'cumple',
            'menor',
            'Formulario N°2 - Declaración jurada.docx',
            'Completa.',
          ),
        ],
      },
      [anexo],
    );
    expect(v.cartel).toBe('no');
    expect(v.filas).toHaveLength(1);
    expect(v.filas[0]).toMatchObject({
      que: 'Declaración jurada simple, firmada',
      estado: 'firmar',
      detalle: ['Completa.', 'Va sin firma: usa «Firmar».'],
    });
  });

  it('el hecho que la IA no nombra va en su propia fila; sin validar, el cartel lo dice igual', () => {
    const v = veredicto(null, [
      pieza('Anexo 1.docx', {
        que_es: 'formulario',
        aviso: 'sin firma',
        hechos: [{ tipo: 'sin_firma', texto: 'sin firma' }],
      }),
    ]);
    expect(v.cartel).toBe('no');
    expect(v.filas).toEqual([
      expect.objectContaining({
        que: 'Anexo 1.docx',
        estado: 'firmar',
        de: 'hecho',
      }),
    ]);
    expect(veredicto(null, []).cartel).toBe('sin_validar');
  });

  it('vencido en «Mi empresa»: rojo si lo piden las bases, amarillo en «4. Otros» (decisión 155)', () => {
    const pedido = pieza('Patente 1 SEM 2026.pdf', {
      que_es: 'documento',
      aviso: 'vencido el 31-07-2026',
      hechos: [{ tipo: 'vencido', texto: 'vencido el 31-07-2026' }],
    });
    const general = pieza('Certificado de vigencia.pdf', {
      que_es: 'documento',
      carpetas: ['otros'],
      aviso: 'vencido el 01-11-2026',
      hechos: [{ tipo: 'vencido', texto: 'vencido el 01-11-2026' }],
    });
    const v = veredicto(VALIDACION_49, [pedido, general]);
    expect(v.cartel).toBe('no');
    expect(
      v.filas.find((f) => f.que === 'Patente 1 SEM 2026.pdf')?.estado,
    ).toBe('vencido');
    expect(
      v.filas.find((f) => f.que === 'Certificado de vigencia.pdf')?.estado,
    ).toBe('revisar');
  });

  it('validación vieja: el rojo de la IA ya no manda (pide validar); un hecho de hoy sí', () => {
    const conRojo: ResultadoDeLaIA = {
      ...VALIDACION_49,
      requisitos: [req('Anexo económico', 'falta', 'grave')],
    };
    const vieja = veredicto(conRojo, [], false);
    expect(vieja.cartel).toBe('vieja');
    expect(vieja.cambios).toEqual(['Cambió «Anexo 1.docx».']);
    expect(veredicto(VALIDACION_50, [], false).cartel).toBe('vieja');
    const conHecho = veredicto(
      VALIDACION_49,
      [
        pieza('Anexo 1.docx', {
          aviso: 'sin firma',
          hechos: [{ tipo: 'sin_firma', texto: 'sin firma' }],
        }),
      ],
      false,
    );
    expect(conHecho.cartel).toBe('no');
  });

  it('159.1, la 23433: «con sus 10 respaldos adentro» es información; el Formulario N°3 que la IA dio por cumplido sigue «Listo»', () => {
    const FORMULARIO_3 =
      'Formulario N°3 - Experiencia del oferente - firmado.pdf';
    const conRespaldos = pieza(FORMULARIO_3, {
      que_es: 'formulario',
      carpetas: ['tecnica'],
      aviso: 'con sus 10 respaldos adentro',
      hechos: [
        { tipo: 'respaldos_adentro', texto: 'con sus 10 respaldos adentro' },
      ],
    });
    const v = veredicto(
      {
        ...VALIDACION_50,
        requisitos: [
          ...VALIDACION_50.requisitos.slice(0, 33),
          req(
            'Formulario N°3 Experiencia del oferente, con sus respaldos',
            'cumple',
            'menor',
            FORMULARIO_3,
            'Las 10 órdenes calzan; «Aceptada» en vez de «Recepción conforme» solo influye en el puntaje.',
          ),
          VALIDACION_50.requisitos[34],
        ],
      },
      [conRespaldos, pieza(OS10)],
    );
    expect(v.cartel).toBe('avisos');
    expect(v.filas.filter((f) => f.estado === 'listo')).toHaveLength(34);
    const f3 = v.filas.find((f) => f.donde === FORMULARIO_3);
    expect(f3?.estado).toBe('listo');
    expect(f3?.detalle.join(' ')).not.toContain('respaldos adentro');
    // Sin validar, tampoco arma una fila propia.
    expect(veredicto(null, [conRespaldos]).filas).toEqual([]);
  });

  it('159.1: cada tipo de hecho, en una sola tabla; un texto sin tipo no cambia nada', () => {
    const con = (tipo: HechoDelArmado['tipo']) =>
      veredicto(null, [pieza('X.pdf', { hechos: [{ tipo, texto: tipo }] })])
        .filas[0]?.estado ?? null;
    expect(con('sin_firma')).toBe('firmar');
    expect(con('vencido')).toBe('vencido');
    expect(con('otro_precio')).toBe('corregir');
    expect(con('antes_de_la_oferta')).toBe('corregir');
    expect(con('respaldos_adentro')).toBeNull();
    expect(
      veredicto(VALIDACION_49, [pieza('Y.pdf', { aviso: 'algo nuevo' })])
        .cartel,
    ).toBe('listo');
  });

  it('validando, mientras la IA lee', () => {
    expect(
      elVeredicto({
        estado: 'procesando',
        resultado: null,
        vigente: false,
        cambios: [],
        piezas: [],
      }).cartel,
    ).toBe('validando');
  });

  it('una validación de antes de la 85 (sin gravedad): lo que falta es grave, lo que se revisa no', () => {
    expect(estadoDeLaIA({ ...req('x', 'falta'), gravedad: undefined })).toBe(
      'falta',
    );
    expect(estadoDeLaIA({ ...req('x', 'revisar'), gravedad: undefined })).toBe(
      'revisar',
    );
    expect(estadoDeLaIA(req('x', 'falta', 'menor'))).toBe('revisar');
  });
});

describe('decisión 159: la huella y lo que cambió', () => {
  const base = {
    analisis_id: 7,
    fecha_cierre: '2026-12-10T12:00:00Z',
    piezas: PIEZAS_23433,
    carpeta: [
      { tipo: 'patente', nombre: 'Patente.pdf', vence: '2026-12-31' },
      { tipo: 'erut', nombre: 'eRUT.pdf', vence: null },
    ],
    oferente: { rut: '77.701.305-K', razon_social: 'VALLE DEL SOL' },
    aclarado: [],
  };

  it('lo mismo da la misma huella, aunque venga en otro orden', () => {
    expect(huellaDe(base)).toBe(
      huellaDe({
        ...base,
        carpeta: [...base.carpeta].reverse(),
        oferente: { razon_social: 'VALLE DEL SOL', rut: '77.701.305-K' },
      }),
    );
  });

  it('cambia si cambia un archivo, la carpeta, los datos, las bases o lo aclarado', () => {
    const h = huellaDe(base);
    expect(
      huellaDe({
        ...base,
        piezas: [PIEZAS_23433[0], { ...PIEZAS_23433[1], ruta: 'otra' }],
      }),
    ).not.toBe(h);
    expect(
      huellaDe({
        ...base,
        carpeta: [{ ...base.carpeta[0], vence: '2027-06-30' }, base.carpeta[1]],
      }),
    ).not.toBe(h);
    expect(
      huellaDe({ ...base, oferente: { ...base.oferente, rut: '1-9' } }),
    ).not.toBe(h);
    expect(huellaDe({ ...base, analisis_id: 8 })).not.toBe(h);
    expect(
      huellaDe({ ...base, aclarado: [{ pregunta: '¿?', respuesta: 'Sí.' }] }),
    ).not.toBe(h);
  });

  it('dice qué archivo se agregó, cambió o se quitó', () => {
    expect(
      cambiosEnElZip(
        [
          { nombre: 'A.pdf', ruta: 'a1', bytes: 1 },
          { nombre: 'B.pdf', ruta: 'b1', bytes: 1 },
        ],
        [
          { nombre: 'A.pdf', ruta: 'a2', bytes: 1 },
          { nombre: 'C.pdf', ruta: 'c1', bytes: 1 },
        ],
      ),
    ).toEqual(['Cambió «A.pdf».', 'Se agregó «C.pdf».', 'Se quitó «B.pdf».']);
  });

  it('el ZIP de la 23433 lleva 15 archivos: los respaldos van dentro del Formulario N°3', () => {
    const conRespaldos = pieza('Formulario N°3 - Experiencia - firmado.pdf', {
      carpetas: ['tecnica'],
      adjuntos: Array.from({ length: 10 }, (_, i) => ({
        nombre: `OC ${i}.pdf`,
        ruta: `oc${i}`,
        bytes: 1,
      })),
    });
    const otras = Array.from({ length: 14 }, (_, i) => pieza(`Doc ${i}.pdf`));
    expect(archivosEnElZip([conRespaldos, ...otras])).toBe(15);
    // Un anexo que va en dos carpetas se sube dos veces.
    expect(
      archivosEnElZip([
        pieza('A', { carpetas: ['administrativa', 'tecnica'] }),
      ]),
    ).toBe(2);
  });
});

describe('decisión 159.2: el validador lee todo el ZIP, también las fotos', () => {
  const FOTOS = Array.from({ length: 12 }, (_, i) => ({
    nombre: `${String(i + 1).padStart(2, '0')} Foto ${i + 1}.jpg`,
    ruta: `c1/oferente/documentos/foto${i + 1}.jpg`,
    bytes: 400_000,
  }));
  const COTIZACION =
    'Cotización formal (Word, Excel o PDF) con datos de contacto, datos bancarios y correo 3904-1133-COT26 - firmado.pdf';
  const ESPECIFICACIONES =
    'Especificaciones del servicio ofertado (menú, montaje y personal) 3904-1133-COT26 - firmado.pdf';
  // La 3904-1133-COT26 (oportunidad 24168): tres piezas en «Compra ágil»;
  // las fotos del recinto, un PDF sin archivo propio que se arma al bajar
  // el ZIP (decisión 152).
  const PIEZAS_24168 = [
    pieza(COTIZACION, { carpetas: ['compra_agil'] }),
    pieza(ESPECIFICACIONES, { carpetas: ['compra_agil'] }),
    pieza('Fotos del recinto.pdf', {
      ruta: '',
      carpetas: ['compra_agil'],
      adjuntos: FOTOS,
    }),
  ];
  const FOTOS_REALES =
    'Fotografías reales del local, no referenciales, con la terraza';
  const resultado: ResultadoDeLaIA = {
    listo: 'casi',
    requisitos: [
      req(
        'Cotización formal con datos bancarios',
        'cumple',
        'menor',
        COTIZACION,
      ),
      req(
        FOTOS_REALES,
        'revisar',
        'menor',
        'Fotos del recinto.pdf',
        'Las fotos van en el ZIP, pero no se pudieron abrir. Por los nombres, ninguna muestra la terraza.',
      ),
      req(
        'Fotografías reales de actividades relacionadas con el requerimiento',
        'cumple',
        'menor',
        'Fotos del recinto.pdf',
        'Por los nombres, hay fotos de montajes.',
      ),
    ],
    otros_graves: [],
    otros_problemas: [],
  };

  it('la validación 52 de la 24168: no abrió las fotos; la IA no opina de ellas, las filas dicen «Sin leer» y el contador 2 de 3', () => {
    const v = elVeredicto({
      estado: 'listo',
      resultado,
      vigente: true,
      cambios: [],
      piezas: PIEZAS_24168,
      leidos: [COTIZACION, ESPECIFICACIONES],
      noLeidos: FOTOS.map((f) => ({
        nombre: f.nombre,
        motivo:
          'es una imagen: va en el ZIP, pero la IA no la abre (en PDF sí la revisa)',
      })),
    });
    expect(v.cartel).toBe('sin_leer');
    expect(v.lectura).toEqual({ leidos: 2, de: 3 });
    const sinLeer = v.filas.filter((f) => f.estado === 'sin_leer');
    expect(sinLeer.map((f) => f.que)).toEqual([
      FOTOS_REALES,
      'Fotografías reales de actividades relacionadas con el requerimiento',
    ]);
    for (const f of sinLeer) {
      expect(f.detalle).toEqual([
        'No se pudo leer 12 archivos de «Fotos del recinto.pdf»: es una imagen: va en el ZIP, pero la IA no la abre (en PDF sí la revisa). La IA no opina de lo que no abrió.',
      ]);
      expect(f.detalle.join(' ')).not.toMatch(/Por los nombres/);
    }
  });

  it('leídas las fotos, el contador calza con los documentos del ZIP y la IA juzga lo que vio', () => {
    const v = elVeredicto({
      estado: 'listo',
      resultado: {
        ...resultado,
        requisitos: resultado.requisitos.map((q) => ({
          ...q,
          estado: 'cumple' as const,
          observacion: 'Se ve en las fotos.',
        })),
      },
      vigente: true,
      cambios: [],
      piezas: PIEZAS_24168,
      leidos: [COTIZACION, ESPECIFICACIONES, ...FOTOS.map((f) => f.nombre)],
      noLeidos: [],
    });
    expect(v.lectura).toEqual({ leidos: 3, de: 3 });
    expect(v.cartel).toBe('listo');
  });

  it('fotos sueltas subidas a «Mi postulación»: la que no se abre (HEIC) tiene su propia fila «Sin leer»', () => {
    const suelta = pieza('Terraza.heic', {
      carpetas: ['compra_agil'],
      que_es: 'subido',
    });
    const leida = pieza('Salón.jpg', {
      carpetas: ['compra_agil'],
      que_es: 'subido',
    });
    const v = elVeredicto({
      estado: 'listo',
      resultado: { ...resultado, requisitos: [resultado.requisitos[0]] },
      vigente: true,
      cambios: [],
      piezas: [PIEZAS_24168[0], leida, suelta],
      leidos: [COTIZACION, 'Salón.jpg'],
      noLeidos: [
        {
          nombre: 'Terraza.heic',
          motivo: 'es una foto HEIC: la IA no la abre; súbela en JPG',
        },
      ],
    });
    expect(v.lectura).toEqual({ leidos: 2, de: 3 });
    expect(v.filas[0]).toMatchObject({
      que: 'Terraza.heic',
      estado: 'sin_leer',
    });
    expect(v.cartel).toBe('sin_leer');
  });

  it('«Sin leer» no le gana a un rojo: con algo que falta, el cartel sigue «Todavía no»', () => {
    const v = elVeredicto({
      estado: 'listo',
      resultado: {
        ...resultado,
        requisitos: [
          ...resultado.requisitos,
          req('Anexo económico', 'falta', 'grave'),
        ],
      },
      vigente: true,
      cambios: [],
      piezas: PIEZAS_24168,
      leidos: [COTIZACION, ESPECIFICACIONES],
      noLeidos: FOTOS.map((f) => ({ nombre: f.nombre, motivo: 'x' })),
    });
    expect(v.cartel).toBe('no');
    expect(v.filas[0].estado).toBe('falta');
  });
});
