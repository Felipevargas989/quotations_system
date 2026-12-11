-- LA FOTO PARA EL SIMULADOR EN SECO DE LA VARITA (11-12-2026).
-- SOLO LECTURA: un único SELECT, no escribe nada. Devuelve UNA fila con la
-- columna `foto` (JSON). Guardar ese JSON en un archivo y pasárselo al
-- simulador con SIM_FOTO=<archivo>.
--
-- Cambiar la empresa en `params` (company_id). Trae todos los eventos de la
-- empresa que tienen al menos un pago registrado; el simulador filtra por
-- número con SIM_EVENTOS si se quiere.
--
-- Las tablas de la varita que pueden no existir todavía en una base
-- (lecturas_de_comprobantes, adicionales_cobrados, la columna
-- adicional_cobrado de fotos_del_plan_de_pagos) NO van acá: si existen, se
-- piden con foto-extras.sql y se pasan con SIM_FOTO_EXTRAS.
with params as (select 1::bigint as company_id),
eventos as (
  select q.id, q.quotation_number, q.quotation_status, q.total_amount, q.company_id
  from quotations q, params p
  where q.company_id = p.company_id
    and exists (
      select 1 from payment_transactions t where t.quotation_id = q.id
    )
)
select jsonb_build_object(
  'company_id', (select company_id from params),
  'tomada', now(),
  'eventos', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id,
      'quotation_number', e.quotation_number,
      'quotation_status', e.quotation_status,
      'total_amount', e.total_amount,
      'company_id', e.company_id,
      'cuotas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', c.id,
          'payment_number', c.payment_number,
          'amount', c.amount,
          'due_date', c.due_date,
          'status', c.status,
          'payment_type', c.payment_type,
          'notes', c.notes,
          'paid_date', c.paid_date,
          'payment_transactions', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', t.id,
              'amount', t.amount,
              'pago_grupo', t.pago_grupo,
              'transaction_date', t.transaction_date,
              'created_at', t.created_at,
              'payment_method', t.payment_method,
              'notes', t.notes,
              'receipt_photo_url', t.receipt_photo_url
            ) order by t.id)
            from payment_transactions t where t.payment_id = c.id
          ), '[]'::jsonb)
        ) order by c.payment_number)
        from payments c where c.quotation_id = e.id
      ), '[]'::jsonb),
      'reembolsos', coalesce((
        select jsonb_agg(jsonb_build_object('amount', r.amount, 'is_paid', r.is_paid))
        from refunds r where r.quotation_id = e.id
      ), '[]'::jsonb)
    ) order by e.quotation_number)
    from eventos e
  ), '[]'::jsonb),
  -- Los archivos de comprobantes que de verdad están en el almacenamiento:
  -- para distinguir «el archivo no está» de «falta leerlo». Los nuevos
  -- viven en c<empresa>/payment-receipts/<evento>/…; los de antes, en
  -- payment-receipts/<evento>/… (sin la empresa): se buscan por evento.
  'archivos', coalesce((
    select jsonb_agg(o.name)
    from storage.objects o
    where o.bucket_id = 'payment-receipts'
      and split_part(regexp_replace(o.name, '^c[0-9]+/', ''), '/', 2)
          in (select id::text from eventos)
  ), '[]'::jsonb)
) as foto;
