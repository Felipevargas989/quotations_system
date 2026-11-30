# 26 · Aloha y las boletas de las cabañas

> **Estado (30-11-2026):** en la rama `feature/aloha-avisos`. Paso 1: la
> puerta que recibe y guarda los avisos de Aloha (migración 220), probada
> con avisos reales firmados. Paso 2: la pestaña «Cabañas» de Facturación,
> lo pagado en Aloha por boletear (migración 221; Felipe: *"sí,
> constrúyelo"*). Este documento manda sobre la memoria.

## 1. Por qué

Felipe, 30-11-2026: *"¿cómo hacemos para conectar Aloha, las reservas con
las cabañas, para efectos de la facturación… cosa que llegue un huésped y
me aparezca que le debo la boleta?"*

Aloha Hospitality (hospitality.aloha.co) es el sistema de las cabañas de
Valle del Sol: reservas de todos los canales (directo, Booking.com,
Expedia, Airbnb), estado de cada reserva y lo pagado. Las boletas se
emiten en Eventia (doc 19: recepción solicita y otro aprueba y emite,
§9.45).

## 2. Lo que decidió Felipe (30-11-2026)

| # | Pregunta | Decisión |
|---|---|---|
| A1 | ¿De dónde sale el monto de la boleta de una cabaña? | **De Aloha**, no del tarifario: *"la tarifa debe venir ahora de Aloha"*. |
| A2 | ¿Cuánto se boletea? | **Lo pagado en Aloha** (no el total de la reserva). |
| A3 | ¿Qué canales llevan boleta? | **Todos**, también Booking, Expedia y Airbnb. |
| A4 | ¿Cuándo aparece? | Cuando la reserva hace check-in y tiene algo pagado. Si se paga más después (al otro día o al salir), aparece **solo la diferencia** contra lo ya boleteado. Ejemplo de Felipe: reserva de 300, abona 100, llega y se boletean 100; al final paga 200 y aparece una línea por 200. |
| A5 | ¿Y si no se boletea a tiempo? | Queda en «Por boletear» hasta que se emita; al día siguiente, en ámbar. |
| A6 | ¿Cómo se entera Eventia? | Por los **webhooks** de Aloha (avisos al instante), no consultando cada 15 minutos. |

Condición: el pago tiene que quedar registrado en Aloha; si recepción cobra
y no lo anota ahí, Eventia no se entera.

## 3. Paso 1 (30-11-2026): recibir y guardar los avisos

La documentación de la API de Hospitality no es pública (docs.aloha.co es
la de Aloha Pagos). Por eso primero se reciben avisos reales y se mira qué
traen, antes de construir pantallas encima.

- **La puerta:** `POST /aloha/avisos`, pública (la llama Aloha), con techo
  de 300 por minuto. Módulo `api-rest/src/aloha/`.
- **La firma** (`firma.ts`), según «Firmar y verificar webhooks» de
  docs.aloha.co: `X-Webhook-Signature = "sha256=" + hex(hmac_sha256("{ts}.{cuerpo crudo}", secreto))`,
  con `X-Webhook-Timestamp` en segundos y una ventana de 5 minutos. Se firma
  el cuerpo crudo (`rawBody` de Nest): Aloha serializa con PHP y otro
  serializador cambia los bytes con tildes y eñes.
- **La tabla** `avisos_de_aloha` (migración 220): el aviso tal como llegó,
  con `firma` = `valida`, `invalida` o `sin_secreto`, su `aviso_id`
  (`X-Webhook-Id`, igual en los reintentos) y las cabeceras de Aloha. Un
  aviso válido repetido no se guarda dos veces. No se cambia ni se borra.
- **Respuestas:** 200 guardado o repetido; 503 puerta apagada. Por ahora
  también 200 con firma inválida: el aviso queda guardado como `invalida`
  y nada lo usa, pero un 401 haría que Aloha apague el webhook a los diez.
- **Lo que trae un aviso real (medido el 30-11-2026, un pago de prueba
  en la VDSQ-000623):** cabeceras `Aloha-Signature: t=<segundos>,v1=<hex>`
  (la misma fórmula, `hmac_sha256("{t}.{cuerpo}", secreto completo con
  whsec_)`) y `Aloha-Webhook-Id`; `User-Agent: AxisPro-Webhooks/1.0`. El
  cuerpo es corto: `id`, `type` («booking.payment_registered»),
  `api_version` «v1», `created_at`, `tenant` y `data` con el `id` de la
  reserva, `property_id`, `code` («VDSQ-000623»), `status`,
  `transaction_id` y `url`, que apunta a la API de Hospitality:
  `https://api.hospitality.aloha.co/api/external/v1/bookings/<id>`. **El
  aviso no trae el monto ni el huésped:** el paso 2 los pide a esa API con
  la llave de API de Aloha.
- **Variables del motor:** `ALOHA_EMPRESA` (la empresa de Eventia; sin
  ella la puerta está apagada) y `ALOHA_WEBHOOK_SECRET` (el que Aloha
  muestra al crear el webhook; sin él, los avisos quedan `sin_secreto`).
- **Regla para lo que venga:** solo un aviso con firma `valida` puede
  mover algo en Eventia.

El webhook en Aloha (Configuración → Integraciones → Webhooks) apunta a la
puerta del motor y escucha: `booking.checked_in`,
`booking.payment_registered`, `booking.payment_reverted` y
`booking.refunded`.

## 4. Paso 2 (30-11-2026): «Cabañas», lo pagado en Aloha por boletear

Felipe aprobó la maqueta el 30-11 (*"sí, constrúyelo"*).

- **La reserva al día.** Con cada aviso válido de una reserva (`data.object`
  = «booking»), el motor la pide a la API de Aloha (`AlohaClient`, `GET
  /bookings/:id` con `Authorization: Bearer <ALOHA_API_KEY>` y `X-Property:
  <ALOHA_PROPIEDAD>`; la dirección es fija, nunca la `url` del aviso) y la
  guarda en `reservas_de_aloha` (migración 221): código, estado, cabaña y su
  N° (`unit.inventory.label`), huésped y correo, fechas, noches, total,
  pagado y saldo en pesos enteros. Si Aloha no responde, el aviso queda
  guardado igual y se registra el porqué.
- **La pestaña «Cabañas»** de Facturación (permiso «Boletas y facturas del
  tarifario», `boletas`; `CabanasPorBoletear`, `GET
  /facturacion/aloha/por-boletear`): las reservas que ya llegaron
  (`checked_in` o `checked_out`, con salida en los últimos 60 días) con
  pagado, boleteado y por boletear. Lo boleteado suma las solicitudes no
  rechazadas y las boletas directas con `aloha_reserva_id` (la boleta de una
  solicitud aprobada no lleva la marca: no se cuenta dos veces). En ámbar
  al día siguiente de la llegada sin boletear (A5); en rojo, sin botón, si
  lo boleteado pasa lo pagado (un pago revertido o reembolsado después):
  se arregla con una nota de crédito, a mano. «En camino» si hay una
  solicitud por aprobar o una boleta enviándose.
- **Boletear** (`POST /facturacion/aloha/reservas/:reservaId/boleta`, con
  el correo y el medio de pago): el motor lee la reserva de nuevo en Aloha
  y arma una línea «Alojamiento Cabaña 4 · VDSQ-000623 · 18-12 al 20-12»
  por lo que falta boletear. Nadie escribe el monto. Recepción manda la
  solicitud (doc 19 §9.45, `solicitarBoletaDeAloha`, en su turno de caja);
  los demás cargos emiten directo (`emitirSolicitada` con la marca de la
  reserva). El candado: una sola solicitud viva y una sola boleta
  enviándose por reserva (índices únicos de la 221).
- **Variables nuevas del motor:** `ALOHA_API_KEY` (la llave de API de
  Aloha; la carga Felipe) y `ALOHA_PROPIEDAD` (el id de la propiedad).
  Sin ellas, la pestaña avisa que los montos pueden no estar al día.
- **Lo que no hace:** las reservas anteriores al webhook no aparecen (solo
  las que reciben un aviso desde ahora); el canal (Booking, Airbnb…) no
  viene en la reserva de la API, así que no se muestra.
