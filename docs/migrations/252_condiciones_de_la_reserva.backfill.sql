-- Backfill de la 252, solo Valle del Sol (company_id 1): el texto aprobado por
-- Felipe el 16-12-2026 y la marca en lo que ya estaba aceptado. Se corre UNA
-- vez, al encender la hoja. No pisa un texto ya escrito.
with encendida as (
  update public.companies
  set condiciones_reserva = $json${
  "puntos": [
    {
      "titulo": "Reserva de la fecha",
      "texto": "La fecha queda reservada solo con el pago del 30% del total. Antes de ese pago, otro grupo puede tomarla. En municipios, universidades, hospitales y otras instituciones públicas, la orden de compra reemplaza ese pago."
    },
    {
      "titulo": "Cantidad de personas",
      "texto": "Se confirma por correo a más tardar 2 semanas antes de la llegada. Después de ese plazo se cobra la cantidad confirmada, aunque asistan menos personas. Si se suman más, depende de la disponibilidad y se cobran aparte."
    },
    {
      "titulo": "Pago del saldo",
      "texto": "Se paga a más tardar 1 semana antes de la llegada del grupo."
    },
    {
      "titulo": "Reservas con poco tiempo",
      "texto": "Si la reserva se hace con menos de 2 semanas de anticipación, los plazos de confirmación y pago se acuerdan por correo."
    },
    {
      "titulo": "Cancelación",
      "texto": "Con el abono reservamos el espacio solo para su grupo y dejamos de ofrecerlo. Por eso no hay devolución si el grupo cancela o no se presenta. Si somos nosotros quienes no podemos recibirlos, devolvemos todo lo pagado."
    },
    {
      "titulo": "Alojamiento",
      "texto": "Las cabañas son de uso compartido y el grupo se distribuye ocupando la capacidad máxima de cada una. El ingreso es desde las 15:00 y la salida, hasta las 12:00 horas."
    },
    {
      "titulo": "Alimentación",
      "texto": "Las personas vegetarianas, con alergias o con otra restricción se informan por correo junto con la cantidad final de asistentes."
    },
    {
      "titulo": "Servicios incluidos",
      "texto": "La cotización incluye solo lo que aparece en ella. Todo servicio adicional se cobra aparte. Los valores incluyen IVA."
    },
    {
      "titulo": "Proveedores externos",
      "texto": "Si el grupo trae su propia animación, música, decoración u otro servicio, se coordina antes con nosotros por correo."
    },
    {
      "titulo": "Cuidado del recinto",
      "texto": "Quien contrata responde por los daños que cause su grupo. Los menores de edad deben estar siempre a cargo de un adulto del grupo."
    }
  ],
  "cierre": {
    "titulo": "Los acuerdos valen por escrito",
    "texto": "Solo son acuerdos formales los que quedan escritos en el correo contacto@valledelsolquillon.cl o en nuestros otros correos @valledelsolquillon.cl. Si algo se conversa por teléfono o en persona, el cliente y Valle del Sol deben dejarlo por escrito en un correo. Lo que no esté escrito no modifica esta cotización."
  }
}$json$::jsonb
  where id = 1 and condiciones_reserva is null
  returning id
)
update public.quotations q
set sin_condiciones = true
from encendida e
where q.company_id = e.id
  and q.quotation_status in ('aceptada', 'realizada', 'cancelada');
