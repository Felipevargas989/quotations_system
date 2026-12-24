# Mapa: BelIA, la asistente con IA (la ventanilla de chat)

> **Estado: escrito al construir** (rama `feature/evia-asistente`, 03-11-2026), verificado contra ese código; la cara de Bela entró la misma noche y la fase 2 (las propuestas con «Sí, aplicar» y lo que hay que comprar) esa misma noche, ya tarde. El plan y las decisiones de Felipe viven en `docs/arquitectura/20_EVIA_LA_IA_DE_EVENTIA.md`, que manda sobre este mapa. Fase 1 en el laboratorio desde el 03-11; la fase 2, con la migración 181, en el laboratorio desde el 03-11 en la noche, probada en la pantalla (doc 20, estado). **En producción desde el 04-11-2026** (PR #288, main `cc03e22d`, vitrina 6aeaa85b; migraciones 180 y 181 en las dos bases). La firma «BelIA» con su carita en la bitácora (04-11, verificada contra el código al escribirla), la conversación guardada por persona y BelIA para recepción (doc 20 §13, migración 182; 04-11, escritas con el código), en producción desde la tarde del 04-11 (migración 182 en las dos bases). Las mejoras del 04-11 en la tarde (doc 20 §14: la «×» que guarda, clientes sin tildes y de a varios, fichas al día, personas del evento y descuento con tope), escritas con el código, en producción desde ese mismo día. BelIA para todas las empresas, con su cupo (migración 183), y su firma en todo lo que escribe la IA de Eventia (doc 20 §15 y §16), en producción desde la tarde del 04-11. El cerebro común (doc 20 §15, etapa 2: `api-rest/src/cerebro/`), escrito con el código, en producción desde la tarde del 04-11. Las mejoras del 04-11 en la noche (doc 20 §17), escritas con el código: la tanda A (el cliente abierto y el micrófono) la B (la fecha y el seguimiento desde el chat) y la C (lo que aprende de las correcciones), y la 6 (el cerebro común en Oportunidades), en producción desde la noche del 04-11, con la migración 185 en las dos bases. Parte del atlas de docs/arquitectura/mapa; el índice es 00_MAPA_DEL_SISTEMA.md. Actualizado el 10-11-2026 (doc 20 §18): «Respóndele a este cliente» (sprint 3), `ultimo_correo` y el seguimiento a pedido (sprint 2); la guía de la casa (`GET`/`PUT /guia-de-la-casa`, migración 202) y BelIA que muestra de las cotizaciones lo mismo que la pantalla. Actualizado el 08-12-2026 (doc 20 §26): la tarjeta roja de un envío frenado por la revisión antes del envío y «Revisado, sale igual», en producción desde el 08-12-2026 (PR #487). Actualizado el 10-12-2026 (doc 20 §28, rama `fix/belia-hilo-del-cliente`, sin fusionar): `proponer_envio_de_respuesta` con `en_el_hilo`, el último hilo con el cliente cuando no hay el de la cotización.

## 1. Qué hace

BelIA es una ventanilla de chat abajo a la derecha de todas las pantallas. Conversa con Claude (Opus 5.5), que usa veinticinco herramientas, cada una con el cargo de su pantalla. La respuesta llega en vivo: el texto aparece mientras BelIA lo escribe.

**Dieciséis consultan:**
- **Quien vende:** `buscar_cotizaciones`, `ver_cotizacion` (cada servicio con su id), `calendario`, `seguimientos_pendientes`, `avisos_de_hoy` (lo que vence hoy, los requerimientos nuevos, los topes de calendario y, para operaciones, los comprobantes del portal), `buscar_en_catalogo` (varios `textos` a la vez, con sus ids) y `buscar_clientes` (con su id; desde el 04-11 busca como el buscador de la casa, sin tildes y por palabras en cualquier orden, en el nombre y el contacto, y varios clientes a la vez en `textos`).
- **Operaciones para arriba:** `pagos_del_evento` y `cobranza` (derecho `post_venta`); `insumos`, `lo_que_hay_que_comprar`, `proveedores` y `mobiliario` (derecho `logistica`).
- **Las facturas de un evento (doc 20 §21, 01-12-2026):** `facturas_del_evento`, de operaciones para arriba con «Facturar eventos» o «Documentos y reporte» y el derecho `facturacion`. Lee `documentos_tributarios` por `FacturasDelEventoService` (`facturacion/facturas/facturas-del-evento.service.ts`), con la cadena de anulaciones de «Por facturar». Y `proponer_seguimiento` con `instruccion` y `adjuntar_facturas` cuelga del borrador el PDF de las facturas vigentes (`quotations/seguimiento/adjuntos-del-borrador.ts`); el borrador no se envía solo.
- **Solo administración:** `personal` (derecho `personal`). Nunca trae RUT, cuentas ni montos.
- **Los clientes mal clasificados (doc 21 §6, 05-11):** un cliente de un tipo particular con nombre de institución (un club, una fundación, un colegio, una municipalidad…) o, con nombre de colegio y correo personal, un apoderado que cotiza un paseo de curso (el cliente es la persona). `avisos_de_hoy` los suma a quien vende para arriba (`clientes_que_revisar`) y la ficha del cliente abierto avisa del suyo; `proponer_cambio_de_cliente` arma la tarjeta para cambiarle el tipo o el nombre (`herramientas/mal-clasificados.ts` y `propuestas/cambio-de-cliente.ts`). Recepción no la tiene.
- **Lo aprendido (doc 20 §17):** `lecciones`, las aprobadas y las que esperan al súper administrador, con su id, para qué valen y quién las propuso (quien vende para arriba). A él, `avisos_de_hoy` le suma las que esperan (`lecciones_por_aprobar`).
- **Recepción (doc 20 §13, 04-11):** `calendario`, `buscar_cotizaciones`, `ver_cotizacion`, `buscar_clientes` y `avisos_de_hoy`, **sin plata**: sin el total, el valor por persona, los servicios, las observaciones, el comentario interno ni el enlace a la ficha. La bitácora sí, como contexto. Todo lo que le llega pasa además por `sinMontos` (`herramientas/recepcion.ts`).
- **Recepción y los particulares (doc 21, 04-11):** lo de un cliente particular le llega completo (la plata, los servicios y el enlace a su ficha), con la marca `trabaja: true` (antes `particular`; desde el doc 22 §9, para todo cargo con un tipo de cliente apagado). Suma `seguimientos_pendientes` (solo los de sus particulares), `buscar_en_catalogo` (que no es plata de un cliente: `plataLibre`), `proponer_cambio_de_servicios`, `proponer_nota` y `proponer_seguimiento`, sin descuento (su tope es 0 %). Lo que puede lo revisa `propuestas/de-recepcion.ts`, al proponer y otra vez al aplicar.

**Nueve proponen, y ninguna escribe (fase 2; las de lecciones, doc 20 §17; los envíos, §19, §20 y §22):**
- `proponer_cambio_de_servicios`: agregar o quitar servicios del catálogo en una casilla, cambiar sus personas, poner una casilla entera (así se arma una minuta) o sacarla, y poner o sacar fijos. Desde el 04-11 (doc 20 §14), también las personas del evento (`personas_del_evento`, solo en las no aceptadas) y el descuento (`descuento`, el que pida la persona, con el tope de su cargo), en `propuestas/cabecera.ts`; y desde el §17, la fecha del evento (`fecha_del_evento`, solo en las no aceptadas): se mueve el evento entero (`conFechaNueva`), con aviso si choca con un aceptado (`checkConflictsWithExistingQuotations`) o si trae ítems de temporada (`deTemporada`). La revisión de la cabecera (`revisarCabecera`) salió de `PropuestasService` a `cabecera.ts` ese día;
- `proponer_nota`: una nota en la bitácora;
- `proponer_seguimiento` (doc 20 §17, migración 185): «Prepárame el seguimiento de la 600». La tarjeta sale solo si la cotización entra al seguimiento por correo (`porQueNoEntra`, la regla de «✉ Generar seguimiento»); con «Sí, dejar el borrador», `SeguimientoDesdeElChat.dejar` corre `SeguimientoConIAService.generar` con la sesión de quien lo pidió: el borrador en el hilo, nunca se envía, y la nota «BelIA · A pedido de …» la escribe ese servicio. No se deshace. Solo quien vende para arriba, con el derecho `seguimiento_con_ia`;
- `proponer_leccion` (doc 20 §17, migración 185): cuando la persona corrige a BelIA en cómo trabaja la casa, o explica por qué dijo «No» a una tarjeta. La tarjeta lleva el texto, para qué vale (todas, armar, escribir o conversar) y de qué salió; con «Sí, anotar», `LeccionesDesdeElChat.anotar` la guarda en `cerebro_lecciones`: del súper administrador (`belia_ensenar`, doc 28 §43), aprobada al tiro; de otra persona, esperando. La misma lección no se anota dos veces (sin tildes ni mayúsculas). Quien vende para arriba;
- `proponer_decision_de_leccion`: aprobar o descartar una que espera, u olvidar una aprobada (nada se borra). Solo el súper administrador, y el «Sí» la mueve solo si sigue como estaba;
- `proponer_cotizacion_nueva` («Crear evento»): una cotización nueva con sus servicios, o un requerimiento sin ellos, para un cliente que existe o uno nuevo. Recepción crea requerimientos para cualquier cliente y, desde el doc 21, cotizaciones con servicios para los particulares (`LoQuePuedeRecepcion`, al proponer y otra vez al crear).

- `proponer_envio_de_cotizaciones` (doc 20 §19, 27-11-2026, migración 217): «envía las solicitadas». Prepara cada correo con `EnvioConBeliaService` (`quotations/envio-belia/`): el hilo en contacto@, la IA, la tabla verde, la firma del complejo (doc 20 §25: una sola para contacto@, reservas@ y recepcion@, `firma-del-complejo.ts`), y lo deja listo en Outlook; una tarjeta `envio` por cotización con el correo completo. Con «Sí, enviar» (o «Enviar todas» en la ventanilla, `useBelia.enviarTodas`) adjunta el PDF, lo envía, anota el envío con lo hablado y la pasa a Enviada (`EnvioCotizacionService.marcarEnviada`). Con «No», bota el borrador. En el laboratorio va al buzón de ensayo. Con la de seguimientos (abajo), son las dos que terminan en un correo al cliente.
- `proponer_envio_de_seguimientos` (doc 20 §20, 28-11-2026, sin migración): «envía los seguimientos». Prepara cada uno con `SeguimientoConBeliaService` (`quotations/envio-belia/seguimiento-con-belia.service.ts`): las que requieren seguimiento (la regla del tablero), sin las de llamada o WhatsApp; el hilo SOLO en contacto@ (si no está ahí, correo nuevo desde contacto@); la IA con las reglas de «✉ Generar seguimiento» y la nota de lo hablado; listo con la firma de contacto@. La misma tarjeta `envio`, con `clase: 'seguimiento'`. Con «Sí, enviar» lo envía y anota lo hablado y el próximo contacto (`proximoTrasElEnvio`); el estado no cambia.
- `proponer_envio_de_respuesta` (doc 20 §22, 01-12-2026, sin migración): «mándale las facturas a…», «escríbele que… y envíalo». Un correo a pedido de cualquier estado, preparado por `RespuestaConBeliaService` (`quotations/envio-belia/respuesta-con-belia.service.ts`): el hilo SOLO en contacto@, la IA con lo que la persona pidió, la firma de contacto@. Con `adjuntar_facturas` (solo quien ve la facturación) lleva el PDF de las facturas vigentes. La misma tarjeta `envio`, con `clase: 'respuesta'` y su fila «Adjunto». Con «Sí, enviar» revisa de nuevo el permiso y que las facturas sean las mismas, cuelga los PDF, envía y lo anota. Con las dos de arriba, son las tres que terminan en un correo al cliente. Desde el doc 20 §23 (01-12-2026), el correo a pedido y los seguimientos salen del buzón de la casa donde está el hilo: desde un compartido (contacto@, reservas@, recepcion@) se envían; desde uno personal (felipe@, camila@) el «Sí» los deja como borrador para su dueño (`quotations/envio-belia/buzones.ts`). Desde el §24 (02-12-2026), el dueño de un buzón personal (quien entra a Eventia con ese correo) sí envía desde el suyo, los borradores personales llevan su firma, y la factura sin PDF guardado se le pide a facturacion.cl en el momento. Desde el §28 (10-12-2026): con `en_el_hilo` (solo si la persona dijo «en el hilo») y sin hilo de la cotización, va en el último hilo con el cliente (`decidirRespuesta` sobre los mensajes ya leídos; los avisos de Eventia no cuentan); la tarjeta lo avisa con el asunto y el buzón, o dice «No encontré un hilo con este cliente: va como correo nuevo.». Sin el pedido, igual que antes.

La persona ve la propuesta en una tarjeta y recién con su «Sí, aplicar» el motor la guarda, por la misma puerta del cotizador.

Las usan vendedor, operaciones y administración y, desde el 04-11, recepción (sin plata). ~~Solo en la empresa con el módulo propio `asistente`~~ Desde el 04-11 (doc 20 §16), en todas las empresas: el derecho `asistente` va en todos los planes (`DE_COTIZA`), con el cupo de cada empresa (`companies.tope_asistente_usd`, migración 183: US$ 10, y 100 Valle del Sol).

Las reglas que la sostienen (doc 20 §3):
- actúa con el cargo y la empresa de quien escribe, y desde el 05-11-2026 con sus permisos por cargo (doc 22): cada herramienta dice de qué sección es (`permiso` las que consultan, `dentroDe` las que proponen) y `herramientasPara` hace la misma cuenta que las puertas del motor. Apagarle Post-Venta a operaciones le saca `pagos_del_evento` y `cobranza`; de fábrica nada cambia (`auth/tests/permisos-de-fabrica.spec.ts`);
- solo tiene herramientas cerradas: las de consulta leen y las de cambio proponen;
- cada cifra sale de una herramienta;
- la plata la calcula Eventia.

Tiene cinco ánimos (doc 20 §8b): dormida, despierta, llama tu atención, enojada y celebra. Ver §5.

## 2. Pantallas y rutas de la app

| Pieza | Archivo | Qué hace | Quién |
|---|---|---|---|
| Botón y ventanilla | `frontend/src/components/belia/BeliaVentanilla.tsx`, montada en `layout/Layout.tsx` | El botón redondo con la burbuja de aviso o de enojo. Al pincharlo, el panel con el saludo, cuatro atajos, la conversación y el campo de texto. En el celular ocupa toda la pantalla. «—» y «×» la cierran y la conversación queda guardada; «Nueva conversación», abajo y con la pregunta de `ConfirmInline`, la borra también en Eventia (04-11: con la «×» que la borraba, Felipe perdió la suya al cerrar). Recepción tiene sus propios atajos: «Fechas libres», «Requerimientos», «Crear requerimiento» y «Ayuda». El micrófono, al lado de «Enviar» (doc 20 §17, `useDictado.ts`): el dictado del navegador en español de Chile; lo dictado se suma a lo escrito y sale con «Enviar»; rojo mientras escucha; con la ventanilla cerrada deja de escuchar; sin dictado (Firefox), el botón no aparece | `ROLE_GROUPS.RECEPTION_AND_UP` (desde el 04-11; antes, vendedor y arriba) con el derecho `asistente` |
| Lo que sabe (el cerebro común) | `api-rest/src/cerebro/` (`cerebroPara`; doc 20 §15) | Lo de la casa y, en Valle del Sol, el complejo, cómo se arma y cómo se escribe: va después de `INSTRUCCIONES_FIJAS`, en la caché de una hora. Lo leen también «✨ Crear con IA» y «✉ Generar seguimiento», y desde el doc 20 §17 hay una tarea `postular` para Oportunidades (lo común y lo del complejo, sin las guías), y desde el doc 28 §17 (22-12-2026) la tarea `atender`, que usa la respuesta sugerida de Conversaciones (mapa 26), para responder a un cliente por chat: lo común y `COMO_SE_ATIENDE.md`, nunca lo del complejo ni la guía de la casa, que son del equipo. Al final, «Lo que aprendió BelIA»: las lecciones aprobadas de la empresa (doc 20 §17, `cerebro/lecciones.ts`), que `LeccionesService` deja en la memoria del motor al arrancar, cada 5 minutos y apenas una cambia; cada tarea lee las suyas y las de todas, y BelIA todas. Sin la base (o sin la 185), cada IA sigue con los archivos | — |
| El cerebro de la ventanilla | `components/belia/useBelia.ts` | La conversación, guardada en Eventia (`GET` al abrir la app y `PUT` medio segundo después de cada cambio, con `paraGuardar` de `belia.ts`), con sus tarjetas y lo que la persona hizo con cada una. Hasta que llega la guardada no guarda nada; si el motor contesta `reiniciada` (le cambiaron el cargo), parte de cero. El ánimo de fondo con `GET /asistente/estado` cada 5 minutos. El reloj de dormir, los avisos (máximo uno por hora, con `localStorage`) y el evento `belia:celebra`. `responder` manda el «Sí, aplicar», el «No» o el «Deshacer» | — |
| La tarjeta | `components/belia/PropuestaDeBelia.tsx` | Debajo de la respuesta: el antes y el después por día (las líneas largas plegadas), el total y la diferencia, las cuotas de una aceptada, los avisos en ámbar, «Sí, aplicar» en azul y «No». Ya aplicada, «Deshacer» (solo lo no vendido) | — |
| La cara | `components/belia/BeliaAvatar.tsx`, piezas en `public/belia/` | El dibujo de Bela (demo de GPT del 03-11) en seis piezas recortadas (cuerpo, orejas, ojos, boca) más párpados, cejas, boca cerrada, notebook y señales dibujados encima, con las poses de la demo. Sin animación corriendo: transiciones cortas entre poses, pestañeo cada 5 a 10 s y respirar dormida. Fondo azul, rojo si está enojada. En el laboratorio, `?belia=<ánimo>` la muestra en ese ánimo. Su carita chica de la bitácora es `public/belia/icono.png` (las mismas piezas, sin fondo, 128 px) | — |
| Lo que contesta | `components/belia/RespuestaDeBelia.tsx` y `belia.ts` | Un markdown chico armado con elementos de React (párrafos, listas, tablas, negritas y enlaces). Solo se enlazan rutas que empiezan con «/». Una tabla pegada a un párrafo, sin línea en blanco, se separa antes de leer los bloques (`separarTablas`, 04-11: así llegó la primera respuesta en producción) | — |

## 3. Endpoints del motor

| Ruta | Controller | Service | Llamador | Cargo y derecho |
|---|---|---|---|---|
| `POST /asistente/mensajes` | `AsistenteController.responder` | `AsistenteService.responder` | `preguntarABelia` (la ventanilla ya no la usa; queda como puerta sin vivo) | `RECEPTION_AND_UP` (recepción desde el 04-11; sus herramientas, sin plata); derecho `asistente`; `@Throttle` 20 por minuto |
| `POST /asistente/mensajes/en-vivo` | `AsistenteController.enVivo` | `AsistenteService.responder` con `alEscribir` (`messages.stream`) | `preguntarABeliaEnVivo` ← `useBelia.enviar` | Igual. Responde `text/event-stream`: `texto`, `herramientas`, `fin` (la respuesta completa) o `error`. Lo que se rechaza antes de empezar (tope, cargo, derecho) responde con su código de siempre |
| `GET /asistente/estado` | `AsistenteController.estado` | `AsistenteService.estado` | `estadoDeBelia` ← `useBelia` (React Query `["belia","estado"]`, cada 5 min) | `RECEPTION_AND_UP`; derecho `asistente`. No llama a la IA. A recepción solo le cuenta los requerimientos de hoy |
| `GET /asistente/conversacion` | `AsistenteController.leerConversacion` | `ConversacionService.leer` | `leerConversacion` ← `useBelia` (al abrir la app y si cambia el cargo) | `RECEPTION_AND_UP`; derecho `asistente`. La de la sesión, nunca la de otro. Vacía si no hay, si venció (90 días sin uso) o si se conversó con otro cargo; en los dos últimos casos la borra |
| `PUT /asistente/conversacion` | `AsistenteController.guardarConversacion` | `ConversacionService.guardar` | `guardarConversacion` ← `useBelia` (medio segundo después de cada cambio) | Igual; `@Throttle` 60 por minuto. Recibe `{ cargo, turnos }` (`GuardarConversacionDto`: hasta 30 turnos; las tarjetas pasan sin mirar adentro). Si el cargo no es el de la sesión, o la guardada era de otro, la borra y responde `{ reiniciada: true }`. Guarda los 30 más nuevos, hasta 90.000 caracteres, y limpia las de la empresa con 90 días sin uso |
| `DELETE /asistente/conversacion` | `AsistenteController.borrarConversacion` | `ConversacionService.borrar` | `borrarConversacion` ← `useBelia.nuevaConversacion` («Nueva conversación», después de preguntar) | Igual |
| `POST /asistente/propuestas/:id/aplicar` | `AsistenteController.aplicar` | `PropuestasService.aplicar` | `responderPropuesta` ← `useBelia.responder` («Sí, aplicar») | `RECEPTION_AND_UP`; derecho `asistente`; `@Throttle` 20 por minuto. Las aceptadas, solo operaciones y administración, y recepción solo sus requerimientos nuevos (lo revisa el servicio). No llama a la IA |
| `POST /asistente/propuestas/:id/descartar` | `AsistenteController.descartar` | `PropuestasService.descartar` | `responderPropuesta` ← `useBelia.responder` («No») | Igual |
| `POST /asistente/propuestas/:id/sale-igual` | `AsistenteController.saleIgual` | `EnvioDesdeElChat.saleIgual` (solo quien la pidió y mientras espera) | `saleIgualPropuesta` ← `useBelia.saleIgual` («Revisado, sale igual» en la tarjeta roja `EnvioFrenado`) | Igual. Body `SaleIgualDto` (`motivo`, hasta 500). Solo una tarjeta `envio` frenada por la revisión antes del envío (doc 13; doc 20 §26): anota el motivo en la bitácora, escribe el correo y devuelve la tarjeta nueva |
| `POST /asistente/propuestas/:id/deshacer` | `AsistenteController.deshacer` | `PropuestasService.deshacer` | `responderPropuesta` ← `useBelia.responder` («Deshacer») | Igual |
| `GET /guia-de-la-casa` | `GuiaController.leer` (`cerebro/`) | `GuiaService.leer` | `leerGuia` ← `GuiaDeLaCasa` (Mi empresa → «Guía de la casa», React Query `["guia-de-la-casa"]`) | `ADMIN_ONLY`, `@Permiso('mi_empresa')`, `@SinPlan`. La de la empresa de la sesión; vacía si no hay (doc 20 §18) |
| `PUT /guia-de-la-casa` | `GuiaController.guardar` | `GuiaService.guardar` | `guardarGuia` ← `GuiaDeLaCasa` («Guardar guía») | Igual. Recibe `{ secciones: [{ titulo, texto }] }` entera (`GuardarGuiaDto`; `limpiarGuia`: hasta 40 temas, 80 letras de título, 4.000 de texto y 30.000 en total; sin temas vacíos). La deja al tiro en la memoria del motor (`guardarGuia`) |

**Lo que recibe `mensajes`:**
- `{ mensaje, historial: [{ rol: 'persona' | 'belia', texto }], pantalla: { ruta, cotizacion_id, cliente_id } }`;
- el cliente abierto (`/clients/:id`, doc 20 §17) se lee con la empresa de la sesión, y su ficha (`conversacion/cliente-abierto.ts`: la de `buscar_clientes`, con sus 10 cotizaciones más nuevas; a recepción, sin plata) va antes de la pregunta, junto a las fichas al día. Un cliente de otra empresa no viaja: queda la ruta;
- `MensajeDto`, con hasta 30 turnos;
- se mandan los últimos 20. El texto de un turno de BelIA lleva al final lo que la persona hizo con sus propuestas (`textoParaBelia`).

**Lo que devuelve:** `{ respuesta, herramientas, segundos, costo_usd, uso_del_mes, propuestas }`. `uso_del_mes` llega solo a los administradores; `propuestas`, las tarjetas que armaron las herramientas en esa pregunta.

**Lo que devuelve `estado`:** `{ vencidos, sin_gestion, vencen_hoy, requerimientos_de_hoy, topes_de_calendario, comprobantes_por_revisar }`. Los comprobantes, solo para operaciones para arriba con Post-Venta (a los demás, 0). Si los topes o los comprobantes fallan, cuentan 0 y lo demás sigue.

**Lo que devuelven las propuestas:** `{ estado: 'aplicada' | 'deshecha' | 'descartada', numero, enlace, total, se_puede_deshacer }`. Lo que no se puede vuelve como 409 con el porqué (cambió entre medio, venció, días servidos), 403 (el cargo o las compras hechas) o 404 (no es de quien la pide).

## 4. Tablas de la base de datos

| Tabla | Qué guarda | Lee o escribe | Migración |
|---|---|---|---|
| `asistente_uso` | Una fila por respuesta: mes en Chile, modelo, tokens, costo, segundos, herramientas, ruta y falla. Sin la pregunta | L (`gastoDelMes`) / E (`registrarUso`) | 180 |
| `cerebro_lecciones` | Las lecciones de la empresa (doc 20 §17, mejora 5): para qué tarea valen, el texto, de qué corrección salieron, quién la propuso, el estado (pendiente, aprobada, descartada u olvidada) y quién la decidió. Cerrada a la llave pública | L/E (`LeccionesRepository`: las aprobadas de todas al arrancar, las de una empresa, crear y mover solo si sigue como estaba) | 185 (en las dos bases) |
| `guias_de_la_casa` | La guía de la casa de cada empresa (doc 20 §18): una fila por empresa con sus temas en orden (`secciones`, lista de `{ titulo, texto }`), quién la guardó y cuándo. Cerrada a la llave pública, sin borrar | L/E (`GuiaRepository`: `todas` al arrancar y cada 5 min, `de`, `guardar` con upsert) | 202 |
| `asistente_propuestas` | Una fila por propuesta: quién la pidió, el resumen, el `antes` (la foto y la plata, el respaldo para deshacer), el `despues` (el parche ya calculado o la nota), la huella de la cotización al proponer y al aplicar, el estado y el vencimiento (2 horas) | L/E (`crearPropuesta`, `propuesta`, `moverPropuesta`, `descartarPendientes`) | 181; los tipos `seguimiento`, `leccion` y `leccion_estado`, 185 |
| `asistente_conversaciones` | Una fila por persona y empresa: el cargo con que se conversó, los turnos como los muestra la ventanilla (los 30 más nuevos, con sus tarjetas) y cuándo se usó. Cerrada a la llave pública: solo el motor, con la sesión | L/E (`ConversacionRepository`: `leer`, `guardar`, `borrar`, `borrarSinUso`) | 182 (en las dos bases) |
| `companies.modulos_propios` | El derecho `asistente` de Valle del Sol desde la 180; desde el 04-11 lo trae todo plan y no se cuenta dos veces | L (`derechosDe`) | 180 (solo datos) |
| `companies.tope_asistente_usd` | El cupo del mes de cada empresa, en US$: 10 por defecto y 100 para Valle del Sol | L (`AsistenteRepository.cupoDeLaEmpresa`) | 183 |
| `quotations` | Lo que consultan las herramientas, siempre con el `company_id` de la sesión. **BelIA no la escribe**: lo aprobado se guarda con `QuotationsService.update` o, si es nueva, con `QuotationsService.create`, como el cotizador y el formulario | L | — |
| `clients` | Lo consultan `buscar_clientes` y «Crear evento». Un cliente nuevo se crea, con el «Sí, crear», por `ClientsService.crearDesdePantalla`: el portero de clientes parecidos de las pantallas | L / E por `ClientsService` | — |
| `event_types`, `client_types` | Los tipos de evento activos y los tipos de cliente de la empresa, para validar «Crear evento» | Solo L | — |
| `portal_receipts` | Los comprobantes que mandaron los clientes por el portal y nadie revisó (`avisos_de_hoy` y el ánimo) | Solo L | — |
| `quotation_followups` | La bitácora: se lee en la ficha y, al aplicar, se escribe con `crearComoBelia` (a nombre de «BelIA», sin autor de sesión; en el Seguimiento, con su carita y el gris de la IA, `aparienciaDeAutor`) | L / E por `QuotationFollowupsService` | — |
| `clients` y el catálogo | Lo que consultan las herramientas, con el `company_id` de la sesión | Solo L | — |
| `payments`, `payment_transactions`, `refunds` | Las cuotas, los abonos y los reembolsos (para la cobranza y para mostrar cómo quedan las cuotas de una aceptada). **No tienen `company_id`**: se leen solo después de comprobar que la cotización es de la empresa, o con `quotations!inner` filtrado por ella (la cobranza) | Solo L | — |
| `supplies`, `suppliers`, `service_recipe_items`, `event_supply_provisions`, `furniture_items`, `variable_services`, `fixed_services` | Los insumos con su receta, lo comprado por evento, los proveedores y el mobiliario, con `company_id`. Lo que hay que comprar los lee con las lecturas de `LogisticsService` que usa la pantalla de Compras | Solo L | — |
| `event_day_prints` | Las fichas de cocina ya impresas, para el aviso de reimprimir | Solo L (`LogisticsService.findDayPrints`) | — |
| `event_staff`, `people`, `management_resources` | Las sillas del personal, con el nombre de la persona y del cargo. Solo nombre, cargo, día, horario y estado. Sin las filas solo-de-propina que trae la ficha de liquidación (19-11-2026, doc 10 §13): no son turnos | Solo L | — |

## 5. Flujos principales

**Una pregunta.**
1. La ventanilla manda el mensaje, la historia y la pantalla.
2. El motor mira el cupo del mes de la empresa (`tope_asistente_usd`, migración 183; si no lo puede leer, `TOPE_ASISTENTE_USD` o 100). Si se alcanzó, contesta 429 `TOPE_DE_BELIA` sin llamar a Claude.
3. Arma las instrucciones fijas (en caché) y las del momento (quién, qué día, qué pantalla). La cotización abierta y el cliente abierto se revisan contra la empresa.
4. Ofrece solo las herramientas que el cargo y el plan permiten (`herramientasPara`).
5. Repite el ciclo de Claude hasta 8 vueltas. Cada herramienta pedida corre con el `User` de la sesión; lo que falla vuelve como error y no corta el ciclo.
6. Anota la cuenta en `asistente_uso`, también si Claude falló.

**Una propuesta (fase 2).**
1. La IA mira la ficha (los ids de lo que tiene) y el catálogo, y pide `proponer_cambio_de_servicios` con ids y cantidades, nunca precios.
2. `PropuestasService.proponerServicios` lee la cotización con la empresa de la sesión y revisa quién puede (`porQueNo`): lo no vendido, quien vende; lo aceptado, solo operaciones y administración con Post-Venta; lo realizado, nadie.
3. `editarFoto` aplica los cambios a una COPIA de la foto con las reglas de «Crear con IA» (`armarFoto`): nombre y precio del catálogo, la sección fija que entra sola, la cantidad por persona con tope y el día dentro del evento. Lo que no se toca queda con su precio guardado. Avisa la forma de cada comida (`avisosDeForma`).
4. En una aceptada que ya empezó, los días servidos y el de hoy no se tocan (`choqueConLoServido`). Con compras hechas, bajar personas es solo del administrador, y se avisa en ámbar; también si la ficha de cocina de ese día ya se imprimió.
5. La plata la hace `computeMoney` (`parcheDe`), sin tocar el descuento ni la propina. En una aceptada, las cuotas se muestran con las mismas funciones de «el plan mantiene su forma» que corre el guardado (`cuotasDespues`).
6. Se guarda la propuesta con el antes, el parche y la huella (`huellaDe`). Una nueva de la misma persona sobre la misma cotización reemplaza a la pendiente.
7. La tarjeta viaja con la respuesta. Con «Sí, aplicar», `aplicar` toma la propuesta (pasa de `pendiente` a `aplicando` solo si seguía pendiente: el candado de dos clics), revisa que sea de quien la pide y que no haya vencido, compara la huella con la de ahora y vuelve a revisar el cargo y los días servidos. Recién ahí llama a `QuotationsService.update` con el parche guardado, que vuelve a verificar la plata y corre la cascada del plan.
8. Anota en la bitácora, a nombre de «BelIA», «A pedido de …: … Total $A → $B.» y guarda la huella de cómo quedó. En la app, BelIA celebra, las pantallas se ponen al día y, si la persona tenía abierta esa cotización, la página se recarga (la tarjeta lo avisa antes).
9. «Deshacer» (solo lo no vendido) vuelve a la foto del antes si nadie tocó la cotización después (la huella de cómo quedó).

**Crear evento.**
1. La IA busca al cliente (`buscar_clientes`, con su id) y pregunta lo que falte: tipo de evento, fecha, personas y cliente.
2. `proponerCotizacionNueva` valida el tipo de evento contra los de la empresa, la fecha (no pasada; varios días con su derecho), las personas y el cliente. Un cliente nuevo pasa por `ClientsService.coincidencias`: si se parece a otro, no se propone y la IA pregunta si es ese o es otro (`es_otro_cliente`).
3. Los servicios se arman con `editarFoto` sobre una foto vacía (las reglas de «Crear con IA»); sin servicios, nace como requerimiento. La plata la hace `computeMoney` y la fecha se revisa contra los aceptados (`checkConflictsWithExistingQuotations`, aviso en ámbar).
4. Lo que pidió el cliente va al comentario interno; las observaciones (salen en el PDF) quedan en blanco.
5. Con «Sí, crear», `crearLaNueva` crea el cliente nuevo por `crearDesdePantalla` (si entre medio apareció uno parecido, responde 409 y no crea nada) y la cotización por `QuotationsService.create` (el N° atómico, el tope del plan y la cuenta del dinero). La propuesta guarda el id de la cotización y la bitácora la línea de BelIA («A pedido de …: creó la cotización. …»). No se deshace: borrar es del rojo.

**La respuesta en vivo.** `useBelia.enviar` llama a `POST /asistente/mensajes/en-vivo` por la instancia `api` de siempre, con `onDownloadProgress`: el navegador entrega lo recibido y `leerEventos` (`utils/eventosEnVivo.ts`) lo lee. El texto va a un turno provisional (`escribiendo`), que no se guarda ni viaja; si BelIA va a buscar algo (`herramientas`), lo escrito hasta ahí se borra, porque la respuesta es lo de la última vuelta. Con `fin` queda el turno de verdad, con sus tarjetas.

**Lo que hay que comprar.** `lo_que_hay_que_comprar` lee lo mismo que Compras (`LogisticsService`: recetas, insumos, nombres del catálogo, eventos aceptados y lo provisionado), filtra los eventos como la pantalla (por la fecha del evento, desde hoy) y corre `consolidateEvent` de `logistics/utils/consolidacion.ts`, la misma cuenta que la app importa con `@consolidacion`. Por insumo devuelve lo que piden, lo que falta comprar, su costo con merma y qué cotizaciones lo piden (✓ = ya comprado para esa).

**La conversación guardada (doc 20 §13).**
1. Al abrir la app, `useBelia` pide `GET /asistente/conversacion`. Hasta que llega, no guarda nada: una pestaña nueva y vacía no pisa la conversación que quedó.
2. Cada cambio (una pregunta, una respuesta, una tarjeta) se guarda medio segundo después con `PUT`, salvo mientras BelIA escribe en vivo. `paraGuardar` deja fuera el turno provisional, guarda los 30 más nuevos hasta 80.000 caracteres y deja pendiente una tarjeta que se estaba aplicando.
3. La guardada lleva el cargo. Si no calza con el de la sesión (le cambiaron el cargo), el motor la borra: al leer entrega vacía, y al guardar responde `reiniciada` y la ventanilla parte de cero.
4. «Nueva conversación» la borra (`DELETE`), después de preguntar; la «×» solo cierra. Las de 90 días sin uso se borran solas al guardar cualquier otra de la empresa.

**Recepción (doc 20 §13).** Las rutas son de `RECEPTION_AND_UP` y `herramientasPara` le ofrece solo las seis que abren a recepción. Cada una le arma su vista sin plata (`filaComoLaVePersona` sin `total` ni `enlace`, `fichaParaRecepcion`, los clientes sin total, los avisos solo con los requerimientos de hoy), y `usar` pasa el resultado por `sinMontos` antes de dárselo a la IA. `enlaceDe` le da `/requests`. `instruccionesDelMomento` suma cómo contestarle: la bitácora como contexto, en una o dos líneas, sin pegar las notas. `PropuestasService.aplicar` le rechaza cualquier propuesta que no sea un requerimiento nuevo.

**Recepción y los particulares (doc 21, 04-11).** Lo de arriba sigue para los demás clientes. Lo de un particular le llega completo: `filasComoLasVePersona` (búsqueda, calendario), `ver_cotizacion`, `fichaDeCliente` y los seguimientos lo arman con su plata y la marca `trabaja: true`, con los tipos que trabaja su cargo (`tiposPara` y `loTrabaja` en `herramientas/recepcion.ts`, que le preguntan a `AlcanceDeRecepcion.tiposDelCargo`). **Desde el doc 22 §9 (05-11-2026), esto vale para los cuatro cargos**: la red corre para todo cargo que no trabaja todos los tipos de cliente, las propuestas revisan el tipo para cualquiera, el aviso al cambiar el tipo de un cliente dice qué cargos lo ganan o lo pierden (`quienGanaYPierde`) y las instrucciones le cuentan a BelIA los tipos del cargo. La red ahora es `taparPlata`: tapa la plata escrita en todo el resultado, menos dentro de lo que trae la marca (la pone el código; un texto que la diga se tapa igual), y no toca las herramientas con `plataLibre` (el catálogo). `enlaceDe` le da `/negocio/:id` en una cotización de un particular. Las propuestas: `PropuestasService` le pregunta a `LoQuePuedeRecepcion` (`propuestas/de-recepcion.ts`) al proponer y al aplicar: anota en sus requerimientos y en lo de particulares, y cotiza (servicios, seguimiento, cotización nueva con servicios) solo a particulares, nunca en una aceptada, realizada o anulada; las lecciones, nunca. Al guardar, `QuotationsService.update` lo vuelve a revisar (doc 21, R1).

**El ánimo de fondo.** `estado` cuenta con la misma regla del filtro «Requieren seguimiento» del tablero. La función `pendientesDe` la comparten la herramienta `seguimientos_pendientes` y `estado`.

**Los cinco ánimos.** `animoDe` decide, en este orden:
1. pensando, que pasa a trabajando a los 2,5 s;
2. celebra;
3. atención;
4. dormida;
5. enojada (más de 10 vencidos);
6. espera.

Cuándo cambia de ánimo:
- **Se duerme** con 5 minutos sin actividad en la app. Solo la despierta un clic o un aviso.
- **Avisa** cuando suben `vencen_hoy`, `requerimientos_de_hoy`, `topes_de_calendario` o `comprobantes_por_revisar`, una vez por hora como máximo y nunca con la ventanilla abierta. La burbuja pregunta «¿Qué tengo que revisar hoy?» y BelIA contesta con `avisos_de_hoy`.
- **Celebra** con `window.dispatchEvent(new Event('belia:celebra'))`: lo disparan «Listo», crear el plan de pagos, registrar un abono, marcar realizado y aplicar una propuesta.

## 6. Reglas de negocio acordadas

Las fija el doc 20, que manda:
- quiénes la usan;
- el tope de US$ 100;
- el semáforo de lo que puede hacer;
- las cotizaciones aceptadas;
- los cinco ánimos.

Dos reglas salieron de la primera prueba del 03-11:
- La bitácora y el comentario interno no los ve el cliente; las observaciones sí, porque salen en el PDF.
- BelIA no opina de las notas del equipo si no se lo preguntan.

De la fase 2 (03-11):
- ~~BelIA no cambia el descuento ni la propina, ni las fechas ni las personas del evento~~ **cambió el 04-11** (doc 20 §14):
  - las personas del evento, sí, en las no aceptadas. La casilla que tenía el total de su audiencia lo sigue y la ajustada a mano no, como al guardar en el cotizador; los fijos que cobran por persona no se rehacen (el cotizador tampoco) y la tarjeta lo avisa;
  - el descuento, sí, el que pida la persona, nunca uno que ofrezca BelIA, con el tope de su cargo: administración 40 %, ventas y operaciones 15 % (`topeDeDescuento`, calco de `getMaxDiscountForRole`; por monto, ese % del subtotal);
  - ~~las fechas y la propina, en la pantalla~~ la fecha, sí, desde el 04-11 en la noche (doc 20 §17), en las no aceptadas y moviendo el evento entero; la propina, en la pantalla.
- Solo agrega fijos de precio fijo, como «Crear con IA»; los que dependen de las personas se agregan en el cotizador.
- Una aceptada no queda en $0: se anula en Post-Venta.
- Una propuesta dura 2 horas y solo la aplica quien la pidió.

De la guía de la casa, lo que ve cada cargo y el seguimiento (doc 20 §18, 10-11-2026):
- «Respóndele a este cliente» (sprint 3): `proponer_seguimiento` con `instruccion` responde el último correo del cliente en su hilo (`decidirRespuesta`), en cualquier estado; la instrucción viaja en `despues.instruccion` hasta `generar`.
- `ultimo_correo` solo lee: dice en qué buzón está el último correo de la cotización, cuándo, quién escribió y qué decía. `proponer_seguimiento` es a pedido: cualquier enviada o en negociación que el cargo ve.
- La guía la escribe solo administración, en Mi empresa → «Guía de la casa». Va al cerebro (`seccionDeLaGuia`), después de lo del complejo y antes de las lecciones, y la leen BelIA (conversar) y los correos de seguimiento (escribir); «Crear con IA» y Oportunidades no.
- BelIA muestra lo mismo que las pantallas (`AlcanceDeRecepcion`): las cotizaciones de los tipos de cliente que el cargo trabaja, completas y con su plata; los requerimientos de todos; las de los demás tipos, nada (`buscar_cotizaciones` filtra con `laVeElCargo` sobre hasta 1.000 filas y `ver_cotizacion` las rechaza). El calendario sigue con la agenda de todos, sin plata. Los precios del catálogo los ve quien tiene Cotizaciones o Catálogo.

## 7. Conexiones con otros módulos

**Lo que usa del motor:**
- `QuotationsRepository.findAll`, la lista del tablero;
- `QuotationsService.update` y `create`, la puerta del cotizador y del formulario, para lo que la persona aprueba, y `checkConflictsWithExistingQuotations`;
- `ChoquesDeFechaService.listar` (exportado desde `QuotationsModule` el 03-11), los topes de calendario del tablero;
- `ClientsService.coincidencias` y `crearDesdePantalla`, el portero de clientes parecidos;
- `GenerarRepository.catalogo`, `armarFoto` y `fijoDeFoto`, `avisosDeForma`, `esTourOperador` y `ofrecible` de «Crear con IA»;
- `computeMoney` de `quotations/utils/money.ts`;
- `repartirRebaja` y `repartirAlza` de `payments/cuotas-que-se-llenan.ts` (doc 14), para mostrar las cuotas;
- `LogisticsService` (lecturas de Compras y `findDayPrints`) y `logistics/utils/consolidacion.ts`;
- `QuotationFollowupsService.mapByCompany`, `findByQuotation` y `crearComoBelia`, la bitácora (la misma puerta que `crearComoAsistente`, firmada «BelIA»). Desde el 04-11 también firman «BelIA» «✨ Crear con IA», el borrador de «✉ Generar seguimiento» y el armado de una postulación (`crearComoBeliaAPedidoDe`, con «A pedido de …»), y el envío del seguimiento y la ganada que se acepta sola (`crearComoBelia`); el «Asistente» queda para las rutinas de correo de la empresa, fuera de Eventia (doc 20 §15);
- de `oportunidades/analisis/comun.ts`: `costoDelUso`, `usoDeLaRespuesta`, `hoyEnChile` y `errorDeIA`.

**Lo que usa de la app:**
- `useAuth`, `SECTION_ROLES`, `tieneDerecho`, `apiRequest` y `humanizeApiError`;
- `PERSONAJE_BELIA` y `aparienciaDeAutor` de `utils/personajes.ts`, su carita en el Seguimiento;
- `celebrarConBelia` y el `QueryClient` de React Query;
- las animaciones `belia-*` de `tailwind.config.js`.

## 8. Zonas de riesgo: si tocas esto, cuidado con aquello

1. **Si agregas una herramienta**, la barrera es que exista.
   - Declárale `cargos` iguales a los de la pantalla que muestra ese dato (`SECTION_ROLES`), no a lo que el motor deja leer.
   - Filtra con el `company_id` de la sesión.
   - Nunca uses `QuotationsRepository.findOne`, que no filtra por empresa (zona 3 del mapa 00).
   - Una herramienta nunca escribe: si cambia algo, arma una propuesta (`PropuestasService`) y la persona la aplica con «Sí, aplicar» por la puerta del cotizador.
2. **Si cambias la regla del tablero** (`semaforoDe` en `QuotationsPage.tsx`), cámbiala también en `semaforo` de `seguimientos-pendientes.ts`, o BelIA y el tablero contarán distinto.
3. **Si tocas las instrucciones** (`instrucciones.ts`), recuerda que no son la barrera: solo explican.
4. **Si cambias el modelo** (`MODELO_ASISTENTE`), revisa que `costoDelUso` tenga su precio. Si no lo tiene, cuenta como Opus.
5. **Si tocas `consolidateEvent`** (`api-rest/src/logistics/utils/consolidacion.ts`, alias `@consolidacion`), cambian a la vez las siete pantallas del mapa 06 y lo que BelIA dice que hay que comprar: es la misma cuenta. Y si cambias cómo Compras elige los eventos o qué cuenta como comprado (`ComprasTab`), cámbialo también en `compras.ts`.
6. **El costo** (doc 20 §7):
   - las instrucciones y las herramientas van en caché una hora, y la conversación cinco minutos, con la marca solo en su último bloque (`marcarElFinal`);
   - son 3 marcas de las 4 que permite la API;
   - `costoDe` cobra cada duración a su precio;
   - si cambias el orden de las marcas, las de una hora tienen que ir antes que las de cinco minutos.
7. **Si cambias la cascada del plan en `QuotationsService.update`** (doc 14: compensar reembolsos, «el plan mantiene su forma»), cambia también `cuotasDespues` de `propuestas/reglas.ts`: la tarjeta mostraría unas cuotas y el guardado haría otras.
8. **Si cambias las reglas de `armarFoto`** (lo que vale en una casilla), cambian también los cambios de BelIA: `editarFoto` arma con ella.
9. **Si sacas un campo de `huellaDe`**, un cambio en ese campo entre la propuesta y el «Sí, aplicar» ya no se notaría y BelIA guardaría sobre algo que la persona no vio. Si agregas a la propuesta algo que dependa de otro campo de la cotización, súmalo a la huella.
11. **Si cambias el portero de clientes parecidos** (`ClientsService.crearDesdePantalla`), cambia también lo que hace «Crear evento»: BelIA lo usa al proponer y al crear.
12. **Si tocas la respuesta en vivo**, revisa que ningún proxy junte los trozos (`X-Accel-Buffering: no`, sin compresión en el motor) y que lo escrito antes de una herramienta se siga borrando en la ventanilla: si no, la persona leería un texto que no es la respuesta.
15. **Si cambias cómo el cotizador reparte las personas** (`loadExistingItemsFromJSON` y `boxPeople` en `QuotationForm.tsx`) o el tope de descuento (`getMaxDiscountForRole`, en el cotizador y en Post-Venta), cambia también `propuestas/cabecera.ts`: BelIA armaría una cuenta que la pantalla movería al guardar.
18. **Si cambias cuándo entra una cotización al seguimiento con IA** (`porQueNoEntra` de `quotations/seguimiento/elegibles.ts`), cambia el botón «✉ Generar seguimiento». La tarjeta de BelIA (`proponer_seguimiento`) es a pedido desde el 10-11-2026 (doc 20 §18) y usa `porQueNoEntraAPedido`, solo el estado; el «Sí» corre el mismo `generar` con `aPedido`, que revisa todo lo demás igual. Si cambias cómo se busca el hilo (`hiloDeLaCotizacion`), cambian a la vez el borrador y lo que dice `ultimo_correo`. Y si cambias `decidirRespuesta`, cambian «Respóndele a este cliente» y el correo a pedido con `en_el_hilo` (doc 20 §28): los dos eligen con ella el último hilo del cliente.
19. **Si cambias cómo se arma «Lo que aprendió BelIA»** (`seccionDeLecciones`) o qué tarea lee cada lección, cambian a la vez BelIA, «✨ Crear con IA» y «✉ Generar seguimiento»: todos leen `cerebroPara`. Una lección aprobada es texto que entra a las instrucciones de toda la IA de la empresa: por eso la aprueba administración, viendo el texto exacto en la tarjeta.
17. **Si tocas un archivo del cerebro común** (`api-rest/src/cerebro/`), cambian a la vez BelIA, «✨ Crear con IA», «✉ Generar seguimiento» y las dos habilidades del chat: es el mismo texto. Lo de una sola empresa va en su carpeta (`empresas/<carpeta>/`), nunca en `LA_CASA.md`, que leen todas.
20. **Si cambias qué ve cada cargo de las cotizaciones** (`AlcanceDeRecepcion.filtrar` o `laVe`), cambia también `laVeElCargo` de `buscar-cotizaciones.ts` y el rechazo de `ver_cotizacion`: BelIA mostraría lo que la pantalla esconde, o al revés.
21. **La guía de la casa entra a las instrucciones de toda la IA de la empresa** (`seccionDeLaGuia`), como las lecciones: por eso la escribe solo administración. Si cambias qué tareas la leen (`LA_LEEN`), cambian a la vez BelIA y los correos de seguimiento.
16. **Si cambias la ficha de `ver_cotizacion`**, cambian también las fichas al día (`LoLeido`): son la misma herramienta corrida por el motor antes de la pregunta, con el cargo de quien escribe y `sinMontos` para recepción. Lo mismo con la de un cliente (`fichaDeCliente` de `buscar-clientes.ts`): la usa también la ficha del cliente abierto.
13. **Si agregas un dato con plata a una herramienta que ve recepción** (`calendario`, `buscar_cotizaciones`, `ver_cotizacion`, `buscar_clientes`, `avisos_de_hoy`), sácalo en su vista de recepción: `sinMontos` solo tapa lo que se ve como plata («$…», «… pesos»), no un número suelto. La prueba es `recepcion.spec.ts`. Lo de un tipo que su cargo trabaja sí lleva su plata, con la marca `trabaja: true`: ponla solo cuando el código ya revisó que el cargo trabaja ese tipo (`loTrabaja`; `recepcion-particulares.spec.ts`). Desde el doc 22 §9 la red no es solo de recepción: corre para todo cargo con un tipo de cliente apagado.
14. **Si cambias el formato de un turno de la ventanilla** (`TurnoEnPantalla`), revisa `paraGuardar` y `TurnoGuardadoDto`: el motor rechaza una clave que no conoce (`forbidNonWhitelisted`), y la conversación dejaría de guardarse.
10. **Si cambias los estados de `asistente_propuestas`** (el check de la 181), revisa `moverPropuesta`: el candado de dos clics es el paso de `pendiente` a `aplicando` solo si seguía pendiente.
22. **Si cambias la cadena de anulaciones** (`facturacion/notas/cadena.ts`) o qué cuenta como emitido, cambia lo que BelIA dice de las facturas y cuáles adjunta (`facturasVigentes`): es la misma cuenta. Y si mueves el interruptor de una puerta de Facturación, revisa `PERMISOS` de `herramientas/facturas.ts`.

## 9. Pruebas que lo protegen

| Archivo | Qué cubre |
|---|---|
| `api-rest/src/asistente/tests/asistente.service.spec.ts` | La empresa de la sesión aunque la IA pida otra. Que lo que no tiene herramienta vuelva como error, y que nada de lo ofrecido escriba. Que el tope frene antes de llamar. La cuenta anotada aunque falle. El tope desde Railway. Las herramientas por cargo. El derecho desde `modulos_propios`. La conversación que viaja. El ánimo de fondo |
| `api-rest/src/asistente/tests/herramientas.spec.ts` | La regla del tablero, los días de la minuta, la búsqueda en el catálogo sin tildes y las fechas en Chile |
| `api-rest/src/asistente/tests/propuestas.spec.ts` | Los cambios con el precio del catálogo y lo demás intacto, el menú guardado con su sección fija, bajar personas, la casilla vacía que sale, los fijos, lo que no calza, las casillas repetidas, la propuesta que no cambia nada. Lo prohibido: lo realizado, las aceptadas para quien vende, los requerimientos, rechazadas y anuladas, los días servidos. La plata que el motor acepta y las cuotas (alza y reembolso compensado). Al aplicar: la puerta del cotizador y la bitácora, la cotización cambiada entre medio, solo quien la pidió, los dos clics, la vencida, el día que pasó y las compras hechas. «Crear evento»: la cotización armada con el catálogo y sin observaciones, el requerimiento sin servicios, el cliente parecido, la fecha pasada y el tipo que no existe, y el «Sí, crear» por el portero y por la puerta del formulario |
| `api-rest/src/asistente/tests/facturas.spec.ts` | Las facturas de un evento: otra empresa no ve nada, sin permiso no ve nada, la anulada por su nota de crédito sale como anulada y no se adjunta, y el «Sí» del correo revisa el permiso de nuevo |
| `api-rest/src/logistics/tests/consolidacion.spec.ts` | La cuenta de lo que lleva cada evento (la misma de Compras) |
| `api-rest/src/asistente/tests/conversacion.spec.ts` | La conversación de la sesión, el cargo distinto que parte de cero (al leer y al guardar), los 90 días, los 30 turnos y el peso, la limpieza que falla sin perder lo guardado y lo que acepta el `PUT` |
| `api-rest/src/asistente/tests/mal-clasificados.spec.ts` | Doc 21 §6, con los casos del 04-11: los clubes a gremios (y el de adulto mayor a su tipo), una fundación a empresas, un colegio a colegios, el apoderado con correo personal que pasa a ser el cliente, una persona que no se marca y los demás tipos que no se revisan; la herramienta (de quien vende), la tarjeta (el antes y el después, qué cambia para recepción), el «Sí, cambiar» con la huella y recepción que no |
| `frontend/src/components/belia/PropuestaDeBelia.test.tsx` | La tarjeta «Corregir el cliente»: el antes y el después, su aviso y «Sí, cambiar» |
| `api-rest/src/asistente/tests/recepcion-particulares.spec.ts` | Doc 21: `taparPlata` (la marca, y un texto que la diga, que se tapa igual), las filas y la ficha completas de un particular y sin plata las demás, el catálogo sin red, y lo que propone y aplica recepción: servicios, nota y seguimiento solo de particulares, sin descuento ni aceptadas, la cotización nueva con servicios solo a un particular, revisado otra vez al aplicar y al crear |
| `api-rest/src/asistente/tests/recepcion.spec.ts` | `sinMontos`, las herramientas de recepción, la fila y la ficha sin plata, lo que le llega a la IA (sin montos ni enlaces, con sus instrucciones, sin ordenar por total), su ánimo, «Crear requerimiento» sin servicios y su enlace a Requerimientos |
| `api-rest/src/cerebro/tests/cerebro.spec.ts` | Lo que lee cada IA (Crear con IA, el seguimiento y BelIA), que otra empresa no lea lo de Valle del Sol y que las reglas que se repetían estén una sola vez |
| `api-rest/src/asistente/tests/buscar-clientes.spec.ts` | La búsqueda de la casa (sin tildes, por palabras, también el contacto), varios clientes en una sola lectura y recepción sin plata |
| `api-rest/src/cerebro/tests/lecciones.spec.ts` | «Lo que aprendió BelIA»: cada tarea lee las suyas y las de todas, BelIA todas, otra empresa no lee las de Valle del Sol, solo las aprobadas y la recarga que deja sin lecciones a la que ya no tiene |
| `api-rest/src/asistente/tests/lecciones-desde-el-chat.spec.ts` | Anotar: la tarjeta, la de administración aprobada al tiro y la de ventas esperando, la repetida que no; decidir: solo administración, aprobar la que espera, no olvidar la que espera, el «Sí» que la mueve solo si sigue igual; por la puerta de las propuestas; que no se deshace; quién tiene cada herramienta y que una lección no reemplaza otra tarjeta |
| `api-rest/src/asistente/tests/seguimiento-desde-el-chat.spec.ts` | La tarjeta del seguimiento solo si entra (enviada, con el contacto por correo vencido; no por WhatsApp ni solicitada), el «Sí» que corre el seguimiento con IA con la sesión, el aviso cuando lo salta, recepción que no, que no se deshace y quién tiene la herramienta |
| `api-rest/src/asistente/tests/cliente-abierto.spec.ts` | La ficha del cliente abierto: leída con la empresa de la sesión, con sus 10 cotizaciones más nuevas, el de otra empresa que no viaja y recepción sin plata; en `asistente.service.spec.ts`, que viaje antes de la pregunta |
| `frontend/src/components/belia/useDictado.test.ts` | El micrófono: cómo se juntan los trozos dictados y qué avisa si falla (sin permiso, sin micrófono) |
| `api-rest/src/asistente/tests/lo-leido.spec.ts` | Las fichas al día: las últimas tres, los 20 minutos, cada persona lo suyo, la segunda pregunta con la ficha recién leída de la base y recepción sin montos |
| `api-rest/src/asistente/tests/cabecera.spec.ts` | La fecha del evento (doc 20 §17: se mueve entera, la pasada no, la aceptada no, el tope de calendario, los ítems de temporada y el deshacer). Las personas del evento como el cotizador (las casillas que siguen al total y las ajustadas), el aviso de los fijos por persona, el tope de cada cargo, lo que manda la IA, la aceptada que no, la cuenta que acepta el motor, el descuento por % y por monto, y el deshacer que devuelve la cabecera |
| `api-rest/src/auth/tests/matriz-de-cargos.spec.ts` y `matriz-de-derechos.spec.ts` | Las nueve rutas con su cargo (`RECEPTION_AND_UP`) y su derecho |
| `frontend/src/components/belia/belia.test.ts` | Lo que se guarda de la conversación (`paraGuardar`), la pantalla abierta, el orden de los ánimos, el aviso cuando sube lo de hoy (también los topes y los comprobantes), que solo se enlacen rutas de Eventia y lo que BelIA lee de sus propuestas |
| `frontend/src/utils/eventosEnVivo.test.ts` | Los eventos de la respuesta en vivo, también cuando uno llega partido |
| `api-rest/src/quotation-followups/tests/quotation-followups.service.spec.ts` | `crearComoBelia`: firma «BelIA», sin autor de sesión, con el candado de empresa |
| `frontend/src/utils/personajes.test.ts` | La carita de BelIA: su imagen existe, nadie la elige y una persona que la guardara no la muestra |

## 13. Archivos clave

- `api-rest/src/asistente/` (módulo, controller, service, repository, instrucciones, `herramientas/`, `propuestas/`, `dto/`)
- `api-rest/src/logistics/utils/consolidacion.ts` (la cuenta compartida con la app)
- `frontend/src/components/belia/`, `frontend/src/services/asistente.service.ts`
- `docs/migrations/180_evia_asistente.sql` y `181_belia_propuestas.sql`
- `docs/arquitectura/20_EVIA_LA_IA_DE_EVENTIA.md`
