-- 229: la huella de lo que leyó «Validar todo» (decisión 159 del doc 17,
-- 02-12-2026).
--
-- Con los mismos 25 archivos de la 1532886-7-LE26, la validación 49 dio el
-- registro OS10 por «cumple» y la 50 por «revisar»: la IA no responde igual
-- dos veces. Felipe: "¿podemos dejar de hacer parche sobre parche?" y que el
-- validador sea siempre con IA, con un set de reglas ordenado.
--
-- La huella resume lo que se validó (las bases, cada archivo del ZIP, la
-- carpeta de «Mi empresa», los datos de la empresa y lo aclarado). Si no
-- cambió, «Validar todo» devuelve el veredicto guardado sin volver a
-- preguntarle a la IA; si cambió, el veredicto de antes se ve como viejo.
--
-- Solo agrega una columna que puede ir vacía: las validaciones de antes
-- quedan con null y se juzgan como hasta hoy (sus archivos siguen y nada
-- de «Mi postulación» cambió después). Sin backfill.
--
-- OJO: el motor nuevo escribe esta columna al validar; hay que correr esta
-- migración en la base ANTES de subir el motor, o «Validar todo» falla.

alter table public.oportunidad_validacion
  add column if not exists huella text;

comment on column public.oportunidad_validacion.huella is
  'Decisión 159: sha256 de lo que leyó (bases, ZIP, carpeta, datos y lo aclarado). Si no cambió, no se vuelve a validar.';
