-- 291 · LO QUE SE CRUZA SOLO (doc 29 §8.7)
--
-- Felipe, 01-01-2027: "no te puedo estar diciendo cada movimiento
-- concílialo, crúzalo", y sobre seguir con esto: "sí, sigue".
--
-- Las reglas viven en el motor (`banco/automatico.ts`). Aquí:
-- - `banco_lo_propio`: lo que el motor necesita saber de la empresa: su RUT,
--   con qué proveedores se ha cruzado cada cobro, y lo que alguien deshizo.
-- - `banco_cruzar_solos`: cruza la lista con la MISMA función que usa la
--   persona. Si uno no se puede (alguien lo cruzó recién), sigue con el resto.
--
-- Sin tablas ni columnas nuevas. No paga nada. Idempotente.

create or replace function public.banco_lo_propio(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    -- Como lo escribe el banco: sin puntos y con guion.
    'rut', (select nullif(regexp_replace(upper(regexp_replace(coalesce(c.bank_details->>'rut', ''), '[^0-9kK]', '', 'g')),
        '^(.+)(.)$', '\1-\2'), '')
      from public.companies c where c.id = p_company),
    'nombre', (select coalesce(c.name, '') from public.companies c where c.id = p_company),
    'historia', coalesce((select jsonb_agg(h) from (
      select m.contraparte_rut, m.glosa, d.rut_emisor, count(*) as veces
      from public.banco_cruces k
      join public.banco_movimientos m on m.id = k.movimiento_id
      join public.documentos_recibidos d on d.id = k.recibido_id
      where k.company_id = p_company and k.deshecho_en is null and k.clase = 'factura'
      group by 1, 2, 3) h), '[]'::jsonb),
    'deshechos', coalesce((select jsonb_agg(distinct k.movimiento_id)
      from public.banco_cruces k
      where k.company_id = p_company and k.deshecho_en is not null
        and k.movimiento_id is not null), '[]'::jsonb));
$$;

create or replace function public.banco_cruzar_solos(p_company integer, p_cruces jsonb)
returns integer language plpgsql set search_path = '' as $$
declare
  c record;
  v_hechos integer := 0;
begin
  for c in select * from jsonb_to_recordset(p_cruces)
    as x(movimiento bigint, facturas bigint[], clase text, por text)
  loop
    begin
      perform public.banco_cruzar(p_company, c.movimiento, c.facturas, c.clase, c.por, 'Automático');
      v_hechos := v_hechos + 1;
    exception when raise_exception then
      null; -- Otra persona lo cruzó recién: manda lo suyo.
    end;
  end loop;
  return v_hechos;
end $$;

do $$
declare f text;
begin
  foreach f in array array['banco_lo_propio(integer)', 'banco_cruzar_solos(integer, jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
