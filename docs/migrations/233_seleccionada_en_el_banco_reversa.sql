-- 233 · deshacer: saca «seleccionada en el banco» (doc 10 §22).
-- Las seleccionadas vuelven a ser pendientes; lo pagado no se toca.
alter table public.payroll_people drop column if exists selected_at;
notify pgrst, 'reload schema';
