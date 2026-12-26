-- Reversa de la 277. Va después de volver atrás el motor.
alter table public.canales_de_conversacion drop column if exists empresas_a;
alter table public.sugerencias_de_conversacion drop column if exists es_empresa;

notify pgrst, 'reload schema';
