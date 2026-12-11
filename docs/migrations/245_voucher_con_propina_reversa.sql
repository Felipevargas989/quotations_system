-- Reversa de la 245: primero el motor viejo, después esto.
alter table public.lecturas_de_comprobantes
  drop column if exists tarjeta,
  drop column if exists total,
  drop column if exists propina;
notify pgrst, 'reload schema';
