import type { CampoDelOferente } from '../oferente/oferente.repository';
import type { ContextoDeGeneracion } from './instrucciones';

// LO QUE LA IA SABE DE LA EMPRESA AL ARMAR LOS DOCUMENTOS (doc 17,
// decisiones 43, 47, 133, 138 a 141). Aparte de `instrucciones.ts`, que
// cruzó las 800 líneas del portero el 01-12: solo lee sus tipos.

const DATOS: ReadonlyArray<[CampoDelOferente, string]> = [
  ['razon_social', 'Razón social'],
  ['rut', 'RUT'],
  ['giro', 'Giro'],
  ['direccion', 'Dirección'],
  ['comuna', 'Comuna'],
  ['region', 'Región'],
  ['telefono', 'Teléfono'],
  ['correo', 'Correo'],
  ['representante_nombre', 'Representante legal'],
  ['representante_rut', 'RUT del representante legal'],
  ['representante_cargo', 'Cargo del representante legal'],
  // Decisión 121 (09-11): el Anexo N°1 de Tomé las pedía.
  ['representante_nacionalidad', 'Nacionalidad del representante legal'],
  ['representante_profesion', 'Profesión u oficio del representante legal'],
  ['representante_correo', 'Correo del representante legal'],
  ['representante_telefono', 'Teléfono del representante legal'],
  ['representante_direccion', 'Dirección del representante legal'],
  ['coordinador_nombre', 'Coordinador durante la licitación'],
  ['coordinador_cargo', 'Cargo del coordinador'],
  ['coordinador_correo', 'Correo del coordinador'],
  ['coordinador_telefono', 'Teléfono del coordinador'],
  // Decisión 141 (01-12): los datos fijos que antes vivían en las reglas
  // del cerebro, ahora en la ficha del oferente.
  ['coordinador_rut', 'RUT del coordinador'],
  ['nombre_fantasia', 'Nombre de fantasía'],
  ['facturacion_nombre', 'Contacto de facturación'],
  ['facturacion_cargo', 'Cargo del contacto de facturación'],
  ['facturacion_correo', 'Correo de facturación'],
  ['facturacion_telefono', 'Teléfono de facturación'],
  ['pagos_celular', 'Celular para el comprobante de pago'],
  ['vigencia_oferta', 'Vigencia de la oferta por defecto'],
  ['plazo_entrega', 'Plazo de entrega por defecto (en días hábiles)'],
];

export const laEmpresa = (c: ContextoDeGeneracion): string[] => {
  const o = c.oferente;
  const b = c.empresa?.bank_details;
  // Los datos fijos viven en dos lugares: la ficha del oferente
  // (Configuración de Oportunidades) y Configuración de empresa. Si un dato
  // está en los dos, manda la ficha del oferente (Felipe, 01-12; antes, en
  // la página web, mandaba Configuración: decisión 47).
  const web = o.sitio_web?.trim() || c.empresa?.sitio_web?.trim();
  const banco = b
    ? [
        b.banco && `banco ${b.banco}`,
        b.tipo_cuenta && `cuenta ${b.tipo_cuenta}`,
        b.numero && `N° ${b.numero}`,
        b.titular && `a nombre de ${b.titular}`,
        b.rut && `RUT ${b.rut}`,
      ].filter(Boolean)
    : [];
  // 01-12 (Felipe: «dato fijo guardado, formulario lleno»): en la
  // 4364-621-COT26 el correo y el celular del comprobante de pago y el
  // contacto de facturación quedaron [COMPLETAR] aunque Eventia los tenía.
  const correoPagos = b?.correo_pagos?.trim();
  const celular = c.empresa?.whatsapp?.trim();
  return [
    'LA EMPRESA (usa estos datos tal cual, sin cambiar ni una letra):',
    ...DATOS.filter(([campo]) => o[campo]).map(
      ([campo, etiqueta]) => `- ${etiqueta}: ${o[campo]}`,
    ),
    ...(c.empresa?.name && !o.nombre_fantasia
      ? [`- Nombre de fantasía: ${c.empresa.name}`]
      : []),
    ...(web ? [`- Página web: ${web}`] : []),
    // Decisión 43 (19-10): el Formulario N°1 del Profesor los pedía aparte.
    '- Si un formulario pide la dirección, el teléfono o el correo del representante legal y no están arriba, usa los de la empresa.',
    ...(banco.length > 0
      ? [
          `- Cuenta para pagos (solo si el formulario la pide): ${banco.join(', ')}`,
        ]
      : []),
    ...(correoPagos
      ? [
          `- Correo para pagos (el del comprobante o aviso de pago): ${correoPagos}`,
        ]
      : []),
    ...(celular ? [`- Celular de la empresa: ${celular}`] : []),
    '- País: Chile.',
    '- Si un formulario pide un contacto de facturación, de pagos o de cobranza, usa el contacto de facturación de arriba; si no hay, al coordinador (nombre, cargo, correo y teléfono). Si pide un celular y la persona no tiene uno propio arriba, usa el celular de la empresa; un teléfono fijo que no está arriba, el teléfono de la empresa.',
    '- Plazo de entrega: el plazo por defecto de arriba; si no hay y las bases fijan las fechas del servicio, escribe «30 días hábiles». Si las bases exigen otro plazo, manda el de las bases.',
    '',
    'SU EXPERIENCIA (lo que escribió la empresa; no agregues nada):',
    o.experiencia?.trim() || '(no la ha escrito)',
    '',
    'SUS INSTALACIONES:',
    o.instalaciones?.trim() || '(no las ha descrito)',
  ];
};

/** Lo que la propuesta técnica tiene que saber de los formularios de las
 *  bases (01-12, 4364-621-COT26: la propuesta dijo que las bases no traían
 *  formulario técnico, y el análisis sí lo listaba, dentro de
 *  «Formularios_del_Oferente..docx»). Felipe: si hay formulario técnico se
 *  llena ESE y la propuesta propia puede ir además; si no hay, se crea la
 *  propia. Nunca se descarta ninguna de las dos. */
export const losFormulariosParaLaPropuesta = (
  c: Pick<ContextoDeGeneracion, 'bases'>,
): string[] => {
  const formularios = (c.bases?.formularios ?? []).filter((f) => f.aplica);
  if (formularios.length === 0) return [];
  const tecnicos = formularios.filter((f) =>
    /tecnic|calidad|especificaci|propuesta/.test(
      f.nombre
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase(),
    ),
  );
  return [
    'LOS FORMULARIOS DE LAS BASES (los encontró el análisis; son la verdad sobre qué formularios traen las bases):',
    ...formularios.map(
      (f) => `- ${f.nombre}${f.archivo ? ` (en «${f.archivo}»)` : ''}`,
    ),
    tecnicos.length > 0
      ? `Las bases SÍ traen formulario técnico: ${tecnicos.map((f) => `«${f.nombre}»`).join(', ')}. Ese se llena aparte, con su formato, en «Generar anexos». Esta propuesta va además y lo complementa: sigue el orden de sus filas y no digas que las bases no traen formulario técnico.`
      : 'Las bases no traen formulario técnico: esta propuesta es el documento técnico de la oferta.',
    '',
  ];
};
