-- 292 · LIBRO MAYOR Y LIBRO DIARIO (doc 29 §3.6)
--
-- Felipe, 02-01-2027: "primero copiemos lo bueno [de Clay] y luego lo
-- mejoramos". Son el Libro Mayor y el Libro Diario de Clay, sobre los libros
-- que ya están en la base (286). Solo lectura: ninguna tabla cambia.
--
-- (La 289, 290 y 291 son del banco y los impuestos.)

-- Lo que se busca: RUT, nombre, glosa o número de asiento. Sin tildes ni
-- mayúsculas; el motor ya lo manda limpio.
create or replace function public.contabilidad_calza(
  p_busca text, p_numero integer, p_rut text, p_nombre text, p_glosa text)
returns boolean language sql immutable set search_path = '' as $$
  select p_busca = ''
    or p_numero::text = p_busca
    or coalesce(p_rut, '') = p_busca
    or position(p_busca in translate(
         lower(coalesce(p_nombre, '') || ' ' || coalesce(p_glosa, '')),
         'áéíóúüñ', 'aeiouun')) > 0;
$$;

-- EL MAYOR de una cuenta: sus líneas entre dos fechas, con el acumulado
-- (debe menos haber) después de cada una y lo que traía antes. Una cuenta de
-- resultado parte de cero cada año. Buscando un RUT, todo es solo de ese RUT:
-- en Proveedores, lo que se le debe.
create or replace function public.contabilidad_mayor(
  p_company integer, p_codigo text, p_desde date, p_hasta date,
  p_busca text, p_limite integer, p_salto integer)
returns jsonb language sql stable set search_path = '' as $$
  with cuenta as (
    select codigo, nombre, clase, es_banco,
      case when p_busca = '' then saldo_inicial else 0 end as inicial
    from public.contabilidad_cuentas
    where company_id = p_company and codigo = p_codigo
  ), corridas as (
    select a.id, a.numero, a.fecha, a.tipo, a.glosa, a.contraparte,
      a.contraparte_rut as rut, l.id as linea, l.debe, l.haber, t.tramo,
      c.inicial + sum(l.debe - l.haber) over (
        partition by t.tramo order by a.fecha, a.numero, l.id) as acumulado
    from public.contabilidad_lineas l
    join public.contabilidad_asientos a on a.id = l.asiento_id
    join cuenta c on c.codigo = l.codigo
    cross join lateral (
      select case when c.clase = 'resultado'
        then extract(year from a.fecha)::int else 0 end as tramo) t
    where l.company_id = p_company and a.fecha <= p_hasta
      and public.contabilidad_calza(
        p_busca, a.numero, a.contraparte_rut, a.contraparte, a.glosa)
  ), antes as (
    select c.inicial + coalesce(sum(k.debe - k.haber), 0) as saldo
    from cuenta c
    left join corridas k on k.fecha < p_desde
      and (c.clase <> 'resultado' or k.tramo = extract(year from p_desde)::int)
    group by c.inicial
  ), elegidas as (
    select * from corridas where fecha >= p_desde
  ), pagina as (
    select * from elegidas order by fecha, numero, linea
    limit p_limite offset p_salto
  )
  select jsonb_build_object(
    'cuenta', (select jsonb_build_object('codigo', codigo, 'nombre', nombre) from cuenta),
    'anterior', (select saldo from antes),
    'debe', (select coalesce(sum(debe), 0) from elegidas),
    'haber', (select coalesce(sum(haber), 0) from elegidas),
    'cierre', coalesce(
      (select acumulado from elegidas order by fecha desc, numero desc, linea desc limit 1),
      (select saldo from antes)),
    'total', (select count(*) from elegidas),
    -- Lo que el banco ya movió y todavía no tiene asiento.
    'sinAsiento', (
      select jsonb_build_object('cuantos', count(*), 'monto', coalesce(sum(m.monto), 0))
      from public.contabilidad_movimientos_banco m
      join cuenta c on c.codigo = m.codigo and c.es_banco
      where m.company_id = p_company and p_busca = '' and m.fecha <= p_hasta),
    'filas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'asiento', id, 'numero', numero, 'fecha', fecha, 'tipo', tipo,
        'glosa', glosa, 'contraparte', contraparte, 'rut', rut,
        'debe', debe, 'haber', haber, 'acumulado', acumulado)
        order by fecha, numero, linea)
      from pagina), '[]'::jsonb));
$$;

-- Un asiento entero, con el nombre de sus cuentas.
create or replace function public.contabilidad_asiento(p_company integer, p_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'asiento', a.id, 'numero', a.numero, 'fecha', a.fecha, 'tipo', a.tipo,
    'glosa', a.glosa, 'contraparte', a.contraparte, 'rut', a.contraparte_rut,
    'lineas', (
      select jsonb_agg(jsonb_build_object(
        'codigo', l.codigo, 'cuenta', c.nombre, 'debe', l.debe, 'haber', l.haber)
        order by l.id)
      from public.contabilidad_lineas l
      join public.contabilidad_cuentas c on c.company_id = l.company_id and c.codigo = l.codigo
      where l.asiento_id = a.id))
  from public.contabilidad_asientos a
  where a.company_id = p_company and a.id = p_id;
$$;

-- EL DIARIO: los asientos entre dos fechas, en orden. Se pagina por asiento,
-- para no partir ninguno.
create or replace function public.contabilidad_diario(
  p_company integer, p_desde date, p_hasta date,
  p_busca text, p_limite integer, p_salto integer)
returns jsonb language sql stable set search_path = '' as $$
  with elegidos as (
    select a.id, a.numero, a.fecha
    from public.contabilidad_asientos a
    where a.company_id = p_company and a.fecha between p_desde and p_hasta
      and public.contabilidad_calza(
        p_busca, a.numero, a.contraparte_rut, a.contraparte, a.glosa)
  ), pagina as (
    select * from elegidos order by fecha, numero, id limit p_limite offset p_salto
  ), sumas as (
    select coalesce(sum(l.debe), 0) as debe, coalesce(sum(l.haber), 0) as haber
    from public.contabilidad_lineas l join elegidos e on e.id = l.asiento_id
  )
  select jsonb_build_object(
    'total', (select count(*) from elegidos),
    'debe', (select debe from sumas),
    'haber', (select haber from sumas),
    'asientos', coalesce((
      select jsonb_agg(public.contabilidad_asiento(p_company, id) order by fecha, numero, id)
      from pagina), '[]'::jsonb));
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'contabilidad_calza(text, integer, text, text, text)',
    'contabilidad_mayor(integer, text, date, date, text, integer, integer)',
    'contabilidad_asiento(integer, uuid)',
    'contabilidad_diario(integer, date, date, text, integer, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
