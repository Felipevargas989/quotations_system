-- 289 · EL BANCO Y SUS CRUCES (doc 29 §8)
--
-- Felipe, 01-01-2027: "todo lo que vamos a sacar… cómo va a quedar con el
-- descreme de Clay", y sobre la maqueta: "veamos cómo queda esto en
-- laboratorio".
--
-- - `banco_cuentas`: cada banco, con su último saldo leído. Sin número.
-- - `banco_movimientos`: lo que entró (+) y salió (−).
-- - `banco_cruces`: con qué se cruzó cada movimiento. Lo que se hace de una
--   vez comparte `grupo` y se deshace junto; nada se borra. Un cruce sin
--   movimiento es una factura pagada por otro medio, o una diferencia chica.
-- - Las facturas son las de `documentos_recibidos` (migración 193).
--
-- Registra lo que ya pasó en el banco: no paga nada, y todavía no escribe
-- asientos. Solo lo usa el motor (llave de servicio). Idempotente.

create table if not exists public.banco_cuentas (
  company_id integer not null references public.companies(id) on delete cascade,
  banco text not null,
  saldo bigint not null default 0,
  saldo_al date,
  leido_en timestamptz not null default now(),
  primary key (company_id, banco)
);

create table if not exists public.banco_movimientos (
  id bigint generated always as identity primary key,
  company_id integer not null,
  banco text not null,
  fecha date not null,
  monto bigint not null check (monto <> 0),
  glosa text not null default '',
  contraparte_rut text,
  origen text not null check (origen in ('clay', 'cartola', 'fintoc')),
  origen_id text not null,
  -- «Falta que llegue la factura».
  en_espera boolean not null default false,
  unique (company_id, origen, origen_id),
  foreign key (company_id, banco)
    references public.banco_cuentas (company_id, banco) on delete cascade
);
create index if not exists banco_movimientos_fecha
  on public.banco_movimientos (company_id, fecha desc);

create table if not exists public.banco_cruces (
  id bigint generated always as identity primary key,
  company_id integer not null references public.companies(id) on delete cascade,
  grupo uuid not null,
  movimiento_id bigint references public.banco_movimientos(id) on delete cascade,
  recibido_id bigint references public.documentos_recibidos(id) on delete cascade,
  clase text not null check (clase in
    ('factura', 'sin_factura', 'persona', 'cliente', 'retiro', 'traspaso', 'diferencia', 'otro')),
  detalle text not null default '',
  monto bigint not null check (monto > 0),
  hecho_por text,
  hecho_en timestamptz not null default now(),
  deshecho_por text,
  deshecho_en timestamptz,
  check (movimiento_id is not null or recibido_id is not null),
  check (clase <> 'factura' or (movimiento_id is not null and recibido_id is not null))
);
create index if not exists banco_cruces_movimiento
  on public.banco_cruces (movimiento_id) where deshecho_en is null;
create index if not exists banco_cruces_recibido
  on public.banco_cruces (recibido_id) where deshecho_en is null;
create index if not exists banco_cruces_grupo on public.banco_cruces (company_id, grupo);

do $$
declare t text;
begin
  foreach t in array array['cuentas', 'movimientos', 'cruces'] loop
    execute format('alter table public.banco_%s enable row level security', t);
    execute format('revoke all on public.banco_%s from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.banco_%s to service_role', t);
  end loop;
end $$;

-- Lo que falta cruzar de cada movimiento, con lo ya cruzado.
create or replace function public.banco_pendientes(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.fecha desc, x.id desc), '[]'::jsonb) from (
    select m.id, m.banco, m.fecha, m.glosa, m.monto, m.contraparte_rut, m.en_espera,
      abs(m.monto) - coalesce(c.cruzado, 0) as falta,
      coalesce(c.cruces, '[]'::jsonb) as cruces
    from public.banco_movimientos m
    left join lateral (
      select sum(k.monto) as cruzado, jsonb_agg(jsonb_build_object(
        'grupo', k.grupo, 'clase', k.clase, 'detalle', k.detalle, 'monto', k.monto,
        'folio', d.folio, 'proveedor', d.razon_social_emisor) order by k.id) as cruces
      from public.banco_cruces k
      left join public.documentos_recibidos d on d.id = k.recibido_id
      where k.movimiento_id = m.id and k.deshecho_en is null) c on true
    where m.company_id = p_company and abs(m.monto) > coalesce(c.cruzado, 0)) x;
$$;

-- Las facturas que se deben. Las notas de crédito no son una deuda.
create or replace function public.banco_por_pagar(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.fecha, x.id), '[]'::jsonb) from (
    select d.id, d.folio, d.tipo, d.rut_emisor as rut,
      coalesce(d.razon_social_emisor, d.rut_emisor) as proveedor,
      d.fecha_emision as fecha, d.total,
      d.total - coalesce((select sum(k.monto) from public.banco_cruces k
        where k.recibido_id = d.id and k.deshecho_en is null), 0) as saldo
    from public.documentos_recibidos d
    where d.company_id = p_company and d.tipo in (33, 34, 46, 56)
      and d.total > 0 and d.fecha_emision is not null) x
  where x.saldo > 0;
$$;

-- Los últimos cruces de un mes, para mirarlos o deshacerlos.
create or replace function public.banco_cruzados(p_company integer, p_mes text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.fecha desc, x.id desc), '[]'::jsonb) from (
    select m.id, m.banco, m.fecha, m.glosa, m.monto, k.grupo,
      max(k.hecho_por) as hecho_por, max(k.hecho_en) as hecho_en,
      jsonb_agg(jsonb_build_object('grupo', k.grupo, 'clase', k.clase, 'detalle', k.detalle,
        'monto', k.monto, 'folio', d.folio, 'proveedor', d.razon_social_emisor) order by k.id) as cruces
    from public.banco_movimientos m
    join public.banco_cruces k on k.movimiento_id = m.id and k.deshecho_en is null
    left join public.documentos_recibidos d on d.id = k.recibido_id
    where m.company_id = p_company
      and m.fecha >= (p_mes || '-01')::date
      and m.fecha < ((p_mes || '-01')::date + interval '1 month')
    group by m.id, k.grupo) x;
$$;

-- CRUZAR. Con facturas: paga cada una hasta donde alcance, en orden. Una
-- diferencia de $20 o menos se cierra sola. Sin facturas: lo que falta del
-- movimiento queda con esa clase. Devuelve el grupo, para deshacerlo.
create or replace function public.banco_cruzar(
  p_company integer, p_movimiento bigint, p_recibidos bigint[], p_clase text,
  p_detalle text, p_usuario text)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_grupo uuid := gen_random_uuid();
  v_monto bigint;
  v_falta bigint;
  v_saldo bigint;
  v_id bigint;
begin
  -- De a uno por empresa: dos personas no pagan la misma factura a la vez.
  perform pg_advisory_xact_lock(hashtext('banco_cruces'), p_company);
  select monto into v_monto from public.banco_movimientos
    where id = p_movimiento and company_id = p_company;
  if not found then raise exception 'BANCO: Ese movimiento no existe.'; end if;
  v_falta := abs(v_monto) - coalesce((select sum(monto) from public.banco_cruces
    where movimiento_id = p_movimiento and deshecho_en is null), 0);
  if v_falta <= 0 then raise exception 'BANCO: Ese movimiento ya está cruzado.'; end if;

  if p_clase = 'factura' then
    if v_monto > 0 then raise exception 'BANCO: Un depósito no paga una factura de proveedor.'; end if;
    if coalesce(cardinality(p_recibidos), 0) = 0 then raise exception 'BANCO: Falta elegir la factura.'; end if;
    foreach v_id in array p_recibidos loop
      select d.total - coalesce((select sum(k.monto) from public.banco_cruces k
          where k.recibido_id = d.id and k.deshecho_en is null), 0)
        into v_saldo
        from public.documentos_recibidos d
        where d.id = v_id and d.company_id = p_company and d.tipo in (33, 34, 46, 56);
      if v_saldo is null or v_saldo <= 0 then
        raise exception 'BANCO: Esa factura ya está pagada.'; end if;
      if v_falta <= 0 then
        raise exception 'BANCO: El pago no alcanza para todas esas facturas.'; end if;
      insert into public.banco_cruces (company_id, grupo, movimiento_id, recibido_id, clase, detalle, monto, hecho_por)
        values (p_company, v_grupo, p_movimiento, v_id, 'factura', p_detalle, least(v_falta, v_saldo), p_usuario);
      if v_saldo > v_falta and v_saldo - v_falta <= 20 then
        insert into public.banco_cruces (company_id, grupo, recibido_id, clase, monto, hecho_por)
          values (p_company, v_grupo, v_id, 'diferencia', v_saldo - v_falta, p_usuario);
      end if;
      v_falta := v_falta - least(v_falta, v_saldo);
    end loop;
    if v_falta between 1 and 20 then
      insert into public.banco_cruces (company_id, grupo, movimiento_id, clase, monto, hecho_por)
        values (p_company, v_grupo, p_movimiento, 'diferencia', v_falta, p_usuario);
    end if;
  else
    insert into public.banco_cruces (company_id, grupo, movimiento_id, clase, detalle, monto, hecho_por)
      values (p_company, v_grupo, p_movimiento, p_clase, p_detalle, v_falta, p_usuario);
  end if;
  update public.banco_movimientos set en_espera = false where id = p_movimiento;
  return v_grupo;
end $$;

-- LA CARGA (la misma puerta para Clay, una cartola y la conexión directa).
-- Entra todo o nada. Repetirla no duplica; lo cruzado en Eventia no se toca.
create or replace function public.banco_cargar(p_company integer, p_origen text, p_datos jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare v_mov integer; v_rec integer; v_cru integer;
begin
  perform pg_advisory_xact_lock(hashtext('banco_cruces'), p_company);
  insert into public.banco_cuentas (company_id, banco, saldo, saldo_al)
    select p_company, c.banco, c.saldo, c.saldo_al
    from jsonb_to_recordset(p_datos->'cuentas') as c(banco text, saldo bigint, saldo_al date)
    on conflict (company_id, banco) do update
      set saldo = excluded.saldo, saldo_al = excluded.saldo_al, leido_en = now();
  insert into public.banco_movimientos (company_id, banco, fecha, monto, glosa, contraparte_rut, origen, origen_id)
    select p_company, m.banco, m.fecha, m.monto, m.glosa, m.rut, p_origen, m.id
    from jsonb_to_recordset(p_datos->'movimientos') as m(id text, banco text, fecha date, monto bigint, glosa text, rut text)
    on conflict (company_id, origen, origen_id) do nothing;
  get diagnostics v_mov = row_count;
  insert into public.documentos_recibidos
      (company_id, periodo, rut_emisor, razon_social_emisor, tipo, folio, fecha_emision, neto, exento, iva, total)
    select p_company, to_char(r.fecha, 'YYYY-MM'), r.rut, r.proveedor, r.tipo, r.folio, r.fecha, r.neto, r.exento, r.iva, r.total
    from jsonb_to_recordset(coalesce(p_datos->'recibidos', '[]'::jsonb))
      as r(rut text, proveedor text, tipo integer, folio bigint, fecha date, neto bigint, exento bigint, iva bigint, total bigint)
    on conflict (company_id, rut_emisor, tipo, folio) do nothing;
  get diagnostics v_rec = row_count;
  -- Los cruces que ya venían hechos: solo de movimientos sin ninguno.
  insert into public.banco_cruces (company_id, grupo, movimiento_id, recibido_id, clase, detalle, monto)
    select p_company,
      md5(p_company || ':' || p_origen || ':' || coalesce(k.movimiento, k.rut || k.tipo || '-' || k.folio))::uuid,
      m.id, d.id, k.clase, coalesce(k.detalle, ''), k.monto
    from jsonb_to_recordset(coalesce(p_datos->'cruces', '[]'::jsonb))
      as k(movimiento text, rut text, tipo integer, folio bigint, clase text, detalle text, monto bigint)
    left join public.banco_movimientos m
      on m.company_id = p_company and m.origen = p_origen and m.origen_id = k.movimiento
    left join public.documentos_recibidos d
      on d.company_id = p_company and d.rut_emisor = k.rut and d.tipo = k.tipo and d.folio = k.folio
    where (k.movimiento is null or m.id is not null)
      and (k.rut is null or d.id is not null)
      and not exists (select 1 from public.banco_cruces z
        where z.company_id = p_company
          and (z.movimiento_id = m.id or (m.id is null and z.movimiento_id is null and z.recibido_id = d.id)));
  get diagnostics v_cru = row_count;
  return jsonb_build_object('movimientos', v_mov, 'facturas', v_rec, 'cruces', v_cru);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'banco_pendientes(integer)', 'banco_por_pagar(integer)', 'banco_cruzados(integer, text)',
    'banco_cruzar(integer, bigint, bigint[], text, text, text)',
    'banco_cargar(integer, text, jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
