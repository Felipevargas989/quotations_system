-- 288 · Los pagos de cabañas entran solos desde Aloha (doc 26 §7.5).
-- Felipe, 28-12-2026. Solo agrega columnas. Se corre ANTES de subir el motor
-- nuevo, que las lee; el motor de antes sigue andando con ellas.
--
-- `entrada` nula es lo de siempre: un pago de origen «aloha» sin ella no
-- cuenta en la caja.

alter table public.pagos_de_aloha
  add column if not exists pagado_el date,
  add column if not exists entrada text,
  add column if not exists motivo text,
  add column if not exists anulacion text;

alter table public.pagos_de_aloha
  drop constraint if exists pagos_de_aloha_entrada_check;
alter table public.pagos_de_aloha
  add constraint pagos_de_aloha_entrada_check check (
    entrada is null
    or entrada in (
      'en_caja', 'sin_caja', 'por_revisar', 'ya_registrado',
      'reemplaza', 'descartado', 'fuera'
    )
  );
alter table public.pagos_de_aloha
  drop constraint if exists pagos_de_aloha_anulacion_check;
alter table public.pagos_de_aloha
  add constraint pagos_de_aloha_anulacion_check check (
    anulacion is null or anulacion in ('pendiente', 'aceptada', 'descartada')
  );

create index if not exists pagos_de_aloha_por_decidir
  on public.pagos_de_aloha (company_id, turno_de_caja_id)
  where entrada in ('sin_caja', 'por_revisar') or anulacion = 'pendiente';

comment on column public.pagos_de_aloha.pagado_el is
  'El día del pago según Aloha; puede ser anterior al aviso (doc 26 §7.5).';
comment on column public.pagos_de_aloha.entrada is
  'Cómo entró a la caja un pago de Aloha. Solo suma en_caja (doc 26 §7.5).';
comment on column public.pagos_de_aloha.motivo is
  'Por qué quedó por_revisar (doc 26 §7.5).';
comment on column public.pagos_de_aloha.anulacion is
  'Lo anularon en Aloha con su caja ya cerrada: lo decide quien revisa (doc 26 §7.5).';

notify pgrst, 'reload schema';
