-- ============================================================
-- 283 · A QUIÉN LE PASA BELA UN CHAT (doc 28 §83)
-- ============================================================
-- Felipe, 26-12-2026: «eliminemos el concepto al equipo, sino que se lo pasa a
-- recepción».
--
-- `canales_de_conversacion.pasa_a`: la persona (su user_id) que queda a cargo
-- cuando Bela no puede resolver algo. Vacío: sin asignar. Las empresas siguen
-- yendo a `empresas_a` (277). Se elige en Canales; Valle del Sol parte con
-- Recepción en los chats. El correo queda como está: ahí Bela solo sugiere.
--
-- Idempotente. Va antes del motor.
-- ============================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'canales_de_conversacion'
      and column_name = 'pasa_a'
  ) then
    alter table public.canales_de_conversacion add column pasa_a uuid;
    -- Solo al crearla: repetirla no pisa lo que se elija en la pantalla.
    update public.canales_de_conversacion set pasa_a = (
      select user_id from public.user_profiles
      where company_id = 1 and role = 'recepcion'
      order by user_id limit 1
    )
    where company_id = 1 and tipo <> 'correo';
  end if;
end $$;

notify pgrst, 'reload schema';
