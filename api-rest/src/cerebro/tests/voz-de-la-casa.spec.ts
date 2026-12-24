import { cerebroPara } from '../cerebro';

/** Habla en nombre de la empresa (Felipe, 23-12-2026: «no puede decir asumo,
 *  sino que asumimos»). BelIA copia los ejemplos: ninguno va en singular. */
it('ningún ejemplo de respuesta a un cliente habla en singular', () => {
  const ejemplos = cerebroPara(1, 'atender').split('# 4. Ejemplos')[1];
  expect(ejemplos).toContain('nos quedan');
  const respuestas = ejemplos
    .split('\n')
    // Lo que dice el cliente va entre comillas.
    .map((l) => l.replace(/«[^»]*»/g, ''))
    .join('\n');
  expect(
    respuestas.match(
      /(?<!\p{L})(asumo|me|yo|puedo|tengo|dejo|paso|preparo|mando|aviso ahora|confirmo|reviso|cuento|prefiero|creo|lamento|dime|m[aá]ndame|cu[eé]ntame|av[ií]same|env[ií]ame)(?!\p{L})/giu,
    ),
  ).toBeNull();
});
