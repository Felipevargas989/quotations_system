# 26 · Aloha y las boletas de las cabañas

> **Estado (28-12-2026):** §7.5, los pagos de cabañas entran solos desde
> Aloha a la caja. Rama `caja-pagos-de-aloha`, migración 288 en
> las dos bases, PR #628. En producción cuenta desde las 14:05 de ese día,
> con la caja abierta (`ALOHA_PAGOS_DESDE`; Felipe: *"Ya, préndelo nomás"*).
> Lo que Aloha avisó antes de esa hora no entró solo.
>
> **Estado (17-12-2026):** §7.4, «Cabañas» es una sola pantalla para
> recepción y para quien emite. Rama `cabanas-una-pantalla`, en producción
> desde el 17-12-2026; sin migración.
>
> **Estado (16-12-2026):** §7.1, «Cabañas» de recepción en tres bloques y el
> pago registrado que pasa solo a «Pendientes». Rama `recepcion-tres-bloques`,
> en el laboratorio; sin migración.
>
> **Estado (16-12-2026):** §7, «Registrar pago» de las cabañas en
> recepción, con el canal de cada reserva (migración 251), rama
> `feature/pago-de-cabana`. Reemplaza a C1, C2 y C4 del §6.
>
> **Estado (02-12-2026):** §5.6, «Cabañas» aparece al check-in y no al
> pagar: **en producción desde el 02-12-2026** (rama
> `feature/cabanas-al-check-in`, sin migración). El §5.5 (cabañas a mano,
> liberar solas y «no se boletea $1») sigue solo en el laboratorio.
>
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

### 4.1 «Emitir DTE»: boleta o factura (Felipe, 01-12-2026)

Felipe: *"que sea emitir DTE … si es boleta, se emite la boleta y punto, y
si es factura, vamos a necesitar los datos, porque Aloha no va a tener los
datos de facturación"*.

- El botón de cada fila es **«Emitir DTE»** («Solicitar DTE» para
  recepción). Abre «Documento: Boleta | Factura», el medio de pago y el
  correo. La boleta sigue igual.
- **La factura** pide el receptor con `CamposDelReceptor`, la misma pieza de
  «Nuevo DTE»: el RUT llena el resto (Eventia, facturas anteriores o la
  nómina del SII). Sin RUT y razón social no sale.
- Va **al contado**, con la misma línea «Alojamiento Cabaña N · código ·
  fechas» y el mismo monto con IVA (`facturaDeLaReserva` en
  `por-boletear.ts`). No pasa por el tarifario: la línea la arma el motor,
  no la escribe nadie.
- Recepción manda la solicitud (`solicitarFactura`, que ahora guarda
  `aloha_reserva_id` y choca con el mismo candado de la 221). Los demás
  emiten directo (`FacturasService.emitirPedida`). La factura queda en
  `documentos_tributarios.aloha_reserva_id` (`DtePedido.aloha_reserva_id`,
  que pone solo el motor: la puerta de «Nuevo DTE» no lo acepta).
- **El $1 del redondeo.** La factura lleva el neto con decimales y su total
  puede quedar $1 arriba o abajo de lo pagado. Con algo ya emitido, una
  diferencia de $1 se da por cuadrada (`porBoletearDe`): no queda $1 por
  boletear ni pide revisar. Una reserva de $1 sin nada emitido sigue
  apareciendo.
- Sin migración. `POST /facturacion/aloha/reservas/:reservaId/boleta` acepta
  `tipo` («boleta» o «factura», sin decir es boleta) y `receptor`.

### 4.2 Las cabañas solo desde Aloha y «Ya está boleteada» (Felipe, 01-12-2026)

Felipe: *"la idea es que no se vuelvan a boletear las cabañas"* fuera de lo
que llega de Aloha.

- **Tarifario.** Las 18 cabañas del tarifario de boletas (2, 4 y 6
  personas, temporada baja, media y alta, con y sin reembolso; ids 1 a 18)
  quedaron **apagadas en producción el 01-12-2026** (respaldo en
  `02_RESPALDOS/cambios_de_datos/respaldo_tarifario_cabanas_2026-12-01.json`).
  No se borran: lo emitido conserva su nombre. Siguen la persona
  adicional, el late check-out, el lavado, las tinajas, los tickets y los
  vinos. Las cabañas se boletean solo desde «Cabañas», con el precio de
  Aloha.
- **Recepción** sigue igual: ve «Cabañas» y manda la solicitud; operaciones
  y el administrador aprueban y emiten.
- **«Ya está boleteada»** (migración 226, `reservas_de_aloha.boleteado_fuera`,
  `_por` y `_en`): para operaciones y el administrador, nunca recepción. Lo
  que falta por boletear se da por boleteado fuera de Eventia y la reserva
  sale de la lista sin emitir nada; si después pagan más, aparece solo la
  diferencia. Sirve para las 23 reservas traídas del Aloha antiguo que ya
  tenían boleta ($2.756.469; Felipe: *"sí"*) y para las de $1 de un grupo
  que se cobra en el evento.

### 4.3 La reserva en dólares (Felipe, 14-12-2026: *"sí, prepáralo"*)

Booking manda las reservas en dólares. Con la VDSQ-000994 Aloha tenía un
pago de $130.000, pero la API entrega `paid_amount` en la moneda de la
reserva (126.36) y Eventia lo leía como $126 por boletear.

- **La moneda.** La API trae `currency` (medido el 14-12-2026 en el registro
  del motor; no trae los pagos). Se guarda en `reservas_de_aloha.moneda`,
  con lo pagado en ella en `pagado_en_moneda` (migración 249).
- **En otra moneda, los pesos los escribe quien emite** (`monto`), según el
  voucher: es la única excepción a «el monto no lo escribe nadie». Recepción
  también lo escribe, en su solicitud, y quien aprueba lo ve. El motor ataja
  un cero de más o de menos (US$: entre 500 y 2.000 pesos por dólar) y en
  una reserva en pesos ignora el monto escrito.
- **«Ya está facturado»** también pide los pesos del documento: es lo que
  muestra la nota de venta.
- **Cuándo vuelve a aparecer.** No se restan pesos de dólares: con un
  documento, la reserva sale de la lista; si entra un pago después de ese
  documento, vuelve. Sin nada pagado y con documento, «Revisar».
- **La caja** (§6) no cuenta un pago en otra moneda.
- **Lo que no arregla:** el origen. Mientras la propiedad esté en dólares en
  Booking, cada reserva suya pide los pesos a mano.
- Las filas de antes de la 249 quedan en CLP hasta que se vuelvan a leer
  (otro aviso, o al intentar emitir, que se detiene y pide el monto).

## 5. Boleta al pagar y cierre de cabañas (Felipe aprobó la maqueta el 30-11-2026: *"sí, al lab"*)

Felipe, 30-11-2026: *"cuando reservan cabañas y se registre pago eso se
factura (nuestro saldo, no la comisión de Booking; revisa si esto es legal
o cómo se hace); luego, si acepto un evento con alojamiento, algún modal o
algo en Eventia para bloquear cabañas"*.

### 5.1 Decisiones que cambian o se agregan

| # | Pregunta | Propuesta |
|---|---|---|
| A4' | ¿Cuándo aparece en «Cabañas»? | ~~**Al registrarse el pago en Aloha**~~ (reemplazada por A4'' el 02-12-2026, §5.6), aunque falte para la llegada (reemplaza a A4: ya no espera el check-in). Coincide con la ley: en los servicios, el IVA se devenga cuando se percibe el pago (DL 825, art. 9 letra b), así que la boleta corresponde al recibir la plata. Si paga más después, aparece solo la diferencia, como hoy. |
| A7 | ¿Por cuánto va la boleta de una reserva de agencia? | **Por el precio que pagó el huésped por la cabaña, sin descontar la comisión.** La base del IVA es el valor de la operación y no admite descontar comisiones; la comisión de Booking/Airbnb/Expedia es un gasto aparte, respaldado con la factura de la agencia (servicio del extranjero, con su propio IVA). **Por confirmar con el contador**: (a) Expedia o Booking en modalidad «cobra la agencia», donde la agencia le paga al hotel el neto; (b) turistas extranjeros que pagan en dólares (exentos, art. 12 letra E N.º 17). |
| A8 | ¿Qué ve recepción en una reserva de agencia? | ~~El canal y la comisión aparte~~: **no se puede**. Medido el 30-11 con la llave: `GET /bookings/:id` no trae el canal ni las notas (donde Aloha anota la comisión). Queda para cuando Aloha los agregue a la API. |

### 5.2 Cerrar cabañas en Aloha al aceptar un evento con alojamiento

- **Cuándo:** al pasar una cotización a «Aceptada» (Seguimiento, mapa 04)
  si tiene servicios de alojamiento.
- **El modal «Cerrar cabañas en Aloha»:** propone las noches (los días con
  alojamiento) y cuántas cabañas de 2, de 4 y de 6, sugeridas por las
  personas alojadas y **editables** (lo configurable que pidió Felipe).
  Muestra lo libre en Aloha esas noches. Botones «Cerrar cabañas» y «Ahora
  no»; se puede volver a abrir desde la cotización.
- **Cómo cierra:** la API de Aloha **no tiene permiso para bloqueos**
  (sell stops); solo crea y cancela reservas (`bookings:write`,
  `bookings:cancel`, 100 al día). Mientras Aloha no responda el pedido del
  permiso, se cierra con **una reserva por cabaña** a nombre del cliente,
  notas «Eventia C-xxx», sin correo de huésped (no dispara mensajes) y
  fuera de «Cabañas por boletear» (el alojamiento se cobra en la
  cotización). Si Aloha da el permiso de bloqueos, se cambia por bloqueos
  sin tocar el modal.
- **Si la cotización se anula o cambian las fechas:** Eventia cancela esas
  reservas en Aloha (aviso antes, como en el reembolso al anular).
- **Lo que guarda Eventia:** una tabla con cada cierre (cotización, tipo,
  noches, id en Aloha, estado), para no cerrar dos veces y poder deshacer.
  Migración nueva, número por reservar.

### 5.3 Paso 3 (30-11-2026): la boleta aparece al pagar — construido

- Migración **223** (`pago_visto_en` en `reservas_de_aloha`): cuándo vio
  Eventia que subió lo pagado (`pagoVistoEn` en `reservas.repository.ts`,
  que lee la fila de antes al guardar). Las ya guardadas con algo pagado
  parten con su `leida_en`.
- «Cabañas» trae las reservas en cualquier estado que salen desde hace 60
  días en adelante (`ReservasDeAlohaRepository.candidatas`), con algo
  pagado sin boletear; sale `YA_LLEGO` y el freno «se boletea al llegar».
  Ámbar al día siguiente del pago (`diaDelPago`, en hora de Chile). La
  pantalla dice «Llega en N días» bajo las noches.
- Las reservas que cree Eventia para cerrar cabañas (§5.2) no tienen pago,
  así que nunca aparecen aquí.

### 5.4 Paso 4 (30-11-2026): cerrar cabañas al aceptar — construido

- **La tarifa «Eventia · grupos»** (canal «API / Integraciones», $0, para
  las cabañas de 2, de 4 y de 6), creada en Aloha el 30-11 con el OK de
  Felipe (*"sí, créala"*). Sin una tarifa de canal API, la API no ve las
  cabañas (`api_rate_plans_configured: false`, `GET /units` vacío).
  Variable nueva del motor: `ALOHA_TARIFA_GRUPOS` (su id).
- **Medido con la llave el 30-11** (reserva de prueba VDSQ-000624, creada
  y cancelada): `POST /bookings` (con `Idempotency-Key`, `unit_id`,
  `rate_plan_id`, `start_date`, `end_date`, `adults` y `guest`) bloquea al
  crearla (queda `pending`); `POST /bookings/:id/confirm` la confirma;
  `POST /bookings/:id/cancel` la cancela y libera. `GET /availability?
  start=&end=` da lo libre por tipo (`remaining_capacity`); los bloqueos de
  venta también descuentan.
- **El modal** `CerrarCabanasEnAloha` (con `useCerrarCabanasAlAceptar`) se
  abre al aceptar en la ficha del negocio (antes de ir a Post-Venta) y en
  el tablero, solo para operaciones y el administrador (los que guardan el
  plan de pagos). Si la cotización no tiene alojamiento o la empresa no
  está conectada, sigue de largo sin mostrar nada. Con cabañas ya
  cerradas, las muestra con «Liberar cabañas».
- **La propuesta** (`aloha/cierres/propuesta.ts`): las noches son las del
  evento (desde el 13-12-2026, §5.5); las personas, de la casilla con
  alojamiento que tenga más. La sugerencia llena primero
  las cabañas grandes libres. Las cantidades se cambian en el modal.
- **Cerrar** (`POST /aloha/cierres/:quotationId`): vuelve a leer lo libre
  y crea una reserva por cabaña a nombre del cliente, apellido «Eventia
  C-447», sin correo (no salen mensajes), y la anota en
  `cierres_de_cabanas` (migración 224). No cierra dos veces: con cabañas
  cerradas, pide liberarlas primero. **Liberar** (`DELETE`) las cancela en
  Aloha y deja la marca.
- ~~Pendiente: liberar solas y cambiar las fechas~~: hecho en §5.5.

### 5.5 Paso 5 (01-12 y 13-12-2026): cabañas a mano, y siguen a la fecha

Felipe, 01-12-2026: *"si una cotización que tiene desayuno, después me
piden sumar cabañas, también debería poder, como en el postventa, lo
mismo, cerrar cabañas"*; *"cambiar las fechas, ok"*.

- **Por qué la 429 y la 430 no cerraron:** la ventana se abre sola solo
  en el momento de pasar a «Aceptada» y solo si la cotización tiene
  alojamiento. Las que se aceptaron antes del 30-11 (o sin alojamiento)
  no la vieron nunca.
- **El botón «Cabañas en Aloha»** (`BotonCabanasEnAloha`): en el detalle
  del evento en Post-Venta y en la ficha de una aceptada, para
  operaciones y el administrador, solo si la empresa está conectada
  (`GET /aloha/cierres/:id/resumen`, que no llama a Aloha). Dice cuántas
  hay cerradas.
- **Solo con alojamiento** (Felipe, 13-12-2026: *"el botón de cabañas en
  Aloha solo debería aparecer cuando el servicio de alojamiento está"*;
  reemplaza a lo del 01-12). El botón aparece si algún servicio de la
  cotización dice «alojamiento» u «hospedaje» en su nombre
  (`tieneAlojamiento`), también uno escrito a mano. La categoría no cuenta:
  «Ticket Diario» está en «Servicios de alojamiento» y nadie duerme. Al
  evento con desayuno al que le suman cabañas se le agrega primero el
  alojamiento en Servicios, y así también queda cobrado. Si se quita el
  alojamiento y quedan cabañas cerradas, el botón sigue, para liberarlas.
- **Las fechas no se editan** (Felipe, 13-12-2026: *"si la fecha del
  evento es del 10 al 14, el 10 el check-in y el 14 el check-out, y eso no
  se debería poder editar"*; reemplaza a *"cambiar las fechas, ok"* del
  01-12). `nochesDelEvento`: llega el primer día y sale el último; un
  evento de un solo día es esa noche. El motor no usa las fechas que manda
  la pantalla: si no son las del evento (la cambiaron con la ventana
  abierta), no cierra y pide abrirla de nuevo.
- **Sumar cabañas:** con cabañas ya cerradas, «Agregar cabañas» cierra
  otras sin pedir liberar las primeras. La llave única de cada reserva
  sigue la cuenta de todos los cierres de la cotización (así no repite la
  de una reserva ya creada o cancelada).
- **Se liberan solas** (`QuotationsService.update` →
  `CierresDeCabanasService.liberarSolas`): cuando la cotización deja de
  estar aceptada (se anula o vuelve atrás; no al marcarla realizada),
  Eventia cancela en Aloha sus cabañas y BelIA lo anota en el Seguimiento:
  «Se liberaron 7 cabañas en Aloha porque pasó a Anulada (VDSQ-…)». Si
  Aloha no responde, el cambio queda igual y la nota pide liberarlas a mano.
- **Siguen a la fecha** (Felipe, 13-12-2026: *"yo tomo el evento, le cambio
  la fecha y tiene que liberarse las cabañas ese día y bloquearse en el
  nuevo día. O si no, avisarme que no se puede cambiar la fecha porque hay
  cabaña ocupada"*). `CierresDeCabanasService.mover`, que corre antes de
  tocar la plata o guardar la fecha, desde cualquier pantalla y también con
  BelIA:
  1. Mira si la misma cantidad de cada tipo está libre en los días nuevos.
     Si el evento se corre unos días y hay noches que se repiten, en esas
     sus propias cabañas cuentan como libres (`mover.ts`, por tramos).
  2. **No hay espacio:** la fecha no cambia y el aviso dice cuántas faltan.
     La salida es otra fecha, o «Liberar cabañas» y después cambiarla.
  3. **Aloha no responde:** la fecha tampoco cambia.
  4. **Hay espacio:** toma las nuevas y después suelta las de antes; solo
     si las necesita, suelta primero. Si algo falla a medio camino, vuelve
     todo a como estaba. BelIA lo anota en el Seguimiento.
  - La API de Aloha que conocemos no cambia las fechas de una reserva: cada
    movimiento crea reservas nuevas y cancela las de antes.

### 5.6 Aparece al check-in, no al pagar (Felipe, 02-12-2026)

Felipe, 02-12-2026: *"las cabañas que me deberían llegar acá para facturar
son las que se le hace check-in, no la gente que ya reservó y pagó. El
momento de hacer la boleta o factura es cuando el cliente hace check-in.
Eso debería gatillar y que me aparezca acá disponible para la boleta"*.
Sobre el que paga y no llega: *"ok, me parece bien, vamos con tu
recomendación"*.

| # | Pregunta | Decisión |
|---|---|---|
| A4'' | ¿Cuándo aparece en «Cabañas»? | **Cuando Aloha marca el check-in** (`checked_in` o `checked_out`) y tiene algo pagado sin boletear. Reemplaza a A4' (§5.1, «al pagar») y vuelve a la A4 del 30-11. Si paga más después, aparece solo la diferencia, como antes. |
| A9 | ¿Y la pagada cuyo huésped no llega (o recepción no marca el check-in en Aloha)? | **Aparece sola al día siguiente de su llegada**, con el chip «Sin check-in», en cualquier estado (también cancelada o no-show que se quedó con la plata). Aloha no le avisa a Eventia el no-show: el webhook solo escucha check-in, pago, reverso y reembolso. |

- **Cómo se entera Eventia:** el aviso `booking.checked_in` (el webhook ya
  lo escuchaba desde el §3) hace releer la reserva y guardar su `estado`.
  Medido en producción el 02-12: 2 avisos de check-in y 29 de pago, todos
  con firma válida. No se guarda la hora del check-in, solo el estado:
  **sin migración**.
- **Lo que cambia** (`motivoDeLaFila` en `por-boletear.ts`): una reserva
  sin check-in no está en la lista hasta el día siguiente de su llegada
  (la fecha de Aloha, sin convertir; el mismo día espera). Cada fila trae
  `motivo` («check_in» o «sin_check_in») y la pantalla lo muestra como
  chip bajo las noches, en verde o naranja; salió «Llega en N días».
- **Ámbar (A5)** al día siguiente de la llegada sin boletear (antes, al
  día siguiente del pago). Toda «Sin check-in» va en ámbar.
- **Lo ya boleteado no se duplica:** se descuenta lo emitido y lo marcado
  «Ya está boleteada», como siempre. Una reserva con un documento en
  camino o boleteada de más se sigue viendo aunque no haya llegado
  (`motivo` vacío), para no esconder lo ya pedido.
- **«Al pagar» se reemplaza, no convive.** Nunca emitió nada solo: solo
  hacía aparecer la fila. `pago_visto_en` (migración 223) queda en la
  base y solo cuenta para el ámbar de una reserva sin fecha de llegada.
- **El IVA:** el §5.1 dejó escrito que en los servicios el IVA se
  devenga al percibir el pago (DL 825, art. 9 letra b). Boletear al
  check-in fue decisión de Felipe; queda por comentar con el contador.
- **Lo medido en producción el 02-12 (12:00):** 7 reservas en la lista,
  $900.666. Con la regla nueva quedan 2 con check-in ($118.466:
  VDSQ-000673 y 678) y salen hasta su check-in 5 ($782.200: VDSQ-000674,
  675, 676, 677 y 679, que llegan entre el 07-12 y el 31-12).

## 6. Los pagos de cabañas entran solos a la caja de recepción (Felipe, 05-12-2026)

Felipe, 05-12: *"cuando la gente paga la reserva de las cabañas, se me
está generando una diferencia de caja porque viene de Aloha"*. El huésped
paga la cabaña en recepción, el pago se registra en Aloha y la caja de
Eventia no lo veía: el cierre del 05-12 quedó con +$91.000 en débito y
+$41.000 en crédito (dos cabañas pagadas con tarjeta). Felipe: *"sí,
prográmalo"*.

| # | Decisión |
|---|---|
| C1 | La caja de recepción **suma sola** los pagos de cabañas registrados en Aloha **mientras está abierta**. |
| C2 | Cuentan solo los de mesón: método `card` (tarjeta) y `cash` (efectivo). `bank_transfer` (la transferencia, la recibe la oficina) y `aloha` (el pago web) no pasan por la caja. Desde el 28-12-2026 la transferencia sí entra (§7.5). |
| C3 | Cada pago va al turno abierto **al llegar el aviso**. Sin caja abierta, queda guardado sin turno y no cuenta en ninguna. |
| C4 | Aloha anota «tarjeta» sin decir débito o crédito: las tarjetas llenan **primero el crédito declarado** que Eventia no explica y el resto va a débito. El total siempre calza. |
| C5 | La boleta de la cabaña (la que sale de una solicitud con `aloha_reserva_id`) **ya no cuenta plata**: su plata va por el pago. Sigue en «Lo vendido» por ítem y en la lista de documentos con la nota «cabaña: la plata va por el pago de Aloha». |
| C6 | Un aviso `booking.payment_reverted` marca el pago como revertido y deja de contar. |

- **Cómo:** el aviso `booking.payment_registered` trae `data.transaction_id`.
  El motor ya relee la reserva (`GET /bookings/:id`); busca ese pago en
  `payments` (o `transactions`) y lo guarda en `pagos_de_aloha`
  (migración 235): reserva, código, huésped, cabaña, monto, método, medio
  (efectivo, tarjeta o nulo) y el turno. Un aviso repetido no lo duplica
  (único por empresa y pago). Código: `aloha/pagos.ts` (puro),
  `aloha/pagos.repository.ts`, `facturacion/caja/cuadre.ts`
  (`repartirTarjetas`, `esDeAloha`).
- **Pantalla:** en el cierre, bajo débito, crédito o efectivo, «incluye
  cabañas de Aloha»; la sección «Pagos de cabañas (Aloha)» con cada pago
  (chip del medio, huésped, cabaña, hora y reserva). También cuenta en
  «Según sistema» de la caja abierta, en el correo del cierre y en la
  cadena del efectivo.
- **Sin medir todavía:** la forma exacta de los pagos en la API externa
  de Aloha (el conector de Aloha los muestra con `id`, `direction`,
  `amount.amount`, `method`). El lector acepta varias formas; si no
  encuentra el pago, el motor anota un aviso con los campos que trae la
  reserva y la caja no lo cuenta. Se confirma con el primer pago real.

**Medido el 16-12-2026:** la API externa de Aloha **no trae los pagos** ni
el canal de la reserva. `pagos_de_aloha` quedó vacía y la caja no contó
ninguna cabaña (seis pagos con tarjeta por $569.000 desde el 06-12). Lo
reemplaza el §7. **Desde el 28-12-2026 el §7.5 retoma la idea** por el
conector, que sí trae los pagos; C4 no vuelve: débito o crédito lo marca
recepción.

## 7. «Registrar pago»: recepción cobra la cabaña en Eventia (Felipe, 16-12-2026)

Felipe, al ver la primera maqueta: *"demasiados botones… debe ser registrar
pago… un modal que se abra. Y en ese modal identificar desde qué OTA
viene… dependiendo de la OTA se cobra o no se cobra"*. Con la segunda:
*"me gustó el modal, me gustó cómo funciona… probemos en producción"*.

| # | Decisión |
|---|---|
| P1 | «Cobros de cabañas», arriba en la pestaña Cabañas: las que llegan hoy y las que siguen sin cobro, con **un solo botón**, «Registrar pago». Resuelta, el chip («Pagada», «Cobra Airbnb») abre la misma ventana para corregir. |
| P2 | La ventana: de dónde viene la reserva, el monto (lo que falta) y con qué pagó. **Exige la caja abierta** y el pago entra a ese turno. |
| P3 | **Quién cobra cada canal** es una lista editable (`cobro_por_canal`), para quien revisa los cierres: nosotros, el canal, o tarjeta virtual. Dicho por Felipe: **Expedia la cobramos nosotros**. Sin definir, la ventana lo avisa y se cobra normal. |
| P4 | Lo pagado en Aloha **antes del día de llegada** (`pagado_antes`) no se cobra de nuevo ni entra a la caja. |
| P5 | La caja cuenta **solo** lo registrado en Eventia (`origen = 'eventia'`): si algún día Aloha manda los pagos, no se suman dos veces. **Cambia con el §7.5:** cuenta también lo de Aloha con `entrada = 'en_caja'`, y lo ya registrado a mano no suma otra vez. |
| P6 | Quitar un pago: con su caja abierta, recepción; cerrada, solo con «Revisar cierres». No se borra: queda quién y cuándo. |
| P7 | Al cerrar la caja se avisa qué cabañas con check-in no tienen cobro, sin montos y sin frenar el cierre. |
| P8 | La boleta parte con el medio del pago registrado. |
| P9 | Solo llegadas desde el 16-12-2026 (`COBRO_DESDE`). El pago se sigue anotando también en Aloha. |
| P10 | **El canal cobra el alojamiento; los extras, recepción** (16-12-2026, caso 992 de Airbnb: total $174.738, pagado $144.738, debe $30.000). Si el canal ya pagó en Aloha y queda saldo, sale «Registrar pago» por ese saldo. Si Aloha no muestra el pago del canal (Despegar), la ventana trae «Cobrar un extra» y con ese pago queda resuelta. El motor exige `extra` para cobrar una reserva del canal. |

- **De dónde viene la reserva**, en este orden: lo elegido a mano; el
  conector de Aloha; el correo del huésped (`@guest.booking.com` es
  Booking, `expediapartnercentral.com` es Expedia).
- **Mientras la API no traiga el canal** (16-12-2026: sus 9 permisos no lo
  incluyen), una tarea en la nube lee el conector con el permiso de Felipe,
  todos los días a las 07:30, y anota `canal` en `reservas_de_aloha`. Respeta
  lo elegido a mano; las nuevas quedan con total 0 hasta que Eventia las lee.
- **El conector** (`aloha/conector/`): `mcp.hospitality.aloha.co` sí trae el
  canal, la nota y los pagos. Una persona de la empresa autoriza a Eventia
  con su usuario de Aloha («Quién cobra cada canal» → «Conectar Aloha»;
  OAuth con PKCE). El motor llama UNA herramienta, `get_bookings`, que solo
  lee. Los permisos se guardan cifrados (`conexion_con_aloha`). Se caduca
  con 30 días sin uso. Si falla, se elige a mano: nunca frena un cobro.
  ⚠ El cifrado sale de `ALOHA_API_KEY`: si esa llave cambia, hay que
  conectar de nuevo.
  **APAGADO (medido el 16-12-2026):** Aloha rechaza registrar a Eventia
  (422, «La URL de redirección no está permitida»): solo acepta volver a
  direcciones de su lista. Hay que pedirles que agreguen
  `https://api-rest-production-d404.up.railway.app/aloha/conector/vuelta`;
  después se prende con `ALOHA_CONECTOR=si` en el motor y aparece «Conectar
  Aloha». Mientras, el canal sale del correo o lo elige recepción.
  Desde el 22-12-2026, en el laboratorio, se conecta volviendo al computador
  de quien autoriza y lee también disponibilidad y valor (doc 28 §21). Escribe solo al aprobar
  una reserva en el chat (doc 28 §22), con `ALOHA_RESERVAS` prendida.
- **Las llegadas se le piden a Aloha** (`GET /bookings?from&to`, con la llave
  de siempre) al abrir la lista, a lo más una vez por minuto: los avisos solo
  cuentan los pagos y el check-in, y la cabaña que llega debiendo todo no se
  conocía (48 guardadas, ninguna sin pago). Si Aloha no responde, la lista
  sale con lo ya guardado.
- **Reservas en otra moneda:** los pesos se escriben (los del voucher) y con
  el pago queda cerrada.

**Con la caja ya cerrada (27-12-2026, doc 19 §9.89):** quien revisa corrige en el
cierre con qué se pagó la cabaña, o divide el pago en dos medios, sin quitarlo.

### 7.1 Recepción en tres bloques (Felipe, 16-12-2026)

Felipe: *"debería tener en cabañas como check-in hoy, próximo check-in… y
dejar una parte como los pendientes de boleta o factura"*. Aprobó la maqueta.

| Bloque | Qué muestra |
|---|---|
| **Check-in hoy** (verde) | Las que llegan hoy y, después, las de otros días sin cobro, con «Atrasada». «Registrar pago», o el chip «Pagada» / «Cobra Airbnb». |
| **Pendientes de boleta o factura** (ámbar) | Lo pagado sin documento, con «Solicitar» (elige boleta o factura) o el chip «Solicitada». Buscador y varias a la vez, como antes. |
| **Próximos check-in** (azul) | De mañana al día 14, solo para mirar: «Pagada» o «Falta pago» y cuánto. |

- **Para todos los cargos desde el 17-12-2026** (§7.4, `PantallaDeCabanas`).
  Al comienzo fue solo de recepción.
- **Próximos:** la misma lectura de Aloha llega ahora hasta hoy + 14 (una vez
  por minuto; si falla, lo guardado). Van en `proximas`, aparte de
  `reservas`: el aviso del cierre de caja no los cuenta. Sin los bloqueos de
  grupos ($0 o $1). En otra moneda se muestra su moneda, sin inventar pesos.

**La regla para no sumar dos veces** (`conLoRegistrado`). El mismo pago puede
estar en Eventia, en Aloha o en los dos, y nada los une. Entonces no se
suman; lo pagado es **el mayor** de:

1. lo que Aloha muestra pagado hoy;
2. lo pagado antes del día de llegada (`pagado_antes`) más lo registrado en
   Eventia, sin pasar del total de la reserva.

| Caso (total $130.000 salvo la 992) | Lo pagado |
|---|---|
| $130.000 solo en Eventia | $130.000 |
| $130.000 en Eventia y después en Aloha | $130.000 |
| Abono de $65.000 antes y $30.000 registrados | $95.000 |
| La 992: $144.738 de Airbnb y $30.000 de extras, antes y después de anotarlos en Aloha | $174.738 |
| $50.000 solo en Aloha y $80.000 solo en Eventia, el mismo día | $80.000 hasta anotar lo que falta |

- Lo ya boleteado o solicitado se descuenta igual que siempre: anotar después
  el pago en Aloha no trae la cabaña de vuelta.
- **Vale para todos los cargos**, en la lista y al emitir: si operaciones
  mirara solo Aloha, lo solicitado por recepción le saldría en «Revisar».
- **Cuándo aparece no cambia** (§5.6): con el check-in en Aloha, o al día
  siguiente de la llegada. Pagada y sin check-in, el primer bloque dice
  «Falta check-in».
- **En otra moneda** no se comparan pesos con dólares: sin abono previo, los
  pesos son los registrados; con abono, los escribe quien emite (§4.3).
- Si Aloha baja lo pagado antes (un reembolso), `pagado_antes` baja también.
- **Límite conocido:** se equivoca hacia menos. Un extra cobrado que no está
  cargado en el total de Aloha no se pide hasta cargarlo allá.

### 7.2 El pago y su boleta o factura, en un paso (Felipe, 16-12-2026)

Felipe: *"registrar pago y solicitar documentos debería ser el mismo paso"*.
Aprobó la maqueta, con el medio y el documento en listas desplegables. Rama
`pago-y-documento`, sin migración, en producción desde el 17-12-2026.

1. **Un solo botón** en la ventana de recepción: «Registrar pago y solicitar
   boleta» (o factura). Pide monto, «Pagó con», «Documento» y el correo del
   huésped, o el RUT que llena los datos de la factura.
2. **El documento va por todo lo pagado sin documento**, no solo por lo que se
   cobra ahora, y la ventana lo dice: la 992, con $30.000 de extras, «Boleta
   por el total $174.738». El monto final lo calcula el motor (§7.1).
3. **El pago va primero.** Si la solicitud falla, la plata ya quedó en la caja
   y la fila dice «Solicitar boleta»: se reintenta sin cobrar de nuevo.
4. **Sin nada que cobrar** pero con algo pagado sin documento, la misma
   ventana solo lo pide.
5. **La fila dice en qué va:** «Registrar pago» → «Boleta solicitada» →
   «Boleta emitida», con el monto, el medio y la hora del pago. La que ya
   muestra su documento arriba no se repite en «Pendientes».
6. **No espera el check-in:** con el pago registrado en recepción se pide al
   tiro. Cambia el §5.6 solo para ese caso.

- **El correo sigue siendo obligatorio** (doc 19 §9.45); viene puesto si
  Aloha lo tiene.
- **Con una solicitud en camino** no se puede pedir otra: el pago nuevo entra
  a la caja y su documento se pide cuando emitan la anterior.
- **En otra moneda con abono previo**, los pesos del documento se escriben
  (§4.3).
- **Los demás cargos** registran el pago en la misma ventana y emiten después,
  con «Emitir» en la fila (§7.4), porque ellos emiten directo.

**Dónde vive:** `documentoDeLaReserva` (`por-boletear.ts`), que la lista de
cobros entrega en `documento` con el `correo`; `VentanaDelPago` (con
`solicita`), `CamposDelDocumento` y `documentoDelPago.ts`. Pruebas:
`entradas-del-turno.spec.ts` y `PantallaDeCabanas.test.tsx`.

### 7.3 «Qué se cobró»: tinaja, vino o tour (Felipe, 17-12-2026)

Felipe, por los $30.000 de la 992: *"¿cómo podemos identificar a qué
corresponden esos 30? ¿si son un vino, un tour o una tinaja?"*. La API de
Aloha entrega el saldo, nunca los cargos: lo dice recepción al cobrar. Rama
`pago-y-documento`, migración 253, en producción desde el 17-12-2026.

**Corregido el mismo día.** La primera versión exigía que lo elegido calzara
con el saldo. Felipe: *"¿y si en recepción compra algo adicional? Compré una
tinaja y llega y compra otra. Tampoco va a cuadrar nunca con el total"*. Son
dos cosas distintas y la ventana las separa:

1. **«Pendiente en Aloha»:** el saldo. Recepción solo dice qué es y no tiene
   que calzar con el tarifario. Si el canal ya cobró el alojamiento, el monto va
   fijo y decir qué es es obligatorio; si no, parte en «Alojamiento» y el monto
   se escribe. «Otro» es para un tour o varias cosas juntas.
2. **«Compró aquí»:** lo que compra en recepción, del tarifario, con cantidad;
   «Otro» lleva su monto. Se suma al cobro y **no paga el saldo de Aloha**.
   También sirve para la que ya está pagada o la cobra el canal (reemplaza a
   «Cobrar un extra»).
3. **Un pago y un documento por todo.** La 992 con otra tinaja: $60.000 en la
   caja y la boleta en tres líneas, $144.738 + $30.000 + $30.000 = $204.738. Solo
   van los extras de los pagos posteriores al último documento; si no caben en
   el monto, sale una sola línea.
4. **La caja lo muestra** en «Movimientos del turno» y en el cierre:
   «Alojamiento, Tinaja…».

- **Regla para recepción:** lo comprado aquí no se carga en Aloha (lo dice la
  ventana). Si se carga y también se paga allá, la boleta no lo repite
  (`conLoRegistrado`); si solo se carga, aparece como deuda y se puede cobrar
  dos veces.
- En lo comprado aquí, el nombre y el precio los pone el motor desde el
  tarifario y quedan copiados en el pago.
- `aparte: true` en el concepto marca lo comprado aquí; va dentro del mismo
  jsonb, sin otra migración. Quitar una compra no reabre la reserva pagada.
- Pendiente: traer solo desde Aloha qué es el saldo (el conector sí ve los
  cargos, pero falta que Felipe lo autorice).

**Dónde vive:** `aloha/conceptos.ts` (puro), `pagos_de_aloha.conceptos`;
`PendienteEnAloha`, `ComproAqui` y `extrasDelPago.ts`. Pruebas: `que-se-cobro.spec.ts` y los casos
«§7.3» de `VentanaDelPago.test.tsx`.

### 7.4 Una sola pantalla para recepción y quien emite (Felipe, 17-12-2026)

Felipe: *"debería ver exactamente la misma ventana en cabañas y que me
muestre la misma reserva, que me diga estado… creo que no conversa mi
pestaña de cabañas con la de recepción"*. Aprobó la maqueta (*"sí,
constrúyela"*). Rama `cabanas-una-pantalla`, sin migración.

Los tres bloques del §7.1, con las mismas reservas y el mismo estado. Solo
cambia el botón:

| Bloque | Recepción | Operaciones y administrador |
|---|---|---|
| Check-in hoy | «Registrar pago» y «Solicitar» | «Registrar pago» y «Emitir» |
| Pendientes de boleta o factura | «Solicitar» | «Emitir» y «No emitir» |
| La ya solicitada | «Solicitada», sin botón | la misma fila, con «Emitir» |
| Próximos check-in | solo mira | solo mira |

1. **El estado** va siempre en su columna (`ChipDeCabana`): «Falta pago» →
   «Falta boleta» → «Solicitada» → «Emitida». En rojo, «Revisar».
2. **Cada cabaña sale una vez.** Lo que pidió recepción ya no va en «Por
   aprobar»: va en la fila de su reserva, por `aloha_reserva_id`, que ahora
   trae la solicitud. Las solicitadas, primero. La pestaña cuenta filas.
3. **«Emitir» de una solicitada aprueba esa solicitud** (con los cambios del
   doc 19 §9.81); sin solicitud, emite la reserva. Nunca las dos.
4. **«No emitir»** rechaza la solicitud con su motivo, o marca «Ya está
   facturado» la que no se pidió (§4.2).
5. **La excepción a «una vez»:** si la de hoy aún debe algo y ya se pidió lo
   anterior, arriba se cobra y abajo se emite lo pedido.
6. La solicitud de cabaña **sin reserva de Aloha** (vendida suelta) va en su
   propia fila, con cuándo se pidió.
7. «Emitir seleccionadas», «Quién cobra cada canal» (en «Check-in hoy»), los
   emitidos de abajo y la nota de venta que vuelve marcada siguen igual.

- **Quien aprueba sin «Boletas y facturas del tarifario»** no puede leer las
  reservas: sigue con la franja «Por aprobar».
- **Quien emite sin aprobar** ve «Solicitada», sin botón.

**Dónde vive:** `PantallaDeCabanas` (reemplaza a `CabanasDeRecepcion` y
`CobrosDeCabanas`), `CabanasPorBoletear`, `TablaDeCabanas`,
`EmisionDeCabanas` (botones, ventana y avisos) y `pendientesDeCabana.ts`
(junta la reserva con su solicitud). Pruebas: `PantallaDeCabanas.test.tsx`.

### 7.5 Los pagos entran solos desde Aloha (Felipe, 28-12-2026; migración 288)

Felipe: *"si registran el pago en Aloha, en cabaña debería solamente
solicitar la boleta… y elegir, en caso que sea tarjeta, si es débito o
crédito… Se trae todo automático menos si es tarjeta"*. Y, con la propuesta:
*"Sí, constrúyelo"* (primero en el laboratorio). Aloha confirmó ese día que
no separa débito de crédito y que su API no va a traer los pagos.

| En Aloha | En la caja |
|---|---|
| Efectivo (`cash`) | Entra solo |
| Tarjeta (`card`) | Entra solo; recepción marca débito o crédito |
| Transferencia (`bank_transfer`) | Entra sola, sin marcar nada |
| Pago web, canal, otra moneda | No pasa por la caja, como antes |
| Abono de una reserva futura | Entra solo, aunque llegue después de los 14 días que se ven |

**La transferencia** partió afuera y entró ese mismo día (Felipe: *"¿por qué
transferencia no entra? Si finalmente igual estamos informando"* y *"Sí,
agrégalas"*). La regla C2 del §6 suponía que la recibía la oficina. Medido en
Aloha: las últimas 7 miradas las anotó recepción, y el 27-12 informó al cerrar
$403.400, justo los dos abonos de ese día. Que cuadre dice que se anotó e
informó lo mismo; que la plata llegó se ve en el banco.

**De dónde sale.** El aviso (`booking.payment_registered`) dice que hubo un
pago y cuál (`data.transaction_id`); el conector (`get_bookings`) dice cuánto
y con qué. Cada pago leído deja una sola fila en `pagos_de_aloha`, con
`origen = 'aloha'` y su `entrada`:

| `entrada` | Qué es | ¿Suma? |
|---|---|---|
| `en_caja` | Entró a su turno | Sí |
| `sin_caja` | Llegó sin caja abierta; entra a la próxima que se abra | Al abrir |
| `ya_registrado` | Recepción ya lo había anotado a mano | No |
| `por_revisar` | Lo decide quien revisa (`motivo`) | No, hasta decidir |
| `reemplaza` | El mismo pago, anulado y vuelto a escribir | No: suma el primero |
| `descartado` · `fuera` | Se decidió que no · no pasa por la caja | No |

**Las reglas** (`facturacion/aloha/entrada-automatica.ts`, puro):

1. **Una caja cerrada no cambia sola.** Lo que llega tarde o se anula tarde
   queda en ese cierre, en «Falta decidir», con «Sumarlo a este cierre · No es
   de esta caja» o «Quitarlo del cierre · Dejarlo». Mientras falte, no se
   aprueba (sí se deja observada). Si la decisión cambia la suma de un cierre
   aprobado, vuelve a revisión (doc 19 §9.89).
2. **El turno** es el que estaba abierto al recibir el aviso. Con fecha de una
   caja ya cerrada, queda por decidir en esa.
3. **Ningún peso dos veces.** Lo cobrado a mano (sin lo comprado aparte)
   cubre lo que llega de Aloha hasta su monto: efectivo y tarjeta juntos, la
   transferencia solo a otra transferencia. Vale aunque se haya partido
   distinto: 222.000 + 30.000 en Aloha y 252.000 en Eventia son lo mismo. Si
   no calza y la reserva queda pagada de más, espera con el motivo `doble`.
4. **Si recepción igual lo anota a mano**, y ese monto ya entró hoy, 409: «ya
   entró solo desde Aloha». Al quitar un pago a mano, el de Aloha que cubría
   toma su lugar.
5. **Anulado y vuelto a escribir** (VDSQ-001046): con la caja abierta sale uno
   y entra el otro; con la caja cerrada, si es el mismo día, monto y medio, no
   cambia nada. La marca de débito o crédito se mantiene.
6. **Lo que se paga antes del día de llegada** ya está en `pagado_antes`: se
   muestra, y no se resta otra vez de lo que falta. Al revés, la transferencia
   que ya suma por la caja no se agrega a `pagado_antes` cuando el conector
   lee la reserva (`transferenciaEnLaCaja`).

**Si Aloha no contesta**, el aviso queda guardado y se reintenta al abrir
«Cabañas» o la caja, al cerrarla (espera a lo más 8 segundos) y cada cinco
minutos, por 30 días. La pantalla dice «Hay N pagos de Aloha que todavía no se
pueden leer» y se puede seguir cobrando a mano.

**En pantalla.** «Débito · Crédito» en «Movimientos de tu turno» y en la
ventana de la cabaña (`DebitoOCredito`); pedir la boleta con uno de los dos
marca las tarjetas de esa reserva. Lo de Aloha no se quita en Eventia: se anula
en Aloha. Al abrir la caja se avisa el efectivo que entró con la caja cerrada,
para no sumarlo al sencillo. Al cerrar, las tarjetas sin marcar, sin frenar. En
los cierres, «Por decidir» en la lista y `PagosPorDecidir` arriba del detalle.

**Para prenderla:** la migración 288 **antes** de subir el motor, el conector
conectado (§7) y `ALOHA_PAGOS_DESDE` con fecha y hora (`2027-01-02T08:00:00-03:00`),
mejor con la caja cerrada. Lo recibido antes de esa hora no entra nunca. Sin la
variable, todo sigue como antes.

**No cubre todavía:** las devoluciones de verdad (`out` sin aviso de
anulación), los pagos en otra moneda y, si la reserva no se puede releer el día
antes de llegar, `pagado_antes` puede quedar atrasado.

**Dónde vive:** `aloha.service.ts` (`alPagar`), `conector/mcp.ts` (cada pago con
su `id` y su día), `entrada-automatica.{ts,service.ts,repository.ts}`,
`CajaService` y `ValidacionDelCierreService.decidirPago`. Pruebas:
`entrada-automatica.spec.ts`, `entrada-automatica-servicio.spec.ts`,
`caja-validar.spec.ts` y `PagosDeAloha.test.tsx`.
