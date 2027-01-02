-- 294 · CIERRE Y APERTURA POR MES (doc 29 §3.8)
--
-- El tercero de los sprints copiados de Clay: un mes cerrado no acepta que se
-- agregue, cambie ni borre un asiento, venga de quien venga (lo cuida la
-- base). Se puede abrir y cerrar las veces que haga falta y queda quién fue.
--
-- - `contabilidad_cierres`: el historial. Vale la última fila de cada mes.
-- - `contabilidad_meses_cerrados`: los que hoy están cerrados.
-- - La carga de Clay deja igual los meses cerrados y cuenta, en
--   `contabilidad_cargas.distintos`, lo que el archivo traía distinto.
-- - `contabilidad_proyeccion_vigente`: qué parte del forecast cuenta. Lo por
--   facturar de un mes que ya pasó sigue en su mes hasta que se cierra.
--
-- Solo las usa el motor (llave de servicio). Idempotente.

create table if not exists public.contabilidad_cierres (
  id bigint generated always as identity primary key,
  company_id integer not null references public.companies(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  cerrado boolean not null,
  por text not null,
  en timestamptz not null default now()
);
create index if not exists contabilidad_cierres_mes
  on public.contabilidad_cierres (company_id, mes, id desc);
alter table public.contabilidad_cierres enable row level security;
revoke all on public.contabilidad_cierres from anon, authenticated;
grant select, insert on public.contabilidad_cierres to service_role;

create or replace view public.contabilidad_meses_cerrados with (security_invoker = true) as
  select company_id, mes from (
    select distinct on (company_id, mes) company_id, mes, cerrado
    from public.contabilidad_cierres order by company_id, mes, id desc) u
  where cerrado;
revoke all on public.contabilidad_meses_cerrados from anon, authenticated;
grant select on public.contabilidad_meses_cerrados to service_role;

alter table public.contabilidad_cargas
  add column if not exists distintos jsonb not null default '[]'::jsonb;

-- EL CANDADO. Revisa de una vez todo lo que tocó la orden. Borrar la empresa
-- entera sí se puede: por eso mira que la empresa exista.
create or replace function public.contabilidad_respeta_el_cierre()
returns trigger language plpgsql set search_path = '' as $$
declare v_mes date;
begin
  if tg_table_name = 'contabilidad_asientos' then
    if tg_op <> 'INSERT' then
      select m.mes into v_mes from viejas v
      join public.contabilidad_meses_cerrados m
        on m.company_id = v.company_id and m.mes = date_trunc('month', v.fecha)::date
      join public.companies e on e.id = v.company_id limit 1;
    end if;
    if v_mes is null and tg_op <> 'DELETE' then
      select m.mes into v_mes from nuevas v
      join public.contabilidad_meses_cerrados m
        on m.company_id = v.company_id and m.mes = date_trunc('month', v.fecha)::date
      limit 1;
    end if;
  else
    if tg_op <> 'INSERT' then
      select m.mes into v_mes from viejas v
      join public.contabilidad_asientos a on a.id = v.asiento_id
      join public.contabilidad_meses_cerrados m
        on m.company_id = a.company_id and m.mes = date_trunc('month', a.fecha)::date
      limit 1;
    end if;
    if v_mes is null and tg_op <> 'DELETE' then
      select m.mes into v_mes from nuevas v
      join public.contabilidad_asientos a on a.id = v.asiento_id
      join public.contabilidad_meses_cerrados m
        on m.company_id = a.company_id and m.mes = date_trunc('month', a.fecha)::date
      limit 1;
    end if;
  end if;
  if v_mes is not null then
    raise exception 'El mes % está cerrado: ábrelo para cambiar sus asientos.', to_char(v_mes, 'MM-YYYY');
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['asientos', 'lineas'] loop
    execute format('create or replace trigger cierre_al_agregar after insert on public.contabilidad_%s
      referencing new table as nuevas for each statement
      execute function public.contabilidad_respeta_el_cierre()', t);
    execute format('create or replace trigger cierre_al_cambiar after update on public.contabilidad_%s
      referencing old table as viejas new table as nuevas for each statement
      execute function public.contabilidad_respeta_el_cierre()', t);
    execute format('create or replace trigger cierre_al_borrar after delete on public.contabilidad_%s
      referencing old table as viejas for each statement
      execute function public.contabilidad_respeta_el_cierre()', t);
  end loop;
end $$;

-- Falso si el mes ya estaba así: no se anota dos veces.
create or replace function public.contabilidad_cerrar_mes(
  p_company integer, p_mes date, p_cerrar boolean, p_por text)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('contabilidad_libros'), p_company);
  if p_cerrar = exists (select 1 from public.contabilidad_meses_cerrados
    where company_id = p_company and mes = p_mes) then
    return false;
  end if;
  insert into public.contabilidad_cierres (company_id, mes, cerrado, por)
  values (p_company, p_mes, p_cerrar, p_por);
  return true;
end $$;

create or replace function public.contabilidad_ver_cierres(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cerrados', coalesce((
      select jsonb_agg(to_char(mes, 'YYYY-MM') order by mes)
      from public.contabilidad_meses_cerrados where company_id = p_company), '[]'::jsonb),
    'historial', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'mes', to_char(mes, 'YYYY-MM'),
        'cerro', cerrado, 'por', por, 'en', en) order by id desc)
      from public.contabilidad_cierres where company_id = p_company), '[]'::jsonb),
    'distintos', coalesce((
      select distintos from public.contabilidad_cargas where company_id = p_company
      order by hecha_en desc limit 1), '[]'::jsonb));
$$;

-- QUÉ PARTE DEL FORECAST CUENTA: del mes de la última carga en adelante, todo;
-- de un mes que ya pasó, solo la venta por facturar; de uno cerrado, nada.
create or replace function public.contabilidad_proyeccion_vigente(p_company integer)
returns setof public.contabilidad_proyeccion language sql stable set search_path = '' as $$
  select p.*
  from public.contabilidad_proyeccion p
  cross join (
    select coalesce(
      (select date_trunc('month', hecha_en at time zone 'America/Santiago')::date
       from public.contabilidad_cargas where company_id = p_company
       order by hecha_en desc limit 1),
      (select date_trunc('month', max(fecha))::date
       from public.contabilidad_asientos where company_id = p_company)) as mes) corte
  where p.company_id = p_company
    and (p.mes >= corte.mes or (p.tipo = 'resultado' and exists (
      select 1 from public.contabilidad_cuentas c
      where c.company_id = p_company and c.codigo = p.clave and c.grupo = 'ingresos')))
    and not exists (select 1 from public.contabilidad_meses_cerrados m
      where m.company_id = p_company and m.mes = p.mes);
$$;

-- El panel y el detalle, iguales a la 286 salvo el forecast que cuenta y los
-- meses cerrados.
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

-- LA CARGA, que ahora respeta los meses cerrados.
create or replace function public.contabilidad_cargar(p_company integer, p_origen text, p_datos jsonb)
returns integer language plpgsql set search_path = '' as $$
declare
  n integer;
  v_distintos jsonb;
begin
  -- Cerrar un mes y cargar no se cruzan.
  perform pg_advisory_xact_lock(hashtext('contabilidad_libros'), p_company);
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

  -- Lo que ya está en un mes cerrado, con sus montos.
  create temp table de_meses_cerrados on commit drop as
    select a.origen_id, a.fecha, m.mes,
      (select string_agg(concat_ws(':', l.codigo, trim_scale(l.debe), trim_scale(l.haber)), '|'
        order by l.codigo, l.debe, l.haber)
       from public.contabilidad_lineas l where l.asiento_id = a.id) as montos
    from public.contabilidad_asientos a
    join public.contabilidad_meses_cerrados m
      on m.company_id = a.company_id and m.mes = date_trunc('month', a.fecha)::date
    where a.company_id = p_company and a.origen = p_origen;
  create temp table carga_de_asientos on commit drop as
    select x, gen_random_uuid() as id, m.mes as cerrado,
      -- Estaba en un mes cerrado, aunque ahora traiga otra fecha.
      exists (select 1 from pg_temp.de_meses_cerrados d where d.origen_id = x->>0) as estaba
    from jsonb_array_elements(p_datos->'asientos') x
    left join public.contabilidad_meses_cerrados m
      on m.company_id = p_company and m.mes = date_trunc('month', (x->>2)::date)::date;
  -- Un mes cerrado no se toca: se cuenta lo que el archivo trae distinto.
  select coalesce(jsonb_agg(jsonb_build_object('mes', to_char(mes, 'YYYY-MM'), 'cuantos', cuantos)
    order by mes), '[]'::jsonb) into v_distintos
  from (
    select coalesce(d.mes, f.cerrado) as mes, count(*) as cuantos
    from pg_temp.de_meses_cerrados d
    full join (
      select x->>0 as origen_id, (x->>2)::date as fecha, cerrado,
        (select string_agg(concat_ws(':', y->>0, trim_scale((y->>1)::numeric), trim_scale((y->>2)::numeric)), '|'
          order by y->>0, (y->>1)::numeric, (y->>2)::numeric)
         from jsonb_array_elements(x->10) y) as montos
      from pg_temp.carga_de_asientos where cerrado is not null or estaba
    ) f using (origen_id)
    where d.fecha is distinct from f.fecha or d.montos is distinct from f.montos
    group by 1) q;

  delete from public.contabilidad_asientos a
  where a.company_id = p_company and a.origen = p_origen
    and not exists (select 1 from public.contabilidad_meses_cerrados m
      where m.company_id = p_company and m.mes = date_trunc('month', a.fecha)::date);
  delete from pg_temp.carga_de_asientos where cerrado is not null or estaba;
  insert into public.contabilidad_asientos (id, company_id, origen, origen_id, numero, fecha,
    tipo, glosa, contraparte, contraparte_rut, documento_id, movimiento_id, caja_linea)
  select id, p_company, p_origen, x->>0, (x->>1)::int, (x->>2)::date,
    x->>3, coalesce(x->>4, ''), x->>5, x->>6, x->>7, x->>8, x->>9
  from pg_temp.carga_de_asientos;
  insert into public.contabilidad_lineas (company_id, asiento_id, codigo, debe, haber)
  select p_company, a.id, m->>0, (m->>1)::numeric, (m->>2)::numeric
  from pg_temp.carga_de_asientos a, jsonb_array_elements(a.x->10) m;
  drop table pg_temp.carga_de_asientos;
  drop table pg_temp.de_meses_cerrados;
  select count(*) into n from public.contabilidad_asientos
  where company_id = p_company and origen = p_origen;
  if exists (
    select 1 from public.contabilidad_lineas where company_id = p_company
    group by asiento_id having sum(debe) <> sum(haber)
  ) then
    raise exception 'Hay asientos descuadrados: no se cargó nada';
  end if;

  delete from public.contabilidad_movimientos_banco b
  where b.company_id = p_company
    and not exists (select 1 from public.contabilidad_meses_cerrados m
      where m.company_id = p_company and m.mes = date_trunc('month', b.fecha)::date);
  insert into public.contabilidad_movimientos_banco (company_id, codigo, fecha, monto, glosa)
  select p_company, x->>0, (x->>1)::date, (x->>2)::numeric, x->>3
  from jsonb_array_elements(coalesce(p_datos->'movs', '[]'::jsonb)) x
  where not exists (select 1 from public.contabilidad_meses_cerrados m
    where m.company_id = p_company and m.mes = date_trunc('month', (x->>1)::date)::date);
  delete from public.contabilidad_proyeccion where company_id = p_company;
  insert into public.contabilidad_proyeccion (company_id, tipo, mes, clave, detalle, monto)
  select p_company, x->>0, (x->>1)::date, x->>2, x->>3, (x->>4)::numeric
  from jsonb_array_elements(coalesce(p_datos->'proy', '[]'::jsonb)) x;
  insert into public.contabilidad_cargas (company_id, origen, asientos, distintos)
  values (p_company, p_origen, n, v_distintos);
  return n;
end $$;

do $$
declare f text;
begin
  foreach f in array array['contabilidad_cerrar_mes(integer, date, boolean, text)',
    'contabilidad_ver_cierres(integer)', 'contabilidad_proyeccion_vigente(integer)',
    'contabilidad_respeta_el_cierre()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
