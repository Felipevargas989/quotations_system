-- 236 · EL PLAN DEL DÍA EN VIVO (06-12-2026, doc 10 §23)
--
-- Felipe, 06-12-2026: «lo que vaya escribiendo Camila lo puedo ir viendo
-- yo en tiempo real y lo que vaya escribiendo yo lo puede ver ella para
-- que no nos pisemos. Algo así como funciona el Google Sheet». Eligió
-- «al instante» (letra por letra).
--
-- Cómo: un canal PRIVADO de Supabase Realtime por empresa y día,
-- «plan-del-dia:<company_id>:<AAAA-MM-DD>». Por él viajan solo avisos
-- pasajeros (broadcast y presence): quién está en qué casilla, lo que va
-- tecleando y «ya guardé». NADA se guarda por el canal: guardar sigue
-- yendo al motor (`PUT /people/plan-del-dia/...`, con su permiso).
--
-- Lo que NO hace, a propósito:
--   · no agrega tablas a la publicación `supabase_realtime` (las tablas
--     siguen cerradas; nunca «ALL TABLES IN SCHEMA»);
--   · no abre ninguna tabla de `public` a la sesión.
--
-- La llave: solo entra al canal quien tiene sesión y es de la MISMA
-- empresa que dice el nombre del canal. La empresa sale de
-- `user_profiles` con una función de solo lectura.
-- Idempotente. Primero en el laboratorio; en producción, con el
-- «a producción» de Felipe y ANTES de la pantalla.

create or replace function public.empresa_de_la_sesion()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select up.company_id::text
  from public.user_profiles up
  where up.user_id = auth.uid()
  limit 1
$$;

revoke all on function public.empresa_de_la_sesion() from public, anon;
grant execute on function public.empresa_de_la_sesion() to authenticated;

drop policy if exists plan_del_dia_en_vivo_escuchar on realtime.messages;
create policy plan_del_dia_en_vivo_escuchar
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and split_part((select realtime.topic()), ':', 1) = 'plan-del-dia'
    and split_part((select realtime.topic()), ':', 2)
        = (select public.empresa_de_la_sesion())
  );

drop policy if exists plan_del_dia_en_vivo_hablar on realtime.messages;
create policy plan_del_dia_en_vivo_hablar
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and split_part((select realtime.topic()), ':', 1) = 'plan-del-dia'
    and split_part((select realtime.topic()), ':', 2)
        = (select public.empresa_de_la_sesion())
  );
