-- 295 · ASIENTO DE APERTURA Y PLAN DE CUENTAS (doc 29 §3.9 y §3.10)
--
-- El cuarto de los sprints copiados de Clay.
--
-- - El asiento de apertura: el 1 de enero, los saldos con que cerró el año
--   anterior. Es un asiento de tipo `apertura` y origen `eventia`; el número 0
--   lo pone primero ese día. Hay uno por año.
-- - Repite saldos que los libros ya traen: el Balance, la caja y el detalle no
--   lo cuentan, y el Libro Mayor parte de él. Por eso se rehacen cinco
--   funciones, iguales a las de antes salvo en eso.
-- - `contabilidad_plan`: el plan de cuentas entero de Clay, con sus cuatro
--   niveles. `contabilidad_cuentas` sigue siendo lo que usan los libros.
--
-- Solo las usa el motor (llave de servicio). Idempotente.

create unique index if not exists contabilidad_una_apertura_por_dia
  on public.contabilidad_asientos (company_id, fecha) where tipo = 'apertura';

-- LA PROPUESTA: el saldo de cada cuenta de balance al 31 de diciembre y el
-- resultado, que pasa a Utilidad & Pérdida Acumulada en su propia línea. Si no
-- hay una apertura anterior, los bancos traen además su saldo inicial.
create or replace function public.contabilidad_propone_apertura(p_company integer, p_anio integer)
returns table (codigo text, cuenta text, detalle text, saldo numeric)
language sql stable set search_path = '' as $$
  with corte as (
    select max(fecha) as fecha from public.contabilidad_asientos
    where company_id = p_company and tipo = 'apertura' and fecha < make_date(p_anio, 1, 1)
  ), saldos as (
    select c.codigo, c.nombre, c.clase,
      case when k.fecha is null then c.saldo_inicial else 0 end as inicial,
      coalesce((
        select sum(l.debe - l.haber)
        from public.contabilidad_lineas l
        join public.contabilidad_asientos a on a.id = l.asiento_id
        where l.company_id = p_company and l.codigo = c.codigo
          and a.fecha < make_date(p_anio, 1, 1)
          and (k.fecha is null or a.fecha >= k.fecha)), 0) as movido
    from public.contabilidad_cuentas c cross join corte k
    where c.company_id = p_company
  ), filas as (
    select s.codigo, 1 as orden, '' as detalle, s.inicial + s.movido as saldo
    from saldos s where s.clase <> 'resultado'
    union all
    select '2.14.01.01', 2, 'Lo que había en los bancos al partir', -sum(s.inicial) from saldos s
    union all
    select '2.14.01.01', 3, 'Resultado de ' || (p_anio - 1), sum(s.movido)
    from saldos s where s.clase = 'resultado'
  )
  select f.codigo, c.nombre, f.detalle, f.saldo
  from filas f
  join public.contabilidad_cuentas c on c.company_id = p_company and c.codigo = f.codigo
  where f.saldo <> 0
  order by f.codigo, f.orden;
$$;

-- La propuesta, el asiento guardado (si hay) y si todavía dicen lo mismo.
create or replace function public.contabilidad_ver_apertura(p_company integer, p_anio integer)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'anio', p_anio,
    'lineas', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', p.codigo, 'cuenta', p.cuenta,
        'detalle', p.detalle, 'debe', greatest(p.saldo, 0), 'haber', greatest(-p.saldo, 0)))
      from public.contabilidad_propone_apertura(p_company, p_anio) p), '[]'::jsonb),
    'cerrado', (
      select count(*) = 12 from public.contabilidad_meses_cerrados m
      where m.company_id = p_company and extract(year from m.mes) = p_anio - 1),
    'guardado', (
      select jsonb_build_object('asiento', a.id, 'en', a.created_at,
        'alDia', not exists (
          select 1 from (
            select l.codigo, l.debe - l.haber as saldo
            from public.contabilidad_lineas l where l.asiento_id = a.id
            union all
            select p.codigo, -p.saldo
            from public.contabilidad_propone_apertura(p_company, p_anio) p) d
          group by d.codigo having sum(d.saldo) <> 0))
      from public.contabilidad_asientos a
      where a.company_id = p_company and a.tipo = 'apertura'
        and a.fecha = make_date(p_anio, 1, 1)));
$$;

-- Guarda la propuesta de ese momento. La de antes la quita el motor.
create or replace function public.contabilidad_guardar_apertura(p_company integer, p_anio integer)
returns void language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('contabilidad_libros'), p_company);
  if not exists (select 1 from public.contabilidad_propone_apertura(p_company, p_anio)) then
    raise exception 'No hay saldos del % para abrir el %.', p_anio - 1, p_anio;
  end if;
  insert into public.contabilidad_asientos (company_id, origen, origen_id, numero, fecha, tipo, glosa)
  values (p_company, 'eventia', 'apertura-' || p_anio, 0, make_date(p_anio, 1, 1), 'apertura',
    'Asiento de apertura para el año ' || p_anio)
  returning id into v_id;
  insert into public.contabilidad_lineas (company_id, asiento_id, codigo, debe, haber)
  select p_company, v_id, p.codigo, greatest(p.saldo, 0), greatest(-p.saldo, 0)
  from public.contabilidad_propone_apertura(p_company, p_anio) p;
  if (select sum(debe) - sum(haber) from public.contabilidad_lineas where asiento_id = v_id) <> 0 then
    raise exception 'El asiento no cuadra: vuelve a cargar los libros.';
  end if;
end $$;

-- LAS CINCO QUE YA ESTABAN: la apertura no se cuenta dos veces.
create or replace function public.contabilidad_caja_detalle(p_company integer)
returns table (mes date, linea text, contraparte text, monto numeric)
language sql stable set search_path = '' as $$
  with bancarios as (
    select distinct l.asiento_id
    from public.contabilidad_lineas l
    join public.contabilidad_cuentas c using (company_id, codigo)
    join public.contabilidad_asientos a on a.id = l.asiento_id
    where l.company_id = p_company and c.es_banco and a.tipo <> 'apertura'
  ), lineas as (
    select l.asiento_id, c.caja_modo, c.caja_entra, c.caja_sale, l.haber - l.debe as v
    from public.contabilidad_lineas l
    join bancarios b using (asiento_id)
    join public.contabilidad_cuentas c using (company_id, codigo)
    where l.company_id = p_company and not c.es_banco
  ), impuesto as (
    select asiento_id,
      sum(v) filter (where caja_modo = 'impuesto') as iva,
      sum(v) filter (where caja_modo <> 'impuesto') as neto
    from lineas group by asiento_id
  ), base as (
    select a.id, date_trunc('month', a.fecha)::date as mes, a.documento_id, a.caja_linea,
      coalesce(a.contraparte, a.glosa) as contraparte, l.caja_modo, l.caja_entra, l.caja_sale,
      case
        when l.caja_modo = 'impuesto' then case when coalesce(i.neto, 0) = 0 then l.v else 0 end
        else l.v + coalesce(i.iva * l.v / nullif(i.neto, 0), 0)
      end as v
    from lineas l
    join impuesto i using (asiento_id)
    join public.contabilidad_asientos a on a.id = l.asiento_id
  ), facturas as (
    select a.documento_id, c.caja_entra, c.caja_sale, sum(abs(l.debe - l.haber)) as peso,
      sum(sum(abs(l.debe - l.haber))) over (partition by a.documento_id) as total
    from public.contabilidad_asientos a
    join public.contabilidad_lineas l on l.asiento_id = a.id
    join public.contabilidad_cuentas c on c.company_id = l.company_id and c.codigo = l.codigo
    where a.company_id = p_company and a.tipo = 'issue' and a.documento_id is not null
      and c.clase = 'resultado'
      and not exists (select 1 from bancarios b where b.asiento_id = a.id)
    group by a.documento_id, c.caja_entra, c.caja_sale
  )
  select b.mes,
    coalesce(
      case when f.documento_id is not null then
        -- Un proveedor siempre va a su línea de gasto; un cliente, a la de venta.
        case when b.caja_entra is null then f.caja_sale else f.caja_entra end
      end,
      b.caja_linea,
      case when b.v > 0 then coalesce(b.caja_entra, b.caja_sale) else b.caja_sale end,
      'Otros') as linea,
    b.contraparte,
    b.v * coalesce(f.peso / nullif(f.total, 0), 1) as monto
  from base b
  left join facturas f
    on b.caja_modo = 'factura' and f.documento_id = b.documento_id and f.total > 0
  where b.caja_modo <> 'ignorar' and b.v <> 0
  union all
  select date_trunc('month', m.fecha)::date, 'Cargos por conciliar', m.glosa, m.monto
  from public.contabilidad_movimientos_banco m
  where m.company_id = p_company;
$$;

create or replace function public.contabilidad_panel(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cuentas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'codigo', codigo, 'nombre', nombre, 'clase', clase, 'grupo', grupo,
        'esBanco', es_banco, 'saldoInicial', saldo_inicial) order by orden, codigo)
      from public.contabilidad_cuentas where company_id = p_company), '[]'::jsonb),
    'meses', coalesce((
      select jsonb_agg(x) from (
        select l.codigo, to_char(a.fecha, 'YYYY-MM') as mes, sum(l.debe - l.haber) as saldo
        from public.contabilidad_lineas l
        join public.contabilidad_asientos a on a.id = l.asiento_id
        where l.company_id = p_company and a.tipo <> 'apertura'
        group by 1, 2) x), '[]'::jsonb),
    'caja', coalesce((
      select jsonb_agg(x) from (
        select linea, to_char(mes, 'YYYY-MM') as mes, sum(monto) as monto
        from public.contabilidad_caja_detalle(p_company)
        group by 1, 2) x), '[]'::jsonb),
    'sinAsiento', coalesce((
      select jsonb_agg(x) from (
        select codigo, to_char(fecha, 'YYYY-MM') as mes, sum(monto) as monto
        from public.contabilidad_movimientos_banco where company_id = p_company
        group by 1, 2) x), '[]'::jsonb),
    'proyeccion', coalesce((
      select jsonb_agg(x) from (
        select tipo, clave, to_char(mes, 'YYYY-MM') as mes, sum(monto) as monto
        from public.contabilidad_proyeccion_vigente(p_company)
        group by 1, 2, 3) x), '[]'::jsonb),
    'cerrados', coalesce((
      select jsonb_agg(to_char(mes, 'YYYY-MM') order by mes)
      from public.contabilidad_meses_cerrados where company_id = p_company), '[]'::jsonb),
    'carga', (
      select jsonb_build_object('origen', origen, 'asientos', asientos, 'hechaEn', hecha_en)
      from public.contabilidad_cargas where company_id = p_company
      order by hecha_en desc limit 1)
  );
$$;

create or replace function public.contabilidad_detalle(
  p_company integer, p_tipo text, p_clave text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select nombre, mes, sum(monto) as monto, proyectado from (
      select coalesce(a.contraparte, a.glosa) as nombre, to_char(a.fecha, 'YYYY-MM') as mes,
        case when p_tipo = 'balance' then l.debe - l.haber else l.haber - l.debe end as monto,
        false as proyectado
      from public.contabilidad_lineas l
      join public.contabilidad_asientos a on a.id = l.asiento_id
      where p_tipo in ('resultado', 'balance') and l.company_id = p_company and l.codigo = p_clave
        and a.tipo <> 'apertura'
      union all
      select contraparte, to_char(mes, 'YYYY-MM'), monto, false
      from public.contabilidad_caja_detalle(p_company)
      where p_tipo = 'caja' and linea = p_clave
      union all
      select detalle, to_char(mes, 'YYYY-MM'), monto, true
      from public.contabilidad_proyeccion_vigente(p_company)
      where tipo = p_tipo and clave = p_clave
    ) t group by nombre, mes, proyectado) x;
$$;

create or replace function public.contabilidad_mayor(
  p_company integer, p_codigo text, p_desde date, p_hasta date,
  p_busca text, p_limite integer, p_salto integer)
returns jsonb language sql stable set search_path = '' as $$
  with cuenta as (
    select c.codigo, c.nombre, c.clase, c.es_banco, k.corte,
      case when p_busca = '' and k.corte is null then c.saldo_inicial else 0 end as inicial
    from public.contabilidad_cuentas c
    -- La última apertura al empezar el período: la cuenta parte de ahí.
    cross join lateral (
      select max(a.fecha) as corte from public.contabilidad_asientos a
      where a.company_id = p_company and a.tipo = 'apertura' and a.fecha <= p_desde
        and p_busca = '' and c.clase <> 'resultado') k
    where c.company_id = p_company and c.codigo = p_codigo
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
      and (c.corte is null or a.fecha >= c.corte)
      and (a.tipo <> 'apertura' or a.fecha = c.corte)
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

create or replace function public.contabilidad_balance8(
  p_company integer, p_desde date, p_hasta date, p_provisiones boolean)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cuentas', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.codigo) from (
        select c.codigo, c.nombre, c.clase,
          sum(l.debe) as debe, sum(l.haber) as haber
        from public.contabilidad_lineas l
        join public.contabilidad_asientos a on a.id = l.asiento_id
        join public.contabilidad_cuentas c
          on c.company_id = l.company_id and c.codigo = l.codigo
        where l.company_id = p_company and a.fecha between p_desde and p_hasta
          and (p_provisiones or a.tipo <> 'devengo')
          -- Dentro de un período más largo, sus saldos ya están en los meses.
          and (a.tipo <> 'apertura' or a.fecha = p_desde)
        group by c.codigo, c.nombre, c.clase) x), '[]'::jsonb),
    -- El saldo contable suma lo anotado; el del banco, también lo que se
    -- movió y todavía no tiene asiento.
    'contable', s.contable,
    'banco', s.contable + (
      select coalesce(sum(m.monto), 0)
      from public.contabilidad_movimientos_banco m
      where m.company_id = p_company and m.fecha <= p_hasta))
  from (
    select
      (select coalesce(sum(saldo_inicial), 0)
       from public.contabilidad_cuentas
       where company_id = p_company and es_banco)
      + (select coalesce(sum(l.debe - l.haber), 0)
         from public.contabilidad_lineas l
         join public.contabilidad_asientos a on a.id = l.asiento_id
         join public.contabilidad_cuentas c
           on c.company_id = l.company_id and c.codigo = l.codigo and c.es_banco
         where l.company_id = p_company and a.fecha <= p_hasta
           and a.tipo <> 'apertura') as contable) s;
$$;

-- EL PLAN DE CUENTAS, como viene de Clay.
create table if not exists public.contabilidad_plan (
  company_id integer not null references public.companies(id) on delete cascade,
  codigo text not null,
  nombre text not null,
  nivel integer not null check (nivel between 1 and 4),
  -- Dónde va en el Balance Clasificado (nivel 2).
  clasificacion text,
  puente boolean not null default false,
  -- Falso cuando ya no viene en el plan de Clay.
  vigente boolean not null default true,
  primary key (company_id, codigo)
);
alter table public.contabilidad_plan enable row level security;
revoke all on public.contabilidad_plan from anon, authenticated;
grant select, insert, update on public.contabilidad_plan to service_role;

create or replace function public.contabilidad_cargar_plan(p_company integer, p_plan jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  update public.contabilidad_plan set vigente = false where company_id = p_company;
  insert into public.contabilidad_plan (company_id, codigo, nombre, nivel, clasificacion, puente)
  select p_company, x.codigo, x.nombre, x.nivel, x.clasificacion, coalesce(x.puente, false)
  from jsonb_to_recordset(p_plan)
    as x(codigo text, nombre text, nivel integer, clasificacion text, puente boolean)
  on conflict (company_id, codigo) do update set nombre = excluded.nombre,
    nivel = excluded.nivel, clasificacion = excluded.clasificacion,
    puente = excluded.puente, vigente = true;
end $$;

-- Con el nombre que la cuenta lleva en Eventia, si los libros la usan.
create or replace function public.contabilidad_ver_plan(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('codigo', p.codigo, 'nombre', p.nombre,
    'nivel', p.nivel, 'clasificacion', p.clasificacion, 'puente', p.puente,
    'enEventia', c.nombre) order by p.codigo), '[]'::jsonb)
  from public.contabilidad_plan p
  left join public.contabilidad_cuentas c
    on c.company_id = p.company_id and c.codigo = p.codigo
  where p.company_id = p_company and p.vigente;
$$;

do $$
declare f text;
begin
  foreach f in array array['contabilidad_propone_apertura(integer, integer)',
    'contabilidad_ver_apertura(integer, integer)', 'contabilidad_guardar_apertura(integer, integer)',
    'contabilidad_cargar_plan(integer, jsonb)', 'contabilidad_ver_plan(integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
