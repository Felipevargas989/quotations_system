-- 219 · EL ANTICIPO ES UNA NÓMINA DE UNA PERSONA (doc 10 §18, 30-11-2026)
--
-- Felipe: «Camila entra, dice pagar anticipo, selecciona los días, pone
-- pagar y hace el mismo proceso que hace cuando carga la nómina».
-- La nómina de anticipo sella solo la jornada de esos días; la propina
-- sigue su reparto. Por eso el candado a lo pagado (doc 10 §15) no
-- congela el evento o el día entero por un anticipo: solo esa jornada.
--
-- Sin relleno: toda nómina que ya existe es una nómina normal.

alter table public.payrolls
  add column if not exists tipo text not null default 'nomina';

alter table public.payrolls
  drop constraint if exists payrolls_tipo_check;
alter table public.payrolls
  add constraint payrolls_tipo_check check (tipo in ('nomina', 'anticipo'));
