-- 286 · CONTABILIDAD Y CAJA (doc 29)
--
-- Felipe, 27-12-2026: "poder ver el estado de resultado acá, el flujo de
-- caja, ver las proyecciones", con "la misma estructura" de cuentas de Clay,
-- y "vamos preparando los cimientos para después desconectarnos de Clay".
--
-- Los libros viven en tablas propias. Cada fila dice su `origen`: hoy
-- 'clay'; el día del corte, 'eventia'. La pantalla lee solo estas tablas,
-- así que cambiar de origen no la toca.
--
-- - `contabilidad_cuentas`: el plan de cuentas, con el mismo código de Clay,
--   dónde se muestra cada una y a qué línea de la caja va.
-- - `contabilidad_asientos` y `contabilidad_lineas`: el libro diario.
-- - `contabilidad_movimientos_banco`: movimientos del banco sin asiento.
-- - `contabilidad_proyeccion`: lo que viene, por mes.
-- - `contabilidad_cargas`: cada carga, para saber de cuándo son los datos.
--
-- Solo las lee y escribe el motor (llave de servicio). Idempotente.

update public.companies
   set modulos_propios = array_append(modulos_propios, 'contabilidad')
 where id = 1
   and not ('contabilidad' = any (modulos_propios));

create table if not exists public.contabilidad_cuentas (
  company_id integer not null references public.companies(id) on delete cascade,
  codigo text not null,
  nombre text not null,
  clase text not null check (clase in ('activo', 'pasivo', 'patrimonio', 'resultado')),
  grupo text not null,
  orden integer not null default 0,
  es_banco boolean not null default false,
  -- Lo que había al partir el primer año (los bancos parten en 0 en Clay).
  saldo_inicial numeric not null default 0,
  -- Cómo se reparte en la caja: directa, por la factura que se paga, un
  -- impuesto que sigue a la venta, o se ignora (traspasos propios).
  caja_modo text not null default 'directa'
    check (caja_modo in ('directa', 'factura', 'impuesto', 'ignorar')),
  caja_entra text,
  caja_sale text,
  primary key (company_id, codigo)
);

create table if not exists public.contabilidad_asientos (
  id uuid primary key default gen_random_uuid(),
  company_id integer not null references public.companies(id) on delete cascade,
  origen text not null default 'eventia' check (origen in ('clay', 'eventia')),
  origen_id text not null,
  numero integer,
  fecha date not null,
  tipo text not null,
  glosa text not null default '',
  contraparte text,
  contraparte_rut text,
  documento_id text,
  movimiento_id text,
  -- Línea de la caja puesta a mano, cuando el pago no tiene su factura.
  caja_linea text,
  created_at timestamptz not null default now(),
  unique (company_id, origen, origen_id)
);
create index if not exists contabilidad_asientos_fecha
  on public.contabilidad_asientos (company_id, fecha);
create index if not exists contabilidad_asientos_documento
  on public.contabilidad_asientos (company_id, documento_id);

create table if not exists public.contabilidad_lineas (
  id bigint generated always as identity primary key,
  company_id integer not null,
  asiento_id uuid not null references public.contabilidad_asientos(id) on delete cascade,
  codigo text not null,
  debe numeric not null default 0 check (debe >= 0),
  haber numeric not null default 0 check (haber >= 0),
  foreign key (company_id, codigo)
    references public.contabilidad_cuentas (company_id, codigo)
);
create index if not exists contabilidad_lineas_asiento
  on public.contabilidad_lineas (asiento_id);
create index if not exists contabilidad_lineas_cuenta
  on public.contabilidad_lineas (company_id, codigo);

create table if not exists public.contabilidad_movimientos_banco (
  id bigint generated always as identity primary key,
  company_id integer not null references public.companies(id) on delete cascade,
  codigo text not null,
  fecha date not null,
  -- Positivo entra, negativo sale.
  monto numeric not null,
  glosa text not null default '',
  origen text not null default 'clay' check (origen in ('clay', 'cartola', 'fintoc')),
  foreign key (company_id, codigo)
    references public.contabilidad_cuentas (company_id, codigo)
);
create index if not exists contabilidad_movimientos_banco_fecha
  on public.contabilidad_movimientos_banco (company_id, fecha);

create table if not exists public.contabilidad_proyeccion (
  id bigint generated always as identity primary key,
  company_id integer not null references public.companies(id) on delete cascade,
  tipo text not null check (tipo in ('resultado', 'caja')),
  mes date not null,
  -- El código de la cuenta (resultado) o la línea (caja).
  clave text not null,
  detalle text not null,
  -- Positivo suma, negativo resta.
  monto numeric not null
);
create index if not exists contabilidad_proyeccion_mes
  on public.contabilidad_proyeccion (company_id, tipo, mes);

create table if not exists public.contabilidad_cargas (
  id bigint generated always as identity primary key,
  company_id integer not null references public.companies(id) on delete cascade,
  origen text not null,
  asientos integer not null,
  hecha_en timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['cuentas', 'asientos', 'lineas', 'movimientos_banco', 'proyeccion', 'cargas'] loop
    execute format('alter table public.contabilidad_%s enable row level security', t);
    execute format('revoke all on public.contabilidad_%s from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.contabilidad_%s to service_role', t);
  end loop;
end $$;

-- LA CAJA, movimiento por movimiento: cada asiento que toca un banco, con la
-- línea a la que va. Un pago de factura toma la línea de lo que se compró o
-- vendió en esa factura; el IVA de una venta sigue a su venta.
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

-- TODO LO DE LA PANTALLA en una sola lectura, ya sumado por mes.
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
        from public.contabilidad_proyeccion where company_id = p_company
        group by 1, 2, 3) x), '[]'::jsonb),
    'carga', (
      select jsonb_build_object('origen', origen, 'asientos', asientos, 'hechaEn', hecha_en)
      from public.contabilidad_cargas where company_id = p_company
      order by hecha_en desc limit 1)
  );
$$;

-- EL DETALLE de una cuenta o de una línea de la caja: por nombre y mes.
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
      from public.contabilidad_proyeccion
      where company_id = p_company and tipo = p_tipo and clave = p_clave
    ) t group by nombre, mes, proyectado) x;
$$;

-- LA CARGA: reemplaza de una vez los libros de un origen y lo que viene. O
-- entra todo o no entra nada: un asiento descuadrado bota la carga.
create or replace function public.contabilidad_cargar(p_company integer, p_origen text, p_datos jsonb)
returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  if jsonb_array_length(coalesce(p_datos->'asientos', '[]'::jsonb)) = 0 then
    raise exception 'La carga no trae asientos';
  end if;
  insert into public.contabilidad_cuentas (company_id, codigo, nombre, clase, grupo, orden,
    es_banco, saldo_inicial, caja_modo, caja_entra, caja_sale)
  select p_company, c.codigo, c.nombre, c.clase, c.grupo, c.orden,
    c.es_banco, c.saldo_inicial, c.caja_modo, c.caja_entra, c.caja_sale
  from jsonb_to_recordset(p_datos->'cuentas') as c(codigo text, nombre text, clase text,
    grupo text, orden int, es_banco boolean, saldo_inicial numeric, caja_modo text,
    caja_entra text, caja_sale text)
  on conflict (company_id, codigo) do update set nombre = excluded.nombre,
    clase = excluded.clase, grupo = excluded.grupo, orden = excluded.orden,
    es_banco = excluded.es_banco, saldo_inicial = excluded.saldo_inicial,
    caja_modo = excluded.caja_modo, caja_entra = excluded.caja_entra,
    caja_sale = excluded.caja_sale;

  delete from public.contabilidad_asientos where company_id = p_company and origen = p_origen;
  create temp table carga_de_asientos on commit drop as
    select x, gen_random_uuid() as id from jsonb_array_elements(p_datos->'asientos') x;
  insert into public.contabilidad_asientos (id, company_id, origen, origen_id, numero, fecha,
    tipo, glosa, contraparte, contraparte_rut, documento_id, movimiento_id, caja_linea)
  select id, p_company, p_origen, x->>0, (x->>1)::int, (x->>2)::date,
    x->>3, coalesce(x->>4, ''), x->>5, x->>6, x->>7, x->>8, x->>9
  from pg_temp.carga_de_asientos;
  get diagnostics n = row_count;
  insert into public.contabilidad_lineas (company_id, asiento_id, codigo, debe, haber)
  select p_company, a.id, m->>0, (m->>1)::numeric, (m->>2)::numeric
  from pg_temp.carga_de_asientos a, jsonb_array_elements(a.x->10) m;
  drop table pg_temp.carga_de_asientos;
  if exists (
    select 1 from public.contabilidad_lineas where company_id = p_company
    group by asiento_id having sum(debe) <> sum(haber)
  ) then
    raise exception 'Hay asientos descuadrados: no se cargó nada';
  end if;

  delete from public.contabilidad_movimientos_banco where company_id = p_company;
  insert into public.contabilidad_movimientos_banco (company_id, codigo, fecha, monto, glosa)
  select p_company, x->>0, (x->>1)::date, (x->>2)::numeric, x->>3
  from jsonb_array_elements(coalesce(p_datos->'movs', '[]'::jsonb)) x;
  delete from public.contabilidad_proyeccion where company_id = p_company;
  insert into public.contabilidad_proyeccion (company_id, tipo, mes, clave, detalle, monto)
  select p_company, x->>0, (x->>1)::date, x->>2, x->>3, (x->>4)::numeric
  from jsonb_array_elements(coalesce(p_datos->'proy', '[]'::jsonb)) x;
  insert into public.contabilidad_cargas (company_id, origen, asientos)
  values (p_company, p_origen, n);
  return n;
end $$;

revoke all on function public.contabilidad_cargar(integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.contabilidad_cargar(integer, text, jsonb) to service_role;
revoke all on function public.contabilidad_caja_detalle(integer) from public, anon, authenticated;
revoke all on function public.contabilidad_panel(integer) from public, anon, authenticated;
revoke all on function public.contabilidad_detalle(integer, text, text) from public, anon, authenticated;
grant execute on function public.contabilidad_caja_detalle(integer) to service_role;
grant execute on function public.contabilidad_panel(integer) to service_role;
grant execute on function public.contabilidad_detalle(integer, text, text) to service_role;

notify pgrst, 'reload schema';
