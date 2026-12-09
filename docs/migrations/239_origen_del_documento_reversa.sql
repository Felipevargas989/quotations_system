-- Reversa de la 239. Primero bajar el motor que pide la columna.
alter table public.documentos_tributarios
  drop constraint if exists documentos_tributarios_origen_check;
alter table public.documentos_tributarios drop column if exists origen;
