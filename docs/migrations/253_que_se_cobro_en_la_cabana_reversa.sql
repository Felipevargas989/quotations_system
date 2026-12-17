-- Reversa de la 253. Se pierde qué se cobró en cada pago (el monto queda).
alter table public.pagos_de_aloha drop column if exists conceptos;
notify pgrst, 'reload schema';
