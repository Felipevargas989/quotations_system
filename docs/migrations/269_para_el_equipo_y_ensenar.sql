-- ============================================================
-- 269 · LO QUE ESPERA AL EQUIPO, Y ENSEÑARLE A BELIA (doc 28 §43)
-- ============================================================
-- Felipe, 24-12-2026: «cuando un chat sea derivado a alguien del equipo,
-- debe estar marcado de alguna manera, y debo poder filtrar» y «debemos
-- tener una parte donde enseñar a Belia».
--
-- 1. `conversaciones.espera_equipo_en`: desde cuándo espera a una persona.
--    Se borra cuando alguien del equipo contesta, lo cierra o se lo deja a
--    BelIA. Que BelIA diga «lo consultamos» no la borra.
-- 2. `cerebro_lecciones.tarea` acepta 'atender': lo que se le dice al cliente.
-- 3. `sugerencias_de_conversacion.no_supo_visto_en`: la pregunta que no supo
--    ya se enseñó o se descartó.
--
-- Idempotente. Va antes del motor.
-- ============================================================

alter table public.conversaciones
  add column if not exists espera_equipo_en timestamptz;

alter table public.sugerencias_de_conversacion
  add column if not exists no_supo_visto_en timestamptz;

alter table public.cerebro_lecciones
  drop constraint if exists cerebro_lecciones_tarea_check;
alter table public.cerebro_lecciones
  add constraint cerebro_lecciones_tarea_check
  check (tarea in ('todas', 'armar', 'escribir', 'conversar', 'atender'));

-- Los que BelIA ya pasó y nadie ha contestado: lo último que salió es de ella.
update public.conversaciones c
   set espera_equipo_en = coalesce(c.ultimo_mensaje_en, now())
 where c.estado = 'persona' and c.espera_equipo_en is null
   and (select m.autor from public.mensajes_de_conversacion m
         where m.conversacion_id = c.id and m.sentido = 'sale'
           and m.estado <> 'fallo'
           and m.autor_nombre is distinct from 'Respuesta automática de Meta'
         order by m.enviado_en desc limit 1) = 'belia';

notify pgrst, 'reload schema';
