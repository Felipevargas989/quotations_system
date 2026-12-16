-- 250 · MOVIMIENTOS DE CAJA DESPUÉS DEL CIERRE (doc 19 §9.86)
--
-- Felipe, 15-12-2026: *"en caja debería poder meter un editar, por ejemplo
-- hoy pagué un evento con la caja de recepción y la chica no sabía,
-- entonces podría yo editarlo e ingresar los montos… para meter los
-- ingresos, gastos o retiros al final del día que recepción no sabe que
-- pasaron"*.
--
-- En `retiros_de_caja`:
-- - `medio`: con qué entró un ingreso (efectivo, débito, crédito o
--   transferencia). Todo lo de antes es efectivo. Un retiro o un gasto sale
--   siempre del efectivo.
-- - `despues_del_cierre`: lo anotó quien revisa, con la caja ya cerrada.
-- - `pago_grupo`: el pago de un evento (`payment_transactions.pago_grupo`)
--   que trae este ingreso. El mismo pago no entra dos veces a una caja.
-- - `cambios`: cada corrección, con lo que decía antes, quién y cuándo.
-- - `anulado_en`, `anulado_por`, `anulado_por_nombre`: lo quitado no se
--   borra; deja de contar y se ve tachado.
--
-- Lo declarado en el cierre no se toca nunca: lo esperado se calcula.
--
-- Se corre en el laboratorio y en producción ANTES del motor que la lee. El
-- motor de antes sigue andando. Idempotente.

alter table public.retiros_de_caja
  add column if not exists medio text not null default 'efectivo',
  add column if not exists despues_del_cierre boolean not null default false,
  add column if not exists pago_grupo uuid,
  add column if not exists cambios jsonb not null default '[]'::jsonb,
  add column if not exists anulado_en timestamptz,
  add column if not exists anulado_por uuid,
  add column if not exists anulado_por_nombre text;

alter table public.retiros_de_caja
  drop constraint if exists retiros_de_caja_medio_check;
alter table public.retiros_de_caja
  add constraint retiros_de_caja_medio_check check (
    medio = 'efectivo'
    or (tipo = 'ingreso' and medio in ('debito', 'credito', 'transferencia'))
  );

create unique index if not exists retiros_de_caja_un_pago_una_vez
  on public.retiros_de_caja (company_id, pago_grupo)
  where pago_grupo is not null and anulado_en is null;

-- Corregir y quitar (nunca borrar).
grant update on public.retiros_de_caja to service_role;

comment on column public.retiros_de_caja.medio is
  'Con qué entró un ingreso; retiros y gastos, siempre efectivo (doc 19 §9.86).';
comment on column public.retiros_de_caja.pago_grupo is
  'El pago de un evento que trae este ingreso; entra una sola vez (doc 19 §9.86).';
