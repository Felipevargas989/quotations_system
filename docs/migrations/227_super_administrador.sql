-- 227 · El súper administrador de la empresa (doc 22 §10, 01-12-2026)
--
-- Felipe: «la idea es que precios y nombres los pueda cambiar solo yo...
-- Camila las recetas» y «mi cuenta debería ser súper admin y esos cambios
-- solo para la cuenta súper admin».
--
-- Una persona por empresa. Por dentro se llama «dueño» porque «super-admin»
-- ya es la Torre de Control (SUPER_ADMIN_EMAILS), que es otra cosa.
-- NULL = la empresa no tiene: lo reservado («Catálogo: productos y
-- precios») queda como un permiso por cargo más, o sea como hasta hoy.
--
-- Va ANTES del motor. Si el motor sale primero no se rompe nada: no puede
-- leer la columna y trata a la empresa como sin súper administrador.

alter table public.companies
  add column if not exists dueno_user_id uuid
    references auth.users (id) on delete set null;

comment on column public.companies.dueno_user_id is
  'El súper administrador de la empresa (user_profiles.user_id). Solo él tiene los permisos reservados (doc 22 §10). NULL = no hay.';
