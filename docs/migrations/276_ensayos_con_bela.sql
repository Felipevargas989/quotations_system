-- BelIA pasa a llamarse Bela (doc 28 §71): el canal de ensayos guarda su
-- nombre en la base, así que el que ya existe se renombra aquí.
update public.canales_de_conversacion
set nombre = 'Ensayos con Bela'
where tipo = 'prueba' and nombre = 'Ensayos con BelIA';
