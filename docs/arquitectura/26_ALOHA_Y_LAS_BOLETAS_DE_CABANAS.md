# 26 · Aloha y las boletas de las cabañas

> **Estado (30-11-2026):** paso 1 construido en la rama
> `feature/aloha-avisos`: la puerta que recibe y guarda los avisos de
> Aloha (migración 220). El paso 2 («Por boletear») espera los primeros
> avisos reales. Este documento manda sobre la memoria.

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

## 4. Paso 2 (pendiente): «Por boletear» desde Aloha

Con los avisos reales a la vista: en Facturación → Boletas, cada reserva con
check-in y algo pagado aparece por lo pagado menos lo boleteado (A2, A4),
con huésped, cabaña, noches y canal; recepción la manda como solicitud con
su medio de pago (doc 19 §9.45) y queda amarrada a su reserva para no
boletear dos veces. Se diseña y se aprueba antes de construir.
