-- Reversa de la 269. Va después de volver al motor anterior.
-- Ojo: se pierde el registro de quién reabrió cada nómina, y las reabiertas
-- vuelven a verse «En el banco», vacías.
drop function if exists public.reabrir_nomina(integer, integer, uuid, text);
alter table public.payrolls
  drop column if exists reabierta_at,
  drop column if exists reabierta_por,
  drop column if exists reabierta_por_id,
  drop column if exists reabierta_personas,
  drop column if exists reabierta_total;
notify pgrst, 'reload schema';
