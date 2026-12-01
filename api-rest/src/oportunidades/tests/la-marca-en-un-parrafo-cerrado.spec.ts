import { archivoDelZip } from '../analisis/docx';
import { leerElWord, type Parrafo } from '../postulacion/el-word-editable';
import { guardarCambios, NoSeGuarda } from '../postulacion/guardar-el-word';
import { zipCon } from './zip-de-prueba';

// LA MARCA [COMPLETAR] QUE NO SE PODÍA BORRAR (01-12, 4364-621-COT26,
// Formulario Plazo de Entrega): estaba en un párrafo con un control de
// contenido, que el editor muestra pero no deja editar entero. Ahora la
// marca sola se borra o se reemplaza, y lo demás queda igual.

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

const DOCUMENTO = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W}><w:body>
<w:p><w:r><w:t xml:space="preserve">Plazo de entrega: </w:t></w:r><w:sdt><w:sdtPr><w:id w:val="7"/></w:sdtPr><w:sdtContent><w:r><w:rPr><w:b/><w:highlight w:val="yellow"/></w:rPr><w:t>[COMPLETAR: plazo en días hábiles]</w:t></w:r></w:sdtContent></w:sdt></w:p>
<w:p><w:r><w:t>Otro párrafo</w:t></w:r></w:p>
<w:sectPr/>
</w:body></w:document>`;

const elWord = () =>
  zipCon([
    ['[Content_Types].xml', '<Types/>'],
    ['word/document.xml', DOCUMENTO],
  ]);

const leido = (docx: Buffer) => {
  const l = leerElWord(docx);
  if (!l) throw new Error('no se leyó');
  return l;
};

const documentoDe = (docx: Buffer) =>
  archivoDelZip(docx, 'word/document.xml')?.toString('utf8') ?? '';

const elCerrado = (docx: Buffer) =>
  leido(docx).bloques.find(
    (b): b is Parrafo => b.tipo === 'parrafo' && !b.editable,
  );

describe('La marca [COMPLETAR] en un párrafo que no se edita entero', () => {
  const docx = elWord();
  const { version } = leido(docx);
  const p = elCerrado(docx);
  const antes = '[COMPLETAR: plazo en días hábiles]';

  it('el párrafo se ve, pero no se edita entero', () => {
    expect(p).toBeDefined();
    expect(p?.motivo).toBe('tiene un control de contenido');
  });

  it('escribir encima de la marca la reemplaza y le saca el amarillo, sin tocar el control', () => {
    const nuevo = documentoDe(
      guardarCambios(
        docx,
        version,
        [],
        [{ p: p!.id, k: 0, antes, texto: '30 días hábiles' }],
      ),
    );
    expect(nuevo).toContain(
      '<w:sdtContent><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">30 días hábiles</w:t></w:r></w:sdtContent>',
    );
    expect(nuevo).toContain('<w:sdtPr><w:id w:val="7"/></w:sdtPr>');
    expect(nuevo).not.toContain('COMPLETAR');
    expect(nuevo).toContain('Otro párrafo');
  });

  it('borrarla la deja vacía', () => {
    const nuevo = documentoDe(
      guardarCambios(docx, version, [], [{ p: p!.id, k: 0, antes, texto: '' }]),
    );
    expect(nuevo).not.toContain('COMPLETAR');
    expect(nuevo).toContain('Plazo de entrega: ');
  });

  it('si la marca no es la que se vio, no guarda', () => {
    expect(() =>
      guardarCambios(
        docx,
        version,
        [],
        [{ p: p!.id, k: 0, antes: '[COMPLETAR: otra]', texto: 'x' }],
      ),
    ).toThrow(NoSeGuarda);
    expect(() =>
      guardarCambios(
        docx,
        version,
        [],
        [{ p: p!.id, k: 1, antes, texto: 'x' }],
      ),
    ).toThrow(NoSeGuarda);
  });

  it('un párrafo editable no se toca por aquí', () => {
    const otro = leido(docx).bloques.find(
      (b): b is Parrafo => b.tipo === 'parrafo' && b.editable,
    );
    expect(() =>
      guardarCambios(
        docx,
        version,
        [],
        [{ p: otro!.id, k: 0, antes, texto: 'x' }],
      ),
    ).toThrow(NoSeGuarda);
  });
});
