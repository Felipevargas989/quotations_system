-- ============================================================
-- 268 · REABRIR UNA NÓMINA QUE NO SE CARGÓ AL BANCO (doc 10 §29, 23-12-2026)
-- ============================================================
-- Felipe: «la nómina 23-12-2026, me pasó lo mismo: pinché y no cargué al
-- banco. Tenemos que hacer un botón de reabrir». El 18-12 había pasado con
-- otra (la 18), y se deshizo por SQL.
--
-- 1. `payrolls` guarda quién la reabrió, cuándo, y cuánta gente y plata
--    llevaba. La nómina NO se borra: queda como registro.
-- 2. `reabrir_nomina` suelta las jornadas y las propinas y quita a su gente,
--    todo o nada. Solo si nadie está pagado ni seleccionado en el banco.
--
-- Ninguna nómina de hoy cambia. Idempotente. Va antes del motor.
-- ============================================================

alter table public.payrolls
  add column if not exists reabierta_at timestamptz,
  add column if not exists reabierta_por text,
  add column if not exists reabierta_por_id uuid,
  add column if not exists reabierta_personas integer,
  add column if not exists reabierta_total numeric;

comment on column public.payrolls.reabierta_at is
  'Reabierta (doc 10 §29): sus liquidaciones volvieron a por pagar. Nula = vigente.';

create or replace function public.reabrir_nomina(
  p_company_id integer,
  p_payroll_id integer,
  p_usuario_id uuid,
  p_usuario text
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_nomina public.payrolls%rowtype;
  v_personas integer;
  v_jornadas numeric;
  v_propinas numeric;
begin
  select * into v_nomina from public.payrolls
   where id = p_payroll_id and company_id = p_company_id
     for update;
  if not found then
    raise exception 'No existe esa nómina' using errcode = 'P0001';
  end if;
  if v_nomina.reabierta_at is not null then
    raise exception 'Esta nómina ya se reabrió' using errcode = 'P0001';
  end if;
  if v_nomina.tipo <> 'nomina' then
    raise exception 'Un anticipo no se reabre' using errcode = 'P0001';
  end if;

  -- Frena a otra pestaña que esté seleccionando o pagando a alguien.
  perform 1 from public.payroll_people
    where payroll_id = p_payroll_id and company_id = p_company_id
      for update;
  if exists (
    select 1 from public.payroll_people
     where payroll_id = p_payroll_id and company_id = p_company_id
       and (jornada_paid or propina_paid or paid_at is not null
            or selected_at is not null)
  ) then
    raise exception
      'Hay personas pagadas o seleccionadas en el banco: esta nómina no se puede reabrir'
      using errcode = 'P0001';
  end if;

  select count(*) into v_personas from public.payroll_people
   where payroll_id = p_payroll_id and company_id = p_company_id;
  select coalesce(sum(coalesce(monto_pagado, amount)), 0) into v_jornadas
    from public.event_staff
   where payroll_id = p_payroll_id and company_id = p_company_id;
  select coalesce(sum(coalesce(propina_pagada, tip_amount)), 0) into v_propinas
    from public.event_staff
   where tip_payroll_id = p_payroll_id and company_id = p_company_id;

  -- La foto de lo pagado (doc 10 §15.1) sale con el sello.
  update public.event_staff
     set payroll_id = null, monto_pagado = null
   where payroll_id = p_payroll_id and company_id = p_company_id;
  update public.event_staff
     set tip_payroll_id = null, propina_pagada = null
   where tip_payroll_id = p_payroll_id and company_id = p_company_id;
  delete from public.payroll_people
   where payroll_id = p_payroll_id and company_id = p_company_id;

  update public.payrolls
     set reabierta_at = now(),
         reabierta_por = p_usuario,
         reabierta_por_id = p_usuario_id,
         reabierta_personas = v_personas,
         reabierta_total = v_jornadas + v_propinas
   where id = p_payroll_id and company_id = p_company_id;

  return jsonb_build_object(
    'personas', v_personas, 'total', v_jornadas + v_propinas);
end;
$$;

revoke all on function public.reabrir_nomina(integer, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.reabrir_nomina(integer, integer, uuid, text)
  to service_role;

notify pgrst, 'reload schema';
