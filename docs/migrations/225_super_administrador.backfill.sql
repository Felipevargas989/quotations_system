-- 225 · relleno: el súper administrador de Valle del Sol (empresa 1) es
-- Felipe Vargas. Las demás empresas quedan sin súper administrador (nadie
-- gana ni pierde nada). Si no encuentra exactamente una persona, no cambia
-- nada.

update public.companies c
   set dueno_user_id = p.user_id
  from public.user_profiles p
 where c.id = 1
   and p.company_id = 1
   and p.role = 'administrador'
   and p.full_name = 'Felipe Vargas'
   and (select count(*) from public.user_profiles x
         where x.company_id = 1 and x.role = 'administrador'
           and x.full_name = 'Felipe Vargas') = 1;
