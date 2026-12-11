-- LO DE LA VARITA QUE PUEDE NO EXISTIR EN UNA BASE (11-12-2026).
-- SOLO LECTURA. Correrlo solo si existen las tablas de las migraciones
-- 240 a 242 (en el laboratorio sí; en producción, no hasta que suba el
-- PR de la varita). Para saber si existen:
--   select to_regclass('public.lecturas_de_comprobantes'),
--          to_regclass('public.adicionales_cobrados');
-- Devuelve UNA fila con la columna `extras` (JSON) → SIM_FOTO_EXTRAS.
with params as (select 1::bigint as company_id)
select jsonb_build_object(
  -- La caché de lecturas de BelIA: un comprobante leído no se paga dos veces.
  'lecturas', coalesce((
    select jsonb_agg(jsonb_build_object(
      'ruta', l.ruta, 'es_comprobante', l.es_comprobante,
      'monto', l.monto, 'fecha', l.fecha, 'medio', l.medio))
    from lecturas_de_comprobantes l, params p where l.company_id = p.company_id
  ), '[]'::jsonb),
  -- Lo cobrado como adicional: por la varita (241) y al registrar (242).
  'adicionales', coalesce((
    select jsonb_agg(jsonb_build_object('quotation_id', x.quotation_id, 'monto', x.monto))
    from (
      select f.quotation_id, f.adicional_cobrado as monto
      from fotos_del_plan_de_pagos f, params p
      where f.company_id = p.company_id and f.adicional_cobrado > 0
      union all
      select a.quotation_id, a.monto
      from adicionales_cobrados a, params p
      where a.company_id = p.company_id
    ) x
  ), '[]'::jsonb)
) as extras;
