-- Reversa de la 237: vuelven solo los días fijos de la semana.
alter table public.people drop constraint if exists people_turno_rotativo_forma;
alter table public.people drop column if exists turno_rotativo;
