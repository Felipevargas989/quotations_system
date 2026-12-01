-- Reversa de la 225: sin la columna, el motor trata a toda empresa como sin
-- súper administrador y «Catálogo: productos y precios» vuelve a ser del
-- cargo administrador.
alter table public.companies drop column if exists dueno_user_id;
