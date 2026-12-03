-- 230: el formulario que no tiene dónde firmar (decisión 160 del doc 17,
-- 02-12-2026).
--
-- En la compra ágil 1057706-8-COT26 (oportunidad 24557) la «Propuesta de
-- oferta económica - Especificaciones técnicas obligatorias» no trae
-- ningún lugar de firma. «Firmar» terminó en «La IA no entregó ningún
-- documento» y el Word quedó sin poder subirse a Mercado Público.
--
-- Desde la 160, ese formulario queda listo igual: su PDF tal cual, con
-- origen 'firmado' (listo para subir, como lo firmado) y esta marca, que
-- la pantalla muestra como «sin firma: el formulario no la pide».
--
-- Solo agrega una columna con valor por omisión: lo que ya estaba queda en
-- false, que es lo que era. Sin backfill.
--
-- OJO: el motor nuevo lee esta columna en «Mi postulación» y en el ZIP;
-- hay que correr esta migración en la base ANTES de subir el motor, o
-- «Mi postulación» no carga.

alter table public.oportunidad_adjuntos
  add column if not exists sin_lugar_de_firma boolean not null default false;

comment on column public.oportunidad_adjuntos.sin_lugar_de_firma is
  'Decisión 160: un firmado que va SIN firma porque el formulario no tiene dónde firmar (su PDF tal cual).';
