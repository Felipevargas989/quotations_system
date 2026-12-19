-- Reversa de la 255: el formulario público vuelve a aceptar cualquier total.
alter table public.companies
  drop constraint if exists companies_minimo_personas_formulario_positivo;
alter table public.companies
  drop column if exists minimo_personas_formulario,
  drop column if exists enlace_reservas,
  drop column if exists enlace_carta;

notify pgrst, 'reload schema';
