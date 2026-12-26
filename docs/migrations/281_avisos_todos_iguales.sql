-- ============================================================
-- 281 · LOS AVISOS AL EQUIPO: TODOS LOS TELÉFONOS IGUALES (doc 28 §81)
-- ============================================================
-- Felipe, 26-12-2026: «Deberían ser ambas personas iguales». El teléfono que
-- vivía en `avisos_al_equipo` pasa a la lista, con sus 24 horas. Esas dos
-- columnas quedan sin uso.
--
-- Idempotente. Va antes del motor, y no a la hora de un aviso: con el motor
-- anterior, ese teléfono lo recibiría dos veces.
-- ============================================================

insert into public.telefonos_de_avisos (company_id, nombre, telefono, escribio_en, created_at)
select company_id, case when company_id = 1 then 'Felipe' else 'Equipo' end,
       telefono, escribio_en, '2026-12-24'
from public.avisos_al_equipo
where telefono is not null
on conflict (company_id, telefono) do nothing;

alter table public.avisos_al_equipo alter column telefono drop not null;

notify pgrst, 'reload schema';
