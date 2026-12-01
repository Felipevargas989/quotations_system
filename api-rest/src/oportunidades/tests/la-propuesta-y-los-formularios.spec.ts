import {
  type FormularioDelAnalisis,
  losFormulariosParaLaPropuesta,
} from '../generacion/instrucciones';

// LA PROPUESTA TÉCNICA LEE LOS FORMULARIOS DEL ANÁLISIS (01-12,
// 4364-621-COT26): dijo «las bases analizadas no incluían un formulario
// propio» y el análisis sí listaba el «Formulario Técnico (Detalle
// técnico)», dentro de «Formularios_del_Oferente..docx». Felipe: si hay
// formulario técnico se llena ESE y la propia puede ir además; si no hay,
// se crea la propia.

const formulario = (nombre: string, aplica = true): FormularioDelAnalisis => ({
  nombre,
  archivo: 'Formularios_del_Oferente..docx',
  paginas: '',
  aplica,
  por_que_no_aplica: '',
  se_entrega_en: 'administrativa',
});

const conBases = (formularios: FormularioDelAnalisis[]) =>
  ({ bases: { formularios } }) as unknown as Parameters<
    typeof losFormulariosParaLaPropuesta
  >[0];

describe('la propuesta técnica y los formularios de las bases', () => {
  it('si las bases traen formulario técnico, lo dice y la propuesta lo complementa', () => {
    const t = losFormulariosParaLaPropuesta(
      conBases([
        formulario('Formulario Identificación del Oferente'),
        formulario('Formulario Técnico (Detalle técnico)'),
        formulario('Formulario Oferta Económica'),
      ]),
    ).join('\n');
    expect(t).toContain(
      'Las bases SÍ traen formulario técnico: «Formulario Técnico (Detalle técnico)»',
    );
    expect(t).toContain('no digas que las bases no traen formulario técnico');
    expect(t).toContain(
      '- Formulario Oferta Económica (en «Formularios_del_Oferente..docx»)',
    );
  });

  it('sin formulario técnico, la propuesta es el documento técnico', () => {
    const t = losFormulariosParaLaPropuesta(
      conBases([
        formulario('Anexo N°1 Identificación'),
        formulario('Formulario N°4 Calidad técnica', false),
      ]),
    ).join('\n');
    expect(t).toContain('Las bases no traen formulario técnico');
  });

  it('sin análisis de formularios, no agrega nada', () => {
    expect(losFormulariosParaLaPropuesta(conBases([]))).toEqual([]);
  });
});
