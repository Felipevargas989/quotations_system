-- ============================================================
-- 258 · QUIÉN VE CADA CANAL (22-12-2026)
-- ============================================================
-- Doc 28 §14. Felipe, 22-12-2026: «dentro del menú de permisos coloques
-- quién ve qué cosas (…) si quiero que algún canal esté privado para
-- alguien (…) lo liberamos solamente para ese alguien».
--
-- Dos niveles:
-- 1) Por cargo: la tabla `permisos_por_cargo` de siempre (188), con la
--    clave `canal:<id>`. De fábrica, todos prendidos. Sin cambios aquí.
-- 2) Privado: `solo_para`, las personas (su `user_id`) que lo ven. Vacío =
--    manda el cargo. Hace falta porque dos personas pueden tener el mismo
--    cargo.
--
-- El cambio y su anotación van en un solo paso, como en la 188.
-- Idempotente. Va después de la 256 y antes del motor.
-- ============================================================

alter table public.canales_de_conversacion
  add column if not exists solo_para uuid[]
    check (solo_para is null or cardinality(solo_para) > 0);

comment on column public.canales_de_conversacion.solo_para is
  'Canal privado: los user_id que lo ven. null = manda el cargo (permisos_por_cargo, clave canal:<id>).';

create or replace function public.canal_privado_cambiar(
  p_company_id bigint,
  p_canal_id bigint,
  p_personas uuid[],
  p_usuario_id uuid,
  p_usuario_nombre text
) returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.canales_de_conversacion
     set solo_para = p_personas, updated_at = now()
   where id = p_canal_id and company_id = p_company_id;
  if not found then
    raise exception 'canal % no existe', p_canal_id;
  end if;
  insert into public.permisos_por_cargo_cambios
    (company_id, usuario_id, usuario_nombre, accion, permiso, prendido)
  values
    (p_company_id, p_usuario_id, p_usuario_nombre, 'cambio',
     'canal_privado:' || p_canal_id, p_personas is not null);
end
$$;

revoke all on function
  public.canal_privado_cambiar(bigint, bigint, uuid[], uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.canal_privado_cambiar(bigint, bigint, uuid[], uuid, text)
  to service_role;
