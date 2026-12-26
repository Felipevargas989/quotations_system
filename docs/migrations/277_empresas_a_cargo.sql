-- ============================================================
-- 277 · A QUIÉN LE TOCAN LAS EMPRESAS (doc 28 §75)
-- ============================================================
-- Felipe, 25-12-2026: las empresas quedan por defecto a cargo de Camila.
--
-- 1. `canales_de_conversacion.empresas_a`: la persona (su user_id) que queda a
--    cargo cuando Bela pasa el chat de una empresa. Vacío: sin asignar. Se
--    elige en Canales; Valle del Sol parte con Camila.
-- 2. `sugerencias_de_conversacion.es_empresa`: lo que entendió Bela.
--
-- Idempotente. Va antes del motor.
-- ============================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'canales_de_conversacion'
      and column_name = 'empresas_a'
  ) then
    alter table public.canales_de_conversacion add column empresas_a uuid;
    -- Solo al crearla: repetirla no pisa lo que se elija en la pantalla.
    update public.canales_de_conversacion set empresas_a = (
      select user_id from public.user_profiles
      where company_id = 1 and full_name ilike 'Camila Carvajal%'
      order by user_id limit 1
    )
    where company_id = 1;
  end if;
end $$;

alter table public.sugerencias_de_conversacion
  add column if not exists es_empresa boolean not null default false;

notify pgrst, 'reload schema';
