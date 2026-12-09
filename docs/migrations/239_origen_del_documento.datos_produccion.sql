-- 239 · DATOS: los «sin origen» de Valle del Sol (company_id 1), SOLO
-- PRODUCCIÓN (los id son de producción). Felipe lo aprobó el 09-12-2026.
-- Respaldo del antes: 02_RESPALDOS/cambios_de_datos/
--   respaldo_origen_sin_origen_2026-12-09.json
-- Volver atrás: el `volver_atras` de ese respaldo.
--
-- Corre después de la 239. Cada update dice qué fila espera (folio y
-- total), así un id equivocado no toca nada.

begin;

-- 1. Se ligan a su evento (cliente y monto calzan exacto).
update public.documentos_tributarios d set quotation_id = q.id
from public.quotations q
where d.company_id = 1 and q.company_id = 1 and d.quotation_id is null
  and (d.id, d.folio, d.total, q.quotation_number) in (
    (22, 365, 5280000, 423),  -- Joker Servicios
    (20, 367, 5412000, 426),  -- Joker Servicios
    (15, 372, 2234000, 494),  -- Bomberos de Quillón
    (14, 373,  600000, 483),  -- ADRA Chile
    (12, 379,  630000, 523)   -- Profesoras jubiladas de Coelemu
  );

-- 2. Eventos sin cotización en Eventia.
update public.documentos_tributarios set origen = 'eventos'
where company_id = 1 and quotation_id is null and (id, folio, total) in (
  (21, 366,   52001),  -- Pro Consultores
  (18, 369,   31199),  -- Southern Bulbs
  (17, 370,   95200),  -- Farmacias Similares
  (16, 371,   48000),  -- Martha Rivas Serv. Informáticos
  (23, 376, 2337799),  -- Cerro Verde
  (13, 380,   36300),  -- Transportes Osorio
  (51, 396, 1257001)   -- Club Canotaje Changos de Huasco
);

-- 3. Las dos boletas.
update public.documentos_tributarios set origen = 'cabanas'
where company_id = 1 and id = 42 and folio = 45006 and total = 8000;  -- lavado
update public.documentos_tributarios set origen = 'recepcion'
where company_id = 1 and id = 53 and folio = 45013 and total = 9000;  -- late harvest

-- La F 381 y su NC 115 (prueba de conexión de Eventia, 08-11) quedan sin
-- origen: se ven solo en Todo.

-- Control: 5 ligadas, 7 eventos y 2 boletas; si no, se deshace todo solo.
do $$
declare l int; e int; b int;
begin
  select
    count(*) filter (where id in (12,14,15,20,22) and quotation_id is not null),
    count(*) filter (where origen = 'eventos'),
    count(*) filter (where origen in ('cabanas','recepcion'))
  into l, e, b
  from public.documentos_tributarios where company_id = 1;
  if l <> 5 or e <> 7 or b <> 2 then
    raise exception 'No calza: % ligadas, % eventos, % boletas', l, e, b;
  end if;
end $$;

commit;
