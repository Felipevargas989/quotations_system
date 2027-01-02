-- Reversa de la 294. Primero se vuelve al motor anterior. OJO: se pierde el
-- historial de cierres; los asientos no se tocan.
do $$
declare t text; g text;
begin
  foreach t in array array['asientos', 'lineas'] loop
    foreach g in array array['cierre_al_agregar', 'cierre_al_cambiar', 'cierre_al_borrar'] loop
      execute format('drop trigger if exists %s on public.contabilidad_%s', g, t);
    end loop;
  end loop;
end $$;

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

drop function if exists public.contabilidad_proyeccion_vigente(integer);
drop function if exists public.contabilidad_ver_cierres(integer);
drop function if exists public.contabilidad_cerrar_mes(integer, date, boolean, text);
drop function if exists public.contabilidad_respeta_el_cierre();
drop view if exists public.contabilidad_meses_cerrados;
drop table if exists public.contabilidad_cierres;
alter table public.contabilidad_cargas drop column if exists distintos;
notify pgrst, 'reload schema';
