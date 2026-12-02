// EL DESGLOSE DEL FORMULARIO, COMPLETO (decisión 157 del doc 17, 01-12).
// Felipe quedó fuera del Día del Funcionario de Quillón (1532886-5-LE26)
// porque el Anexo N°5 iba con la columna de precio por ítem vacía. Al
// volver a postular (1532886-7-LE26), la IA llenó 6 casillas y en las otras
// 10 escribió «Incluido en Infraestructura»: el formulario del comprador
// desglosa 20 ítems (escenario, iluminación, animador, show, DJ…) y la
// cotización cobra 7. Felipe: "recuerda que la última vez quedamos fuera
// porque no quedó bien tipificado como los precios unitarios por ítem.
// Hagamos ahora bien los precios unitarios por ítem" y "podemos dividir de
// alguna forma porcentual". Antes la regla era dejar en blanco lo que no
// estaba en EL PRECIO POR ÍTEM y anotarlo en pendientes.
//
// El total, el neto y el IVA siguen saliendo del motor (decisión 119): la
// IA solo reparte cada línea entre los ítems del formulario, con código, y
// el grupo suma exacto su línea. «Validar todo» lo revisa después.

/** `sobre`: de dónde sale cada grupo: las líneas de EL PRECIO POR ÍTEM o,
 *  sin cotización, el neto de la oferta entero. */
export const elDesgloseDelFormulario = (
  sobre: 'las_lineas' | 'el_total',
): string[] => [
  `- EL DESGLOSE DEL FORMULARIO VA COMPLETO: si el formulario pide un precio por cada ítem y trae ${sobre === 'las_lineas' ? 'MÁS ítems que EL PRECIO POR ÍTEM (el comprador desglosa lo que la cotización cobra junto: escenario, iluminación, animador, show…)' : 'un desglose (por ítem, por persona o unitario)'}, NINGUNA casilla de precio queda en blanco ni dice «Incluido», «Incluido en…», «—» o «$0»: una oferta con el desglose incompleto queda fuera de bases. Repártelo así, calculando con código y no de cabeza:`,
  ...(sobre === 'las_lineas'
    ? [
        '  1. Asigna cada ítem del formulario a la línea de EL PRECIO POR ÍTEM que lo cubre: lo del salón, el montaje, el personal y los equipos van con la línea del salón o del servicio que los incluye; cada comida, con su línea.',
        '  2. Reparte el total de esa línea (en neto si el formulario pide neto) entre sus ítems, en pesos enteros: lo que más cuesta en el mercado pesa más, en cifras redondas, y el ítem principal del grupo (el salón, el plato de fondo) lleva la diferencia, para que el grupo sume EXACTO el total de su línea. Un ítem que ya calza con una línea lleva el total de esa línea, sin repartir.',
      ]
    : [
        '  1. Reparte el neto de la oferta (o el total con IVA, si el formulario lo pide con IVA) entre todos los ítems del formulario, en pesos enteros: lo que más cuesta en el mercado pesa más, en cifras redondas.',
        '  2. El ítem principal (el salón, o la comida más grande) lleva la diferencia, para que todo sume EXACTO.',
      ]),
  '  3. Un ítem con cantidad mayor que 1 (160 personas, 320 unidades) lleva su unitario entero y su total: «$3.000 c/u · total $960.000», con total = cantidad × unitario; si el unitario no da entero, va solo el total. Uno de cantidad 1 o «global», solo su total. Si varias filas comparten una sola casilla de precio (celdas combinadas), va un solo monto para todas.',
  `  4. Antes de entregar, suma con código todas las casillas del desglose: tiene que dar justo el ${sobre === 'las_lineas' ? 'neto (o el total con IVA, según la columna) de arriba' : 'monto que repartiste'}. Si no da, corrige el ítem principal. El total, el neto y el IVA de la oferta no cambian por este reparto.`,
  '  5. Anota en pendientes UNA sola línea: «Repartí el precio por ítem de [el formulario]: revisa el monto de cada ítem antes de firmar».',
];
