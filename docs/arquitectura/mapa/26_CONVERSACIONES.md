# 26 · Comunicaciones (en el código, `conversaciones`)

> **Estado: verificado contra el código** al nacer (sprints 1 y 3a del doc 28, 21-12-2026; a cargo, notas, cliente, cierre, archivos y la respuesta sugerida, 22-12-2026; los filtros de la bandeja, lo que espera al equipo, enseñarle a BelIA y los avisos al equipo, 24-12-2026). En producción desde el 23-12-2026, con los canales privados para quien los conecta (doc 28 §28).

## 1. Qué es

La bandeja de los canales de afuera: los mensajes de Messenger e Instagram entran a Eventia y los responde una persona, con la respuesta que sugiere BelIA (§18). El plan completo es el [doc 28](../28_CONVERSACIONES_CON_BELIA.md). Módulo propio `conversaciones` (migración 256): solo Valle del Sol. Permiso por cargo `conversaciones`: de fábrica, recepción, vendedores y administrador.

## 2. Dónde vive

| Pieza | Archivo |
|---|---|
| La pantalla en tres columnas | `frontend/src/pages/conversaciones/ConversacionesPage.tsx`, `Chat.tsx` |
| Los filtros de la bandeja: estado, a cargo y canal (este, con más de un tipo de canal) en una fila | `frontend/src/components/selects/SelectorDeFiltro.tsx`. El número ámbar de «Estado» son los que tiene que atender una persona; se ve sin abrir la lista. La regla, en `api-rest/src/conversaciones/para-el-equipo.ts` (§43); en la lista, su etiqueta «Para …» vibra cada 5 segundos (§62) |
| Los avisos al WhatsApp del equipo (§46 y §56) | `frontend/src/pages/conversaciones/AvisosAlEquipo.tsx`; `api-rest/src/conversaciones/avisos/` (`textos.ts` los arma, `avisos-cron.service.ts` mira cada minuto). Tablas `avisos_al_equipo` y `avisos_enviados` (migración 271); uno por grupo, con las tinajas y las comidas en `avisos/en-la-casa.ts` (§56, migración 273); en la mañana y en la tarde (§59); a más de un teléfono con `telefonos_de_avisos` y `QuienesLosReciben.tsx` (§81, migraciones 280 y 281) |
| El correo como canal (§78) | `frontend/src/pages/conversaciones/{ConectarCorreo,CorreosAfuera,CorreoCompleto}.tsx`; `api-rest/src/conversaciones/correo/` (`filtro.ts` decide qué entra, `lector-de-correo.service.ts` lee, `correo-del-chat.service.ts` contesta, `carpeta.ts` dice a qué carpeta va al cerrar, `para-la-rutina.ts` es la puerta de la rutina de correo) y `simulado.ts` |
| «Nuevo chat» y los botones de arriba (§63) | `frontend/src/pages/conversaciones/NuevoChat.tsx`; `api-rest/src/conversaciones/nuevo-chat/` |
| El seguimiento de una cotización por WhatsApp (§90) | `frontend/src/components/{BotonDeWhatsapp,SeguimientoPorWhatsapp}.tsx`, `services/seguimientoPorWhatsapp.service.ts` y `hooks/useSeguimientoConIA.ts`; `api-rest/src/conversaciones/seguimiento/` (`reglas.ts` decide a cuál le toca) |
| «Revisar seguimientos» (§91) | `frontend/src/components/{RevisarSeguimientos,BotonDeSeguimiento}.tsx`, `components/seguimientos/`, `services/revisarSeguimientos.service.ts` y `hooks/useSeguimientoConIA.ts`; `api-rest/src/conversaciones/seguimiento/{reglas,revisar-seguimientos.service,revisar-seguimientos.controller}.ts`, `correo/hilo-al-chat.service.ts` y `quotations/envio-belia/seguimiento-con-belia.service.ts` (`escribir`, `enviarRevisado`) |
| Los chats dentro de la cotización (§98) | `frontend/src/pages/quotations/{ChatsDeLaCotizacion,ResumenDelChat,VincularChat}.tsx` y `services/chatsDeLaCotizacion.service.ts`; `api-rest/src/conversaciones/seguimiento/chats-de-la-cotizacion.{controller,service,repository}.ts` |
| Lo que queda si el cliente borra su último mensaje (§99) | `api-rest/src/conversaciones/lo-que-queda.ts`, lo usa `ConversacionesRepository.borrar`; el nombre en la lista, `frontend/src/pages/conversaciones/Responsable.tsx` |
| Enseñar a BelIA (§43) | `frontend/src/pages/conversaciones/EnsenarABelia.tsx` y la caja de `Sugerencia.tsx`; `api-rest/src/conversaciones/ensenar/`. Guarda en `cerebro_lecciones` (mapa 25). Solo lista lo que dura; lo de un cliente o de un día nace visto (§84) |
| Los canales y cómo se atiende cada uno | `frontend/src/pages/conversaciones/Canales.tsx`, `ConfigurarCanal.tsx`, `QuienAtiende.tsx`, `Responsable.tsx`; `api-rest/src/conversaciones/configurar-canal.ts`, `sola/quien-atiende.ts` |
| Escribir, posponer y las respuestas guardadas | `frontend/src/pages/conversaciones/CajaDeRespuesta.tsx`, `Posponer.tsx`, `Respuestas.tsx`, `Adjuntar.tsx` (el clip, §87), `PdfAdjunto.tsx`, `borradores.ts`; `api-rest/src/conversaciones/respuestas-guardadas.service.ts` (el PDF y cuáles usa BelIA, §41) |
| Quién atiende (BelIA o una persona), las notas internas y los emoticones | `frontend/src/pages/conversaciones/QuienAtiende.tsx`, `CajaDeNota.tsx`, `Emoticones.tsx` |
| La ficha: quién es, su historia y sus otros chats | `frontend/src/pages/conversaciones/Ficha.tsx`, `QuienEs.tsx`, `Historia.tsx`, `ProximaReserva.tsx`, `Cabanas.tsx`; `api-rest/src/conversaciones/cabanas-del-cliente.service.ts`; `api-rest/src/conversaciones/cliente-del-chat.service.ts`, con el saldo de `payments/saldos-de-eventos.service.ts` |
| Las fotos y archivos (a la vista, §66) | `frontend/src/pages/conversaciones/Archivo.tsx`; `api-rest/src/conversaciones/archivos.service.ts` |
| La respuesta que sugiere BelIA | `api-rest/src/conversaciones/sugerencias/` (`lo-que-sugiere.ts`: lo que se le pide y la red de precios; `sugerencias.service.ts`: cuándo piensa y qué se hizo con ella); `frontend/src/pages/conversaciones/Sugerencia.tsx`. Lo que sabe, `cerebro/empresas/valle-del-sol/COMO_SE_ATIENDE.md` |
| BelIA atiende sola y los ensayos (§26) | `api-rest/src/conversaciones/sola/` (`atiende-sola.service.ts`: los turnos; `ensayo.*`: hacer de cliente), `reservas/avisos.ts` (los textos fijos); `frontend/src/pages/conversaciones/CajaDelCliente.tsx` |
| El late check-out por link (§79) | `api-rest/src/conversaciones/reservas/late-checkout*.ts`; `frontend/src/pages/conversaciones/LateCheckout.tsx`, dentro de la tarjeta de la reserva. Tabla `late_checkouts_de_conversacion` (migración 279) |
| La cotización desde el chat (§32) | `api-rest/src/conversaciones/cotizaciones/` (`datos-del-evento.ts`: lo que se revisa; `cotizaciones-del-chat.service.ts`: crearla y mandarla; `avisos.ts`: el texto junto al PDF); `frontend/src/pages/conversaciones/Cotizacion.tsx`. Arma y revisa con las piezas de Cotizaciones |
| Las fotos, los PDF y las notas internas que lee Bela (doc 28 §89) | `api-rest/src/conversaciones/sugerencias/lo-que-adjuntaron.ts` |
| Lo que sale por un canal | `api-rest/src/conversaciones/salida.service.ts` (texto, foto o PDF, de una persona o de BelIA; qué archivo es, en `documento.ts`) |
| Los motivos de cierre | `api-rest/src/conversaciones/motivos.ts`; sus nombres, en `conversaciones.ts` de la pantalla |
| El número del menú | `frontend/src/layout/Sidebar.tsx` |
| La puerta de Meta | `api-rest/src/conversaciones/meta/meta.controller.ts` |
| Enviado, entregado y leído (§68) | `frontend/src/pages/conversaciones/Tickets.tsx`; `api-rest/src/conversaciones/meta/recibos.ts` (leer el aviso) y `recibos.ts` (anotarlo). Migración 275 |
| WhatsApp contestado en la bandeja de Meta: la marca sin texto (§102) | `api-rest/src/conversaciones/contestado-desde-meta.ts`; `salidasDeWhatsapp` en `meta/whatsapp.ts` lee el aviso |
| Leer un aviso y revisar su firma | `api-rest/src/conversaciones/meta/entrada.ts` |
| El anuncio que respondió el cliente, y el nombre en Messenger (§39) y en Instagram (§64) | `api-rest/src/conversaciones/meta/anuncio.ts`, `nombre-del-contacto.ts`, `meta.client.ts` (`nombreDe`) |
| Lo que Meta contesta sola: el saludo y los botones de un anuncio (§40), y de quién es lo que sale por Instagram (§69) | `api-rest/src/conversaciones/respuestas-automaticas.ts` |
| Hablar con Meta (y conectar una página con una llave que solo trae mensajes, §37) | `api-rest/src/conversaciones/meta/meta.client.ts` |
| Las reglas | `api-rest/src/conversaciones/conversaciones.service.ts` |
| La base | `api-rest/src/conversaciones/conversaciones.repository.ts` |

## 3. Las puertas

| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /conversaciones` | permiso `conversaciones` | La bandeja, cuántas esperan respuesta y los canales, sin su llave. `?vista=` abiertas, pospuestas, cerradas o todas; `?orden=` nuevas o antiguas; `?espera=equipo` («Por atender»); `?de=` todos, mias o sin_asignar |
| `GET /conversaciones/:id` | permiso `conversaciones` | El chat con sus últimos 200 mensajes, sus notas internas, el último cierre y quién más está respondiendo |
| `GET /conversaciones/:id/cliente` | permiso `conversaciones` | El cliente reconocido, sus últimas 40 cotizaciones con la gente y el saldo, y sus otros chats; sin reconocer, los parecidos |
| `GET /conversaciones/:id/cabanas` | permiso `conversaciones` | Sus reservas en Aloha por correo y teléfono exactos (doc 28 §36); null si la empresa no usa Aloha, 502 si no está conectada |
| `PATCH /conversaciones/:id/cliente` | permiso `conversaciones` | Confirma qué cliente es; con `null` se quita |
| `GET /conversaciones/:id/archivos/:mensaje/:cual` | permiso `conversaciones` | El enlace de un archivo, por unos minutos |
| `POST /conversaciones/:id/escribiendo` | permiso `conversaciones` | Avisa a los demás que se está respondiendo; vale 12 segundos |
| `GET /conversaciones/por-atender` | permiso `conversaciones` | Cuántos hay «Por atender» en los canales que ve: el número del menú |
| `GET /conversaciones/:id/equipo` | permiso `conversaciones` | A quiénes se les puede dejar: los que ven su canal |
| `PATCH /conversaciones/:id/asignar` | permiso `conversaciones` | Dejarlo a cargo de una persona; con `null`, de nadie |
| `POST /conversaciones/:id/notas` | permiso `conversaciones` | Una nota interna. No sale al cliente |
| `POST /conversaciones/:id/leida` | permiso `conversaciones` | Pone en cero lo sin leer |
| `POST /conversaciones/:id/responder` | permiso `conversaciones` | Manda un texto por el canal. Si Meta dice que no, queda guardado como «No salió» con su motivo |
| `POST /conversaciones/:id/sugerencia` | permiso `conversaciones` | La respuesta que sugiere BelIA al último mensaje del cliente; si no existe, la escribe (gasta IA). `lista`, `espera`, `nada`, `sin_cupo` o `no_pudo` |
| `PATCH /conversaciones/:id/sugerencia/:cual/descartar` | permiso `conversaciones` | La persona no la quiso |
| `POST /conversaciones/:id/reserva/:cual` | permisos `conversaciones` y `conversaciones_reservar` | Aprueba la reserva que dejó lista BelIA y la crea en Aloha (doc 28 §22) |
| `POST /conversaciones/:id/reserva/:cual/link` | permisos `conversaciones` y `conversaciones_reservar` | Crea en Aloha el link de pago por una noche (doc 28 §23) |
| `POST /conversaciones/:id/reserva/:cual/liberar` | permisos `conversaciones` y `conversaciones_reservar` | Anula el link de pago (`LinksDePagoClient`, `ALOHA_PAGOS_KEY`) y cancela en Aloha la reserva sin pago (doc 28 §23) |
| `PATCH /conversaciones/:id/reserva/:cual/descartar` | permiso `conversaciones` | Descarta la reserva preparada |
| `POST /conversaciones/:id/late-checkout/:cual/aceptar` | permisos `conversaciones` y `conversaciones_reservar` | Suma el cargo en Aloha, crea el link y lo manda; repetirlo hace solo lo que faltó (doc 28 §79) |
| `POST /conversaciones/:id/late-checkout/:cual/rechazar` | permisos `conversaciones` y `conversaciones_reservar` | Le avisa al cliente que ese día no se puede |
| `POST /conversaciones/:id/late-checkout/:cual/anular` | permisos `conversaciones` y `conversaciones_reservar` | Apaga el link; el cargo se quita a mano en Aloha |
| `POST /conversaciones/:id/cotizacion/:cual` | permiso `conversaciones`, y `cotizaciones` de ese tipo de cliente | Crea el cliente y la cotización armada con lo que juntó BelIA (gasta IA, hasta un minuto) |
| `POST /conversaciones/:id/cotizacion/:cual/enviar` | igual | Manda su PDF por el chat y la deja «Enviada» |
| `PATCH /conversaciones/:id/cotizacion/:cual/descartar` | igual | Descarta los datos, sin crear nada |
| `POST /conversaciones/ensayo` | súper administrador (`belia_ensenar`) | Abre un chat de ensayo que atiende BelIA sola. Crea el canal `prueba` si falta, solo para quien ensaya (§44) |
| `POST /conversaciones/ensayo/:id/mensaje` | súper administrador | Escribe como si fuera el cliente. Solo en un canal `prueba` |
| `POST /conversaciones/ensayo/:id/simular` | súper administrador | `pagar` o `vencer` una reserva simulada; `pagar_late`, su late check-out |
| `PATCH /conversaciones/:id/estado` | permiso `conversaciones` | Cerrar, con su motivo, o reabrir. `belia` se lo deja a ella y `persona` lo toma quien aprieta |
| `PATCH /conversaciones/:id/posponer` | permiso `conversaciones` | Sale de «Abiertas» hasta esa hora (90 días de tope); con `null` vuelve ahora |
| `GET /conversaciones/equipo` | permiso `conversaciones` | Quienes ven algún canal, para filtrar «A cargo» |
| `GET /conversaciones/nuevo` | permiso `conversaciones` | Desde qué números puede escribir primero (los canales con `escribe_primero`, migración 274) y las plantillas (§63) |
| `POST /conversaciones/nuevo` | permiso `conversaciones` | Manda una plantilla de WhatsApp, que se paga, y abre el chat. Con la ventana de 24 horas abierta no manda nada |
| `GET /conversaciones/avisos` | permiso `conversaciones_canales`, reservado al súper administrador | Quiénes reciben los avisos, cuáles y a qué hora (§46) |
| `GET /conversaciones/seguimientos` | permiso `conversaciones`, derecho `seguimiento_con_ia` | Las que tienen el próximo contacto vencido, anotado o calculado (doc 18 §13), repartidas en enviar, llamar y todavía no (§91, §92) |
| `POST /conversaciones/seguimientos/:id/escribir` | igual, y el tipo de cliente del cargo | Bela busca el hilo y escribe el correo; no toca ningún buzón (§91) |
| `POST /conversaciones/seguimientos/:id/correo` | igual, y el tipo de cliente del cargo | Manda el correo revisado en su hilo, lo anota y abre su chat (§91) |
| `POST /conversaciones/seguimientos/:id/whatsapp` | igual, y el tipo de cliente del cargo | Manda el WhatsApp si de verdad le toca (§91) |
| `GET /conversaciones/de-la-cotizacion/:id` | permiso `conversaciones`, y el tipo de cliente del cargo | Los chats del cliente de una cotización, en los canales que ve (§98) |
| `GET /conversaciones/de-la-cotizacion/:id/buscar` | igual | Busca un chat por nombre, correo, asunto o teléfono (§98) |
| `POST /conversaciones/de-la-cotizacion/:id/vincular` | igual | Une el chat al cliente, si no es de otro (§98) |
| `POST /conversaciones/seguimiento/revisar` | permiso `conversaciones` | Los que WhatsApp aceptó y no entregó vuelven a pedir contacto (§90) |
| `GET /conversaciones/seguimiento/:id` | permiso `conversaciones`, y el tipo de cliente del cargo | Cómo saldría: desde qué número, a quién, el texto y si ya se le escribió (§90) |
| `POST /conversaciones/seguimiento/:id` | permiso `conversaciones`, y el tipo de cliente del cargo | Lo manda, lo anota en la bitácora y deja el chat a Bela si ella atiende ese número (§90) |
| `GET /conversaciones/correo/buzones` | administrador, `conversaciones_canales` | Los buzones que se pueden conectar, y si su llave está en el servidor (§78) |
| `POST /conversaciones/correo/conectar` | administrador, `conversaciones_canales` | Conecta un buzón de la lista; parte privado y con Bela sugiriendo. Uno personal queda para su dueño |
| `POST /conversaciones/correo/desconectar` | administrador, `conversaciones_canales` | Desconecta un buzón: es la única vía para uno personal, que quien lo conectó no ve |
| `GET /conversaciones/correo/canales/:id/afuera` | administrador, `conversaciones_canales` | Los correos de 7 días que el filtro dejó en el buzón, con el motivo (`correos_revisados`, migración 278) |
| `GET /robot/correo` | llave `x-robot-key` (la del robot de OC) | Qué hilos ya tienen chat y los correos dudosos del último día, sin el texto de ninguno (§78) |
| `GET /conversaciones/correo/chats/:id/mensajes/:mensaje` | permiso `conversaciones` | «Ver correo completo»: se pide al buzón cada vez, no se guarda |
| `GET /conversaciones/avisos` | permiso `conversaciones_canales`, reservado al súper administrador | A qué teléfono van los avisos, cuáles y a qué hora (§46) |
| `PUT /conversaciones/avisos` | permiso `conversaciones_canales`, reservado al súper administrador | Guardarlo |
| `POST /conversaciones/avisos/telefonos` | permiso `conversaciones_canales`, reservado al súper administrador | Suma a otra persona que los recibe (§81) |
| `DELETE /conversaciones/avisos/telefonos/:id` | permiso `conversaciones_canales`, reservado al súper administrador | La quita |
| `GET /conversaciones/avisos/muestra` | permiso `conversaciones_canales`, reservado al súper administrador | Los tres textos como saldrían ahora, sin mandarlos |
| `POST /conversaciones/avisos/ahora` | permiso `conversaciones_canales`, reservado al súper administrador | Mandarlos ahora |
| `GET /conversaciones/ensenar` | permiso `belia_ensenar`, reservado al súper administrador | Las reglas para los clientes y lo que no supo (§43) |
| `POST /conversaciones/ensenar` | permiso `belia_ensenar`, reservado al súper administrador | Una regla nueva, desde cero o desde una pregunta |
| `PATCH /conversaciones/ensenar/:id` | permiso `belia_ensenar`, reservado al súper administrador | Cambiarla: la anterior queda olvidada |
| `DELETE /conversaciones/ensenar/:id` | permiso `belia_ensenar`, reservado al súper administrador | Olvidarla |
| `DELETE /conversaciones/ensenar/preguntas/:id` | permiso `belia_ensenar`, reservado al súper administrador | Descartar una pregunta |
| `POST /conversaciones/ensenar/chats/:chat/:sugerencia` | permiso `belia_ensenar`, reservado al súper administrador | Reescribir la sugerencia con el dato que faltaba, guardándolo o no |
| `GET /conversaciones/respuestas` | permiso `conversaciones` | Las respuestas guardadas del equipo, con su PDF |
| `POST /conversaciones/respuestas` | permiso `conversaciones` | Guardar una nueva |
| `PATCH /conversaciones/respuestas/:id` | permiso `conversaciones` | Cambiar una; las que usa BelIA, solo el administrador |
| `DELETE /conversaciones/respuestas/:id` | permiso `conversaciones` | Eliminar una |
| `POST /conversaciones/canales` | permiso `conversaciones_canales`, reservado al súper administrador | Conecta la página con la llave de Messenger, o su Instagram con la del usuario del sistema, que no toca Facebook (§60, `meta/activar-avisos.ts`) |
| `POST /conversaciones/canales/whatsapp` | permiso `conversaciones_canales`, reservado al súper administrador | Conecta un número de WhatsApp de la API oficial, sin sacarlo de donde está (doc 28 §27) |
| `PATCH /conversaciones/canales/:id` | permiso `conversaciones_canales`, reservado al súper administrador | Nombre y cómo atiende BelIA en ese canal (doc 28 §31) |
| `DELETE /conversaciones/canales/:id` | permiso `conversaciones_canales`, reservado al súper administrador | Desconecta y borra la llave; los chats quedan |
| `GET /conversaciones/meta` | pública | Meta comprueba la dirección con `META_VERIFY_TOKEN` |
| `POST /conversaciones/meta` | pública, con firma | Los avisos de Meta |

## 4. Las tablas (migraciones 256 a 261)

`canales_de_conversacion`, `conversaciones` y `mensajes_de_conversacion`. Lo que llega se guarda con la función `recibir_mensaje_de_conversacion`, que pone al día la conversación en el mismo paso. La 257 agrega `conversaciones.pospuesta_hasta` y `respuestas_guardadas`; la 258, `canales_de_conversacion.solo_para`; la 259, `conversaciones.asignada_a` y `asignada_nombre`, y la tabla `notas_de_conversacion`; la 260, `conversaciones.client_id` y `escribe_*`, y la tabla `cierres_de_conversacion`; la 261, `sugerencias_de_conversacion` y la función `gasto_de_ia`; la 262, `reservas_de_conversacion`; la 263 le agrega el link (`link_*`), `pagado` y los estados `confirmada` y `liberada`; la 265, `belia`, `cuando` y `reserva_sola` en el canal y el estado `nueva` del chat; la 267, `conversaciones.vuelve_a` y `sugerencias_de_conversacion.puede_seguir`; la 268, `pdf`, `belia` y `cuando` en `respuestas_guardadas`, y `sugerencias_de_conversacion.respuesta_id`; la 269, `conversaciones.espera_equipo_en`, `sugerencias_de_conversacion.no_supo_visto_en` y la tarea `atender` de `cerebro_lecciones`.

## 5. Variables del motor

`META_APP_SECRET` (firma los avisos y cifra las llaves), `META_VERIFY_TOKEN` y `META_APP_ID` (reconoce el eco de lo que mandó Eventia). Sin la primera, la puerta responde 503. De la sugerencia: `MODELO_ATENDER` (de fábrica, Sonnet) y `TOPE_ATENDER_USD` (50 al mes por empresa, aparte del cupo de la ventanilla). De la reserva: `ALOHA_RESERVAS` (`si` la prende; apagada, la tarjeta se ve pero no reserva, no cobra ni libera cabañas). `BELIA_SOLA` ya no se usa (doc 28 §31).

## 6. Reglas

- **Quién ve cada canal** (doc 28 §14 y §61): por cargo, en Permisos por cargo; el súper administrador, todos. Toda puerta de un chat pasa por `exigir`, y la bandeja filtra por `canalesDe`: **una puerta nueva también**. Un canal que la persona no ve responde «no existe».
- Sin firma válida no se guarda nada.
- **WhatsApp** (doc 28 §27, `meta/whatsapp.ts`, migración 264): el contacto es su teléfono, o un id si lo oculta. **Nunca se llama a `/register`**: el número ya está registrado y lo usa Aloha. Los archivos se piden con la llave y su id dura 7 días. Un mensaje aceptado puede fallar después: vuelve a «Por atender».
- El mismo mensaje puede llegar varias veces y en desorden: se guarda una vez y lo viejo no pisa lo último.
- Todos los canales mandan PDF y cotizan, también Instagram (doc 28 §57). Un texto de más de 1.000 bytes sale por Instagram en varias partes (`meta/en-partes.ts`).
- Lo que el equipo escribe en Business Suite o en Instagram entra como «Desde Meta» y deja el chat leído.
- Un cliente que vuelve a escribir reabre un chat cerrado. Si borra un mensaje, aquí también se borra.
- **«Por atender»** es una sola lista desde el 26-12-2026 (doc 28 §88, `para-el-equipo.ts`): lo derivado a una persona que nadie ha contestado, lo que escribió el cliente donde no contesta Bela y lo de Bela si lleva más de 5 minutos callada. Abierto y sin posponer; leerlo no lo saca de ahí. El número del menú es el mismo.
- Un chat pospuesto vuelve a su hora como «Recordatorio», arriba, o antes si el cliente escribe. Responder o cerrar quita el recordatorio.
- **A cargo** (doc 28 §15; el filtro «BelIA», §43, son los que ella contesta sola ahora): quien responde primero un chat libre queda a cargo, solo si el mensaje salió. Responder el de otro no se lo quita. Estar a cargo no limita: el chat lo sigue viendo y respondiendo todo el que ve el canal.
- **Las notas internas van en su propia tabla**, no entre los mensajes: ninguna salida las manda. Bela las lee para no perder el hilo, y el motor frena la respuesta que las copia (doc 28 §89). No cambian el último mensaje ni el «Por atender».
- **El cliente lo confirma una persona** (doc 28 §16): Eventia solo sugiere, nunca enlaza sola.
- **La plata del cliente** se ve con el permiso `cotizaciones` y si el cargo trabaja ese tipo de cliente (`AlcanceDeRecepcion`). Los otros chats, solo de los canales que ve.
- **Los archivos** se copian al depósito privado apenas llegan, solo desde servidores de Meta y hasta 25 MB. La ruta no sale del motor: se abren por su puerta, que revisa el canal. Si el cliente borra el mensaje, se borra la copia.
- Un cierre es una fila en `cierres_de_conversacion`: un chat que se reabre y se cierra de nuevo cuenta dos veces.
- **BelIA ofrece antes de preguntar** (doc 28 §30): `consultar_cabanas` funciona sin saber cuántos son (tamaños que quedan, sin valor) y, si no queda, `EstadiasDeAlohaService` trae hasta 2 fechas vecinas.
- **Quién contesta lo dice `atiendeBelia`** (doc 28 §31, `sola/quien-atiende.ts`), y nadie más lo decide: un chat `nueva` sigue lo que diga su canal; `belia` y `persona` son la decisión sobre ese chat. Contestar (también desde el teléfono), tomarlo o asignarlo lo deja en `persona`.
- **Un solo responsable por chat** (doc 28 §97): lo que espera a una persona (`espera_equipo_en`) es de ella de 9:00 a 19:00 y de Bela de noche. `atiendeBelia` dice si contesta; `loLlevaBelia`, de quién se ve, y `filtroDeBelia` es la misma regla en la base: **las tres cambian juntas**.
- **BelIA retoma lo que pasó, solo de noche** (doc 28 §33 y §97, `puedeRetomar`): al llegar un mensaje (`alLlegar`), si dejó `vuelve_a` (tomarlo o asignarlo a mano lo borra) y lo último que salió es de ella. Una razón nueva para pasar el chat decide si se puede retomar en `pasar(…, retoma)`; por defecto, no.
- **Bela retoma lo de una persona tras 24 horas calladas** (doc 28 §103, `volvioTrasElSilencio` y `SigueLaPersona`): se mira en `alLlegar`, antes de `recibir`. Un reclamo, algo que se le debe, una empresa o una duda de la IA lo dejan con la persona, también si el chat se cerró solo y se reabrió. No aplica por correo.
- **Prometer no es contestar** (doc 28 §104, `promete.ts`): si una persona escribe «un ejecutivo la atiende» o «recepción te confirma», `SalidaDelChat` no borra `espera_equipo_en` y el chat sigue en «Por atender». Lo mismo con lo que se contesta desde el teléfono.
- **El recordatorio pide solo lo que falta** (§104, `recordatorio` en `cierre/que-toca.ts`): el tema es el último del que se habló y lo que se pide, lo que preguntaba nuestro último mensaje. Textos fijos.
- **Bela pasa el chat a una persona, nunca «al equipo»** (doc 28 §83, migración 283): `pasar` y `alLlegar` lo dejan a cargo de `pasa_a` del canal (Recepción) con `sola/a-quien-pasa.ts`. Estar a cargo por esa vía la frena de día (§97); tomarlo, asignarlo o contestar, sí. **Un camino nuevo que deje un chat esperando también tiene que asignarlo.**
- **El orden de los mensajes lo da `en-orden.ts`** (§83), no la hora sola: la del cliente la pone Meta, en segundos cerrados.
- **A una empresa o institución no la atiende BelIA** (`sugerencias.service.ts`, `es_empresa`): pasa siempre a una persona, sin importar el tamaño y aunque la IA quiera seguir. Si Bela respondía sola, queda a cargo de quien diga el canal (`empresas_a`, migración 277; `sola/a-quien-pasa.ts`, doc 28 §75), igual que una cotización sobre el monto grande.
- **Reservar sola** exige `reserva_sola` en el canal y, fuera de un ensayo, `ALOHA_RESERVAS`. En un ensayo la reserva y el link son simulados (sin `aloha_reserva_id`, `esSimulada`) y nada se escribe en Aloha; la cotización y su cliente no se crean fuera del laboratorio (`soloEnsaya`, §44). En los demás chats la sugerencia no sale sola (§18). Lee la conversación, lo escrito para clientes y, con `consultar_cabanas` (§20, `EstadiasDeAlohaService`, solo lectura), la disponibilidad y el valor que da Aloha en las tarifas directas de la casa, por el conector (§21); sin conectar, solo la disponibilidad. De reservas y pagos ve solo los de ese chat, recién mirados en Aloha (§24, `reservas/para-belia.ts`); si la reserva cambia, la sugerencia se rehace. No ve notas, cotizaciones ni otros chats.
- **Cotizar un evento** (doc 28 §32, migración 266, `cotizaciones_de_conversacion`): `preparar_cotizacion` solo guarda datos. Sale sola únicamente con `cotiza_sola` en el canal y `por_revisar` vacío; toda razón nueva para que la mire una persona se agrega en `armar`. El estado se toma antes de crear y antes de mandar (`pasar`): dos a la vez no la duplican. La X de la tarjeta (`descartar`, §93) la saca del chat: queda `enviada` si ya salió por otra vía (`yaSalio`) o `descartada` si no. En un canal `prueba` no se marca «Enviada», porque eso parte los correos de seguimiento.
- **El pago lo dice Aloha** (doc 28 §23): el aviso de Aloha hace mirar la reserva en el momento (`alAvisar`, §48) y `PagoDeLaReservaService.revisar`, cada 5 minutos, queda de respaldo. El pago se le confirma al cliente siempre, también si el chat lo lleva una persona (`confirmarPago`). Al cumplirse el plazo sin pago (§35) avisa en el chat. Liberar lo aprueba una persona (`liberar`): la llave de sistema no cancela lo que no creó.
- **La reserva la aprueba una persona** (doc 28 §22): `preparar_reserva` solo guarda la tarjeta, con datos que el cliente escribió y un total que ya vio. `ReservasDelChatService.reservar` es la única puerta que escribe en Aloha; toma la fila (`preparada` → `creando`) antes de llamar, para no reservar dos veces.
- Se escribe una por mensaje del cliente, al abrir el chat y tras 10 segundos de silencio. Un monto o un enlace que no está en lo aprobado, ni lo dio Aloha en esa consulta, sale con aviso y sin «Enviar así».
- La pantalla muestra antes de que el motor confirme (`frontend/src/pages/conversaciones/alInstante.ts`). Si algo no resulta, lo repone: lo que no salió vuelve a la caja.
- Lo escrito a medias vive en la pestaña de quien lo escribió, no en la base.
- **¿Hay lugar?** (doc 28 §52, `cotizaciones/hay-lugar.service.ts`): cruza la fecha del grupo con los eventos aceptados (`ChoquesDeFechaService.aceptadasEn`) y el cupo de Aloha (`EstadiasDeAlohaService.cupoDelGrupo`). Se mira al conversar, al dejar los datos y al mandar; sin lugar, `enviar` se niega. Con «Cotizar eventos» apagado, BelIA no crea la cotización.
- **La respuesta mueve el seguimiento** (doc 28 §92, `seguimiento/lo-que-contesto*.ts`): `LoQueContestoService` lee cada hora con Haiku lo que contestaron quienes tienen una cotización viva y anota el próximo contacto en su bitácora; solo cuenta lo que dijo después de recibirla (`conversacionMarcada`, §94). Por dónde sale el siguiente lo decide `repartir` (`seguimiento/reglas.ts`), y cuándo, `quotations/seguimiento/proximo.ts` (doc 18 §13).
- **El cierre solo** (doc 28 §51, `cierre/que-toca.ts`, migración 272): `CierraSolaService` mira cada 5 minutos los canales con `cierra_sola`. Toda razón nueva para no cerrar un chat se agrega en `queToca`. La bandeja y `una` leen la vista `bandeja_de_conversaciones`, que trae las etiquetas: **una columna nueva de `conversaciones` obliga a recrear la vista**. Los tipos viven en `tipos.ts`.
- **La noche suelta del fin de semana** (doc 28 §95): el viernes o el sábado se venden por una noche solo si la otra tiene menos libres de esa cabaña (`nocheSuelta` en `aloha/estadias.service.ts`). El 31 de diciembre, nunca.
- **El valor por noche y «sigue libre»** (doc 28 §85, migración 284): `por_noche` viene de Aloha solo si todas las noches valen igual; nadie lo divide. El recordatorio nombra la cabaña, con su total de solo desayuno (§96), solo si `SigueLibreService` la ve libre en ese momento; con cualquier duda, el texto de siempre.
- **Repetir un precio** (doc 28 §100, `preciosQueYaDio` en `sugerencias/lo-que-sugiere.ts`): el control de montos deja pasar lo que Bela ya dio en ese chat hace menos de 24 horas. Lo que dio una persona, no.
- **Cuándo Bela reserva sola** (doc 28 §101, `contestar` y `recienPedida` en `sola/atiende-sola.service.ts`): con los datos completos y el interruptor prendido, aunque además pase el chat. Una que quedó lista antes de nuestro último mensaje, no.
- El canal `prueba` no sale a ninguna parte: es para ensayar en el laboratorio y se crea a mano en la base.

## 7. Lo que falta

- Mandar varios archivos en un solo mensaje, audios, videos o documentos de Word (doc 28 §87: va una foto o un PDF).
- Un archivo que no se alcanzó a copiar se reintenta al abrir el chat, una vez por cada arranque del motor. Si el enlace de Meta ya venció, se perdió.
- La pantalla pregunta cada 5 y 10 segundos; en vivo, sprint 3.

## 8. Zonas de riesgo

1. **Cambiar `META_APP_SECRET` deja ilegibles las llaves guardadas**: hay que volver a conectar los canales.
2. **Si la puerta falla una hora seguida, Meta deja de avisar** y hay que volver a conectar la página. Lo que se escribió entremedio no llega solo.
3. **La firma se revisa sobre el cuerpo crudo** (`rawBody` en `main.ts`): reinterpretar el JSON la rompe con la primera tilde.
4. **Reservar escribe en el Aloha de verdad, también desde el laboratorio**: bloquea la cabaña y le escribe al huésped. Con `por_revisar` no se reintenta: puede haber quedado creada.
5. **El eco** (en WhatsApp, `smb_message_echoes` y `message_echoes`, doc 28 §29): si se deja de reconocer, un mensaje propio se vería repetido y, con BelIA, podría contestarse a sí misma.
