-- 293 · BALANCE DE 8 COLUMNAS (doc 29 §3.7)
--
-- El segundo de los libros copiados de Clay. Lo que se movió en cada cuenta
-- entre dos fechas; las ocho columnas salen de ahí. `p_provisiones` deja
-- fuera los asientos de devengo, como el interruptor de Clay. Solo lectura.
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

revoke all on function public.contabilidad_balance8(integer, date, date, boolean)
  from public, anon, authenticated;
grant execute on function public.contabilidad_balance8(integer, date, date, boolean)
  to service_role;

notify pgrst, 'reload schema';
