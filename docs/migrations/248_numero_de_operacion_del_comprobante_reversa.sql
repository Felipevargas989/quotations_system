-- Reversa de la 248: primero el motor viejo, después esto.
alter table public.lecturas_de_comprobantes
  drop column if exists hora,
  drop column if exists operacion;
notify pgrst, 'reload schema';
