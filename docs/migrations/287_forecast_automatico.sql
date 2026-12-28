-- 287 · EL FORECAST SE CALCULA SOLO (doc 29 §3.1)
--
-- Felipe, 27-12-2026: "que se hagan automáticamente", "solamente lo real…
-- cabañas y eventos", y el 28-12: "ya vamos con el forecast automático".
--
-- - `contabilidad_forecast`: una fila por empresa con sus reglas (contratos,
--   porcentajes, arriendo) y cuándo se calculó. Sin fila, o con
--   `automatico = false`, la proyección es la que trae el archivo.
--   Las reglas llevan sueldos: NO van en el repositorio, se cargan a mano.
--   `cuentas` es lo por cobrar y lo por pagar de ese cálculo, por nombre, y
--   `pagos`, el mes que se eligió para cada proveedor (doc 29 §3.2).
-- - `contabilidad_para_el_forecast`: lo que el cálculo necesita de los libros.
-- - `contabilidad_guardar_forecast`: reemplaza la proyección de una vez.
-- - `contabilidad_mes_de_pago`: cambia el mes en que se paga a un proveedor.
--
-- Solo las usa el motor (llave de servicio). Idempotente.

create table if not exists public.contabilidad_forecast (
  company_id integer primary key references public.companies(id) on delete cascade,
  parametros jsonb not null,
  automatico boolean not null default true,
  pagos jsonb not null default '{}'::jsonb,
  cuentas jsonb,
  calculado_en timestamptz
);
alter table public.contabilidad_forecast enable row level security;
revoke all on public.contabilidad_forecast from anon, authenticated;
grant select, insert, update, delete on public.contabilidad_forecast to service_role;

create or replace function public.contabilidad_para_el_forecast(p_company integer)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    -- Ventas sin factura: el asiento dice «cot. N» (o «cot. N y M»). Las que
    -- tienen factura se descuentan por su documento.
    'ventasPorCotizacion', coalesce((
      select jsonb_agg(x) from (
        select n::bigint as numero, sum(v.neto) as neto
        from (
          select a.glosa, sum(l.haber - l.debe) as neto
          from public.contabilidad_asientos a
          join public.contabilidad_lineas l on l.asiento_id = a.id
          join public.contabilidad_cuentas c
            on c.company_id = l.company_id and c.codigo = l.codigo
          where a.company_id = p_company and a.tipo <> 'issue'
            and c.clase = 'resultado' and c.grupo = 'ingresos'
          group by a.id, a.glosa
        ) v
        cross join lateral (
          select distinct unnest(m) as n
          from regexp_matches(v.glosa, 'cot[^0-9]{0,12}(\d{1,6})(?: y (\d{1,6}))?', 'gi') m
        ) q
        where n is not null
        group by n) x), '[]'::jsonb),
    -- Lo que se le debe a cada proveedor según los libros. Un ajuste sin
    -- proveedor (una nota de crédito suelta) no es una deuda por pagar.
    'deudas', coalesce((
      select jsonb_agg(x) from (
        select a.contraparte_rut as clave,
          max(coalesce(a.contraparte, a.glosa)) as nombre, sum(l.haber - l.debe) as monto
        from public.contabilidad_lineas l
        join public.contabilidad_asientos a on a.id = l.asiento_id
        where l.company_id = p_company and l.codigo = '2.04.01.01'
          and a.contraparte_rut is not null
        group by a.contraparte_rut
        having sum(l.haber - l.debe) >= 1000) x), '[]'::jsonb));
$$;

create or replace function public.contabilidad_guardar_forecast(p_company integer, p_filas jsonb, p_cuentas jsonb)
returns timestamptz language plpgsql set search_path = '' as $$
declare v_ahora timestamptz := now();
begin
  -- Dos cálculos a la vez no se mezclan.
  perform pg_advisory_xact_lock(hashtext('contabilidad_forecast'), p_company);
  delete from public.contabilidad_proyeccion where company_id = p_company;
  insert into public.contabilidad_proyeccion (company_id, tipo, mes, clave, detalle, monto)
  select p_company, f.tipo, (f.mes || '-01')::date, f.clave, f.detalle, f.monto
  from jsonb_to_recordset(p_filas) as f(tipo text, mes text, clave text, detalle text, monto numeric);
  update public.contabilidad_forecast set calculado_en = v_ahora, cuentas = p_cuentas where company_id = p_company;
  return v_ahora;
end $$;

-- El mes elegido queda guardado y las filas de la deuda se arman de nuevo.
-- Un mes vacío es «sin fecha»: esa deuda no entra a la caja.
create or replace function public.contabilidad_mes_de_pago(p_company integer, p_clave text, p_mes text)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('contabilidad_forecast'), p_company);
  update public.contabilidad_forecast f
  set pagos = f.pagos || jsonb_build_object(p_clave, p_mes),
      cuentas = jsonb_set(f.cuentas, '{porPagar}', (
        select jsonb_agg(case when x->>'clave' = p_clave
          then x || jsonb_build_object('mes', p_mes) else x end order by n)
        from jsonb_array_elements(f.cuentas->'porPagar') with ordinality as t(x, n)))
  where f.company_id = p_company
    and f.cuentas->'porPagar' @> jsonb_build_array(jsonb_build_object('clave', p_clave));
  if not found then return false; end if;
  delete from public.contabilidad_proyeccion
  where company_id = p_company and tipo = 'caja' and clave = 'Deuda actual con proveedores';
  insert into public.contabilidad_proyeccion (company_id, tipo, mes, clave, detalle, monto)
  select p_company, 'caja', ((x->>'mes') || '-01')::date, 'Deuda actual con proveedores',
    x->>'nombre', -(x->>'monto')::numeric
  from public.contabilidad_forecast f, jsonb_array_elements(f.cuentas->'porPagar') x
  where f.company_id = p_company and x->>'mes' <> '';
  return true;
end $$;

revoke all on function public.contabilidad_para_el_forecast(integer) from public, anon, authenticated;
revoke all on function public.contabilidad_guardar_forecast(integer, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.contabilidad_mes_de_pago(integer, text, text) from public, anon, authenticated;
grant execute on function public.contabilidad_para_el_forecast(integer) to service_role;
grant execute on function public.contabilidad_guardar_forecast(integer, jsonb, jsonb) to service_role;
grant execute on function public.contabilidad_mes_de_pago(integer, text, text) to service_role;

notify pgrst, 'reload schema';
