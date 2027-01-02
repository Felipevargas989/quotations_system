-- Reversa de la 295. Quita los asientos de apertura y el plan, y deja las cinco
-- funciones como estaban en la 286, 292, 293 y 294. Con enero cerrado hay que
-- abrirlo antes: el asiento de apertura es de enero.
delete from public.contabilidad_asientos where tipo = 'apertura' and origen = 'eventia';
drop function if exists public.contabilidad_guardar_apertura(integer, integer);
drop function if exists public.contabilidad_ver_apertura(integer, integer);
drop function if exists public.contabilidad_propone_apertura(integer, integer);
drop function if exists public.contabilidad_cargar_plan(integer, jsonb);
drop function if exists public.contabilidad_ver_plan(integer);
drop table if exists public.contabilidad_plan;
drop index if exists public.contabilidad_una_apertura_por_dia;

create or replace function public.contabilidad_caja_detalle(p_company integer)
returns table (mes date, linea text, contraparte text, monto numeric)
language sql stable set search_path = '' as $$
  with bancarios as (
    select distinct l.asiento_id
    from public.contabilidad_lineas l
    join public.contabilidad_cuentas c using (company_id, codigo)
    where l.company_id = p_company and c.es_banco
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
        where l.company_id = p_company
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
         where l.company_id = p_company and a.fecha <= p_hasta) as contable) s;
$$;

notify pgrst, 'reload schema';
