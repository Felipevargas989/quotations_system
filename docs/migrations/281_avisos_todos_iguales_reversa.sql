-- Reversa de la 281. Va después de volver atrás el motor: el primero de la
-- lista vuelve a ser el principal.
update public.avisos_al_equipo a
set telefono = t.telefono, escribio_en = t.escribio_en
from (select distinct on (company_id) company_id, telefono, escribio_en
      from public.telefonos_de_avisos order by company_id, created_at, id) t
where t.company_id = a.company_id;
delete from public.telefonos_de_avisos t using public.avisos_al_equipo a
where a.company_id = t.company_id and a.telefono = t.telefono;
delete from public.avisos_al_equipo where telefono is null;
alter table public.avisos_al_equipo alter column telefono set not null;
notify pgrst, 'reload schema';
