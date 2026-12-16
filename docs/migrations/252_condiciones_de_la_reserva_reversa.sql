-- Reversa de la 252. Volver antes al motor anterior: el perfil lee la columna.
alter table public.quotations drop column if exists sin_condiciones;
alter table public.companies drop column if exists condiciones_reserva;
