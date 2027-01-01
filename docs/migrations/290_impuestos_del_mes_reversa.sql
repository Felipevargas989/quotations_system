-- Reversa de la 290. Primero se vuelve al motor anterior. Se pierden los datos
-- cargados y el impuesto de los sueldos escrito a mano.
drop table if exists public.impuestos_meses;
notify pgrst, 'reload schema';
