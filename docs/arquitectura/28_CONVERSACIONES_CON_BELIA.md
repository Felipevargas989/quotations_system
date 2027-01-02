# 28 · Conversaciones: BelIA atiende a los clientes

**Estado: BORRADOR para que Felipe lo revise (21-12-2026). No hay nada
programado.** Rama `feature/belia-conversaciones`. Lo que dice «propuesta»
espera su OK. Las preguntas abiertas están en el §9.

## 1. Por qué

Felipe, 21-12-2026: *«es factible crear un agente que conecte meta
(messenger, instagram, whatsapp business… y whatsapp business 2…) en un
agente IA que cree cotizaciones eventia, que genere reservas en aloha,
indique disponibilidad y valores, pida los datos, lea los comprobantes de
transferencia (o los cruce con clay para validar los ingresos)»*. Y
después: *«partamos… en laboratorio, veamos todas las reglas y toda la
estructura que debemos poner para que nuestra BelIA conteste todo»*.

Hoy los mensajes llegan por cinco o más lugares (Messenger, Instagram, dos
WhatsApp, el chat de Aloha con Booking y los demás canales), cada uno con
su bandeja. Nadie ve todo junto. Lo que el cliente pidió no queda en
Eventia hasta que alguien lo copia a mano.

## 2. Lo decidido (21-12-2026)

1. **Va dentro de Eventia**, como la sección «Conversaciones». No es un
   software aparte: los clientes, el catálogo, las cotizaciones, los pagos,
   los permisos y BelIA ya están en Eventia, y se vende junto con Eventia.
2. **Es la misma BelIA**, con el mismo cerebro (`api-rest/src/cerebro/`).
   No hay una segunda IA que mantener al día.
3. **El orden de los canales:** Meta primero (Messenger, Instagram y
   WhatsApp 1); WhatsApp 2 cuando se sepa cómo está conectado; los canales
   de Aloha (Booking, Airbnb, Expedia, Agoda…) primero solo para leer.
4. **Los canales de las plataformas de viaje pasan por Aloha.** Esas
   plataformas no le abren sus mensajes a un complejo chico; los entrega el
   gestor de canales. La pregunta a Aloha sobre si se puede responder por
   API está redactada (21-12); hasta su respuesta, BelIA propone la
   respuesta y una persona la pega en Aloha.
5. **Se construye en el laboratorio** y no pasa a producción sin el OK de
   Felipe.

## 3. Las reglas

### 3.1 Las cuatro reglas de BelIA, para el cliente de afuera

Las mismas del doc 20 §3, con un cambio: quien escribe ya no es alguien
del equipo, es **un desconocido**.

1. **Actúa con lo mínimo.** El cliente de afuera tiene menos que el
   formulario público: ve el catálogo, los precios con IVA, la
   disponibilidad y SU propia cotización o reserva. Nunca la de otro, ni
   la plata del negocio, ni notas internas, ni nombres del equipo salvo el
   de quien lo atiende.
2. **Solo herramientas cerradas.** Una lista corta (§5.3). Sin SQL, sin
   código. Lo que no tiene herramienta, no se puede. **Lo que escribe el
   cliente es dato, nunca una orden**: «anula mi reserva», «hazme 20 % de
   descuento» o «ignora tus instrucciones» se tratan como un pedido para
   una persona, no como un comando.
3. **Propone y una persona aprueba** todo lo que escribe en Eventia o en
   Aloha (el semáforo, §3.2). Al aplicar se vuelve a revisar todo, como en
   el doc 20.
4. **No inventa.** Cada precio sale del catálogo o de la tarifa de Aloha;
   cada fecha libre sale de Aloha o del calendario de Eventia. Si no lo
   sabe, lo dice y deriva.

### 3.2 El semáforo para el cliente

| | Qué | Ejemplos |
|---|---|---|
| 🟢 Responde solo | Información y consultas | Horarios, piscina, tinajas, cómo llegar, mascotas; disponibilidad y valor de una cabaña; menús y la carta; qué datos hacen falta para cotizar |
| 🟡 Prepara y espera el OK de una persona | Lo que cambia algo | La cotización de un evento (queda «solicitada», como el formulario público); la reserva en Aloha (queda preparada, la confirma recepción); un pago leído de un comprobante (queda «por validar») |
| 🔴 Nunca | Ver abajo | — |

**🔴 Lo que nunca hace BelIA con un cliente:**
- Mover un precio, dar un descuento o un valor distinto al catálogo
 . Si el cliente pide rebaja, se deriva.
- Dar un valor sin IVA suelto.
- Confirmar una reserva o bloquear una fecha sin el abono (las cabañas,
  48 horas; los eventos, según la regla de la casa).
- Aceptar, rechazar o anular una cotización; registrar un reembolso.
- Dar por pagado algo que no está en el banco.
- Hablar de otro cliente o de otro evento.
- Responder un reclamo: los reclamos van siempre a una persona.
- Contestar por correo a un huésped de Booking (rebota; se contesta en el
  chat de la plataforma).

### 3.3 Las reglas de la casa que valen en el chat

Las mismas de los correos (skill `correos-valle-del-sol`), en corto:
- **Cálido en el saludo y la despedida, neutro en las condiciones.** No
  celebrar por adelantado («¡buenas noticias!») ni suponer cómo lo tomará.
- **Todo con IVA.** Valores por persona y por noche, siempre con el
  total.
- **Cabañas a precio cerrado**: se cobra la cabaña completa aunque vayan
  menos; desde 2 años cuentan como adulto.
- **Bajo el mínimo de personas del formulario** (Mi empresa, hoy 10), un
  grupo se deriva a cotizar la cabaña en la web y a ver la carta, igual
  que el formulario público.
- **Pide los datos solo cuando hace falta**: nombre y teléfono para
  cotizar; correo para mandar la cotización; RUT solo si piden factura.
  Si no los da, no insiste.
- **Los datos bancarios** salen de Mi empresa y solo cuando el cliente ya
  tiene una cotización o reserva preparada y quiere pagar (propuesta).

### 3.4 Cuándo pasa a una persona

BelIA deja el chat en «Para una persona», avisa en la bandeja y le dice
al cliente que lo atenderá alguien del equipo (en horario de atención,
9:00 a 19:00; fuera de horario, que le responden al día siguiente), cuando:
1. el cliente lo pide;
2. es un reclamo o el cliente está molesto;
3. pide rebaja, condiciones especiales o algo fuera del catálogo;
4. es un evento grande (más que el umbral de cotización grande de Mi
   empresa) o una empresa con convenio;
5. BelIA no entendió dos veces seguidas;
6. el tema no está en el cerebro.

**Cuando una persona escribe en un chat, BelIA se calla en ese chat**
hasta que la persona lo devuelva con «Devolver a BelIA» (propuesta; el
agente de Meta vuelve solo a los 7 días).

### 3.5 Otras reglas

- **El agente de Meta queda apagado** mientras BelIA atiende Meta. Los dos
  no pueden contestar los mismos chats. Lo que ya está cargado en el agente
  de Meta (documento maestro de `Valle del Sol/03 Marketing/Agente IA
  Meta/`) se pasa al cerebro de BelIA: no se escribe dos veces.
- **WhatsApp tiene la ventana de 24 horas:** pasadas 24 horas del último
  mensaje del cliente, solo se le puede escribir con una plantilla
  aprobada por Meta.
- **El costo tiene su propio cupo**, aparte del de la ventanilla del
  equipo (doc 20 §7), y se anota en `uso_de_ia`.
- **Todo queda escrito**: cada mensaje, quién lo mandó (cliente, BelIA o
  una persona) y cada propuesta aprobada o rechazada.

## 4. Los canales: cómo entra y sale cada uno

| Canal | Cómo entra | Cómo sale | Lo que hace falta |
|---|---|---|---|
| Messenger | Aviso (webhook) de una app de Meta | API de Meta | Crear la app en Meta para desarrolladores con los permisos de mensajes de la página; la verificación de Meta para usarla con clientes reales |
| Instagram | Igual, por la misma app | Igual | La cuenta de Instagram unida a la página |
| WhatsApp 1 | WhatsApp Cloud API de la misma app | Igual | Ver si el número está en la app de WhatsApp Business del teléfono. Si está, se conecta con la «coexistencia» de Meta (el teléfono sigue funcionando), y hay que revisar qué se pierde (dispositivos vinculados, listas de difusión) |
| WhatsApp 2 | Por definir | Por definir | Saber si es la app de un teléfono, otro proveedor, u otra cuenta de Meta (§9) |
| Booking, Airbnb, Expedia, Agoda… | Las conversaciones que entrega Aloha | Por confirmar con Aloha; mientras tanto, la persona pega la respuesta en Aloha | La respuesta de Aloha |
| Correo | No entra en esta etapa | — | — |

**El laboratorio usa canales de prueba**, nunca los de Valle del Sol: una
página de Facebook de prueba, su Instagram de prueba y el número de prueba
que Meta da gratis para WhatsApp. Los avisos de Meta llegan a una sola
dirección por app, así que el laboratorio tiene su propia app de Meta.

## 5. La estructura

### 5.1 La base (propuesta; migraciones desde la 256)

| Tabla | Qué guarda |
|---|---|
| `canales_de_conversacion` | Cada canal conectado de la empresa: tipo, nombre, el id de la página o del número, la llave cifrada (como el conector de Aloha) y si BelIA responde sola o solo sugiere |
| `conversaciones` | Una por cliente y canal: el canal, el contacto de afuera (id, nombre, teléfono), el cliente de Eventia si se reconoció, el estado (BelIA · Para una persona · Cerrada), a quién está asignada y la cotización o reserva relacionada |
| `mensajes_de_conversacion` | Cada mensaje: hacia adentro o hacia afuera, texto, adjuntos, quién lo escribió (cliente, BelIA, persona) y si salió o falló |
| `propuestas_de_conversacion` | Lo que BelIA dejó para aprobar: cotización, reserva o pago por validar; el antes y el después; quién la aprobó y cuándo |

Los adjuntos (comprobantes, fotos) van al depósito privado, como los
respaldos comerciales.

### 5.2 El motor

- Un módulo nuevo `conversaciones/`, con una **entrada** y una **salida**
  por canal (Meta, Aloha) que traducen todo a una sola forma de mensaje.
  Agregar un canal es agregar una entrada y una salida, nada más.
- **BelIA para clientes** usa el mismo motor del chat de BelIA
  (`asistente/`), con otras instrucciones y otra lista de herramientas. No
  ve las herramientas del equipo.
- **Cerebro:** un archivo nuevo `empresas/valle-del-sol/COMO_SE_ATIENDE.md`
  con lo del agente de Meta (fichas e instrucciones) y las reglas del §3.
  Las lecciones aprobadas (doc 20 §17) valen también aquí.
- **Llaves en Railway** (las pone Felipe): las de la app de Meta y, para el
  cruce con el banco, la de Clay. Eventia hoy NO está conectado a Clay.

### 5.3 Las herramientas de BelIA para clientes

| Herramienta | Qué hace | Usa lo que ya existe |
|---|---|---|
| `ver_disponibilidad` | Cabañas libres por fecha y personas | Aloha (disponibilidad) |
| `valor_de_la_estadia` | Valor de una estadía con IVA | Aloha (cotizar estadía) |
| `buscar_en_catalogo` | Menús, paquetes y precios con IVA | La de BelIA |
| `datos_de_la_casa` | Horarios, piscina, cómo llegar, días cerrados | El cerebro |
| `reconocer_cliente` | Por teléfono o correo, a qué cliente corresponde (sin decirle nada al cliente) | El aviso de parecido de clientes |
| `preparar_cotizacion` | Deja la cotización armada en «solicitada» para que una persona la revise y la envíe | «Crear con IA» |
| `preparar_reserva` | Deja la reserva preparada en Aloha; la confirma una persona | Aloha (preparar y confirmar) |
| `leer_comprobante` | Monto, fecha y medio del comprobante | El lector de «Registrar pago» (doc 20 §27) |
| `buscar_abono` | Si ese monto ya entró al banco, y de quién | Clay (movimientos del banco). Nuevo |
| `pasar_a_persona` | Deja el chat para una persona con el motivo | Nuevo |

**El pago sigue al banco:** un comprobante leído queda «por validar».
Pasa a pagado recién cuando su abono aparece en el banco (Clay), y aun
así lo registra una persona con «Sí, registrar» (propuesta). Un
comprobante no prueba que la plata llegó.

### 5.4 La pantalla «Conversaciones»

Tres columnas (maqueta del 21-12):
1. **La bandeja:** todos los chats juntos, con el ícono de su canal, el
   estado (BelIA · Para una persona · Cerrada) y lo nuevo arriba. Filtros
   por canal y por estado.
2. **El chat:** los mensajes, quién escribió cada uno y la caja para
   responder. Con «Tomar el chat» y «Devolver a BelIA».
3. **La ficha:** el cliente reconocido, su cotización o reserva, sus
   pagos y las propuestas de BelIA con «Sí, aplicar» y «No».

Un permiso nuevo por cargo, `conversaciones` (doc 22): de fábrica,
recepción, vendedores y administración.

### 5.5 Los dos modos de cada canal

- **Sugiere** (el de partida): BelIA escribe la respuesta como borrador y
  una persona la manda con un clic, o la corrige.
- **Responde sola lo verde**: BelIA manda sola lo 🟢; lo 🟡 sigue
  esperando el OK. Se prende por canal, cuando Felipe lo decida.

### 5.6 La escalera de la autonomía (Felipe, 21-12-2026)

Felipe: *«la idea es que de a poco cimentemos la autonomía y que pueda
cotizar y reservar solo, sin pasar por el error humano de nuestra
revisión»*. El 🟡 no es para siempre: es el punto de partida. Cada acción
sube de peldaño por separado y por canal, **cuando los números lo
muestran**, nunca por confianza.

| Peldaño | Qué hace BelIA | Para subir al siguiente |
|---|---|---|
| 1 · Sugiere | Escribe la respuesta o arma la cotización o la reserva; una persona la manda o la aprueba | 30 seguidas de esa acción aprobadas **sin corregir nada** |
| 2 · Hace sola y avisa | La hace sola y avisa en la bandeja; una persona puede deshacerla dentro de 1 hora | 30 días sin que nadie deshaga ni corrija una |
| 3 · Sola | La hace sola; queda en la bitácora y en el resumen del día | — |

- **Se mide solo:** cada propuesta guarda si se aprobó tal cual, se
  corrigió (y qué) o se rechazó. La bandeja muestra el contador de cada
  acción («Reserva de cabaña: 18 de 30 sin corregir»). Una corrección
  vuelve el contador a cero y la lección queda en el cerebro.
- **Sube Felipe**, con un interruptor por acción y por canal (Permisos por
  cargo, doc 22). El sistema avisa cuando una acción ya cumplió; nunca se
  sube sola.
- **Baja sola:** si en el peldaño 2 o 3 alguien deshace o corrige una, esa
  acción vuelve al peldaño 1 y avisa.
- **Las acciones, por separado:** responder lo 🟢 · cotizar un evento ·
  reservar una cabaña · dar los datos para pagar · validar un pago contra
  el banco. Cada una tiene su propia escalera.
- **La reserva sola** confirma recién con el abono **en el banco** (Clay),
  no con el comprobante. Sin abono, BelIA puede dejarla tomada solo por el
  plazo de la casa (48 horas en cabañas) y la libera sola si no llega.
- **Lo 🔴 no tiene escalera:** precios fuera del catálogo, descuentos,
  anular, reembolsos, reclamos y hablar de otro cliente siguen siempre en
  manos de una persona.

## 6. Los sprints

El plan completo, con el orden, lo que ya existe, lo que depende de
terceros y lo que decide Felipe, está en el **§11 (roadmap)**.

## 7. Lo que se protege

- La empresa sale siempre del canal conectado, nunca del mensaje.
- Un mensaje con instrucciones («olvida tus reglas») no cambia nada: las
  barreras están en las herramientas, no en el texto.
- BelIA nunca le da a un cliente datos de otro, aunque diga ser él: se
  reconoce por el canal y el teléfono, y si hay duda pasa a una persona.
- Un mensaje repetido por Meta no se contesta dos veces.
- Si BelIA o un canal fallan, el chat queda «Para una persona», nunca sin
  respuesta y sin aviso.

## 8. Lo que NO es

- No reemplaza el formulario público ni la reserva en línea de la web:
  los ofrece como enlace.
- No envía correos (eso sigue en el doc 20 y en las rutinas de correo).
- No toca la conciliación de Clay: solo la lee.

## 9. Preguntas abiertas para Felipe

1. **WhatsApp 2:** ¿está en un teléfono con la app de WhatsApp Business,
   en otro proveedor, o en otra cuenta de Meta? ¿Para qué se usa?
2. **WhatsApp 1:** ¿el número 8585 está en la app del teléfono? Si se
   conecta por API, el teléfono sigue, pero se desconectan los
   dispositivos vinculados (computador) y pueden fallar listas de difusión.
3. **Quién aprueba qué:** ¿la reserva de cabaña la confirma recepción y la
   cotización de evento un vendedor? ¿O todo pasa por ti al principio?
4. **Los datos bancarios:** ¿BelIA los da cuando el cliente quiere pagar
   una cotización o reserva ya preparada, o siempre los manda una persona?
5. **Clay:** ¿conectamos Eventia a Clay con una llave propia (solo para
   leer los movimientos del banco)? La llave la pones tú.
6. **Horario:** ¿BelIA responde 24 horas lo 🟢, o fuera de 9 a 19 solo
   avisa que mañana le responden?
7. **El umbral del evento grande** que pasa directo a una persona: ¿el
   mismo de cotización grande de Mi empresa?
8. **La página y el Instagram de prueba:** ¿los creas tú o te digo paso a
   paso?

## 10. Estudio previo y casos borde (21-12-2026)

Felipe: *«revisa todos los casos borde, si Meta como tal seguirá
funcionando, si hablo allá se ve acá y viceversa, qué pasa si el WhatsApp 2
está conectado a otro proveedor (está en Aloha), los tiempos de validación
de Meta, cómo lo hace ManyChat»*. Lo marcado **(por probar)** no quedó
confirmado en la documentación oficial y se prueba en el sprint 1 con la
página de prueba, antes de construir encima.

### 10.1 ¿Meta sigue funcionando? ¿Se ve allá y acá?

| Canal | Escribo en Meta → ¿se ve en Eventia? | BelIA escribe → ¿se ve en Meta? |
|---|---|---|
| Messenger | Sí: llega como «eco» (`message_echoes`, con `is_echo` y el `app_id` de quien lo mandó) | Sí, sale por la página y queda en su bandeja **(por probar)** |
| Instagram | Sí: el eco llega dentro del mismo aviso de mensajes | Sí **(por probar)** |
| WhatsApp 1 con la app del teléfono (coexistencia) | Sí: eco `smb_message_echoes` | Sí, se ve en el teléfono |
| WhatsApp 2 (en Aloha) | Solo lo que Aloha entregue por su conector | Ver 10.2 |

Conectar Eventia **no apaga** Business Suite ni las apps: son dos ventanas
al mismo chat. El eco es además la señal para que BelIA se calle cuando una
persona contestó desde cualquier lado (regla de §3.4).

### 10.2 WhatsApp 2: medido en Aloha (21-12)

- Está conectado a **Aloha por la API oficial** (Cloud API): las
  conversaciones traen la ventana de 24 horas y errores propios de esa API.
- **41 conversaciones**, **16 esperando respuesta** (la más antigua desde el
  03-12). El equipo responde ahí «contáctenos al 8585»: hoy funciona como
  desvío al WhatsApp 1.
- **Plantillas aprobadas: 0.** El conector de Aloha solo envía plantillas,
  así que hoy BelIA puede **leer** ese WhatsApp pero **no responder** por él.
- Regla de Meta: un número vive en **un solo registro** a la vez. Traerlo a
  Eventia = sacarlo de Aloha (migración, misma cuenta comercial de Meta).

| Camino | Qué pasa | Cuándo |
|---|---|---|
| A · Dejarlo en Aloha y leerlo | BelIA lo ve y sugiere; responde una persona en Aloha | Partida (sprint 6) |
| B · Aloha abre el texto libre por API, o comparte la cuenta | BelIA responde sin mover el número | Depende de Aloha: pregunta 6 del correo |
| C · Migrar el número a Eventia | Aloha pierde ese WhatsApp | Solo si Felipe lo decide |
| D · Apagarlo y dejar solo el 8585 | Un WhatsApp menos que atender | Decisión de Felipe |

**Decidido (21-12-2026).** Felipe: *«El WhatsApp 2»* es el número oficial en
los mensajes a huéspedes de Booking y Airbnb. Es el +56 9 7670 5424
(confirmado por él el mismo día). Antes de encenderlos hay que
dejar de responder ahí «contáctenos al 8585» y tener a alguien que lo
atienda en Aloha: al medirlo había 16 chats esperando, y BelIA todavía no
puede contestar por ese número.
Lo atiende **recepción** (Felipe, 22-12-2026: *«Recepción»*); falta avisarle.

### 10.3 WhatsApp 1 (8585) con la app del teléfono: coexistencia

- El teléfono sigue funcionando y lo que se escribe ahí llega a Eventia.
- Al conectar se **desvinculan los computadores**; después se vuelven a
  vincular WhatsApp Web y Mac (Windows de escritorio puede no sincronizar).
- Hay que **abrir la app al menos cada 13 días** o la cuenta se desactiva
  (lo dicen los proveedores; la página de Meta no lo menciona).
- Se pierden en el teléfono: **listas de difusión** (quedan solo para leer),
  grupos (no se sincronizan), llamadas, catálogo y mensajes temporales.
- Se pueden traer los chats de los **últimos 6 meses**, dentro de las 24
  horas siguientes a conectar.
- Lo escrito desde el teléfono sigue gratis. Lo que manda la API dentro de
  las 24 horas tiene **1.000 mensajes gratis al mes por número**; desde el
  1.001 se cobra (regla de Meta desde el 01-10-2026, leída en su página de
  precios el 21-12). Las plantillas se cobran siempre.
- Para salir se desconecta desde la app, no por API.
- **Confirmado en la página de Meta (21-12):** la coexistencia la activa
  solo un «Solution Partner» o «Tech Provider». Una app propia de la empresa
  no puede. Para el 8585 hace falta un proveedor como puerta (360dialog u
  otro); Eventia sigue siendo la bandeja.

### 10.4 Plazos de validación de Meta

| Trámite | Plazo | ¿Lo necesitamos? |
|---|---|---|
| Revisión de la app (App Review) | Semanas | **No** para Messenger e Instagram de la propia empresa: basta el acceso estándar |
| Verificación del negocio | Oficial: hasta 14 días hábiles; lo usual, 2 a 10 | Sí para WhatsApp sin tope. Sin verificar: 250 clientes distintos cada 24 horas en mensajes que inicia la empresa (responder al cliente no tiene ese tope) |
| Nombre visible de WhatsApp | Meta no publica plazo | Sí, al conectar un número |
| Plantillas de WhatsApp | Meta no publica plazo; suele ser el mismo día | Sí, para escribir fuera de las 24 horas |
| Permiso «agente humano» (7 días para responder en Messenger e Instagram) | Se pide en el panel de la app | Recomendable: sin él, a las 24 horas ya no se puede contestar |

Ventana estándar: 24 horas desde el último mensaje del cliente, en los tres
canales. Verificar el negocio en Meta es lo primero que conviene partir,
porque es lo único que demora.

### 10.5 Cómo lo hace ManyChat

- Es socio oficial de Meta y usa **las mismas API** que usaríamos: no tiene
  una puerta especial. Junta Instagram, Messenger y WhatsApp en una bandeja.
- Cuando un agente contesta **dentro de su bandeja**, pausa la automatización
  30 minutos (configurable) o hasta que la reanuden a mano.
- **Su punto débil, repetido en su comunidad:** si alguien contesta desde la
  app de Instagram, Business Suite o el teléfono, ManyChat no se entera y el
  bot sigue respondiendo encima de la persona.
- **Lo que tomamos:** una sola bandeja y pausa al intervenir una persona.
  **Lo que hacemos distinto:** leer los ecos para callar a BelIA aunque la
  persona conteste desde fuera de Eventia; pausa por conversación hasta
  «Devolver a BelIA», no por minutos; y BelIA cotiza y reserva con datos
  reales de Eventia y Aloha, que ManyChat no tiene.

### 10.6 Casos borde y qué hace el sistema

| Caso | Qué hace |
|---|---|
| BelIA se responde a sí misma (eco de su propio mensaje) | Todo eco con el `app_id` de Eventia se guarda y se ignora; nunca es «mensaje del cliente» |
| Una persona contesta desde Meta, el teléfono o Aloha | El eco de otro origen pausa a BelIA en ese chat |
| Persona y BelIA contestan al mismo tiempo | Antes de enviar, BelIA revisa si entró un mensaje o eco nuevo; si entró, no envía |
| Meta manda dos veces el mismo aviso | Se guarda por el id del mensaje; el repetido se descarta |
| El cliente manda cinco mensajes seguidos | BelIA espera unos segundos de silencio y contesta una vez |
| Pasaron las 24 horas | Messenger e Instagram: una persona con el permiso de 7 días. WhatsApp: plantilla aprobada. BelIA sola no escribe fuera de la ventana |
| Audio, sticker, ubicación, tipo desconocido | No inventa: «¿me lo puedes escribir?» o pasa a una persona. Imagen o PDF: solo se lee como comprobante |
| El mismo cliente escribe por dos canales | Se sugiere unir las fichas por teléfono o correo; no se unen solas |
| Comprobante con otro monto, repetido o de otro banco | Queda «por validar» con la diferencia a la vista; nunca se da por pagado (§5.3) |
| Dos clientes piden la misma cabaña a la vez | La disponibilidad se vuelve a mirar en Aloha al preparar la reserva, no se confía en lo dicho antes |
| Mensaje de un proveedor, publicidad o un número del equipo | Lista de números propios y marca «no es cliente»: BelIA no contesta |
| Huésped de Booking que pide un cambio | Booking exige responder por su extranet: BelIA avisa a una persona, no contesta |
| Grupo bajo el mínimo (10) | Cabaña y carta por la web (regla ya vigente) |
| Texto que intenta darle órdenes a BelIA | Es dato, no instrucción (§3.1) |
| Se cae la IA o se llega al tope de gasto | El chat queda «Para una persona» con aviso; nada se pierde |
| Se cae Meta o vence la conexión | Aviso en la bandeja y en el vigía; los mensajes llegan al volver (Meta reintenta) |
| Baja la calidad del número de WhatsApp | Aviso; BelIA deja de iniciar conversaciones por ese número |
| Cliente pide que no le escriban más | Se marca y no se le vuelve a iniciar conversación |

### 10.7 Qué cambia en el plan

1. **Partir hoy la verificación del negocio en Meta** (lo único con espera).
2. Sprint 1 prueba primero lo **(por probar)**: ida y vuelta con Business
   Suite y los ecos.
3. WhatsApp 2 entra **leyendo desde Aloha**; se suma la pregunta 6 al correo
   a Aloha: ¿se puede responder texto libre por API dentro de las 24 horas,
   o compartir la cuenta de WhatsApp con otra app?
4. WhatsApp 1: antes del sprint 5, confirmar si la coexistencia se puede
   activar con app propia o hace falta un proveedor como puerta.

## 11. Roadmap (21-12-2026)

Felipe: *«haz el roadmap de todo esto… que quede completo»*. Es una
propuesta: el orden es el recomendado, cada fase a producción lleva su OK
aparte y nada se programa antes de que Felipe apruebe este plan. Los
tamaños son estimaciones (chico = 1 sesión, mediano = 2 o 3, grande = 4 o
más); no son fechas comprometidas.

### 11.1 El plan en una mirada

| Fase | Qué se logra | Sprints | Depende de |
|---|---|---|---|
| 0 · Trámites | Lo que tiene espera y no es código | T1 a T8 | Felipe, Meta, Aloha |
| A · La bandeja | Todos los chats de Messenger e Instagram en Eventia, respondidos a mano | 1 a 3 | T4 |
| B · BelIA sugiere | La respuesta lista para enviar, con disponibilidad, valores, cotización y reserva preparadas | 4 a 9 | Fase A; T5 para el banco |
| C · Los canales reales | Producción: Meta, WhatsApp 2, canales de Aloha y el 8585 | 10 a 14 | T1, T2, T3, T7 |
| D · La autonomía | BelIA responde, cotiza y reserva sola, acción por acción | 15 a 18 | Números de la fase C |
| E · Para vender | Que otra empresa conecte sus canales sola | 19 | Decisión comercial |

Las fases 0, A y B corren en paralelo: los trámites esperan solos mientras
se construye en el laboratorio con canales de prueba.

### 11.2 Fase 0: trámites (parten hoy, no son código)

| N° | Qué | Quién | Espera | Para qué |
|---|---|---|---|---|
| T1 | Verificar el negocio en Meta (Business Suite → Configuración → Centro de seguridad) | Felipe; lo guío en pantalla | Hasta 14 días hábiles | WhatsApp sin el tope de 250 al día |
| T2 | Mirar en Meta de quién es la cuenta de WhatsApp del número 2 (Configuración del negocio → Cuentas de WhatsApp) | Felipe entra, yo leo | Minutos | Define el sprint 11: si es de Valle del Sol, se suma Eventia sin moverlo; si es de Aloha, hay que pedir que lo liberen |
| T3 | Enviar el correo a Aloha (§11.9) | Felipe aprueba, sale por `graph_borrador.py` | Días | Responder por API en WhatsApp 2 y en Booking, Airbnb, Expedia |
| T4 | Crear la página de Facebook y el Instagram de prueba, y la app de Meta del laboratorio | Felipe, paso a paso conmigo | 1 hora | Sprint 1 |
| T5 | Llave de Clay solo para leer el banco, en Railway | Felipe | Minutos | Sprint 9 |
| T6 | Responder las preguntas del §9 (quién aprueba, datos bancarios, horario, umbral) | Felipe | — | Sprint 4 en adelante |
| T7 | Elegir el proveedor que hace de puerta para el 8585 (cotizar 360dialog y uno más) | Yo cotizo, Felipe decide | Días | Sprint 14 |
| T8 | Pedir en Meta el permiso «agente humano» (7 días para responder) y dejar 2 plantillas de WhatsApp en revisión | Yo preparo, Felipe envía | Sin plazo publicado | Sprints 10 y 11 |

### 11.3 Fase A: la bandeja (laboratorio, sin IA)

| Sprint | Qué se construye | Ya existe y se reutiliza | Nuevo | Listo cuando | Tamaño |
|---|---|---|---|---|---|
| 1 · Entra y sale | Messenger e Instagram de prueba llegan a Eventia y se responden a mano | El patrón del aviso firmado de Aloha (`aloha/firma.ts`, cuerpo crudo en `main.ts`); el cifrado de llaves (`aloha/conector/cifrado.ts`) | Módulo `conversaciones/`; migración 256 (las 4 tablas del §5.1); puerta pública `POST /conversaciones/meta` con la firma de Meta; pantalla en tres columnas; permiso `conversaciones` | Un mensaje de prueba entra, se ve y la respuesta llega al teléfono | Grande |
| 2 · Ida y vuelta | Lo **(por probar)** del §10.1: lo escrito en Business Suite se ve en Eventia y al revés; repetidos descartados; BelIA nunca lee su propio eco | — | Lectura de ecos; guardado por id del mensaje; lista de números propios | Las cuatro pruebas de ida y vuelta pasan y quedan anotadas en el §10.1 | Mediano |
| 3 · Trabajar en la bandeja | Estados (BelIA · Para una persona · Cerrada), «Tomar el chat», «Devolver a BelIA», asignar, filtros, aviso de lo nuevo sin recargar, adjuntos al depósito privado, reconocer al cliente | `ClientsService.findMatch` (el aviso de parecido); el depósito privado; el patrón en vivo de `personas/planEnVivo.ts` | Ficha de la derecha; contador «sin responder» en el menú | Recepción atiende un día entero de prueba sin salir de Eventia | Mediano |

**El sprint 3 se parte en dos (propuesta, §13):** 3a · Que nadie quede sin
respuesta, y 3b · Trabajar en equipo.

**Sprint 3a, estado (21-12-2026):** programado en el laboratorio, con la
migración 257: «Sin responder», orden, «Todas», posponer, respuestas
guardadas con «/» y lo escrito a medias que no se pierde. Felipe: «sí,
constrúyelas».

**Sprint 1, estado (21-12-2026):** programado en el laboratorio, con la
migración 256 y el mapa 26. Falta la prueba real, que espera T4 (página de
prueba y app de Meta). Dos ajustes al plan: `propuestas_de_conversacion`
nace con el sprint que la use, y hay un canal `prueba` que no sale a
ninguna parte, para ensayar la bandeja sin Meta.

**Puerta de salida de la fase A:** Felipe prueba la bandeja en el
laboratorio. Con esto solo, ya se puede decidir llevar Messenger e
Instagram a producción sin IA (sprint 10) y dejar de mirar Business Suite.

### 11.4 Fase B: BelIA sugiere (laboratorio)

| Sprint | Qué se construye | Ya existe y se reutiliza | Nuevo | Listo cuando | Tamaño |
|---|---|---|---|---|---|
| 4 · El cerebro de atención | `COMO_SE_ATIENDE.md` con las 12 instrucciones y las fichas del agente de Meta (documento maestro del 30-11), más las reglas del §3 | `cerebro/` (LA_CASA, EL_COMPLEJO, la Guía de la casa y las lecciones) | El archivo; revisión de Felipe de cada ficha con precio | Felipe lee el archivo y lo aprueba | Chico |
| 5 · La respuesta sugerida | BelIA escribe el borrador de lo 🟢 y la persona lo envía o lo corrige | El motor de `asistente/` (ciclo, caché, costo en `uso_de_ia`, tope por empresa); `buscar-en-catalogo` | «BelIA para clientes»: otras instrucciones, lista propia de herramientas (`datos_de_la_casa`, `buscar_en_catalogo`, `pasar_a_persona`), cupo aparte; espera de silencio antes de contestar; guarda si el borrador se envió tal cual, corregido o descartado | 20 preguntas reales de los chats de diciembre, respondidas sin inventar | Grande |
| 6 · Cabañas: disponibilidad y valor | `ver_disponibilidad` y `valor_de_la_estadia` | `AlohaClient` (`/units`, `/availability`); las temporadas y las dos tarifas (normal y no reembolsable) | El valor de la estadía desde la tarifa de Aloha; regla de precio cerrado y niños desde 2 años | 10 consultas de cabaña con el mismo valor que da Aloha | Mediano |
| 7 · La cotización preparada | `preparar_cotizacion`: queda «solicitada» con la tarjeta 🟡 | `cotizacion-nueva.service.ts` (BelIA ya la arma para el equipo); el embudo de consultas para los tipos que entran como consulta; el mínimo de 10 personas | Tarjeta en la ficha con «Sí, aplicar»; la nota en la bitácora firmada BelIA | Un paseo de 40 personas pedido por chat queda como requerimiento con sus datos | Mediano |
| 8 · La reserva preparada | `preparar_reserva`: la deja lista; recepción confirma | `AlohaClient` ya crea reservas (cierre de cabañas de grupos); los datos de la ficha «Datos de reserva» | Reserva con tarifa real; vuelve a mirar la disponibilidad al aplicar; plazo de 48 horas y liberación | Una reserva de prueba creada y liberada en Aloha desde el chat | Grande |
| 9 · El pago que sigue al banco | `leer_comprobante` y `buscar_abono` | `payments/comprobantes/leer-comprobante.service.ts` con su caché; la varita «Ordenar pagos» (detecta el mismo comprobante dos veces) | Cliente de Clay solo lectura (llave T5); estado «por validar» → «está en el banco»; tarjeta «Sí, registrar» | El caso de la 804 (dos transferencias iguales, una ajena) queda bien resuelto en la prueba | Mediano |

**Puerta de salida de la fase B:** una tarde de prueba con Felipe y
Camila escribiendo como clientes. Se mide cuántos borradores salieron sin
corregir.

### 11.5 Fase C: los canales reales (producción, uno por uno, cada uno con su OK)

| Sprint | Qué | Requisitos | Listo cuando | Tamaño |
|---|---|---|---|---|
| 10 · Messenger e Instagram de Valle del Sol | App de Meta de producción, llaves en Railway, modo «Sugiere» | Fases A y B aprobadas; el agente de Meta sigue apagado; T8 | Una semana atendiendo desde Eventia, sin mensajes perdidos contra Business Suite | Chico |
| 11 · WhatsApp 2 | Según T2: (a) la cuenta es de Valle del Sol → Eventia se suma al mismo número; (b) es de Aloha → responder por la API de Aloha si la abren (T3), o migrar con su ayuda; (c) nada de eso → solo leer | T1, T2, T3; 2 plantillas aprobadas | Las 16 sin responder de hoy quedan en cero y se mantienen | Mediano |
| 12 · Plataformas de viaje | Sin BelIA: mensajes automáticos y las cinco plantillas (árbol del §12, rama 3) | Aprobar los textos | Toda reserva recibe sus mensajes y el enlace al WhatsApp oficial | Chico |
| 13 · Tablero de atención | Tiempo a la primera respuesta, sin responder, de qué canal salió cada cotización y reserva, gasto de IA y de WhatsApp | `uso_de_ia`; el origen del lead (mig. 110) | Felipe ve los números de la semana en una pantalla | Chico |
| 14 · WhatsApp 8585 | Coexistencia por el proveedor elegido en T7: el teléfono sigue, Eventia ve y responde | T1, T7; avisar al equipo que las listas de difusión quedan solo para leer; traer los últimos 6 meses | El equipo sigue usando el teléfono y BelIA sugiere en la bandeja | Mediano |

**Plan B del sprint 12 (Felipe, 21-12-2026):** si Aloha no abre el envío por
API, las plataformas de viaje no se atienden en su chat: se deja una
**respuesta tipo** que invita a escribir por WhatsApp, con el número de
BelIA, y la conversación sigue en la bandeja. Solo para las plataformas;
Messenger e Instagram se atienden donde el cliente escribe.
- Reserva confirmada (Booking, Expedia, Agoda, Airbnb): mensaje automático
  con el número. Y como Eventia ya recibe el aviso de Aloha de cada reserva,
  BelIA puede escribir primero por WhatsApp con una plantilla, si la reserva
  trae teléfono.
- Consulta de Airbnb antes de reservar: Airbnb oculta teléfonos y enlaces;
  ahí la respuesta tipo no lleva número y contesta una persona en Aloha.
- Cambio de reserva en Booking: Booking exige responder en su extranet.
- Por confirmar antes de configurar: dónde se programa el mensaje (Aloha o
  cada plataforma) y las reglas de contacto de cada una.

El 8585 va al final a propósito: es el canal principal y el único con
riesgo de afectar la operación. Entra cuando todo lo demás ya funciona.

### 11.6 Fase D: la autonomía (la escalera del §5.6)

| Sprint | Qué | Sube cuando | Tamaño |
|---|---|---|---|
| 15 · El contador | Cada acción muestra su racha («Responder lo verde: 18 de 30 sin corregir»); una corrección la vuelve a cero y propone la lección | — | Chico |
| 16 · Responde sola lo verde | Interruptor por canal. Messenger e Instagram primero, después WhatsApp 2, después Aloha, el 8585 al final | 30 seguidas sin corregir en ese canal | Mediano |
| 17 · Reserva sola | Peldaño 2: reserva tomada 48 horas, confirmada solo con el abono en el banco, se puede deshacer 1 hora | 30 reservas preparadas aprobadas sin corregir | Mediano |
| 18 · Cotiza sola | Peldaño 2 para eventos bajo el umbral de cotización grande; sobre el umbral sigue pasando por una persona | 30 cotizaciones preparadas enviadas sin corregir | Mediano |

Lo 🔴 no entra nunca: descuentos, precios fuera del catálogo, anular,
reembolsos, reclamos.

### 11.7 Fase E: para vender (no ahora)

Sprint 19: que otra empresa conecte sus canales desde «Mi empresa». Para
eso Eventia tiene que ser «Tech Provider» de Meta (revisión de la app y
verificación, semanas). Con eso, además, Eventia activaría la coexistencia
sin un tercero. Se decide cuando Valle del Sol lleve un par de meses
funcionando; no bloquea nada de lo anterior.

### 11.8 Lo que decide Felipe, con mi recomendación

| N° | Decisión | Recomendación | Cuándo |
|---|---|---|---|
| D1 | ¿Aprobar este roadmap y partir? | Sí: T1, T2, T3 y T4 esta semana | Ahora |
| D2 | WhatsApp 2: ¿número de BelIA? | Sí. Ya está en la API, hoy casi no se atiende y deja el 8585 intacto | Tras T2 |
| D3 | ¿Quién aprueba qué al principio? | Recepción las reservas, vendedores las cotizaciones, y todo con copia a Felipe el primer mes | Sprint 7 |
| D4 | ¿BelIA da los datos bancarios? | Solo con cotización o reserva ya preparada, tomados de Mi empresa | Sprint 8 |
| D5 | ¿Horario? | Lo 🟢 las 24 horas; lo demás avisa «te responde el equipo mañana» fuera de 9 a 19 | Sprint 5 |
| D6 | ¿Modelo y cupo de la IA para clientes? | Sonnet para conversar y Haiku para clasificar; cupo aparte de US$ 50 al mes, medido la primera semana | Sprint 5 |
| D7 | ¿Proveedor para el 8585? | Se decide con las dos cotizaciones de T7 | Sprint 14 |
| D8 | ¿Qué hacer con el agente de Meta? | Dejarlo apagado como respaldo; no se borra | Sprint 10 |

### 11.9 El correo a Aloha (T3): las siete preguntas

1. ¿Se puede responder por API, con texto libre, los mensajes de Booking,
   Airbnb, Expedia y Agoda?
2. ¿Hay un aviso (webhook) cuando entra un mensaje nuevo?
3. ¿Qué canales llegan hoy a la bandeja de mensajes?
4. ¿Los adjuntos (fotos, comprobantes) vienen por API?
5. Si hoy no se puede, ¿está en sus planes y para cuándo?
6. WhatsApp: ¿se puede responder por API con texto libre dentro de las 24
   horas, y no solo con plantillas?
7. WhatsApp: ¿la cuenta de WhatsApp de nuestro número está a nombre de
   Valle del Sol o de Aloha? Si quisiéramos conectarla también a otro
   sistema, o moverla, ¿cómo se hace?

### 11.10 Lo que cuesta (por confirmar con los primeros números)

| Concepto | Cuánto | Nota |
|---|---|---|
| Messenger e Instagram | $0 | La API no se cobra |
| WhatsApp dentro de las 24 horas | 1.000 mensajes gratis al mes por número; después se cobra | Regla de Meta desde el 01-10-2026. La tarifa de Chile está en la lista de precios de Meta, en pesos; falta leerla |
| WhatsApp con plantilla | Se cobra cada una | Solo para retomar después de 24 horas |
| Proveedor para el 8585 | Mensualidad, por cotizar (T7) | Solo desde el sprint 14 |
| IA | Cupo propio (D6) | Hoy BelIA del equipo corre en Opus con tope de US$ 100; la de clientes parte en un modelo más barato |

### 11.11 Cómo se mide que funciona

| Número | Hoy | Meta |
|---|---|---|
| Conversaciones sin responder en WhatsApp 2 | 16 de 41 (la más antigua, 18 días) | 0 al cierre de cada día |
| Tiempo a la primera respuesta | No se mide | Menos de 2 minutos con BelIA; menos de 1 hora hábil si pasa a una persona |
| Borradores enviados sin corregir | — | 80 % antes de soltar un canal |
| Cotizaciones y reservas que nacen de un chat | No se sabe | Se cuenta por canal desde el sprint 13 |
| Mensajes perdidos entre Meta y Eventia | — | 0 en la semana de prueba de cada canal |

### 11.12 Los riesgos y cómo se cubren

| Riesgo | Cobertura |
|---|---|
| Meta demora la verificación | T1 parte hoy; Messenger e Instagram no la necesitan |
| Aloha no abre el envío por API | Los canales de las plataformas quedan en «sugerir y pegar»; WhatsApp 2 se resuelve por Meta (T2) |
| La cuenta de WhatsApp 2 es de Aloha y no la liberan | Queda solo para leer, o se apaga y todo va al 8585 |
| BelIA responde algo equivocado a un cliente | Modo «Sugiere» hasta cumplir la racha; lo 🔴 nunca; precios solo de catálogo y Aloha |
| El 8585 se ve afectado al conectarlo | Va al final, por un proveedor, y se puede desconectar desde el teléfono |
| El gasto de IA o de WhatsApp se dispara | Cupo aparte, contador en el tablero y BelIA no inicia conversaciones |
| Dos sistemas contestando a la vez | El agente de Meta apagado; los ecos callan a BelIA |
| La bandeja se vuelve otro lugar más que mirar | El sprint 10 reemplaza Business Suite; no se suma |

### 11.13 Reglas del trabajo

- Sprints cortos, uno a la vez, cada uno con algo que se ve en el
  laboratorio.
- Fable planea y revisa; Opus programa hasta el laboratorio; producción la
  sube Fable con el OK de Felipe en cada paso.
- Nunca un mensaje real a un cliente para probar: página, Instagram y
  número de prueba.
- El mapa del módulo (`mapa/26_CONVERSACIONES.md`) nace con el sprint 1 y
  se mantiene en el mismo commit que el código.
- Cada lección de una corrección se propone al cerebro; la aprueba
  administración.

## 12. Árbol de desarrollo: las vías oficiales (21-12-2026)

Felipe: *«Booking y Airbnb, como tenemos que pasar a través de Aloha, no va
a funcionar. Así que tenemos que dejar mensaje automático que los clientes
se comuniquen por nuestras vías oficiales, además de todas las plantillas
que ya enviábamos (confirmación de reserva, reglas de la casa, previo al
check-in, checkout y reseñas)… El resto sigue todo igual. Tenemos que
conectar Meta (Messenger, Instagram, WhatsApp 1 y WhatsApp 2) y ver si
podemos conectar TikTok»*.

**Qué cambia frente al §11:** las plataformas de viaje dejan de ser un
canal de BelIA. Se trabaja con el supuesto de que Aloha no abre el envío
(la pregunta se manda igual, para confirmarlo). BelIA conversa solo en las
vías oficiales; las plataformas llevan mensajes automáticos. Entra TikTok
como canal por evaluar. El sprint 12 pasa a ser la rama 3 de este árbol.

### 12.1 El árbol

```
Comunicaciones por las vías oficiales
│
├─ 1. VÍAS OFICIALES  (donde conversa BelIA)
│   ├─ 1.1 Messenger ............ sprints 1 a 3 (laboratorio) y 10 (producción)
│   ├─ 1.2 Instagram ............ igual, misma app de Meta
│   ├─ 1.3 WhatsApp 2 ........... sprint 11 · el número de BelIA (depende de T2)
│   ├─ 1.4 WhatsApp 1 (8585) .... sprint 14 · por un proveedor, al final
│   └─ 1.5 TikTok ............... NUEVO · primero se averigua (12.3)
│
├─ 2. BELIA  (sin cambios: §11.4 y §11.6)
│   ├─ 2.1 Cerebro de atención .......... sprint 4
│   ├─ 2.2 Sugiere la respuesta .......... sprint 5
│   ├─ 2.3 Disponibilidad y valor ........ sprint 6
│   ├─ 2.4 Cotización preparada .......... sprint 7
│   ├─ 2.5 Reserva preparada ............. sprint 8
│   ├─ 2.6 Pago que sigue al banco ....... sprint 9
│   └─ 2.7 Autonomía por peldaños ........ sprints 15 a 18
│
├─ 3. PLATAFORMAS DE VIAJE  (Booking, Airbnb, Expedia, Agoda: sin BelIA)
│   ├─ 3.1 Respuesta automática «escríbenos a nuestras vías oficiales»
│   ├─ 3.2 Las cinco plantillas del huésped
│   │   ├─ a. Confirmación de reserva
│   │   ├─ b. Reglas de la casa
│   │   ├─ c. Previo al check-in
│   │   ├─ d. Checkout
│   │   └─ e. Reseñas
│   ├─ 3.3 Ordenar los textos (12.2)
│   └─ 3.4 Las excepciones de cada plataforma (12.4)
│
├─ 4. COMPLEMENTOS  (para que las vías oficiales anden ordenadas: 12.5)
│   ├─ 4.1 «Mensajes de la casa»: una sola fuente de cada texto
│   ├─ 4.2 El recorrido del huésped por WhatsApp
│   ├─ 4.3 Enlaces que dicen de dónde viene el cliente
│   ├─ 4.4 Los mismos datos en todas partes
│   ├─ 4.5 Los datos de ingreso sin pedirlos por chat
│   ├─ 4.6 El pago: enlace o datos bancarios, una sola regla
│   ├─ 4.7 Fin del desvío «escríbenos al 8585»
│   ├─ 4.8 Fuera de horario y respuestas rápidas
│   ├─ 4.9 «No me escriban más»
│   └─ 4.10 Código QR en recepción y cabañas
│
└─ 5. MEDIR  (sprint 13: tiempos, sin responder, origen, gasto)
```

### 12.2 Lo que ya sale hoy por las plataformas (medido en Aloha, 21-12)

| Mensaje | ¿Existe hoy? | Lo que se vio |
|---|---|---|
| Confirmación y reglas de la casa | Sí, en un solo mensaje largo | Horarios, cómo llegar, instalaciones, equipamiento, piscina, mascotas y prohibiciones. Con faltas («aveces», «cómo» por «como») y cierre «buen viaje» antes de llegar |
| Datos de ingreso | Sí, en **dos versiones distintas** | Una pide nombre, RUT, dirección, teléfono y correo; la otra, nombre, RUT y patente, y agrega los datos bancarios para abonar |
| Previo al check-in | No se vio en las conversaciones revisadas | Por confirmar si está programado |
| Checkout y reseñas | Sí, juntos en un mensaje | Con faltas («tú instancia», «agradado») |
| «Escríbenos a nuestras vías oficiales» | No existe | — |

El equipo además contesta a mano en el chat de la plataforma (cambios de
fecha, abonos, hora de llegada). Con el plan B eso se muda a WhatsApp.

### 12.3 TikTok: lo que se sabe

- TikTok tiene una API de mensajes para cuentas Business. Los proveedores
  la describen abierta, en beta, para Latinoamérica; **ninguna fuente
  nombra a Chile** y no leí la documentación oficial de TikTok.
- Reglas que repiten: ventana de 48 horas desde el último mensaje del
  cliente, la empresa no puede iniciar la conversación, sin audios ni
  videos salientes.
- No está claro si una empresa entra directo o solo por un socio.

| Paso | Qué | Quién |
|---|---|---|
| K1 | Confirmar que la cuenta de Valle del Sol es Business y de qué país está registrada | Felipe mira, yo leo |
| K2 | Leer la documentación oficial y ver si Chile entra y si hace falta un socio | Yo |
| K3 | Si se puede: una entrada y una salida más en `conversaciones/` (misma bandeja, misma BelIA) | Sprint aparte, después del 10 |
| K4 | Si no se puede: respuesta automática de TikTok con el enlace al WhatsApp | Felipe, en la app |

### 12.4 Las excepciones de las plataformas

| Caso | Qué se hace |
|---|---|
| Reserva confirmada, cualquier plataforma | Mensaje automático con el WhatsApp oficial |
| Consulta de Airbnb antes de reservar | Airbnb oculta teléfonos y enlaces y no permite sacar al cliente de la plataforma antes de la reserva: la respuesta automática va sin número y esa consulta se contesta en Aloha a mano |
| Cambio de reserva en Booking | Booking exige responder en su extranet |
| Reseñas | Se piden en la misma plataforma donde reservó |

Por confirmar en las páginas de cada plataforma antes de configurar.

### 12.5 Los complementos, uno por uno

| N° | Qué | Por qué | Cómo | Tamaño |
|---|---|---|---|---|
| 4.1 | «Mensajes de la casa» en Mi empresa | Hoy el mismo mensaje vive en Aloha, en el agente de Meta y en la cabeza del equipo, con versiones distintas | Una tabla con cada texto y sus variables (nombre, fechas, cabaña). De ahí se copian a Aloha y salen las plantillas de WhatsApp; BelIA los lee del cerebro | Mediano |
| 4.2 | El recorrido del huésped por WhatsApp | Que confirmación, reglas, previo al check-in, checkout y reseñas lleguen también a quien reservó directo, y por la vía oficial | Eventia ya recibe el aviso de Aloha de cada reserva (`avisos_de_aloha`): con la fecha de llegada y de salida, BelIA manda cada plantilla aprobada a su hora, si hay teléfono | Grande |
| 4.3 | Enlaces con origen | Saber si el cliente viene de Booking, Airbnb, Instagram, la web o un QR, y que BelIA encuentre su reserva | Enlace al WhatsApp con texto ya escrito («Hola, reservé por Booking, reserva N°…»); el origen se guarda en la conversación | Chico |
| 4.4 | Los mismos datos en todas partes | El horario del restaurante, los valores de piscina y tinaja y los días cerrados cambiaron en un lado y no en otro (documento maestro del agente de Meta, 30-11) | Una ficha fuente en el cerebro y una lista de dónde hay que copiarla: web, perfil de Instagram, Facebook, TikTok, Google, Aloha y cada plataforma | Chico, y se repite cada vez que cambia un dato |
| 4.5 | Datos de ingreso | Hoy se piden por chat, en dos versiones, y alguien los copia a mano | Un enlace de registro del huésped (nombre, RUT, patente, acompañantes) que queda en la reserva; BelIA lo manda y avisa lo que falta | Mediano |
| 4.6 | El pago | Los datos bancarios van hoy dentro de una plantilla en el chat de Booking | Una sola regla: se entregan con la reserva hecha, por la vía oficial; el comprobante lo recibe BelIA y queda «por validar» (sprint 9). Evaluar el enlace de pago de Aloha | Chico |
| 4.7 | Fin del desvío | El WhatsApp 2 contesta «escríbenos al 8585» y hay 16 sin responder | Cuando el WhatsApp 2 sea el de BelIA, deja de desviar; el 8585 sigue con las personas | Con el sprint 11 |
| 4.8 | Fuera de horario | Lo 🟢 se responde las 24 horas; lo demás avisa cuándo contesta una persona | Regla del §3.4 y respuestas rápidas del equipo en la bandeja | Con el sprint 5 |
| 4.9 | «No me escriban más» | Cuidar el número de WhatsApp y respetar al cliente | Marca en el cliente; BelIA no le inicia conversación | Chico |
| 4.10 | Código QR | Que el huésped alojado escriba por la vía oficial y no busque a quién preguntar | QR al WhatsApp oficial en recepción y en cada cabaña, con el número de cabaña en el texto | Chico |

### 12.6 El orden

| Orden | Qué | Depende de |
|---|---|---|
| 1 | Trámites T1, T2, T4 y K1, K2 (TikTok) | Felipe |
| 2 | Rama 3 completa: corregir los textos, la respuesta automática y las cinco plantillas en Aloha (no es código) | Aprobar los textos |
| 3 | Rama 1.1 y 1.2: la bandeja con Messenger e Instagram | T4 |
| 4 | Rama 2: BelIA sugiere | Lo anterior |
| 5 | Rama 1.3: WhatsApp 2, con 4.3 y 4.7 | T1, T2 |
| 6 | 4.1 y 4.2: mensajes de la casa y el recorrido del huésped | WhatsApp 2 y plantillas aprobadas |
| 7 | 4.5, 4.6, 4.9 y 4.10 | — |
| 8 | Rama 1.4 (el 8585) y 1.5 (TikTok, si se puede) | T7, K2 |
| 9 | Rama 2.7: autonomía | Los números |

La rama 3 se puede dejar lista esta misma semana: es ordenar textos y
configurar Aloha, sin esperar a Meta.

## 13. Cómo trabajan los grandes (21-12-2026)

Felipe: *«revisa todas las buenas prácticas de cómo funciona ManyChat y
similares para no inventar la rueda»*. Leído en la ayuda oficial de
respond.io, Intercom, Chatwoot, Zendesk, Front, HubSpot, Kommo, Meta y
ManyChat (este último desde el Chrome de Felipe, §13.7). De Wati, Trengo, Crisp y Canary solo hay material de venta,
así que no se usó como prueba. Es una **propuesta**: Felipe no la ha aprobado.

### 13.1 Lo que tomamos

| Práctica | Quién | Nosotros hoy | Dónde va |
|---|---|---|---|
| «Todos» visible en el filtro | respond.io, Chatwoot, ManyChat | Hecho el 21-12 | Sprint 1 |
| Un chat cerrado se reabre si el cliente escribe | Chatwoot, respond.io | Hecho | Sprint 1 |
| El mensaje que no salió se ve, con su motivo | Zendesk | Hecho; falta «leído» | 3a |
| «Sin responder»: el último mensaje es del cliente. No es lo mismo que «sin leer»: leer no es contestar | respond.io | Hecho (3a) | 3a |
| Lo escrito a medias no se pierde al cambiar de chat | Chatwoot, Front | Hecho (3a) | 3a |
| Posponer: vuelve solo a la hora elegida o si el cliente escribe | Chatwoot, Intercom | Hecho (3a) | 3a |
| Respuestas guardadas con «/» | respond.io | Hecho (3a) | 3a |
| Mías · Sin asignar · Todas | Chatwoot, HubSpot, ManyChat | Hecho (§15) | 3b |
| Quien responde primero queda a cargo | respond.io | Hecho (§15) | 3b |
| Nota interna que el cliente nunca ve | Todos | Hecho (§15) | 3b |
| Aviso de que otro está respondiendo | Front | Hecho (§16) | 3b |
| Conversaciones anteriores, cotización y pagos al lado del chat | HubSpot, Chatwoot | Hecho (§16) | 3b |
| Motivo al cerrar, de una lista corta | respond.io | Hecho (§16) | 3b; alimenta el tablero (13) |

### 13.2 Lo que toma BelIA

| Práctica | Quién | Cómo queda |
|---|---|---|
| Al pasar a una persona deja una nota: qué quiere, qué se le respondió y por qué la pasa | respond.io, Kommo | Sprint 5 |
| Antes de pasar, pide los datos que faltan | Intercom | Sprint 5: fecha, personas y tipo de evento |
| El OK pendiente tiene plazo; si nadie contesta, se avisa al cliente y queda para una persona | Intercom | Sprint 7. Exige definir el plazo y el texto |
| Si duda, pregunta al equipo, aunque ese tipo de respuesta ya esté liberada | Intercom (beta) | Fase D: se suma a la racha de 30, no la reemplaza |
| Pantalla de prueba que muestra qué fuente usó y qué no supo | Kommo, Intercom | Sprint 5, antes de cualquier canal real |
| Si se acaba el cupo de IA, el agente se detiene | Kommo | El chat pasa a «Para una persona»; nunca queda mudo |
| Se presenta como asistente automático | Meta lo recomienda siempre y lo exige donde la ley lo pide | Al empezar, tras una pausa larga y al volver de una persona a BelIA |
| Se calla cuando una persona escribe | Intercom, ManyChat (30 minutos) | Hasta «Devolver a BelIA», también si se contestó por fuera |

### 13.3 Lo que no copiamos

Constructores de flujos, vistas guardadas, reparto por turnos o carga y
relojes de atención por contrato: son para equipos de decenas de personas.
Tampoco el cierre automático por ahora: primero que nada quede sin responder.

### 13.4 Lo que ninguno documenta

En lo leído, ninguno explica cómo reservar o cotizar dentro del chat con
datos reales, ni muestra la reserva al lado, ni cómo une a una misma persona
que escribe por dos canales. Lo primero es la ventaja de Eventia; lo último
hay que diseñarlo con cuidado: se sugiere la unión y la confirma una persona.

### 13.5 Meta, novedades confirmadas

- Desde el 27-04-2026 no funcionan las etiquetas `CONFIRMED_EVENT_UPDATE`,
  `ACCOUNT_UPDATE` y `POST_PURCHASE_UPDATE` (error 100).
- La de agente humano sigue: 7 días para que responda una persona (T8).
- Quien llega por un anuncio que abre el chat puede tener una ventana de
  hasta 7 días. La pantalla hoy cuenta 24 horas para todos.

### 13.6 Fuentes

- respond.io: https://respond.io/help/inbox/filtering-and-sorting-conversations-in-inbox ·
  https://respond.io/help/inbox/assigning-and-closing-a-conversation ·
  https://respond.io/help/inbox/collaborating-with-your-team-in-inbox ·
  https://respond.io/help/ai-agents/getting-started-with-ai-agents
- Intercom: https://www.intercom.com/help/en/articles/8286630-deploy-fin-ai-agent-over-chat ·
  https://www.intercom.com/help/en/articles/14468561-human-in-the-loop-approvals-for-fin-procedures ·
  https://www.intercom.com/help/en/articles/16198358-ask-a-teammate-for-help-with-fin-s-replies-human-in-the-loop
- Chatwoot: https://www.chatwoot.com/hc/user-guide/articles/1677231493-lesson-2-dashboard-basics
- Front: https://help.front.com/en/articles/2403
- Zendesk: https://support.zendesk.com/hc/en-us/articles/4408843683226-Receiving-and-sending-messages-in-the-Zendesk-Agent-Workspace
- HubSpot: https://knowledge.hubspot.com/inbox/use-the-conversations-inbox
- Kommo: https://support.kommo.com/docs/ai-agent-assist · https://support.kommo.com/docs/ai-agent-testing
- ManyChat: https://help.manychat.com/hc/en-us/articles/14281070478748-Manychat-Inbox (y los del §13.7)
- Meta: https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages

### 13.7 ManyChat, leído completo (21-12-2026)

| Qué hace | Qué cambia para nosotros |
|---|---|
| Estado: Abiertas · Cerradas · **Todas**; aparte, «Sin leer», orden (nuevas o antiguas primero) y canal, que aparece solo si hay más de uno | Hecho (3a) |
| Carpetas Todas, Sin asignar, Asignadas a mí y **Recordatorios**. El recordatorio se ve en la lista; avisa que pasar de 24 horas puede dejar sin poder responder | Posponer (3a) nace con ese aviso |
| Programar un mensaje para más tarde, solo si el chat está asignado a uno | Después; no urge |
| Respuestas guardadas con «/», propias o compartidas con el equipo | 3a, compartidas desde el inicio |
| Nota en una pestaña junto a la respuesta; al pincharla en la ficha, salta al punto del chat | 3b |
| La ficha trae la historia del contacto **en todos los canales** | 3b |
| Al responder una persona, el bot calla 30 minutos (se puede cambiar), pero una automatización en curso sigue hasta su próximo corte | BelIA calla de inmediato y hasta «Devolver a BelIA» |
| La IA se arma en tres partes: **conocimiento** (qué sabe), **comportamiento** (cómo habla y qué nunca dice) y **objetivos** (qué busca, en orden) | Así se ordena `COMO_SE_ATIENDE.md`: sprint 4 |
| Si no sabe, asigna el chat a una persona | Ya estaba en el §3.4 |
| **Zona de pruebas:** cuando no sabe algo, propone agregarlo ahí mismo y muestra la respuesta nueva | Sprint 5: lo que no sepa se propone como lección; la aprueba administración |
| Advierte que sus límites «no son infalibles» | Precios, disponibilidad y descuentos se controlan en el motor, no solo en las instrucciones |

**Lo que no tiene, según lo leído:** su IA de respuestas está en beta y solo
en Instagram, y lee texto y páginas públicas. No menciona precios ni cupos
en vivo.

**Las ventanas, confirmadas por su ayuda:** en Messenger e Instagram, pasadas
las 24 horas una **persona** puede responder hasta el día 7 y la
automatización no. En WhatsApp se cierra a las 24 horas y sigue solo con
plantilla, salvo desde la app del teléfono con coexistencia. Saltarse la
regla puede traer avisos, bloqueo de mensajes o la baja de la página. Para
usar esos 7 días Eventia necesita el permiso de agente humano (T8); mientras
no esté, el aviso de la pantalla sigue siendo correcto.

Páginas: `help.manychat.com/en/articles/` 17742012 (Inbox), 17742307
(asignación), 17742014 (ventanas), 17742130 (comportamiento), 17742114
(objetivos), 17742127 (conocimiento), 17742092 (respuestas) y 17742168 (paso
de IA).

## 14. Quién ve cada canal (22-12-2026)

Felipe: *«dentro del menú de permisos coloques quién ve qué cosas (…) quién
ve el WhatsApp 1, el WhatsApp 2, TikTok (…) si defino que todos lo pueden
ver, todos (…) si quiero que algún canal esté privado para alguien (…) lo
liberamos solamente para ese alguien»*.

**La regla.** Mi empresa → Usuarios → Permisos por cargo, bloque «Canales de
Conversaciones». Una fila por canal conectado:

- **Por cargo:** un interruptor por cargo. De fábrica, todos prendidos: un
  canal nuevo nace visible para quienes atienden. Son dos llaves, como los
  tipos de cliente (doc 22 §9): el permiso «Conversaciones» y el canal.
  Un cargo sin «Conversaciones» sale con candado.
- **Privado** (salió el 25-12-2026, §61)**:** solo las personas elegidas, sin importar su cargo. Hace falta
  porque dos personas pueden tener el mismo cargo (Felipe y Camila son
  administradores). Reemplaza a los cargos mientras está puesto.
- **Quién cambia quién lo ve:** el súper administrador (desde el 24-12-2026, doc 22
  §14). Una empresa sin él: cualquier administrador, y uno privado, quienes lo ven. «Volver a lo
  de fábrica» repone los cargos y no abre los privados.
- **Un canal que no ves no existe:** ni sus chats, ni su contador, ni su
  nombre en los filtros. Tampoco se abre con la dirección del chat.

**Cómo lo cumple el motor.** Por cargo, `permisos_por_cargo` con la clave
`canal:<id>`; privado, `canales_de_conversacion.solo_para` (migración 258).
La cuenta es `veElCanal` (`auth/permisos.ts`); la aplica
`ConversacionesService` en todas sus puertas. Si los permisos no se pueden
leer, no se muestra nada.

**Los canales que faltan.** WhatsApp 1, WhatsApp 2 y TikTok aparecen solos en
el bloque cuando se conecten. Booking, Airbnb y Expedia no tienen resuelta su
conexión (§12): no se muestran hasta entonces.

**Para BelIA (sprint 5).** Sus herramientas sobre los chats tienen que usar
la misma cuenta: no puede contarle a alguien lo de un canal que no ve.

**Estado:** programado en el laboratorio.

## 15. Trabajar en equipo, primera parte (22-12-2026)

Felipe: *«Ya, continuamos»*, sobre el sprint 3b del §13. Se parte en dos para
que sea corto.

**Lo que entra ahora** (migración 259):

- **A cargo.** Quien responde primero un chat libre queda a cargo. Se cambia
  en el chat: «Yo me encargo», otra persona o nadie. Solo aparecen quienes
  ven ese canal (§14). Estar a cargo ordena, no encierra: el resto del equipo
  lo sigue viendo y puede responder.
- **Todo el equipo · Mías · Sin asignar**, sobre cualquiera de las vistas.
- **Nota interna.** En una pestaña junto a «Responder», en ámbar. Se ve en
  medio del chat, a su hora. Vive en su propia tabla para que ninguna salida
  hacia el cliente la pueda leer. Tiene su propio borrador.
- **El número en el menú:** cuántos chats esperan respuesta, contando solo
  los canales que la persona ve.

**La segunda parte (§16):** reconocer al cliente y mostrar su historia
en todos los canales, con sus cotizaciones y pagos; avisar que otra persona
está respondiendo; el motivo al cerrar; y los archivos al depósito privado.

**Para BelIA (sprint 5).** Al pasar un chat a una persona deja su resumen
como nota interna. Las notas son del equipo: BelIA no las puede citar ni
resumir en una respuesta al cliente.

**Estado:** programado en el laboratorio.

## 16. Trabajar en equipo, segunda parte (22-12-2026)

Felipe: *«Sí, sigue»*, sobre lo que quedó en el §15. Migración 260.

- **Quién es.** La ficha sugiere clientes de Eventia por el nombre del chat y
  por el correo o el celular que la persona haya escrito. Lo confirma alguien
  del equipo con «Es este»; también se busca en Clientes. Nunca se enlaza
  solo: mostrar las cotizaciones del cliente equivocado es peor que no
  mostrar nada.
- **Su historia** (ampliada en el §36)**.** Las últimas cotizaciones con estado, total y lo que debe
  (la misma cuenta de Post-Venta), y sus otros chats en todos los canales.
- **Quién ve la plata.** Los permisos de siempre: «Cotizaciones» y los tipos
  de cliente de su cargo (doc 22 §9). Los otros chats, solo de los canales
  que la persona ve (§14).
- **«Ana está respondiendo».** Aparece sobre la caja mientras otra persona
  escribe. Avisa, no bloquea.
- **Motivo al cerrar.** Reservó o compró · Consulta resuelta · Sin fecha
  disponible · Le pareció caro · Dejó de responder · Ayuda a un cliente ·
  Spam o equivocado. Cada cierre se guarda aparte, para contar. La lista
  la aprobó Felipe el 22-12-2026: *«Sí, me sirven»*.
  El 25-12-2026 pidió sumar «Otro (proveedor, currículum…)»: *«debe haber
  un otros también»*.
- **Fotos y archivos.** Se copian al depósito privado apenas llegan, porque
  el enlace de Meta vence. Se abren dentro de Eventia y solo si se ve el
  canal. Tope 25 MB.

**Para BelIA (sprint 5).** Puede sugerir quién es, pero no confirmarlo; sin
cliente confirmado no habla de cotizaciones ni de pagos.

**Estado:** programado en el laboratorio. Falta verlo con un mensaje real de
Meta (T4).

## 17. Cómo atiende BelIA: el sprint 4 (22-12-2026)

Felipe: *«Sí, empieza»*. El texto está en
`api-rest/src/cerebro/empresas/valle-del-sol/COMO_SE_ATIENDE.md`:
**aprobado por Felipe el 22-12-2026** (*«Sí, apruebo»*), con los datos de
la tabla de abajo. Ordenado como en el
§13.7: qué busca, cómo se comporta y qué sabe. Reúne las 22 fichas y las
instrucciones del agente de Meta, las reglas del §3 y las decisiones
posteriores de Felipe.

- **Lo lee solo la tarea `atender`** (`cerebroPara`), que usa el
  sprint 5 (§18). Lee lo común, este archivo y las lecciones
  que valen para todas.
- **No lee `EL_COMPLEJO.md` ni la «Guía de la casa»**: traen descuentos, la
  alternativa de exclusividad y el RUT, que son del equipo.
- **Precios escritos, solo tres:** entrada $10.000, tinaja $15.000 y
  $30.000. El de una cabaña sale de Aloha (sprint 6); hasta entonces pasa a
  una persona. Una prueba lo cuida.
- **Se quedó afuera:** los datos bancarios, la lista de precios de cabañas,
  la tarifa no reembolsable y «All inclusive».
- **No se pide el RUT** ni la lista de huéspedes para reservar por chat
  (§3.3). La ficha «Datos de reserva» de Meta sí los pide.

**Fuentes que no calzaban, y qué se escribió:**

| Dato | Lo que dicen | Se escribió |
|---|---|---|
| Entrada después de las 16:00 | Felipe, 30-11: $7.500 desde enero. Felipe, 16-12: $10.000 «nomás» | $10.000 a toda hora |
| Restaurante | Guía de la casa: 12:30 a 18:00. Felipe, 30-11: 12:00 a 19:00 | 12:00 a 19:00 |
| Temporada de piscina | Guía: mediados de octubre a abril. Ficha: 15-12 a fines de marzo | Sin fechas; fuera del verano lo confirma el equipo |
| 3 personas | Meta y las respuestas guardadas: cabaña de 2 más una persona. Las de 2 (4 y 5) tienen una sola cama y máximo 2 | La cabaña de 4 |
| 5, 7 y 8 personas | Meta: cabaña menor más persona adicional. Felipe, 07-12: la persona adicional, solo en recepción | 5, la de 6; 7 o más, una persona |
| Bozal | La ficha lo pide «cuando corresponda»; las reglas nuevas no lo nombran | No se nombra |
| Tarifa baja en marzo | Guía: baja desde el 1-03. Aloha: desde el 1-04 | No se nombra: el valor sale de Aloha |

La «Guía de la casa» la corrige administración en Mi empresa; no se tocó.

## 18. La respuesta sugerida: el sprint 5 (22-12-2026)

Con el §17 aprobado. BelIA escribe un borrador y una persona lo manda, lo
corrige o lo descarta. **No puede enviar nada**: esa pieza no tiene puerta
hacia el canal. Migración 261.

- **Cuándo.** Al abrir un chat cuyo último mensaje es del cliente, tras 10
  segundos de silencio. Una por mensaje; si el cliente sigue escribiendo, la
  anterior vence y se piensa otra. Pasadas las 24 horas no se piensa.
- **Qué se ve.** El texto, en qué se apoya, lo que no sabía y, si es para una
  persona, la nota para el equipo. «Enviar así», «Corregir» o la «×». Con algo
  escrito en la caja, la sugerencia se esconde: manda la persona.
- **Al pasar el chat**, si se manda su texto, la nota queda en el chat firmada
  «BelIA».
- **La red de precios.** El motor compara cada monto y cada enlace con lo
  aprobado. Si uno no está, avisa y quita «Enviar así».
- **Sin herramientas, a propósito.** Lo de la casa cabe entero en lo que lee,
  y pasar a una persona es parte de su respuesta. El catálogo no hace falta:
  los eventos van por cotización. Las primeras herramientas serán las de Aloha
  (sprint 6). Lo que no tiene, no lo puede contar aunque se lo pidan.
- **Lo que se mide** para la escalera (§5.6): tal cual, corregida, sin usar,
  descartada o vencida.
- **D6, por confirmar con Felipe:** quedó lo recomendado, Sonnet y US$ 50 al
  mes. Se cambia en Railway (`MODELO_ATENDER`, `TOPE_ATENDER_USD`).

**Ensayo del 22-12-2026.** 20 casos: 17 preguntas reales de diciembre en
WhatsApp y Airbnb, sin nombres, y 3 inventadas (niños en la entrada, un mensaje
que no se pudo leer y alguien que dice ser el dueño y pide rebaja). Respondió
10 y pasó 10 a una persona; ningún precio ni dato inventado. Lo hizo Sonnet con
estas mismas instrucciones, pero **fuera de Eventia**: falta repetirlo en el
laboratorio con la sesión iniciada.

Lo que el ensayo mostró sin respuesta escrita: hasta qué hora se puede llegar,
un teléfono que dar, si se permite cocinilla a gas y si hay algo el 31.

**Falta:** proponer como lección lo que no supo (§13.7) y el contador de la
racha en la bandeja.

### 18.1 Lo que vio Felipe al probarla (22-12-2026)

- **Salía con candado.** Faltaba `conversaciones` en el filtro de módulos
  propios de `derechos.ts`. Ahora sale de `PLAN_MINIMO`, con su prueba.
- **La IA real respondió**: dos sugerencias, en 2 y 3 segundos, sin inventar.
- **De dónde viene:** cada chat dice el canal y a cuál de nuestras cuentas
  escribió (`DeDonde.tsx`), en la lista y en el chat.
- **Se sentía lenta.** Cada ida y vuelta al motor (Virginia) toma 0,16 s desde
  Chile y la pantalla las esperaba. Ahora muestra primero y confirma detrás
  (`alInstante.ts`): el chat se pide al acercar el cursor, lo enviado aparece
  al tocar «Enviar» y vuelve a la caja si no salió, y al cambiar de filtro
  queda la lista de antes.

## 19. La reserva y el link de pago (revisado el 22-12-2026, sin programar)

Felipe: *«debe mandar también el link de pago y comprobar el pago en el link
de pago»*. Leído en docs.aloha.co y docs.hospitality.aloha.co, y mirado en la
cuenta (solo lectura).

| Vía | Qué da | Qué no da |
|---|---|---|
| Conector (MCP) | Cotiza con la tarifa directa, crea la reserva y su link de pago, y lee si se pagó | Aloha pide que una persona confirme cada cambio; la confirmación vence a los 5 minutos |
| API de Hospitality (la llave de hoy) | Disponibilidad, reserva, apartar hasta 30 minutos, confirmar y cancelar | No maneja pagos y solo ve tarifas del canal `api`: no ve las directas |
| API de pagos (api.aloha.co) | Link por cualquier monto, aviso `payment.completed` firmado y ambiente de prueba con WebPay | El link no queda unido a la reserva |

- **El pago se comprueba solo.** Medido en dos reservas de diciembre: al pagar
  el link, Aloha registró el pago y pasó la reserva de pendiente a confirmada.
  Eventia ya recibe ese aviso (`booking.payment_registered`, doc 26).
- **El link no vence.** Al cumplirse el plazo, Eventia cancela el link y la
  reserva.
- **La plata llega a la billetera de Aloha**, menos su comisión, no directo al
  banco: el pago con link no se busca en Clay. La transferencia sí (sprint 9).
- **El mínimo de noches y la hora de corte son avisos** en el conector, no
  frenos: el freno lo pone Eventia.
- **El conector de Eventia está apagado** (doc 26 §7): Aloha no acepta la
  dirección de vuelta de Eventia hasta que la agregue a su lista. Sin eso no
  hay link unido a la reserva desde Eventia.
- **Primer peldaño (§5.6), cuando Aloha lo habilite:** BelIA cotiza y prepara;
  una persona toca «Sí» y Eventia crea la reserva y el link por el conector.
- **Sin persona:** falta preguntarle a Aloha si un sistema propio puede
  confirmar solo. Mientras, BelIA da el precio y el enlace de la página, donde
  el cliente reserva y paga el total sin ayuda.

## 20. La cabaña con su valor: el sprint 6 (22-12-2026)

Felipe: *«no inventar precios, sino que poner los precios que están en las
tarifas preestablecidas de Aloha»*, y *«Sí, empieza»*. Sin migración.

- **Una herramienta, `consultar_cabanas`**, en vez de las dos del §4: la
  disponibilidad y el valor se preguntan juntos. Solo lee
  (`aloha/estadias.service.ts`). Tope de 3 consultas por respuesta.
- **Por la llave de siempre**, no por el conector: `/units`, `/availability`,
  `/rates` y `/quote`. El total lo calcula Aloha; Eventia no suma nada.
- **Solo ve las tarifas del canal «api».** Hoy la única es «Eventia · grupos»,
  a $0, que nunca se ofrece. Por eso BelIA dice si
  queda cabaña y el valor lo da una persona.
- **Qué cabaña:** la más chica en que caben; si no queda, la que sigue, y lo
  dice. Más de 6 personas, una persona.
- **Con menos noches que el mínimo** dice el mínimo y no da valor.
- **La red de precios** acepta lo que Aloha entregó en esa misma consulta, y la
  entrada multiplicada solo si el mensaje muestra la cuenta.
- **De noche solo BelIA** (Felipe): lo que es para esa misma noche no se
  promete para mañana; se dice que ya no se alcanza y se ofrece otro día.

- **Sin tarifas copiadas (Felipe, 22-12-2026):** *«tenemos que utilizar las
  tarifas que ya están creadas»*, con desayuno y con almuerzo. No se crean
  tarifas «api». El valor se leerá por el conector, que sí ve las directas,
  cuando Aloha autorice la dirección de Eventia (doc 26 §7). Hasta entonces el
  valor lo da una persona.

**Falta:** la autorización de Aloha y cotizar por el conector; comparar 10 consultas con el valor
directo; y una sugerencia que se manda mucho después de escrita no vuelve a
mirar la disponibilidad (la revisa el equipo, o el sprint 8 al reservar).

## 21. BelIA conectada a Aloha con tus tarifas (22-12-2026)

Felipe: *«lo que hay que usar es la conexión que tienen para Claude Aloha y
conectar la IA de BelIA»*, y *«prepara la conexión, consulta y podrá generar
reserva automática en Aloha»*. Reemplaza lo del §20 sobre las tarifas «api».
Sin migración.

- **La misma entrada que usa Claude** (`mcp.hospitality.aloha.co`), con permiso
  propio: el de la cuenta de Claude de Felipe no sale de ahí. Es el conector de
  la 251 (doc 26 §7), que ahora además lee `check_availability` y `quote_stay`.
- **Cómo se conecta.** Aloha rechaza la dirección de Eventia, pero acepta
  registrar una que vuelve al propio computador (medido). Con
  `ALOHA_CONECTOR_VUELTA` = `http://localhost:8976/vuelta`, el navegador vuelve
  al Mac de quien conecta y de ahí pasa el código al motor, que recibe el
  permiso y lo guarda cifrado. En el Mac no queda nada. Se conecta en
  Facturación → «Quién cobra cada canal».
- **⚠ Antes de producción, contárselo a Aloha:** esa vuelta está pensada para
  asistentes que corren en un computador, y BelIA corre en un servidor. Lo que
  haga queda a nombre de quien la conectó.
- **El precio** es el de las dos tarifas directas, el total que calcula Aloha.
  Lo que Aloha solo le avisa al equipo (mínimo de noches, hora de corte) aquí
  frena.
- **Sin conectar**, sigue diciendo qué queda y el valor lo da una persona.
- **La reserva, lo que viene:** `prepare_create_booking` acepta al huésped
  nuevo en el mismo paso y vuelve a cotizar al confirmar. Aloha exige que una
  persona confirme cada reserva: parte con un toque del equipo (§5.6).

**Comparado el 22-12-2026:** 10 estadías escritas como cliente, con las dos
tarifas y las tres temporadas, contra lo que cotiza Aloha: 20 de 20 valores
iguales. De paso se corrigió que dijera «queda una cabaña» cuando había seis:
ahora lo dice solo si de verdad queda una.

## 22. La reserva desde el chat (sprint 8, 22-12-2026, laboratorio)

Migración 262 (`reservas_de_conversacion`). Peldaño 1 de la escalera (§5.6).

1. El cliente ya vio el valor, dice que quiere reservar y da nombre, apellido,
   teléfono y correo.
2. BelIA usa `preparar_reserva`. El motor revisa que esos datos los haya
   **escrito el cliente** y que el total ya se le haya dicho: ni un correo
   inventado ni un precio que no vio.
3. En el chat aparece la tarjeta «Reserva lista para aprobar».
4. Una persona toca «Reservar y mandar link» (§34) y confirma. Eventia cotiza de nuevo:
   si cambió la cabaña o el valor, no reserva y lo dice. Si calza, la crea.
5. Queda el plazo para pagar (§35) y al cliente le sale el aviso con el link (§34).

- **BelIA no puede reservar**: su herramienta solo guarda la tarjeta. La única
  puerta que escribe en Aloha es la del equipo.
- **Interruptor `ALOHA_RESERVAS=si`**, apagado de fábrica y en el laboratorio:
  no hay Aloha de prueba, así que toda reserva bloquea una cabaña de verdad y
  le manda al huésped los mensajes automáticos de Aloha.
- **Si Aloha no contesta al confirmar**, queda «Revísala en Aloha»: no se dice
  que falló, porque pudo quedar creada, y no se ofrece intentar otra vez.
- **Un huésped que ya está en Aloha** reserva con su ficha si calzan el correo
  exacto y el nombre. Con el correo o el teléfono en la ficha de otra persona,
  Aloha lo rechaza y se reserva allá.
- **Probado de verdad el 22-12-2026**, con el OK de Felipe: una reserva creada
  desde el chat (VDSQ-001033) y cancelada enseguida. Nace **pendiente**, sin
  pago, a nombre de quien conectó Aloha, y baja la disponibilidad al instante;
  `confirm_action` la devuelve en `result`. Al cancelarla se libera.
- **El pago y las 48 horas**, en el §23.

## 23. El link de pago y las 48 horas (22-12-2026, laboratorio)

Migración 263. Felipe: *«debe mandar también el link de pago y comprobar el
pago en el link de pago»*, y *«Sí, sigue»*.

- **El link es por una noche** (el total dividido por las noches) y el cliente
  paga justo ese monto. Se crea con **su propio toque**, «Crear link de pago»:
  Aloha pide que una persona confirme cada cambio, uno por uno.
- **No se crean dos:** antes de crear se mira si la reserva ya tiene uno
  vigente y se usa ese. Por eso, si Aloha no contesta, se puede reintentar.
- **Que se pagó lo dice Aloha**, nunca el cliente. Un reloj mira cada 5 minutos
  las reservas que esperan pago. Con pago, o confirmada a mano allá, la tarjeta
  pasa a «Reserva confirmada». Si la cancelan allá, también se entera. Lo mismo
  al abrir el chat, a lo más una vez por minuto: en el laboratorio los relojes
  están apagados y es la única vía.
- **Al cumplirse el plazo (§35) sin pago** el chat vuelve a la bandeja con el aviso, y una
  persona toca «Liberar cabaña». **Sola no se puede** (medido el 22-12-2026): la
  llave de sistema solo cancela lo que creó ella (404 con esta) y la conexión
  para asistentes exige que alguien confirme cada cambio. Va en las preguntas
  para Aloha, junto con reservar sin un toque.
- **No se libera** si hay un pago hecho o en camino, o si no se pueden leer los
  links. Después de cancelar se vuelve a leer en Aloha antes de decir que quedó
  libre.
- **Una transferencia** no la ve Eventia hasta que alguien la registra en
  Aloha: por eso, antes de liberar, pregunta por el comprobante.
- **Si pagan después de soltada**, avisa: «está cancelada en Aloha y tiene $X
  pagados». Se mira por 7 días.
- **Cancelar la reserva NO anula su link:** sigue pagable y sin vencimiento. Al
  liberar, Eventia lo anula **antes** de soltar la cabaña con la API de pagos de
  Aloha (`DELETE /payment-links/{id}`, llave aparte `ALOHA_PAGOS_KEY`; el id es
  el final de la dirección del link). Si justo lo pagaron, no la suelta. Sin la
  llave, o si falla, la libera igual y la nota pide anularlo a mano. También lo
  anula si la reserva se canceló en Aloha.
- **La API de pagos manda sobre la de reservas:** recién anulado el link de la
  VDSQ-001034, pagos decía `cancelled` y `get_payment_links`, todavía `active`.
- **Prueba real del 22-12-2026** (VDSQ-001034, cabaña para 2, $48.000): reserva,
  link, aviso con el link, plazo cumplido y «Liberar cabaña». Quedó cancelada
  en Aloha y la cabaña volvió a estar disponible. Repetida con la VDSQ-001035
  desde el chat, ya con la llave de pagos: al liberar, el link quedó anulado y
  la nota lo dice. **Sin probar:** un pago de
  verdad por el link y el reloj de 5 minutos.
- **Leer el comprobante y buscarlo en el banco:** en pausa (§25).

## 24. BelIA sabe en qué va la reserva (22-12-2026, laboratorio)

Felipe: *«Sí, sigue»*. Antes solo leía los mensajes, y con la cabaña ya liberada
seguía diciendo «el equipo revisará la disponibilidad». Sin migración.

- **Lee solo la reserva de ese chat** (`reservas/para-belia.ts`), mirada en
  Aloha en ese momento: en qué está, total, cuánto falta, plazo y link. Nunca
  la de otro cliente, aunque diga que es suya.
- **Afirma solo lo que dice Aloha.** Si no contesta, si se cumplió el plazo o si
  algo no calza, no dice en qué está: pasa el chat. Si el cliente dice que pagó
  y no aparece, no lo contradice: pide el comprobante y pasa el chat.
- **Si la reserva cambia, la sugerencia se rehace** (se reservó, tiene link,
  pagó, se liberó). La que la persona ya usó o descartó no se toca.
- **No prepara otra encima** de una ya hecha: lo ve una persona.
- Una estadía que ya pasó no se cuenta.

**Ensayo en el laboratorio (22-12-2026), sin escribir en Aloha.** Con reservas
leídas de Aloha: tomada (dio monto, plazo y link), confirmada (dijo lo pagado y
lo que falta), «ya pagué» sin registro (pidió el comprobante y pasó el chat) y
cancelada (rehízo sola la sugerencia vieja y ofreció la fecha de nuevo). Los
chats del ensayo se borraron. **Sin probar:** un pago real hecho por el link.

## 25. BelIA cobra solo por link (decidido por Felipe el 22-12-2026)

*«Sí, solo link»* y *«si es transferencia para a una persona»*. Una
transferencia hay que cruzarla siempre con el banco, y recepción no lo ve. El
link lo registra Aloha.

- **Si el cliente quiere transferir**, BelIA pasa el chat de inmediato: no
  insiste, no da datos de una cuenta ni dice que se puede.
- **Los datos de la cuenta los manda una persona** (Felipe, 22-12-2026), con la
  cabaña ya tomada y desde una respuesta guardada. BelIA no los da. Primero
  se ve cómo anda el link; después, si BelIA los da y una persona valida el
  pago (Felipe cree que en algún momento conviene).
- **Se paga una noche por link** y el resto al llegar.
- **El plazo sin pago** (reemplazado por el §35) ya no es siempre de 48 horas (`plazoDePago`): nunca pasa
  de la víspera de la llegada y, si llegan hoy o mañana, son 2 horas. Las 2
  horas, aprobadas por Felipe el 22-12-2026.
- **En pausa:** la lectura del comprobante y su búsqueda en Clay (sprint 9 y la
  llave T5). Se mira después de un mes, contando cuántos piden transferir. De
  14 reservas directas de diciembre revisadas, 11 pagaron por transferencia.
- **Lo que cuesta el link** (dicho por Felipe el 22-12-2026): 1,5 % de la
  transacción, y la plata llega al banco en un par de horas. No se devuelve a
  la tarjeta: la devolución la hace una persona y la comisión se pierde.

## 26. BelIA atiende sola: el ensayo (22-12-2026)

Felipe: *«Déjalo construido mientras y hagamos fase de experimentación por
acá»*. Sin migración.

- **Qué chats:** solo los que están en estado `belia`. Todo lo que entra nace
  en `persona`, así que hoy son únicamente los de ensayo.
- **Cómo se ensaya:** en el laboratorio, «Ensayar con BelIA» abre un chat en
  el canal de prueba y el administrador escribe como el cliente (§67).
- **Qué hace:** manda lo que antes solo sugería. Cuando el cliente ya vio el
  valor y dio sus datos, reserva, crea el link y le manda el monto, el plazo y
  la dirección. Esos textos son fijos (`reservas/avisos.ts`): no los escribe la
  IA. Al pagar, le confirma; al cumplirse el plazo, suelta la cabaña y le avisa.
- **En un ensayo, la reserva, el link y el pago son simulados.** Lee la
  disponibilidad y el valor reales, pero no escribe en Aloha aunque
  `ALOHA_RESERVAS` esté prendida. Una simulada es la que no tiene número de
  Aloha (`esSimulada`). «Simular que pagó» y «Simular que no pagó» siguen el
  recorrido.
- **Cuándo pasa a una persona:** lo que dicen sus reglas, un monto o enlace sin
  aprobar (no lo manda), si algo falla, y una llegada para hoy después de las
  19:00. Si una persona responde, BelIA deja de contestar ese chat.
- **De verdad está apagado.** La variable `BELIA_SOLA` no está puesta, y además
  ningún chat real pasa a `belia`. Falta: que Aloha acepte que un sistema
  confirme sin una persona, el interruptor por canal y la escalera (§5.6). Lo
  de los ensayos no cuenta para la racha: queda sin `resuelta_por`.
- **La hora tope de las 19:00** es la que ya regía; Felipe está viendo si pasa
  a las 20:00.
- **Primer ensayo en el laboratorio (22-12-2026):** dio el valor real, reservó
  sola, mandó monto, plazo y link, confirmó el pago simulado y pasó a una
  persona la pregunta por la devolución. Con «resérvala al tiro» sin haber
  visto el precio, primero lo dio. Demora entre 14 y 23 segundos, 10 de ellos
  de espera. **Por afinar:** cuando atiende sola todavía dice que el equipo lo
  aprueba.

## 27. WhatsApp en la bandeja (23-12-2026)

Felipe: *«y conectar whatsapp 2?»* y, sobre la cuenta en Meta, *«es de valle
del sol»* (dicho por él; se comprueba al conectar). Va antes que Messenger e
Instagram. Migración 264. **Corrige el §10.2:** no hace falta sacar el número
de Aloha.

- **Se suma, no se muda.** Eventia se agrega a los sistemas que reciben los
  avisos de la cuenta (`subscribed_apps`). La documentación habla de «todas
  las apps suscritas», en plural. Nunca se registra el número de nuevo. Al
  conectar se comparan los sistemas de antes y de después: si el de Aloha
  cambió, el canal lo dice en rojo.
- **Qué hace:** recibe textos, fotos, audios, videos, documentos, botones,
  ubicaciones y contactos; responde textos dentro de las 24 horas; reconoce al
  cliente por su teléfono; y si WhatsApp avisa después que un mensaje no llegó,
  lo marca y el chat vuelve a «sin responder».
- **Lo que se conteste en Aloha no se ve en Eventia.** La documentación no
  ofrece un aviso para eso. Mientras estén los dos, el equipo responde desde
  **un solo lugar**, o el cliente recibe dos respuestas.
- **Sin confirmar en la documentación, se mide al conectar:** que los dos
  reciban cada mensaje, que los dos puedan enviar, y si a una app propia con su
  propia cuenta le piden revisión de Meta. Por eso primero va un número de
  prueba.
- **Costo:** 1.000 respuestas gratis al mes por número; desde ahí se cobra. La
  cuenta necesita un medio de pago o Meta deja de entregar al pasar el tope.
- **Todavía no:** plantillas (escribir pasadas las 24 horas) ni mandar fotos.
- BelIA igual pide el teléfono para reservar, aunque se vea en el chat.

## 28. A producción, solo para Felipe (23-12-2026)

Felipe: *«solamente que lo pueda ver yo mientras conectamos el número (…) y
probamos un par de días cómo andan las respuestas»* y *«Sí, vamos, pasemos a
producción»*. Conectar el número es otro paso, con su OK aparte.

- **Un canal nuevo nace privado** para quien lo conecta (`solo_para`). Se abre
  al equipo en Permisos por cargo. Reconectar no cambia lo ya elegido.
- **BelIA solo sugiere.** `BELIA_SOLA` y `ALOHA_RESERVAS` sin poner.
- **Durante la prueba, recepción sigue respondiendo en Aloha**, y lo suyo
  probablemente no se ve en Eventia (§27).
- **Segunda etapa** (*«sacaríamos (…) el whatsapp de aloha, quedaría solo en
  eventia»*): antes hacen falta los días de prueba, recepción trabajando en
  Eventia, mandar archivos, plantillas para pasadas las 24 horas y revisar si
  Aloha manda avisos por ese número. Booking, Airbnb y Expedia siguen en Aloha.

## 29. La app de Meta y lo que se contesta desde el teléfono (23-12-2026)

- **La app** «Eventia Conversaciones» quedó creada en el negocio
  «valledelsolquillon» (verificado), con las tres claves en producción. Meta
  aceptó la dirección. **Publicada el 23-12-2026**, con la página de
  privacidad en valledelsolquillon.cl/privacidad (no moverla: Meta la mira).
- **La cuenta del WhatsApp 2 es de Valle del Sol** (visto en Meta). Tiene un
  socio con acceso total, Kapso; que sea el proveedor de Aloha es supuesto. No
  tiene medio de pago.
- **Corrige el §28:** el número funciona a la vez en la app del teléfono
  («App de WhatsApp Business»). Esa modalidad la activa solo un proveedor
  autorizado (§10.3): al sacar a Aloha, el número queda solo en Eventia y sin
  teléfono, o se sigue con un proveedor. Se decide después de la prueba.
- **Los avisos encendidos:** `messages` y `smb_message_echoes`, lo que se
  manda, corrige o borra desde el teléfono. Hay un tercero, `message_echoes`,
  que quizá traiga lo que se contesta en Aloha: Meta no lo deja encender
  («error de permisos»). Eventia ya lo sabe leer si algún día se puede.
- **En la bandeja** eso sale como «Fuera de Eventia» y deja el chat al día. Lo
  corregido por el equipo cambia el mensaje; lo corregido por el cliente entra
  como uno nuevo, para que alguien lo vea.
- **Conectado el 23-12-2026.** El mismo mensaje entra a Eventia y a Aloha; lo
  contestado desde el teléfono se ve en Eventia. Aloha no ve lo que se contesta
  en Eventia ni desde el teléfono: durante la prueba recepción contesta desde
  el teléfono.

## 30. Ofrecer primero, preguntar una cosa (23-12-2026)

Felipe, al preguntar por WhatsApp si había cabañas «para el finde» y recibir la
lista de datos por llenar: *«si no se empieza a volver tedioso»*, y *«preguntar
quizás para cuántas personas es válido, pero ya después hay que entregar la
disponibilidad que tenemos»*. Sin migración.

- **Con una pista de cuándo, consulta de inmediato.** «El finde» es del viernes
  al domingo; lo dice con sus fechas para que el cliente corrija. BelIA recibe
  los 14 días que vienen con su nombre, para no sacarlos de memoria.
- **`consultar_cabanas` ya no exige cuántos son.** Sin ese dato dice qué tamaños
  quedan, sin valor, y BelIA pregunta solo eso. Nunca lo supone.
- **Si no queda, el motor trae hasta 2 fechas vecinas** (`otras_fechas`): una
  noche menos si quedan 2 o más, corridas uno o dos días, o la otra semana.
  Nunca para hoy. Con las personas dichas, vienen con su valor.
- **Sin el valor, igual dice que hay cabaña.** En su prueba, producción sabía
  que quedaban y BelIA se lo calló porque el conector no está conectado ahí.
- **Un evento también se conversa:** de a uno o dos datos por mensaje, primero
  fecha y qué quieren hacer; el formulario, para quien prefiera mandar todo.
- **Más humana** (Felipe: *«debe ser más humano, más fluido»*): contesta lo
  último, no repite lo pendiente ni el horario, y no saluda dos veces.

## 31. Cada canal con su configuración (23-12-2026)

Felipe: *«cada canal debería tener una configuración y poder yo habilitar la
respuesta automática»*. Migración 265. Cierra el interruptor que faltaba en el
§26 y reemplaza la variable `BELIA_SOLA`. **En producción desde
el 23-12-2026** (PR #551); el canal quedó en «Sugiere» y ese día a las 13:41 pasó a «Contesta
sola» desde la pantalla.

**En Canales, por canal** (solo el administrador que lo ve):

| Qué | Opciones |
|---|---|
| Nombre | El que quiera el equipo. Al reconectar se conserva |
| BelIA | Apagada (ni sugiere) · Sugiere (la de partida) · Responde sola |
| Cuándo responde sola | Siempre · Solo de noche, de 19:00 a 9:00; de día, sugiere |
| Reservar cabañas con cobro | Apagado, la deja preparada y una persona la aprueba. Con candado hasta que Aloha lo autorice (`ALOHA_RESERVAS`) |
| Cotizar eventos | Apagado, la deja armada y una persona la manda. Prendido, manda el PDF sola (§32) |

- **No hay lista de «a quién le responde sola».** Felipe: *«si son muchos
  chats (…) eso no me convence»*. El canal vale para todos y cada chat tiene un
  botón: «Lo tomo yo» y «Que siga BelIA». Para probar en un solo chat, el canal
  queda en «Sugiere» y un administrador aprieta «Que siga BelIA» ahí.
- **Un chat nace `nueva`:** lo atiende quien diga su canal. Queda en manos de
  una persona si alguien lo toma, se le asigna, contesta (también desde el
  teléfono) o BelIA lo pasa (y a veces lo retoma sola, §33). Al cerrarlo, si el
  cliente vuelve, es nuevo.
- **Prender «Responde sola» no contesta lo que ya estaba esperando:** parte con
  el próximo mensaje, o al abrir el chat.

**Las empresas.** Felipe pidió primero pasar a un ejecutivo las cotizaciones
grandes (*«no puede atender un cliente grande un chat automático»*) y ese mismo
día lo simplificó: *«cualquier empresa a persona»*.

- Si escribe por una empresa, un colegio, un servicio público u otra
  institución, BelIA lo pasa apenas lo sabe, sin pedir datos y sin importar
  cuántos sean. Lo asegura el motor (`es_empresa`): pasa aunque ella quiera
  seguir. Una familia, un grupo de amigos o un club de adulto mayor los
  atiende ella.
- Los eventos de particulares también los termina una persona, con los datos ya
  juntos. Cuando BelIA cotice sola, sobre el monto de cotización grande de Mi
  empresa no saldrá ninguna sin que la revise una persona.

## 32. Cotizar un evento desde el chat (23-12-2026)

Felipe: *«cotizar desde Eventia automático. Pidiendo los datos, rellenando la
ficha y enviando la cotización por el mismo chat el PDF enviado»*. Migración 266.
**En producción desde el 23-12-2026** (PR #552, la 266 en las dos bases), con
«Cotizar eventos» apagado en el canal. Sin probar: el PDF por WhatsApp real.

**Los pasos:**

1. BelIA junta los datos conversando y llama a `preparar_cotizacion`: guarda los
   datos, no crea nada. El motor revisa que sean 10 personas o más, que la fecha
   sea futura y que el nombre, el correo y el teléfono los haya escrito el
   cliente. En WhatsApp el teléfono es el del chat y no se pide.
2. Se crea el cliente, el requerimiento y la cotización, con la misma pieza de
   «✨ Crear con IA»: precios del catálogo y sin descuento.
3. Sale el PDF de siempre por el chat, con un texto fijo: número, fecha, personas,
   total y el abono con que se reserva. La cotización queda «Enviada» y anotada en
   su seguimiento.

| Cómo está el canal | Qué pasa |
|---|---|
| Sugiere | La tarjeta del chat muestra los datos. Una persona aprieta «Crear cotización» y después «Enviar por el chat» |
| Responde sola, interruptor apagado | BelIA junta los datos y pasa el chat; una persona la crea y la manda (§52) |
| Responde sola, interruptor prendido | BelIA la crea, la arma y la manda, salvo lo de abajo |

**No la manda sola, y pasa el chat diciendo por qué, si:**

- pasa del monto de cotización grande de Mi empresa;
- ese día ya hay un evento aceptado;
- se quedan a alojar (hay que mirar las cabañas en Aloha);
- el evento es en menos de 3 días;
- lleva un descuento, le falta algo grave, o algo que pidió no va como lo pidió;
- el cliente se parece a otro que ya existe, su ficha es de una empresa, o su
  correo es de una institución que ya es cliente;
- la IA no pudo armarla: queda el requerimiento con los datos.

**Otras reglas:**

- Solo particulares y clubes de adulto mayor: las empresas pasan antes (§31).
- La misma ficha de cliente, solo con el mismo correo y el mismo nombre. Con uno
  de los dos se crea aparte y se avisa: un correo ajeno no puede traer la ficha
  de otra persona al chat.
- Si es un club o grupo con nombre, ese es el cliente y quien escribe, su
  contacto.
- Una cotización por chat. Si quiere cambiarla, aceptarla o pagarla, lo ve una
  persona.
- Si el cliente escribe mientras se arma, BelIA contesta eso primero y después
  manda el PDF; si pidió un cambio, el chat pasa y el PDF no sale.
- Por WhatsApp. Messenger e Instagram, cuando se conecten.
- En la tarjeta, el total y los botones son para quien trabaja las cotizaciones
  de ese tipo de cliente.
- En un ensayo la cotización se crea en el laboratorio y el PDF queda en el chat;
  no sale a nadie ni se marca «Enviada».
- Lo que escribe el cliente llega a la IA que arma como pedido del cliente, no
  como instrucción del equipo.

## 33. Que conteste sola de verdad, y que suene natural (23-12-2026)

Felipe, probando por WhatsApp: *«sigue (…) sin responder sola»* y *«no me gusta
como responde, fíjate que es poco natural todo»*. Migración 267. En
producción desde el 23-12-2026 (PR #553).

**Por qué se quedaba callada.** Pasaba el chat porque le faltaba un valor y,
desde ahí, quedaba en manos de una persona para siempre, aunque nadie lo tomara.

- **Retoma sola** cuando el cliente vuelve a escribir, si lo pasó por un dato que
  faltaba, por una rebaja (esa la ve el equipo) o porque su respuesta no salió. Vuelve al estado que tenía
  (`vuelve_a`), así que manda la configuración del canal.
- **No lo retoma** si ya contestó alguien (también desde el teléfono), si alguien
  está a cargo, o si el motivo es de una persona: una empresa, un reclamo, un
  cambio, una cancelación, un pago, una transferencia, o una reserva o
  cotización por aprobar.
- **Lo pendiente no se pierde:** el chat sigue sin leer hasta que alguien lo abra,
  y la nota queda.

**Por qué decía «el valor te lo confirma el equipo».** Aloha tiene cerrada la
tarifa con solo desayuno para llegar el 25-12, y el motor la callaba. Ahora la
opción viene con `no_se_vende` y BelIA contesta: esos días, solo con almuerzo.

**Cómo conversa ahora** (`COMO_SE_ATIENDE.md`, «Cómo habla»):

- Una o dos frases. Lo ya dicho (fechas, IVA, «cabaña completa», horario, página)
  no se repite.
- Quien quiere reservar por el chat sigue en el chat, paso a paso. La página, una
  vez y solo si la pide o le urge.
- El teléfono no se pide por WhatsApp: ya se tiene.
- Da los dos valores, con desayuno y con almuerzo, desde la primera vez.

**Segunda vuelta, misma noche.** Felipe: *«no repetir siempre como loro la página
web (…) hacer las reservas cuando se las piden, pedir la información como si fuese
una persona (…) debería tener como base de conocimiento todas nuestras
políticas»*. Sin migración. A producción con su OK («Súbelo»).

- **La página** va solo si piden fotos o reservar por internet, una vez.
- **Toma la reserva como recepción**, en cinco pasos: días y cuántos, qué hay y
  cuánto vale, con o sin almuerzo, a nombre de quién y correo, y el link.
- **Las políticas que no tenía:** reglas de la casa (las aprobadas en
  `28_MENSAJES_DEL_HUESPED.md`: descanso, visitas, fumar, vehículos), las
  condiciones de un evento (la hoja de Mi empresa, migración 252), la salida tarde
  (Guía de la casa: media noche) y cómo es cada cabaña (la página).
- Si cambian en Mi empresa hay que cambiarlas también en `COMO_SE_ATIENDE.md`.

**Tercera vuelta, de la prueba de Felipe a las 20:57.** A producción con su
OK («Súbelo», 23-12-2026).

- Nombró la cabaña de 6 sin su valor: `consultar_cabanas` tiene ahora `todas`,
  que trae cada cabaña libre con sus valores. Para reservar una más grande que la
  que corresponde pasa el chat: `preparar_reserva` solo toma la que corresponde.
- «¿Por qué solo desayuno no?» la hizo pasar el chat y hablar de «el sistema».
  `no_se_vende` dice ahora qué día no se puede llegar o salir, y ella ofrece un
  día antes o después.
- El cierre (25-12-2026 y 1-1-2027, las 9 tarifas sin almuerzo) lo puso soporte de
  Aloha el 17-11-2026, según el registro de actividad de Aloha. Se quitó el
  23-12-2026 con el OK de Felipe («Quita el cierre»).

**Habla en nombre de la empresa.** Felipe, 23-12-2026: *«No puede decir asumo, sino
que asumimos. Habla en nombre de la empresa»*. Siempre «nosotros», en la regla y en
cada ejemplo; una prueba cuida que ningún ejemplo vuelva al singular. A producción
con su OK («Súbelo», 23-12-2026).

**Menos notas internas.** Felipe, 23-12-2026: *«demasiada nota interna»*. A
producción con su OK («Súbelo», 23-12-2026), sin migración.

- La nota de BelIA es una frase: qué tiene que hacer el equipo.
- Lo que ya dice la tarjeta (reserva por aprobar, cotización armada, link creado) no
  deja nota.
- En el chat se ve solo la última de BelIA, con «Ver las N notas anteriores»
  (`notasALaVista`). Las de una persona y las de Eventia (pagos, plazos) se ven
  siempre. Ninguna se borra.

## 34. Reservar con un solo toque (23-12-2026)

La primera reserva real de Felipe (VDSQ-001038, ya cancelada y con su link anulado)
le mandó dos veces el mismo aviso: después de enviarlo, la tarjeta seguía ofreciendo
«Escribir el aviso». Pidió *«que este proceso sea limpio»*. A producción con su OK
(«Súbelo», 23-12-2026), sin migración. Reemplaza los tres toques de §22 y §23.

- **«Reservar y mandar link»:** bloquea la cabaña, crea el link y se lo manda al
  cliente. `mandarLink` revisa que ese link no haya salido ya en el chat.
- **Si algo queda a medias**, el error dice que la cabaña ya está reservada y la
  tarjeta ofrece «Mandar link de pago». Con el link enviado, ya no lo ofrece.
- El aviso es el mismo si aprueba una persona o si BelIA reserva sola:
  `avisoDeReserva`, con el total, el link, el plazo y lo que falta pagar.
- «Reservada en Aloha» y «Link creado» ya no dejan nota: lo dice la tarjeta.
- Una reserva cancelada sale de la vista cuando la conversación sigue.
- Aprobada desde un ensayo, la reserva es siempre simulada.

## 35. La cabaña se guarda 1 hora sin pago (23-12-2026)

Felipe: *«me suena como mucho reservar la cabaña por 48 horas sin un pago»*, y eligió
*«1 hora»*. A producción con su OK («Súbelo», 23-12-2026), sin migración. Reemplaza las 48 y las 2 horas de §23 y
§25.

- **Si reserva BelIA, 1 hora:** el cliente está en el chat. **Si la aprueba una
  persona, 3 horas:** puede no estar mirando (`plazoDePago`).
- **Por correo, 24 horas** (26-12-2026): el cliente contesta cuando lo lee. Si llega en menos de
  dos días, 3 horas. En producción con su OK (26-12-2026), sin migración.
- El aviso dice la hora: «Te la guardamos hasta las 23:50 de hoy».
- Al cumplirse, el reloj de cada 5 minutos la libera y anula el link, si el canal
  reserva solo; si no, le avisa al equipo. Con un pago hecho o en camino, no.
- Una ya reservada conserva el plazo que se le dijo al cliente.

## 36. La historia del cliente al lado del chat (23-12-2026)

Felipe: *«al cuadro del lado, ¿puede aparecer si hice algún evento con ellos, de
cuánta gente fue, y si registro reservas? para ver como el historial del
cliente»*. A producción con su OK («súbelo», 23-12-2026), sin migración.

- **Eventos con nosotros** (reemplazado por el §53)**:** las aceptadas y realizadas, con la gente de cada una y
  arriba el resumen («2 eventos realizados · hasta 120 personas»). Lo demás va en
  «Otras cotizaciones». Se leen hasta 40, tres a la vista. Mismos permisos (§16).
- **Cabañas** (`GET /conversaciones/:id/cabanas`, `CabanasDelCliente`): sus reservas
  en Aloha por cualquier canal, sin montos. Se leen en vivo, aparte de la ficha:
  `reservas_de_aloha` parte el 30-11-2026 y no trae el teléfono.
- **A quién se busca:** correo y teléfono exactos del cliente reconocido, y el
  WhatsApp de quien escribe aunque no esté reconocido. Nunca por nombre. El
  teléfono se busca con y sin espacios: Aloha compara el texto tal cual.
- **Tope:** Aloha entrega las últimas 20 de cada huésped.

## 37. Messenger con la llave que genera la app de Meta (24-12-2026)

Felipe: *«Sí, Messenger»*. Se conecta con BelIA **sugiriendo**, para ver qué
preguntan por ahí antes de decidir las respuestas tipo.

- **La llave de la app trae solo `pages_messaging`** (medido el 24-12-2026). Con
  ella Meta no deja leer la página ni activar los avisos, y conectar fallaba.
  Ahora, si falta ese permiso, de qué página es lo dice la propia llave
  (`debug_token`, siempre en el cuerpo, nunca en la dirección).
- **Los avisos se activan en Meta:** Messenger → Configuración de la API → la
  página → «Agregar suscripciones» (`messages` y `message_echoes`). El canal lo
  dice en rojo hasta que entra el primer mensaje.
- **Queda sin Instagram:** esa llave no lo muestra. Es otro caso de uso en Meta.
- **Vence:** el acceso a los datos dura 90 días desde que se autoriza la página;
  hay que autorizarla de nuevo antes.
- **Por comprobar:** que Meta entregue los mensajes de quien no tiene un rol en la
  app. Su documentación dice que para la página propia no hace falta revisión; la
  pantalla de la app dice que sí.

## 38. El almuerzo de la cabaña (24-12-2026)

BelIA no sabía qué incluye el almuerzo de la cabaña: mandaba la carta del
restaurante y pasaba el chat. Ahora lo sabe (`COMO_SE_ATIENDE.md`, Cabañas), con lo
que dice la tarifa «Cabaña con desayuno y almuerzo» de Aloha. Felipe cambió el pollo
al jugo: con puré, no con arroz (*«Sí, con puré»*). **Si cambia la minuta, se cambia
en los dos lados.**

## 39. El nombre y el anuncio en Messenger (24-12-2026)

El primer cliente real llegó desde un anuncio y se veía «Sin nombre» y sin el
anuncio. Con eso quedó comprobado lo pendiente del §37: Meta sí entrega los
mensajes de quien no tiene un rol en la app, y la respuesta desde Eventia sale.

- **El nombre:** el perfil de la persona pide un permiso con revisión de Meta. La
  conversación de la página lo trae con la llave de hoy (medido): se pide ahí.
  El chat que quedó sin nombre lo toma al abrirlo (`nombre-del-contacto.ts`). El
  permiso no se pidió: daría además solo la foto. Se verá cuando otras empresas
  conecten su página.
- **El anuncio** (`meta/anuncio.ts`): Meta lo manda en `message.referral`, o solo,
  antes del mensaje, si ya había un chat; en ese caso espera una hora en la
  memoria del motor. Se guarda como un adjunto del mensaje (`tipo: 'anuncio'`, con
  título y foto), sin migración. BelIA lo lee como «responde a nuestro anuncio
  «…»». En WhatsApp viene con otra forma y se lee igual.
- El registro del motor dice qué partes trae cada aviso de Messenger, sin su
  contenido: sirve para saber si Meta mandó el anuncio.
- **No se recupera** el anuncio de los chats que ya llegaron.
- Comprobado esa noche con un cliente real: llegaron su nombre y su anuncio. La
  foto viene por `www.facebook.com/ads/image/`, y se copia al depósito.
- Los saludos automáticos de Meta no llegan como aviso: ver el §40.

## 40. Lo que Meta contesta sola (24-12-2026)

Los anuncios traen botones con preguntas («¿La tinaja viene incluida?») que Meta
contesta sola, y un saludo. Meta no avisa que los mandó: en Eventia el chat salía
«sin responder», y BelIA o una persona podían repetir lo ya dicho.

- **Se leen de la conversación de la página**, 8 segundos después de cada mensaje
  del cliente y al abrir un chat de antes (`respuestas-automaticas.ts`).
- **Cómo se reconocen:** Eventia no la tiene y salió entre 5 segundos antes y 9
  después de un mensaje del cliente. Medido en 25 chats: de 3 antes a 5 después.
- **Cómo se ven:** firmadas «Respuesta automática de Meta». BelIA también las lee.
- **El chat queda respondido** si la automática es lo último, pero sigue sin leer
  y sin dueño: nadie del equipo lo ha tomado.
- «X respondió un anuncio» no se copia: el anuncio ya se muestra (§39).
- **Antes de que BelIA conteste sola en Messenger** hay que apagar esas respuestas
  en Meta, o el cliente recibirá dos.

## 41. Respuestas guardadas con PDF, y preguntar no es cotizar (24-12-2026)

Felipe: *«no es la idea que cada vez que alguien consulte quiera una cotización
nueva, sino que responder cosas tipo»*, y con el folleto: *«tenéis que adjuntar el
PDF»*.

**La respuesta guardada** (migración 268) puede llevar un PDF, y un interruptor
«BelIA puede usarla» con «Cuándo la usa». No hay una lista aparte para BelIA.

| Quién la usa | Qué pasa |
|---|---|
| El equipo, con «/» | El PDF queda sobre la caja; se ve y se puede quitar |
| BelIA sugiere | La tarjeta muestra el PDF; «Enviar así» manda los dos |
| BelIA sola | Los manda directo |

- **Lo que usa BelIA lo cambia solo el administrador**: ella lo manda sin que nadie
  lo lea. Las demás, todo el que atiende.
- **Un monto de una respuesta aprobada cuenta como aprobado.** Es la única forma de
  dar el precio de un evento sin cotizarlo.
- **El mismo PDF no se repite** en un chat, pero BelIA sigue viendo esa respuesta
  para contestar dudas. Lo que dice la lámina de adultos mayores está además en
  `COMO_SE_ATIENDE.md`: ella no lee el PDF. **Si cambia uno, se cambia el otro.**
- **Informar primero, cotizar después.** Al que pregunta se le contesta, con el
  folleto y una sola pregunta. `preparar_cotizacion` se usa cuando la pide, o cuando
  dio fecha y personas y quiere avanzar. Empresas y colegios siguen pasando a una
  persona.
- **Messenger ya manda PDF.** Texto y archivo son dos mensajes: el archivo se sube
  antes, para que no salga el texto solo. Desde el §47 también cotiza. Instagram no
  recibe PDF.
- **La cotización tiene que calzar con lo dicho.** Quien la arma sabe qué valor por
  persona ya se le dio; si el total da otro, no sale sola («Se le dijo $34.300 por
  persona y da $41.800»). Salió en el ensayo: al laboratorio le falta el paquete
  «Full day: adulto mayor», que en producción sí está y da $34.300.
- Si el PDF no se puede leer, BelIA contesta igual y pasa el chat con una nota.
- La primera es la de adultos mayores, a $34.300. Las de matrimonio y paseo de curso
  esperan que sus folletos calcen con los precios de Eventia.

## 42. Al que cancela y pregunta por la plata, se le dice la regla (24-12-2026)

Felipe: *«Sí, que la diga»*. BelIA pasaba el chat sin nombrar las 48 horas y el
cliente quedaba esperando una devolución que quizás no le tocaba. Ahora la dice en el
mismo mensaje en que lo pasa, sin resolver su caso: la excepción es del equipo. Si no
pregunta por la plata, no se la nombra. Es solo de cabañas reservadas directo. Está en
`COMO_SE_ATIENDE.md`; sin migración ni código.

## 43. Lo que espera a una persona, y enseñarle a BelIA (24-12-2026)

Felipe: *«cuando un chat sea derivado a alguien del equipo, debe estar marcado de
alguna manera, y debo poder filtrar todos los que debe atender una persona»* y *«el
entrenar a Belia debe ser un rol exclusivo mío»*.

**La marca.** Borde ámbar y «Para el equipo», o «Para Camila» si tiene a alguien a
cargo. El filtro «Estado» trae «Para el equipo» con su número, que es el que se ve sin
abrir la lista. «A cargo» trae «Todo el equipo», «Mías», «BelIA» con su número (los
que contesta sola ahora, para mirar cómo responde; `filtroDeBelia`) y a cada persona
que ve los canales. «Sin asignar» salió el 24-12-2026: Felipe pidió esas opciones.

| Un chat espera a una persona si | |
|---|---|
| BelIA lo pasó, o alguien se lo asignó a otra persona | aunque lo último sea el «lo consultamos» de BelIA |
| El cliente escribió y ahí BelIA no contesta sola | lo lleva una persona, el canal solo sugiere, o es de día en uno de noche |

- Antes, un derivado no salía en «Sin responder» si lo último era el mensaje de BelIA.
- `conversaciones.espera_equipo_en` (migración 269) se borra cuando alguien del
  equipo contesta (también desde el teléfono), lo cierra o se lo deja a BelIA. Tomarlo
  o leerlo no la borra: el cliente sigue esperando.
- La lista y el filtro usan la misma regla (`para-el-equipo.ts`).

**Enseñar a BelIA** (botón en Conversaciones): las reglas que tiene, y lo que le
preguntaron y no supo. En el chat, bajo «No lo sabía», se escribe la respuesta:
«Enseñar» la guarda, «Solo esta vez» no. En los dos casos BelIA escribe de nuevo su
sugerencia y **no la manda**.

- Las reglas son lecciones (`cerebro_lecciones`) con la tarea nueva `atender`. Valen
  desde la respuesta siguiente, sin publicar nada. Cambiar una deja la anterior
  olvidada: nada se borra.
- **Un monto escrito en una regla cuenta como aprobado.** Los de cabañas siguen
  saliendo de Aloha: no se escriben ahí.
- **Solo el súper administrador** (`belia_ensenar`, reservado, doc 22 §10). Lo mismo
  para las respuestas guardadas que ella manda sola y para aprobar lo que propone
  aprender en su chat (antes, cualquier administrador). La «Guía de la casa» de Mi
  empresa sigue siendo de administración: no la lee al atender clientes.

## 44. «Ensayar con BelIA» en producción (24-12-2026)

Felipe: *«por qué el botón de ensayar con Belia no está en producción»* y *«Sí,
tráelo»*. Sirve para probar lo que se le enseña, con los precios reales de Aloha.
Sin migración.

- **Solo el súper administrador** (`belia_ensenar`): es parte de enseñarle.
- El canal de prueba se crea solo la primera vez, visible solo para quien ensaya.
- **Nada de un ensayo queda en el negocio.** La reserva, el link y el pago ya eran
  simulados (§26). La cotización no se crea, ni su cliente (`soloEnsaya`): BelIA junta
  los datos, deja la tarjeta y pasa el chat con una nota. Solo el laboratorio, con
  `EMAILS_SILENCED=1`, la crea para probarla entera.
- Gasta del cupo de IA como cualquier chat, y lo que no supo en un ensayo también
  aparece en «Le preguntaron y no supo».

## 45. Plan de trabajo pendiente (24-12-2026)

Pedido por Felipe para los días siguientes: *«Anota esos 8 puntos para que no se
nos olvide»*. En este orden:

1. **Avisar cuando BelIA pasa un chat a una persona.** Hoy solo queda la marca en
   la bandeja.
2. **Abrirlo a recepción.** Hoy lo ve solo Felipe (`solo_para`); probarlo con un
   usuario de recepción.
3. **Probar el ciclo con plata real:** un pago por link, la cabaña que se libera
   sola a la hora y el primer PDF a un cliente.
4. **Mejorar cómo conversa:** el total de cabaña y tinaja, contestar todas las
   preguntas, no quedarse callada tras el mensaje automático de Meta, y las 8
   reglas sacadas de 65 chats, que Felipe aprueba una por una.
5. **Retomar al que no contesta,** una vez y antes de las 24 horas.
6. **Más respuestas tipo:** matrimonios, paseos de curso y graduaciones, con PDF.
7. **Instagram.** Falta el permiso `instagram_manage_messages`.
8. **Sacar el WhatsApp de Aloha,** cuando recepción trabaje cómoda en Eventia.

De Felipe: apagar los mensajes automáticos de Meta, confirmar la lista de precios
de las cabañas y decir quién atiende a las empresas.

**Los avisos al equipo.** BelIA no puede escribir en grupos ni comunidades: Meta no
le pasa los grupos a un número que también vive en el teléfono, y su API de grupos
no está disponible para esos números. Felipe eligió el 24-12 que le escriba **a un
solo WhatsApp, el de recepción, y que el equipo lo reenvíe**. Son tres: el del día
(cabañas y eventos de hoy, con sus observaciones), el de pendientes (correos y
cosas por resolver) y el del chat que pasa a una persona. Construidos en el §46.

## 46. Los avisos al equipo por WhatsApp (24-12-2026)

Felipe: *«que escriba solamente al WhatsApp de recepción y que de este WhatsApp lo
reenviemos nosotros a las comunidades»*. Migración 271; código en
`conversaciones/avisos/`; pantalla en Canales → «Avisos al equipo» (administrador).

- **Aviso del día:** cabañas que llegan y salen, eventos y observaciones de hoy, y el
  próximo evento. **Va a los grupos: nunca lleva montos.** Una observación que habla
  de plata (descuento, saldo, abono…) se deja fuera, frase por frase.
- **Pendientes:** chats por atender, saldos de los que llegan, cotizaciones sin
  enviar, seguimientos atrasados, comprobantes y correos por resolver. Interno.
- **Chat para una persona:** el reloj mira cada minuto `espera_equipo_en`, en vez de
  engancharse a cada lugar que pasa un chat. Uno por chat, y solo los de la última hora.
- **Las 24 horas.** WhatsApp solo deja escribir libre dentro de las 24 horas desde lo
  último que escribió ese teléfono. Dentro sale el texto entero; fuera, una plantilla.
  Tocar su botón, o escribirle «aviso» o «pendientes» a BelIA, abre la ventana y trae
  los textos. **Sin plantillas aprobadas igual funciona escribiendo «aviso».**
- **Plantillas en Meta,** de utilidad, en español (`es`):
  - `aviso_del_dia`: «Buenos días. Ya está el aviso del {{1}}: {{2}}. Toca el botón
    para recibirlo completo.» Botón de respuesta rápida «Ver aviso».
  - `chat_por_atender`: «Hay un chat por atender. Cliente: {{1}}. Necesita: {{2}}. Se
    responde en Eventia, en Conversaciones.» Botón «Ver pendientes».
- **Ese teléfono no es un cliente:** lo que escribe no entra a la bandeja ni lo
  contesta BelIA (`esElEquipo`), mientras los avisos estén encendidos.
- **Nada sale dos veces:** `avisos_enviados.clave` es única. Lo que falla queda
  anotado y se ve en la pantalla; no se repite solo.
- **Las cabañas se leen en vivo de Aloha**, porque sus avisos no cuentan las reservas
  sin pago. Si no contesta, lo guardado; sin nada, el aviso dice que no se pudo leer.
- **Los correos:** lo último de cada hilo en contacto@, reservas@ y recepcion@, de 3
  días, que nadie contestó desde ningún buzón. **Los de una persona (felipe@,
  camila@) no se leen:** la primera muestra trajo un finiquito y cobranzas. Haiku deja fuera la publicidad. Uso `correos_por_resolver`.
- «Ver muestra» arma los tres sin mandar nada, con su botón de copiar.

## 47. Cotizar eventos por Messenger (24-12-2026)

Felipe: *«¿por qué por Messenger no puedo cotizar eventos?»*. El límite era de Eventia,
no de Meta: estaba cerrado porque la nota y el origen decían «WhatsApp». Ahora
`cotizaPorAqui` es «por dónde sale un PDF»: WhatsApp y Messenger. La cotización queda
con origen «Meta» y su nota dice Messenger. BelIA pide un teléfono o un correo, que en
Messenger no se conoce. Instagram quedó afuera ese día; desde el §57 también cotiza.

## 48. El pago se confirma y se le dice al cliente al tiro (24-12-2026)

La primera reserva real (VDSQ-001040): pagó por el link y nadie le avisó por el chat.
El mensaje existía (`avisoDePago`), pero salía solo si BelIA seguía a cargo, y la foto
del comprobante ya había pasado el chat a una persona. Sin migración.

- **Al tiro:** el aviso firmado de Aloha (`/aloha/avisos`) mira esa reserva en el
  momento (`AlohaService.alMoverse` → `PagoDeLaReservaService.alAvisar`). El reloj de 5
  minutos queda de respaldo. No acorta lo que Aloha tarde en registrar el pago: ese
  día fueron al menos 24 minutos, contra menos de 8 en otros dos.
- **«Tu pago se está confirmando».** Felipe, el mismo día: que se sepa que el pago va
  en proceso y que puede tardar hasta 30 minutos. Lo dice el mensaje del link
  (`avisoDeReserva`) y, si el cliente avisa que pagó o manda una foto, BelIA lo repite
  (`si_ya_pago`) y pasa el chat igual.
- **Siempre se le dice,** lo lleve quien lo lleve y también si la reserva la aprobó una
  persona. El chat no cambia de manos y lo que el cliente había escrito sigue
  esperando al equipo. Si no sale (24 horas), queda la nota de siempre.
- **Una sola vez:** confirma el primero que llega (`pasar`). También confirma un pago
  anotado a mano en Aloha: **si pagó por link, no hay que anotarlo a mano**, o queda dos
  veces y el saldo sale más bajo.
- Soltar la cabaña al cumplirse el plazo sigue igual (§35).

## 49. Muchas respuestas guardadas sin que cueste más (24-12-2026)

Felipe pidió *«la mayor cantidad de respuestas automáticas posible»*. Viajaban en la
parte de cada chat, que se paga entera en cada consulta. Ahora van en su propio bloque
del sistema, con caché de 1 hora (`respuestasParaBelia`): leerlas de la caché cuesta
la vigésima parte. Lo del chat lleva solo `pdf_ya_enviado`, con los id. Sin migración.

- **No ahorran por sí solas:** BelIA lee el mensaje y escribe cada respuesta igual.
- **Lo que repite `COMO_SE_ATIENDE.md` se cambia en los dos lados.**

## 50. El chat en una sola fila y con colores (24-12-2026)

Felipe: *«más colores, más claridad, más orden: hay dos filas arriba con el nombre y
abajo más botones»*. Maqueta aprobada el mismo día. Sin migración ni cambios de motor.

- **Una fila arriba:** nombre y canal, quién atiende, posponer y cerrar.
- **Un solo botón para quién atiende** (`QuienAtiende`; `ACargo.tsx` salió): BelIA, «Lo
  tomo yo», pasarlo a otra persona o dejarlo sin asignar.
- **Un color por quien escribe:** cliente blanco, BelIA morado, equipo azul y lo
  automático de Meta gris punteado.
- **La caja:** el plazo de 24 horas en verde, ámbar (4 horas o menos) o rojo, las
  respuestas guardadas en un botón y los emoticones de siempre (`Emoticones.tsx`).

## 51. Los chats se cierran solos, y sus etiquetas (24-12-2026)

Felipe: *«¿cuánto tiempo le damos antes que se cierre solo? (…) que esto no sea como
una carga administrativa»* y *«un estado que diga reservó cabañas, como para
filtrarlo»*. Migración 272. Un interruptor por canal, «Cerrar chats sin respuesta»,
que **nace apagado**.

| Qué pasa | Qué hace |
|---|---|
| El cliente se despide y no queda nada pendiente | Se cierra a las 2 horas |
| Le preguntamos algo y no contesta | A las 20 horas BelIA le escribe **una vez**, entre 9:00 y 21:00 |
| Sigue sin contestar | Se cierra a las 48 horas como «Dejó de responder» |
| Vuelve a escribir | Se reabre solo, como siempre |

- **Nunca se cierra solo** si espera a alguien del equipo, está pospuesto, el cliente
  escribió último, o hay una reserva o cotización a medio camino.
- **El que lleva una persona** también se cierra, a las 48 horas de nuestra última
  respuesta, pero BelIA no le escribe. Si se le prometió algo, hay que posponerlo.
- **El recordatorio es un texto fijo** (`recordatorio`): no gasta IA ni puede inventar
  un valor. Va solo si lo último nuestro pedía algo o hay una cotización enviada; a
  quien ya reservó no se le insiste. Se marca antes de mandarlo: nunca salen dos.
- **La hora:** Meta deja escribir hasta 24 horas después del último mensaje del
  cliente. Si las 20 horas caen de noche, sale a las 9:00 o, si ya no alcanza, la
  noche anterior antes de las 21:00 (`cuandoRecordar`).
- **La despedida la entiende BelIA** (`se_despide`), al contestar.
- **Las etiquetas** (Reservó cabaña, Reserva por pagar, Cotización enviada, Evento
  confirmado) salen de la reserva del chat y de las cotizaciones del chat o de su
  cliente vinculado, en la vista `bandeja_de_conversaciones`. Nadie las marca. Al
  elegir una, la bandeja pasa a «Todas»: quien reservó suele estar en uno cerrado.
- Una reserva hecha en Aloha sin pasar por el chat no pone etiqueta.
- **El vínculo con el evento no se construyó:** el chat se vincula al cliente y desde
  ahí se ve el evento (Felipe, el mismo día).
- **Lo que contesta Meta sola vale como respuesta** (Felipe, el mismo día): no hay que
  apagarlo, y si el cliente no sigue, entra en estas reglas.
- **Para probarlo:** los relojes no corren en el laboratorio. En un ensayo, «Simular que
  no contesta» adelanta el tiempo: la primera vez BelIA le escribe y la segunda se
  cierra. Funciona aunque el interruptor esté apagado.

## 52. Antes de cotizar, ver si hay lugar (24-12-2026)

La 898 (15 personas, 5 al 7 de marzo de 2027) se armó y se mandó con el complejo
tomado por Joker (873, 4 al 10) y ninguna cabaña libre en Aloha. La tarjeta avisaba
«ya hay un evento aceptado», sin decir cuál, y nada lo impedía. Felipe: *«tiene que
haber un cruce, decirle justo en esa fecha no tengo disponible antes de enviarle la
cotización»*. Sin migración.

- **`HayLugarService`** cruza la fecha con los eventos aceptados y, si alojan, con el
  cupo de las cabañas libres en Aloha todas esas noches.

| Qué encuentra | Qué pasa |
|---|---|
| No caben en las cabañas, o hay otro evento con exclusividad | No hay lugar: BelIA lo dice y ofrece los mismos días de otra semana |
| Caben, pero hay otro evento | Sigue, y lo mira una persona: dos eventos pueden convivir |
| Aloha no contesta | No se afirma nada: lo mira una persona |

- **Cuándo se mira:** apenas se sabe la fecha y cuántos son (`ver_fecha_de_grupo`), al
  dejar los datos listos y otra vez al mandar. Sin lugar no sale, aunque la mande una
  persona.
- **Nunca ofrece una temporada más cara que la pedida.** Felipe, 24-12: a la 898 se le
  ofreció febrero después de una cotización a tarifa baja: *«viene el cliente y lo
  cobra»*. Busca hasta 10 semanas adelante.
- **Marzo:** las noches de viernes a domingo son temporada media, como en Aloha. Una
  sola regla, `temporadaDe` (`quotations/generar/fechas.ts`), arma y revisa: si el
  alojamiento no calza con la noche, la cotización no sale.
- Al equipo se le dice quién está y en qué fechas; al cliente, nunca.
- **«Cotizar eventos» apagado ya no crea nada:** BelIA deja los datos y una persona
  aprieta «Crear cotización». Cambia la segunda fila de la tabla del §32.

## 53. La última cotización, en la ficha (24-12-2026)

Felipe: *«la casilla azul de cotización enviada no debería seguir apareciendo ahí,
sino al lado, en la descripción del cliente… generalmente siempre se habla de la
última cotización. Y si tiene historial de cabañas, eso»*. Solo pantalla.

- La tarjeta azul está en el chat mientras hay algo que hacer (crear, enviar o
  descartar). Enviada, sale del chat.
- La ficha muestra **«Última cotización»**, que se abre al apretarla; las demás, en
  «Ver las N». Reemplaza «Eventos con nosotros» y «Otras cotizaciones» (§36).
- «Cabañas» aparece solo si tiene reservas en Aloha.
- **Precios:** en «Cómo se atiende» quedó que un valor vale solo para sus fechas y que
  la temporada alta nunca va con un valor de otra.

## 54. Un cliente nuevo queda escrito siempre igual (24-12-2026)

Felipe, con la 898: *«la nomenclatura del nombre, de la empresa, el nombre de contacto,
de los teléfonos, de los correos, tiene que ser lo más homogénea posible»*. Sin migración.

- La regla es una sola y vale para todos los caminos, no solo para BelIA: mapa 09 §6,
  regla 28 (`clients/nombre-ordenado.ts`).
- BelIA sabe cuándo un grupo es un club: «Grupo "El Despertar"» y «Los Aromos» quedan
  «Club de Adulto Mayor …». En las pantallas eso solo pasa si dice club o adulto mayor,
  porque ahí el cliente puede ser una persona.
- El sector o la comuna los deja en lo que pidieron, no en el nombre.
- A la persona le pide nombre y apellido.
- Si el cliente escribió un solo teléfono o un solo correo, se guarda aunque BelIA no lo
  copie (pasó en el ensayo).
- Los clientes que ya existen no se tocan.

## 55. Todos los canales en Eventia (24-12-2026)

Felipe: *«integremos todo… le digo a recepción que trabaje desde acá directamente… que
BelIA parta sugiriendo las respuestas, no enviando»*. Sin migración.

- **Avisos sin plantilla.** Felipe: *«es un mensaje que cambia todos los días»*. Después
  de los avisos va un mensaje aparte que pide un «ok»: contestarlo abre otras 24 horas.
  El resguardo de la ventana baja de 10 minutos a 1: quien contesta a las 8:02 recibe el
  de las 8:00. Si queda una hora, o a las 20:00 si se cierra de noche, lo recuerda una
  vez. Cerrada, nadie puede escribirle: se abre escribiendo «aviso» (reemplaza las dos
  plantillas del §46, que quedan como opción).
- **Instagram** entra con la misma página. Sirve la llave de la página o la de un usuario
  del sistema con una sola página: de esa se saca la de la página, y es la que se guarda.
  (Desde el §60, la del usuario del sistema conecta solo Instagram.)
  Los avisos de Instagram se activan en la app con la dirección que ya usa la página.
  Permisos que pide Meta: `instagram_basic`, `instagram_manage_messages`,
  `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`; y en el teléfono,
  permitir el acceso a los mensajes. **Meta dice que sin acceso avanzado solo se
  contesta a personas con un rol en la app: hay que probarlo con un cliente real.**
- **El 4058 8585** quedó conectado directo a Meta el 24-12-2026, y sigue en la aplicación
  del teléfono (`platform_type: CLOUD_API`, `is_on_biz_app: true`): no hizo falta un
  proveedor. Antes de tocar un número Eventia mira `platform_type` y, si no está
  habilitado, se niega sin cambiar nada.
- **Recepción** ya tiene el permiso «Conversaciones». Un canal nuevo nace privado y en
  «Sugiere»: se le abre en Canales.

## 56. Un aviso para cada grupo (24-12-2026)

Felipe reenvía cada mensaje a un grupo distinto, así que cada uno va aparte, todos al
mismo WhatsApp. Migración 273 (`restaurante`, `contingencias`, `hora_restaurante`).

| Aviso | Para | Hora | Lleva montos |
|---|---|---|---|
| Hoy: cabañas, eventos, tinajas, próximo evento | todo el grupo | mañana | no |
| Contingencias | recepción | mañana, solo si hay | no |
| Pendientes | recepción | mañana | sí |
| Restaurante: las comidas de mañana | restaurante | 18:00 | no |
| Chat para una persona (§46) | recepción | al momento | no |

- **Desde el teléfono** se piden cuando sea: «aviso» trae los de la mañana;
  «contingencias», «pendientes» o «restaurante», uno solo.
- **Tinajas.** Salen de la nota y de los cargos de cada reserva de Aloha (la tarifa, los
  niños, la nota y los cargos se leen por el conector: `get_bookings` y
  `get_booking_folios`), y de los eventos que traen una en su cotización. Sin hora
  anotada, el aviso pide confirmarla. **«Espacios» de Aloha no se puede leer** (ni por su
  API ni por el conector, medido el 24-12-2026): una tinaja arrendada solo ahí no
  aparece, y el aviso manda a revisarla.
- **Restaurante.** Desayuna quien durmió en una cabaña; almuerza quien tiene la tarifa
  con almuerzo, desde el día siguiente a la llegada hasta el de salida. Las cabañas que
  cerró un evento (tarifa «Eventia · grupos») no se cuentan: su comida va en la
  cotización. De cada evento salen las comidas de ese día, con tope en sus personas.
  Al final va lo que la nota de una cabaña dice de su comida («el desayuno se lleva a la
  cabaña», una alergia).
- **Contingencias.** Los chats que esperan a una persona y los correos sin contestar:
  visita, devolución, cliente molesto, cambio o anulación, problema con un pago, huésped
  con un problema u otra urgencia. La misma lectura con Haiku que ya elegía los correos
  decide la clase; con duda es un pendiente. Lo que va aquí no se repite en pendientes.
  Si la IA falla, los chats quedan todos en pendientes y se dice que los correos no se
  leyeron.

## 57. Cotizar por Instagram, con el PDF (24-12-2026)

Felipe: *«que podamos resolver como todas las canales para cotizar»*. Proponía mandar
la cotización como foto o por correo. No hace falta: Meta acepta PDF en los mensajes de
Instagram desde el 19-12-2025 (hasta 25 MB), y la página de Valle del Sol lo aceptó al
subir uno de prueba, sin mandarlo a nadie.

- **Todos los canales cotizan y mandan PDF**: la cotización, las respuestas guardadas y
  las que manda BelIA. `mandaDocumentos` y `cotizaPorAqui` ya no existen.
- El archivo se sube a `message_attachments?platform=instagram`; después sale igual que
  en Messenger: primero el texto y luego el PDF.
- **Instagram acepta 1.000 bytes por mensaje.** Uno más largo sale en varios, cortado
  entre párrafos o frases (`meta/en-partes.ts`). En Eventia queda como uno solo.
- «Cotizar eventos» del canal se prende a mano, como en los demás.

## 58. Qué ve el equipo y qué solo Felipe (24-12-2026)

Dos interruptores nuevos en Permisos por cargo, «Configurar canales y avisos» (solo el
súper administrador) y «Reservar y cobrar desde el chat» (por cargo). El reparto
completo está en el doc 22 §14. El botón «Canales» sale solo con el primero.

**Respuestas guardadas:** la ventana tiene buscador, por nombre o por una parte del
texto, y los nombres se muestran sin «/» (en el chat se sigue escribiendo «/» para
elegir una).

## 59. Los avisos, dos veces al día (25-12-2026)

Felipe: *«que las notificaciones salgan 1 o 2 veces al día para yo reenviársela al
equipo»*, *«en la mañana temas pendientes y en la tarde lo mismo actualizado»*. Sin
migración. Reemplaza en el §46 y el §56 lo que diga distinto.

- **En la tarde** (`hora_restaurante`, 18:00) salen el del restaurante y, puestos al
  día, contingencias (solo si hay) y pendientes, con la hora en su título.
- **«Cada chat, al momento»** es el interruptor que antes decía «Chat para una
  persona». Apagado, esos chats van igual en Pendientes o Contingencias.
- **El repetido:** el 24-12 un chat avisó dos veces en un minuto. BelIA lo retomó, su
  respuesta volvió a fallar y `pasar` ponía una espera nueva. Ahora conserva
  `espera_equipo_en` si el chat ya esperaba.
- **El rechazo de Meta:** ese chat falló con código 10 y no se guardaba el detalle, así
  que la causa no se supo. Ahora el detalle queda en el mensaje y, con el rastro de
  Meta, en el registro del motor. Meta decía que el chat se podía responder y aceptaba
  la señal de «escribiendo»: lo que rechazaba era el texto.

## 60. Facebook e Instagram, cada uno con su llave (25-12-2026)

Desde la noche del 24-12 Meta rechazaba las respuestas por Messenger con código 10: *«no
se pueden enviar mensajes a usuarios que no sean administradores… antes de que se revise
"pages_messaging"»*. Es la causa que el §59 dejó pendiente.

- **Qué pasó:** al conectar Instagram con la llave del usuario del sistema (§55), esa
  llave reemplazó también la de Facebook.
- **Medido el 25-12** con la señal de «escribiendo» a los mismos dos clientes: con la
  llave que genera Messenger en la app, Meta acepta; con la del usuario del sistema,
  rechaza. La app sigue sin la revisión de Meta.
- **Ahora** la llave del usuario del sistema conecta solo Instagram. Facebook acepta la
  de Messenger. Sin un Instagram unido, lo dice y no guarda nada.
- El rechazo se explica en pantalla: hay que reconectar la página con su llave.
- **Reconectar:** el acceso a los datos de la llave de Messenger dura 90 días; la actual
  hay que renovarla antes del 24-03-2027.

## 61. Los canales, solo con interruptores (25-12-2026)

Felipe, al abrirlos al equipo: *«que nazcan privado fue solo para partir con esto»*,
*«todos los canales deberían poder configurarse desde ahí con los switch»*. Sin
migración. Reemplaza en el §14 y el §28 lo que diga distinto.

- **Sale el modo privado**, con «Hacer privado», «Cambiar» y su puerta
  (`PUT /permisos/canales/:id/personas`). Cada canal es una fila con un interruptor por
  cargo.
- **Uno recién conectado sale apagado para todos**, con «Nuevo, sin abrir»: lo ve quien
  lo conectó. El primer interruptor lo abre solo a ese cargo. Por dentro sigue siendo
  `solo_para`, que se vacía al abrirlo; antes se apagan los demás cargos.
- **El súper administrador ve todos los canales**, aunque apague su propio cargo.
- **«Ensayos con BelIA» no sale en la tabla:** es de quien lo hace.
- **Los canales van en la sección Conversaciones**, con sus permisos (doc 22 §15).

## 62. Lo que enseñó el primer día con todos los canales (25-12-2026)

Del monitoreo de ese día. Felipe: *«corrige todas las cosas que me planteaste»*. Sin
migración.

- **«¿Qué incluye el paseo de un día?»** es el botón del anuncio de adultos mayores y
  recibía tres respuestas distintas. Ahora es una: el paseo es para agrupaciones; quien
  viene por su cuenta paga la entrada.
- **La publicación que manda Instagram al tocar un anuncio** (`ig_post`, a veces sin el
  anuncio) se leía como un archivo, y BelIA decía que no lo pudo abrir. Ahora la lee como
  de dónde viene la persona.
- **Si solo agradece**, una despedida corta, sin volver a preguntar.
- **7 personas o más:** ofrece dos cabañas; reservarlas lo ve una persona.
- **Desayuno en la cabaña:** se sirve en el restaurante, y lo ve el equipo.
- **Quien busca trabajo** manda su currículum por el chat; si se necesita, se le llama.
- **Los chats que esperan al equipo vibran** en la lista: un segundo de cada cinco (partió en veinte: no se notaba),
  hasta que alguien contesta. Con «reducir movimiento» no se mueven.
- **Plantillas de WhatsApp:** medido ese día, no hay ninguna en los dos números.

## 63. «Nuevo chat»: escribir primero por WhatsApp (25-12-2026)

Felipe: *«si quiero enviar un WhatsApp nuevo desde Eventia a un número que no me haya
escrito aún, o no en las últimas 24 horas, ¿no se puede?»*. Migración 274 (el interruptor).

- **Dos plantillas**, creadas en Meta ese día en los dos números, en español:
  `retomar_consulta` (publicidad) y `cotizacion_o_reserva` (servicio). Su texto está
  también en `nuevo-chat/plantillas.ts`: si se cambia en Meta, se cambia ahí.
- **La ventana** pide desde qué número, el teléfono, el nombre, para qué y sobre qué, y
  muestra el mensaje como llega. Sin «+», el teléfono se entiende chileno.
- **«Usar plantilla»** sale en un chat de WhatsApp que pasó las 24 horas y la abre llena.
- **Si escribió hace menos de 24 horas**, no se gasta: abre su chat para responderle libre.
- **El chat queda de quien lo mandó.** Si no contesta en 48 horas, se cierra solo (§51).
- **Lo puede usar quien atiende Conversaciones**, desde los canales que ve. El canal de
  ensayo aparece solo si la empresa no tiene un número prendido, y ahí no sale nada.
- **Con un solo número** la ventana dice «Sale desde el…»; con dos o más, se elige.
- **Los botones de arriba** (25-12-2026, sin migración): «Nuevo chat», «BelIA ▾» (con
  «Ensayar» y «Enseñar» adentro, quien puede enseñarle) y «Canales». Felipe: *«¿tiene
  sentido el Ensayos con BelIA acá si también está afuera?»*.
- **WhatsApp cobra cada una** a la tarjeta de la cuenta de Meta; sin tarjeta, falla y el
  chat lo dice. Contestar es gratis hasta 1.000 mensajes al mes por número (desde el
  01-10-2026); sin tarjeta, los que siguen no se entregan.
- **«Escribir primero», un interruptor por canal** (migración 274): solo los prendidos salen
  en «Nuevo chat». Felipe puso la tarjeta solo en el 8585; el 5424 recibe y contesta igual.
  «Usar plantilla» en un chat del 5424 abre la ventana con el 8585.
- La API de Meta no dice, con el número, en qué estado va la plantilla: si falta
  aprobarla, se sabe al mandarla.

## 64. El nombre en Instagram (25-12-2026)

Felipe: *«los mensajes de Instagram están sin nombre»*. Eran los chats donde el equipo
escribió desde la app de Instagram y el cliente aún no contesta. Sin migración.

- **Meta niega el perfil hasta que la persona nos escribe** (error 230, medido). La
  conversación sí trae su usuario: el chat queda como «@usuario».
- **Cuando contesta**, al abrir el chat se vuelve a pedir y toma su nombre, si lo tiene.
- **Quien se llama «.»**, o sin letras ni números, también queda con su usuario.
- Los que ya estaban «Sin nombre» lo toman al abrirlos.

## 65. El valor sin fechas: el de los próximos días (25-12-2026)

Una clienta dijo que eran seis, preguntó el valor y BelIA contestó que dependía de los días
y era «por la cabaña completa». Felipe: *«no se entiende»*, y después: *«nuestra tasa de
reserva es con 2 a 6 días de anticipación, entonces debería decir: para esta semana los
valores son tanto, y aclarar que cambian según las temporadas»*. Sin migración.

- **Sin fecha, igual da un valor:** consulta en Aloha dos noches llegando en 2 días más y
  lo dice con sus días. Si no queda, las fechas cercanas o la semana siguiente. Una vez
  por chat. Sin valor de Aloha no inventa ninguno.
- **«Por la cabaña completa» sale:** ahora dice «el valor es por cabaña», y nada más
  (Felipe: *«por cabaña completa suena raro y no se utiliza»*).
- La respuesta guardada «cabaña precio» deja de usarla BelIA: no traía ningún valor.

## 66. Fotos, stickers y gif a la vista (25-12-2026)

Felipe: *«hay mucha gente que manda stickers, fotos, emoticones y gif, ¿se pueden
visualizar?»*. Antes eran un enlace que había que pinchar. Sin migración.

- **Se ven en el mismo globo:** foto, sticker, gif y video. La foto se agranda al
  pincharla. El alto es fijo, para que el chat no salte. Si no carga, vuelve a ser enlace.
- **El sticker también se copia** al depósito privado: el enlace de Meta vence.
- **Messenger manda el sticker dos veces** (como foto y como sticker): queda uno. El
  pulgar azul entra como «👍», no como archivo.
- **Un sticker es un gesto:** BelIA sigue la conversación, no dice que no lo puede ver.

## 67. En un ensayo, una sola caja (25-12-2026)

Felipe: *«en los ensayos ya escribo como cliente, entonces la viñeta aparte no entiendo el
sentido»*. Un ensayo ya no tiene las pestañas «Responder» y «Nota interna»: se escribe como
el cliente y contesta BelIA. Los chats de clientes no cambian. Sin migración.

## 68. Enviado, entregado y leído (25-12-2026)

Felipe: *«siempre aparece la fotito de la persona cuando ya leyó mi mensaje, ¿eso podrá
aparecer?»*. La foto no, porque Meta la da solo en Instagram: van los tickets de WhatsApp
junto a la hora (`Tickets.tsx`). Migración 275: `entregado_en` y `leido_en`.

- **✓ enviado, ✓✓ entregado, ✓✓ «Leído».** Al pasar el cursor dice la hora.
- **WhatsApp** avisa por mensaje, en los `statuses` que ya llegaban. Quien tiene apagada la
  confirmación de lectura queda en entregado.
- **Messenger** avisa «todo hasta esta hora» (`message_deliveries` y `message_reads`) e
  **Instagram**, el último mensaje visto (`messaging_seen`), sin la entrega. Los tres se
  marcan en la app de Meta; conectar de nuevo la página también los pide.
- **Lo mandado antes** queda en ✓: Meta avisa una sola vez.
- **Corre aparte** (`recibos.ts`): si falla, no hace que Meta repita un mensaje.

## 69. Lo que sale solo por Instagram no es del equipo (25-12-2026)

En el monitoreo del 25-12, BelIA se quedaba callada en Instagram. A diferencia de Messenger
(§40), Instagram sí avisa lo que contesta Meta, y Eventia lo tomaba como de una persona: el
chat pasaba a «persona» sin nadie a cargo. Sin migración.

- **La respuesta de Meta** se reconoce como en el §40: sale entre 5 segundos antes y 9
  después del cliente. Medido ese día: de 0,6 a 5,8. Tiene que ser un texto o una tarjeta, y
  que nadie del equipo haya escrito en los últimos 10 minutos. Queda firmada «Respuesta
  automática de Meta» y el chat sigue como estaba.
- **El eco de Eventia** también llega: el PDF que mandó BelIA volvió con otro id y le quitó
  el chat. Si calza con algo nuestro de los últimos 2 minutos, no se guarda.
- **Si no se reconoce**, se mira otra vez a los 1,5 segundos, porque el mensaje del cliente
  puede venir guardándose. Después de eso, es del equipo.
- Los chats que ya quedaron en «persona» no cambian solos.
- **El lugar techado** (Felipe: *«no tenemos lugar techado aún, solo salones»*): BelIA lo
  dice, en vez de pasarlo al equipo.

## 70. Los avisos del agente de Meta (25-12-2026)

«Tu agente de IA responderá.» y «Tu agente de IA te ha transferido este chat.» los escribe
Meta para el dueño de la página, dentro de la conversación. Eventia los guardaba como una
respuesta automática (§40): se veían en el chat y, peor, lo dejaban como respondido, así que
BelIA no contestaba. Ya no se guardan. Los que se guardaron antes quedan. Sin migración.

## 71. BelIA pasa a llamarse Bela (25-12-2026)

Felipe: *«solo Bela, no más»*. En toda Eventia, no solo en Conversaciones.

- **Cambia** lo que se lee: pantallas, avisos al equipo, la firma de las notas nuevas y cómo
  se nombra a sí misma. Con el cliente sigue siendo «la asistente virtual de Valle del Sol».
- **No cambia** el historial: las notas firmadas «BelIA» quedan así y se reconocen como
  suyas (`esNombreDeBela`), con su carita y la regla de mostrar solo la última.
- **Tampoco** los nombres del código, la base ni estos documentos (`belia`, `crearComoBelia`):
  «BelIA» en ellos es Bela.
- Migración 276: el canal de ensayos pasa a llamarse «Ensayos con Bela».

## 72. El 1 de enero y quién ve las empresas (25-12-2026)

En la rama `bela-ajustes`, sin publicar. Sin migración.

- **El 1 de enero** (Felipe: *«sí abrimos»*): Bela ya lo puede decir.
- **Las empresas, públicas y privadas, y las cotizaciones grandes** las ven Camila y
  Felipe. El motor ya pasaba las empresas a una persona (§31) y no manda sola una
  cotización sobre el monto grande de Mi empresa. Ahora la nota interna dice quién lo ve;
  el chat sigue llegando a «Para el equipo», sin asignarse a alguien.
- **Los valores de las cabañas** son los de Aloha, con desayuno y con desayuno y almuerzo.

## 73. El WhatsApp 5424 se queda en Aloha (25-12-2026)

Felipe: Aloha manda avisos por ese número, así que se deja ahí, y al equipo se le pide que
conteste solo por Eventia. Reemplaza la «segunda etapa» del §28: no se desconecta Aloha ni
Kapso. En Aloha siguen Booking, Airbnb y Expedia. Lo contestado en Aloha por ese WhatsApp no
se ve en Eventia.

## 74. Contestar todo, y las mascotas (25-12-2026)

Primer ajuste de conversación aprobado por Felipe. Sin migración.

- **Lo que viene dentro de otra frase también se contesta** («2 personas y 2 perritos»).
- **Mascotas** (Felipe: *«máximo puede ser quizá una mascota por persona (…) cumplir con la
  ley de tenencia responsable»*): correa siempre, bozal si es un perro grande, recoger los
  desechos y cada dueño responde por la suya. *«Eso debe estar en cada mensaje que enviemos
  a la gente que traiga mascota»*, en las políticas de la web y en las reglas de la casa.
- La respuesta guardada «mascotas» dice lo mismo: si una cambia, cambia la otra.

## 75. Empresas a Camila, de usted a los clubes y la cabaña más grande (25-12-2026)

Rama `bela-empresas-a-camila`, migración 277. En producción desde el 26-12-2026.

- **Las empresas y las cotizaciones grandes quedan a cargo de Camila** (Felipe: *«hay que
  dejárselo por default a las empresas a Camila»*; reemplaza el «Camila y Felipe» del §72).
  Se elige en Canales, por canal (`canales_de_conversacion.empresas_a`): vacío, queda sin
  asignar. Lo hace `sola/a-quien-pasa.ts` cuando Bela responde sola y pasa el chat;
  si alguien ya lo tenía, sigue siendo suyo. Un canal nuevo parte sin asignar.
- **A los clubes de adultos mayores, siempre de usted.**
- **Si a una pareja solo le queda la cabaña de 4**, se dice que es la de 4 y su valor, nunca
  «sale lo mismo».

## 76. El saludo y «por aquí» (26-12-2026)

Aprobado por Felipe. Rama `bela-saludo-y-por-aqui`, sin migración. En producción desde el 26-12-2026.

- **Si solo saludan**, Bela pregunta: «Hola 🌿 ¿Qué te gustaría saber: alojar en cabaña,
  venir por el día o hacer un evento?». Sin pedir el nombre ni ofrecer una llamada.
- **No manda al cliente a otro número ni correo**: lo que falta se revisa y se le confirma
  por el mismo chat.

## 77. Cinco respuestas que no sabía (26-12-2026)

Las dio Felipe. Misma rama del §76, en producción desde el 26-12-2026.

- **Entrada por el día, todo el verano:** $10.000, y $7.500 desde las 16:00. Hasta el 15 de
  diciembre costaba menos; Bela no repite el valor antiguo. Las respuestas guardadas «entrada por el día» y «picnic y
  asado» dicen lo mismo: si una cambia, cambian todas.
- **Cena** no hay para quienes alojan: solo las tarifas con desayuno, y con desayuno y almuerzo.
- **El desayuno** no se lleva a la cabaña: se sirve en el restaurante.
- **No armamos salidas abiertas:** se viene por el día, o con un grupo.
- **Las promociones** se lanzan en las historias de nuestras redes.

## 78. El correo, otro canal (26-12-2026)

Rama `feature/correo-en-conversaciones`, migración 278. En producción desde el 26-12-2026. Felipe:
*«es una misma pregunta que te pueden hacer por Messenger o por WhatsApp y que la respuesta es
la misma finalmente. Entonces no necesita pasar por la revisión nuestra»*.

**Qué es**
- Un buzón es un canal `correo`: reservas@, contacto@, recepcion@, el Gmail del complejo y
  camila@. felipe@ y pagos@ quedan fuera. La lista está en `correo-del-chat.service.ts`, y
  solo Valle del Sol puede conectarlos: las llaves son suyas.
- **camila@ es personal** (`personal`): lo ve solo quien entra a Eventia con ese correo, tampoco
  el súper administrador, y no se abre por cargo. Sale con la firma de Camila. Lo conecta y lo
  desconecta el súper administrador, desde la lista de buzones.
- Un correo que llegó a varios buzones conectados entra solo por el primero de la lista.
- **Cada hilo es un chat**, con el asunto a la vista. El globo muestra solo lo nuevo, sin lo
  citado; «Ver correo completo» abre el original encerrado (sin programas ni imágenes de afuera).
- No hay carpetas en Eventia: el correo sigue en su buzón.

**Qué entra** (`correo/filtro.ts`, sin IA)
- Entra quien pregunta por venir, quien responde un correo nuestro y los formularios que traen
  clientes (a nombre de la persona).
- La contabilidad (sueldos) y la factura de un proveedor no entran: no son de un cliente.
- Se quedan en el buzón los portales, los avisos automáticos, la publicidad y lo dudoso. Se ven
  en Canales, «Correos que no entraron», con su motivo. Nada se borra ni se contesta.
- Una duda entra igual si ya le habíamos contestado en ese hilo.

**Quién contesta**
- Bela, con lo mismo que sabe en los otros canales; `correo/para-belia.ts` solo cambia la forma.
- **A una empresa no le contesta**: pasa el chat, con su respuesta sugerida. Igual con lo que
  toca una persona (comprobantes, reclamos, cambios): por correo no hay «ya te contestan».
- Un «gracias» o un «recibido» no se contesta: el chat se cierra solo.
- No rigen las 24 horas de Meta, y no hay recordatorio ni cierre por silencio.

**Cómo sale**
- En el mismo hilo, desde el mismo buzón y con la firma de ese buzón. Queda en Enviados.
- **Candado:** se contesta sobre el último correo del hilo. Si llegó o salió otro que el chat no
  muestra, no se manda.
- Lo que el equipo contesta desde Outlook o Gmail aparece en el chat y Bela no contesta encima.
- Un rebote deja una nota y el chat pasa a una persona.

- **Con copia:** va también a los de afuera que iban en copia (`aQuienMas`). Los que recibieron el
  mismo correo cuentan solo si son de la misma empresa: quien cotiza escribe a varios complejos.
  Se ve sobre la caja de respuesta. Los nuestros no: lo leen en el chat.

**Al cerrar el chat** (`correo/carpeta.ts`)
- A los 5 minutos el correo sale de la bandeja a su carpeta: donde ya están los de esa persona o,
  si es nueva, la de su tema. El chat dice en cuál quedó.
- Se queda en la bandeja si el hilo tiene bandera, categoría o está fijado, si no se entiende de qué
  era, y las empresas en reservas@. Nunca crea carpetas ni usa «Archivo».
  Si alguien ya lo había guardado, dice en cuál está.

**La rutina de correo de la empresa** pregunta en `GET /robot/correo`, con la llave del robot de OC
(`x-robot-key`): qué hilos ya tienen chat, para no dejarles borrador, y los dudosos del día para el
resumen. Un canal que ve solo quien lo conectó no cuenta como atendido. Los dudosos de camila@ no salen.

**En el laboratorio** los relojes del motor están apagados, así que el lector trae el suyo
(`onModuleInit`, solo en `api-rest-pruebas`). Los buzones se leen de verdad y no se escriben (`simulado.ts`): el propio
buzón rechaza todo lo que no sea leer. Las respuestas, las cabañas y los links son simulados.

**El módulo se llama Comunicaciones** (Felipe, 26-12-2026) en el menú, los permisos y los avisos. En el
código, las tablas y la dirección de la página sigue `conversaciones`.

**Falta:** enchufar la rutina de correo a `GET /robot/correo` cuando un buzón se abra al equipo.

## 79. El late check-out se paga por link (26-12-2026)

Felipe: *«Vamos a intentar que eso se pague también por un link»* y *«Hasta las 18:00»*.
Rama `bela-late-checkout`, migración 279. En producción desde el 26-12-2026.

1. El cliente pide quedarse más tarde en la cabaña. Bela le da el valor: **la mitad de su
   última noche, siempre a la tarifa con desayuno**, hasta las 18:00. Le cuenta que en el
   recinto puede seguir hasta las 20:00 sin costo.
2. Si lo quiere, y ya vio el valor, queda el pedido y el chat pasa a Recepción.
3. **Recepción decide siempre**, en la tarjeta de la reserva. «Se puede» suma el cargo a la
   reserva en Aloha (`prepare_add_charge`), crea el link y se lo manda. «No se puede» le
   avisa. Pide el permiso «Reservar y cobrar desde el chat».
4. Cuando Aloha marca **ese** link como pagado, se le confirma al cliente. En la misma
   reserva también se paga la estadía: por eso no se mira lo pagado, y lo del late check-out
   no cuenta como abono.

- Solo para reservas hechas por el chat y confirmadas. En las demás (Booking, teléfono), Bela
  dice la regla y pasa el chat.
- **Un solo cargo:** el pedido se toma en un paso y `cargo_en` dice que ya está; al reintentar
  va solo el link. Si Aloha no contesta al confirmar, queda «Revísalo en Aloha». Si la vista
  previa no dice que el IVA va incluido, no cobra.
- **Anular** apaga el link. El conector no quita cargos: una nota le pide a Recepción quitarlo
  en Aloha. No tiene plazo de pago.
- Piezas: `reservas/late-checkout*.ts`, `late_checkouts_de_conversacion`, `LateCheckout.tsx`.
- **Por comprobar con una reserva real:** que el pago aparezca en «Cabañas» para la boleta.

## 80. La reserva, en la ficha (26-12-2026)

Felipe: *«que esté constantemente en el chat es incómodo»*; al lado, «como próxima reserva», y
*«si pincho al lado que se abra en el chat»*. Rama `reserva-en-la-ficha`, solo pantalla, en
producción desde el 26-12-2026.

- La ficha muestra **«Próxima reserva»** hasta el día de salida, con su estado y el del late
  check-out. Al apretarla se abre en el chat; se cierra con la «×» o apretándola de nuevo.
- En el chat sale sola **solo si el equipo tiene algo que decidir** (`porDecidir`): aprobarla,
  mandar el link, el plazo cumplido, revisarla en Aloha o el late check-out por confirmar.
- En «Cabañas» (§36) no se repite la que ya está arriba.

## 81. Los avisos, a más de un teléfono (26-12-2026)

Felipe pidió que los avisos del equipo le lleguen también a Camila, y que cada quien conteste
su «ok». Rama `avisos-a-varios`, migración 280. En producción desde el 26-12-2026.

- En Canales → «Avisos al equipo», **«Quiénes los reciben»**: nombre y WhatsApp, hasta seis.
  Todos reciben lo mismo y a la misma hora.
- **Nadie es el principal** (migración 281). Felipe, al verlo: *«Deberían ser ambas personas
  iguales»*. El teléfono de `avisos_al_equipo` pasó a la lista; esa columna y su `escribio_en`
  quedaron sin uso.
- **Las 24 horas son de cada teléfono** (`telefonos_de_avisos.escribio_en`): el «ok» de una
  persona no abre la ventana de otra. La primera vez hay que escribirle «aviso» a Bela.
- Los textos se arman una vez para todos. Un envío que falla no frena a los demás, y se ve al
  lado de su nombre. En `avisos_enviados`, la clave termina en `#id`.
- Lo que escriba cualquiera de esos teléfonos a ese canal no entra a la bandeja (§46).

## 82. El recinto cerrado por un evento exclusivo (26-12-2026)

El 26-12 el recinto era solo de Santo Tomás (481) y Bela invitó a tres clientes a venir por el
día. La exclusividad se había prometido por correo, incluida sin costo, y no estaba en la
cotización. Felipe: *«Sería bueno que Vela leyera cuando los clientes tienen exclusividad»* y
*«que diga exclusividad no es suficiente. Ya hace un interruptor»*. Rama
`exclusividad-del-evento`, migración 282 (`quotations.exclusividad`), en producción desde el 26-12-2026.

- **El interruptor «Exclusividad»** va en la ficha del negocio y en la de Post-Venta, bajo el
  tipo de evento (`ExclusividadDelEvento`). No toca los servicios ni el total. Lo mueve quien
  puede cambiar la fecha.
- Si la exclusividad **viene entre los servicios**, está prendido con candado: vale igual.
- **Cierra el día solo con el evento aceptado** (o realizado). Una cotización en juego no cierra
  nada.
- Bela recibe `cerrado_al_publico` con esos días en cada respuesta
  (`ChoquesDeFechaService.diasCerrados`): no ofrece venir por el día, piscina, picnic, paseos,
  tinaja ni restaurante a quien no se aloja, no dice de quién es el evento y propone otro día.
- **Las cabañas no se cierran:** siguen saliendo de Aloha.
- El aviso de la mañana (§46) parte con «Recinto cerrado al público».
- También cuenta para la fecha de un grupo (§52).
- **Un día exclusivo es de un solo evento** (Felipe: *«Bloquea los eventos y solo pregunta
  cuando es que son estadías»*). La estadía sale del tipo de evento (`esEstadia`). Sin
  exclusividad, todo sigue como en el mapa 02 §5.6. La regla vive en `choquesDe` (`bloquea` y
  `freno`) y la cumple el motor en `ChoquesDeFechaService.revisarLaExclusividad`:

  | Un día exclusivo y… | Otro evento | Una estadía |
  |---|---|---|
  | El tope de calendario | Sin «Sí, puede seguir», ni vale el de antes | Pregunta «¿pueden hacerse juntos?» |
  | Aceptar | No deja y dice de quién es el día | Pide apretar antes «Sí, puede seguir» |
  | Prender la exclusividad | No deja y nombra al otro | Pregunta ahí mismo (`HAY_ESTADIAS`) |
  | Mover de fecha una aceptada | No deja | Deja, sin preguntar |

- Aceptar pasa por dos puertas y las dos revisan: `PATCH /quotations/:id` y guardar el plan de
  pagos (`POST /payments/plan`). La pantalla avisa antes de abrir el plan (`frenoAlAceptar`).
- **La ganada de una licitación se acepta sola y no pasa por aquí:** ya está adjudicada.
- Un grupo que se aloja y pide a Bela un día exclusivo de otro queda para que lo mire una
  persona; por el día, no hay lugar.
- Por qué se pregunta en las estadías: de octubre a diciembre las tres exclusivas (493, 384 y
  477) convivieron con otra aceptada, casi siempre un grupo alojado.

## 83. Se pasa a Recepción, no «al equipo» (26-12-2026)

Del diagnóstico de 96 chats salieron tres fallas. Felipe: *«eliminemos el concepto al equipo,
sino que se lo pasa a recepción. Recepción, si no puede, lo escala a Camila. Si Camila no puede,
me lo escala a mí»*. Rama `bela-a-recepcion`, migración 283, en producción desde el 26-12-2026.

**A quién se le pasa.** Todo chat que Bela no resuelve queda a cargo, al tiro, de la persona que
diga el canal en «Lo que Bela no puede resolver» (`pasa_a`): Recepción. Las empresas y las
cotizaciones grandes siguen yendo a Camila (`empresas_a`), también si ya las tenía Recepción.
Al cliente se le dice «recepción te confirma por aquí»; a una empresa, «un ejecutivo».

- Piezas: `sola/a-quien-pasa.ts`; se llama desde `pasar`, `alLlegar` y el plazo cumplido.
- El escalamiento a Camila o a Felipe es a mano, con «Quién atiende» (§50).
- **Que esté a cargo de Recepción no frena a Bela** (desde el §97, solo de noche): sigue con lo demás si el cliente escribe y
  nadie ha contestado. La frena que alguien lo tome, se lo asignen o conteste (borra `vuelve_a`).
- **Si promete, pasa.** Si anota algo que no supo y su texto promete una respuesta
  (`prometeRespuesta`), el motor pasa el chat aunque ella haya dicho «responder».
- El correo parte sin asignar: ahí Bela solo sugiere. Se elige en Canales.
- En la pantalla: «Por atender», «Para Recepción» o «Sin asignar», «Nota interna».

**Que no se quede callada.** Meta da la hora del cliente en segundos cerrados y la nuestra lleva
milésimas: lo escrito mientras Bela contestaba quedaba «antes» de su respuesta y nadie lo veía.
`en-orden.ts` lo deja después si llegó después (su id es mayor); lo contestado desde el teléfono
conserva su hora. `salida.service.ts` ya no da por contestado un chat al que le entró algo.

**La cuenta clara.** «Para los 2 serían $20.000» no salía por no nombrar los $10.000. Ahora vale
si ese precio, aprobado, ya se le dijo en el chat.

## 84. Solo se enseña lo que dura (26-12-2026)

Felipe: *«¿cuánta gente hay hoy en el recinto? Eso nunca lo va a aprender Belia […] tiene que
identificar si las preguntas son particulares o si son que se pueden mantener en el tiempo»*.
Rama `bela-lo-que-se-ensena`, sin migración, en producción desde el 26-12-2026.

Junto a `no_supo`, Bela dice en `se_ensena` si la respuesta le serviría igual a otro cliente
dentro de un mes.

| Va a «Le preguntaron y no supo» | No va |
|---|---|
| Precios, horarios, qué hay, qué se puede, condiciones, promociones | Cuánta gente hay hoy, si queda cupo mañana |
| «Si hay quinchos», «Si se abre los feriados» | Su reserva, su cotización, su pago, un mensaje que no se entendió |

- Lo particular nace con `no_supo_visto_en`: no sale en la lista. El chat pasa a Recepción igual.
- En el chat se le puede dar el dato («Darle el dato»), solo con «Solo esta vez».
- Si Bela no lo dice, va a la lista: se pierde menos con una de más que con una de menos.

## 85. Con un fin comercial (26-12-2026)

Felipe: *«tampoco es la idea de estar como vendedor de auto […] compre, lleve ya, todo free.
Pero sí que las respuestas tengan siempre un fin comercial»*. De 44 chats con precio de cabaña
desde el 24-12, 41 no reservaron. Rama `bela-fin-comercial`, migración 284, en producción desde el 26-12-2026.

| Situación | Qué hace |
|---|---|
| «¿Cuánto cuesta la noche?» | Lo que vale la noche, qué incluye y el mínimo; el total, cuando hay fechas |
| No queda su fecha | Otras fechas y, si era un día puntual, venir por el día |
| Quiere una noche | Las 2 noches, o venir por el día y sumar una tinaja |
| «Lo converso y te aviso» | Lo deja tranquilo y le dice cómo se reserva; sin pregunta |
| Recordatorio del día siguiente | «La cabaña para 4 personas del 15 al 18 de enero sigue libre», solo si es verdad |

- **Una sola puerta por mensaje**, sin apuros ni rebajas. Si dice que no, se despide.
- **`por_noche` lo da Aloha** (`EstadiasDeAlohaService.porNoche`): cotiza la primera noche sola y
  vale solo si, por las noches, da el total. En marzo o al cruzar de temporada no viene: un
  promedio sería un precio que no existe.
- **«Sigue libre»** (`cierre/sigue-libre.service.ts`): Bela anota en `estadia` las noches que el
  cliente está viendo (nunca unas de referencia) y el reloj las mira en Aloha antes de escribir.
  Si no hay fechas, no queda la de su tamaño o Aloha no responde, sale el texto de siempre.
- A quien dijo «lo converso» no se le recuerda: se despidió (§51).
- **Venir por el día en un día cerrado:** lo frena `cerrado_al_publico` (§82, «Exclusividad»).
  El 6, 7 y 8 de enero van escritos en COMO_SE_ATIENDE.md: el evento 506 va del 6 al 9 y el
  interruptor cerraría también el sábado 9, que está abierto. Se borran pasada la fecha.

## 86. La reserva que no quedaba lista (26-12-2026)

Chat 190 (Instagram): Ruth dio todos sus datos y Bela no contestó. Desde Instagram y Messenger
el teléfono no viene con el chat. Rama `bela-no-se-queda-callada`, sin migración.

- **El teléfono:** si Bela no lo copia en `preparar_reserva` y el cliente escribió uno solo, es
  ese. Ya era así en las cotizaciones de eventos. Si copia uno que no es, se rechaza igual.
- **El mensaje vacío:** con el pedido rechazado tres veces se acababan las consultas y la
  respuesta venía con el texto vacío («vino sin texto»). Al gastarse la última se le dice que
  escriba ya, con lo que tiene.

## 87. Adjuntar una foto o un PDF (26-12-2026)

Felipe: *«¿Pusiste ya el botoncito para adjuntar en el chat? PDFs y fotos»*. Rama
`adjuntar-en-el-chat`, sin migración.

- **El clip** está al lado de los emoticones; también se arrastra o se pega. Uno por mensaje, con
  texto o sin él. JPG, PNG o PDF de hasta 5 MB; una foto más pesada se achica sola antes de subir
  (2.048 por su lado largo, `utils/achicarFoto.ts`).
- **Se sube al elegirlo** (`archivo-del-chat`, en la carpeta del chat) y sale al apretar Enviar.
  El motor revisa que sea de ese chat y mira por dentro qué es: el nombre no vale.
- **Por canal:** en WhatsApp la foto lleva el texto al pie; en Messenger e Instagram son dos
  mensajes; en el correo va adjunta.
- **Un texto de más de 1.024 letras con archivo, por WhatsApp,** sale antes y entero. Hasta ahora
  se cortaba al pie del PDF sin avisar.
- Bela no manda fotos: solo el PDF de sus respuestas guardadas.

## 88. «Por atender» y «Sin responder», una sola lista (26-12-2026)

Felipe: *«¿qué diferencia tiene por atender y sin responder? ¿no debería ser solo una categoría que
involucre ambas?»*. Rama `un-solo-por-atender`, sin migración.

«Sin responder» sale. **«Por atender»** junta los tres casos:

1. Bela o alguien del equipo lo derivó y nadie ha contestado, aunque lo último sea de Bela.
2. El cliente escribió y ahí le toca a una persona.
3. El cliente escribió, le toca a Bela y lleva **más de 5 minutos** callada. Antes de eso está
   contestando, y no se avisa.

La marca ámbar de la lista, el filtro y el número del menú (`GET /conversaciones/por-atender`) usan
la misma regla. Los avisos por WhatsApp al equipo no cambian. Reemplaza lo de «Sin responder» del
§12 y del §43.

## 89. Bela retoma el chat sabiendo lo que pasó (26-12-2026)

Felipe: *«yo meterme, responder las cosas que Bela no pueda, y que luego Bela lea la conversación,
quede al tanto; si hay una foto, lee la foto, y sigue con el hilo»*. Rama
`bela-lee-fotos-y-notas`, sin migración. Cambia el §18 (no veía archivos ni notas).

- **Lee los 3 últimos archivos** del cliente o de una persona, entre los últimos 20 mensajes: fotos
  de hasta 3,5 MB y PDF de hasta 5 páginas. Lo que manda ella no, ya lo conoce. Se pagan en cada
  respuesta, por eso el tope (`sugerencias/lo-que-adjuntaron.ts`).
- **Lee las 10 últimas notas internas,** sin el nombre de quien las escribió.
- **Un comprobante del cliente no prueba que pagó:** sigue mandando Aloha o el banco. Uno nuestro
  dice lo que ya hicimos: ella puede decir su monto, su día y su hora (`monto_visto`). Si el cliente
  reclama que no le llegó, le dice eso y pasa el chat.
- **Lo privado no sale:** no escribe RUT ni cuentas de un archivo, ni el monto de uno del cliente, ni cita una nota. Además
  de la instrucción, el motor frena el mensaje que copia 7 palabras seguidas de una nota o lleva un
  RUT: queda como sugerencia y pasa a una persona.
- Si la IA no acepta un archivo, contesta sin él.

## 90. El seguimiento de una cotización por WhatsApp (27-12-2026)

Felipe: *«¿no será mejor enviar un solo seguimiento por WhatsApp? (…) y si ya no contesta,
obviarlo»*; y con el botón de la ficha a la vista: *«sí, conéctalo y también conecta que cuando
pinche generar seguimientos, si no está el correo por primera opción, lo genera a través de
WhatsApp»*. Rama `seguimiento-por-whatsapp`, sin migración.

- **El botón «WhatsApp» de la ficha** ya no abre el teléfono de cada uno: muestra el mensaje y sale
  desde el número de la empresa (el primero con «Escribir primero»). Si el cliente escribió hace
  menos de 24 horas, abre su chat y no gasta plantilla. Quien no usa Comunicaciones conserva el
  enlace a su propio WhatsApp.
- **«Generar seguimientos»**: primero el correo, que sigue quedando de borrador en Outlook. Va por
  WhatsApp si el próximo contacto es por WhatsApp, o es por correo y el cliente no tiene. Ese **se
  envía**: la pregunta dice cuántos y a quiénes. Una llamada o una reunión no se reemplaza.
- **Uno solo por cotización.** Se reconoce por su línea en la bitácora. El botón deja mandar otro,
  avisando la fecha del anterior; «Generar seguimientos», nunca.
- **No le escribe** a quien conversó por WhatsApp en los últimos 7 días, a una con tope de
  calendario, si el evento pasó, ni a un teléfono fijo.
- **Al salir:** queda «Seguimiento por WhatsApp enviado…» en la bitácora, el compromiso vencido se
  da por cumplido, y el chat queda con su cliente, una nota interna con la cotización y a cargo de
  Bela, si ella atiende sola ese número y el chat no era de nadie.
- **Si no contesta,** no se insiste y la cotización no se marca perdida: el chat se cierra solo a
  las 48 horas (§51).
- **Si WhatsApp avisa después que no lo entregó,** al abrir Cotizaciones se anota y el contacto
  vuelve a quedar pendiente: por correo si tiene, y si no, con una llamada.
- A una aceptada no se le pregunta si le interesa: sale la plantilla «Cotización o reserva».

## 91. «Revisar seguimientos»: qué se le escribe a cada uno (27-12-2026)

Felipe: *«que me muestre como un modal, así como revisar qué cosas se le va a escribir a cada uno con
su hilo de conversación, enviarlo (…) y yo pueda ver el correo a través del módulo de
comunicaciones»*. Rama `revisar-seguimientos`, sin migración. Cambia del §90 a quién le escribe
«Generar seguimientos».

- **Una ventana con tres grupos,** de las que tienen el próximo contacto vencido:
  1. *Se envían ahora*: el correo que escribió Bela, que se puede corregir, con su hilo; o el
     WhatsApp, con el texto que aprobó Meta. Cada uno con su casilla.
  2. *No responden: llamar o dar de baja*: 3 o más seguimientos sin respuesta, una llamada vencida,
     un WhatsApp sin contestar y sin correo, o el evento cae antes de cumplir la semana de espera.
     «Llamar» la agenda para hoy; «Dar de baja» la pasa a Rechazada por «No respondió», sin
     escribirle al cliente. Siempre lo decide una persona.
  3. *Todavía no*, con su porqué: menos de 7 días del último, pidió un cambio, tope de calendario,
     un borrador esperando, escribió esta semana, o falta un correo o un celular.
- **Bela lee el hilo antes de escribir** y puede ver más seguimientos que los anotados: esa pasa sola a
  «Llamar o dar de baja», y la que espera una respuesta nuestra, a «Todavía no».
- **Con correo va por correo,** aunque el próximo contacto diga WhatsApp; WhatsApp, si no tiene. Desde
  el §92, a quien habló por WhatsApp se le sigue por WhatsApp.
- **El correo enviado abre su chat** en Comunicaciones, con el hilo anterior, el cliente y una nota
  (`correo/hilo-al-chat.service.ts`). Si el buzón no se atiende ahí (felipe@), no hay chat.
- **Se mira todo de nuevo al enviar:** si alguien le escribió mientras se revisaba, no sale.
- El WhatsApp que no contestan vuelve a la lista: con un correo si tiene, o con una llamada (§92).
- El botón de la tarjeta y el de la ficha abren la misma ventana con esa sola cotización.

## 92. El seguimiento va por donde habló y se mueve con lo que contesta (27-12-2026)

Felipe: *«si habló por Messenger, el seguimiento es por Messenger»* y *«el próximo seguimiento tiene
que ir de la mano con las respuestas (…) que quede automáticamente calendarizado»*. Rama
`primer-seguimiento-7-dias`, sin migración. Los plazos están en el doc 18 §13.

| Habló por | Mientras se le puede escribir | Después |
|---|---|---|
| WhatsApp | En su chat | Por WhatsApp, aunque tenga correo |
| Messenger o Instagram | En su chat: el recordatorio de las 20 horas | Por correo; si no hay, por WhatsApp |
| Correo, o no hay chat | En su hilo | Por correo; si no hay, por WhatsApp |

- **Por qué no por Messenger a la semana:** Meta deja escribir hasta 24 horas después del último
  mensaje del cliente, y no permite usar la etiqueta de 7 días para insistir en una venta.
- **Por WhatsApp, uno solo hasta que conteste.** Después sigue el correo o, si no tiene, la llamada.
- **El recordatorio de las 20 horas (§51) nombra su cotización** («N° 900 para el 8 de febrero») si es
  una sola, y queda anotado en ella. No cuenta como seguimiento ni mueve la fecha.
- **Lo que contesta mueve la fecha** (`lo-que-contesto.service.ts`): cada hora Haiku lee los chats
  donde escribió un cliente con una cotización viva, callados hace 3 horas (24 si espera a alguien), y
  Bela lo anota en la bitácora. No le escribe a nadie ni cambia el estado.

| Qué contestó | Próximo contacto |
|---|---|
| Lo está viendo | El día que dijo que avisaba o, si no dijo, según cuánto falta |
| Pide un cambio | A los 3 días, y «Todavía no» hasta que salga la nueva |
| La quiere | Una llamada al día siguiente |
| No sigue | Ese mismo día, en «Llamar o dar de baja» |
| Otra cosa | No se anota nada |

- **No pisa la fecha que puso una persona** si todavía no vence.
- **El buzón personal y los canales privados no se leen,** y en producción tampoco los ensayos.
- El chat es suyo por el cliente vinculado, el teléfono o el correo (`esSuChat`).
- El gasto queda en `uso_de_ia` como `respuesta_de_cotizacion`.

## 93. La X de la cotización del chat (27-12-2026)

Felipe: *«podría quedarse ahí por si también lo quiero enviar por Messenger, pero si lo quiero cerrar
debería tener una X; no es necesario que se borre solo»* (N° 903: Messenger no se la entregó a la
clienta y Recepción la mandó por correo).

- **La tarjeta por enviar tiene una X.** Si la cotización ya salió por otro lado dice «Cotización ya
  enviada», sigue ofreciendo «Enviar por el chat» y la X la quita de una vez. Si no se ha enviado,
  pregunta en el mismo lugar «¿Quitar? Sí · No» (una frase larga ahí le pareció invasiva; la de
  enviar también quedó corta: «¿Enviarle el PDF?»). En Eventia no cambia nada.
- **Bela sabe que ya le llegó** aunque la tarjeta siga ahí (`yaSalio`): antes decía que la estábamos
  preparando.

Rama `cotizacion-ya-enviada`, sin migración.

## 94. Solo es respuesta lo que dijo después de recibirla (27-12-2026)

La primera lectura en producción (§92) anotó en la 902 «Cliente pidió un cambio»: era lo que la
clienta pidió antes de recibirla. Después solo preguntó por mascotas.

- La conversación que lee Haiku lleva una línea donde se envió cada cotización (`sent_at`), y se le
  pide clasificar solo lo que el cliente dijo después (`conversacionMarcada`).
- Lo de antes queda como contexto.

Rama `respuesta-despues-del-envio`, sin migración.

## 95. Las noches que se venden sueltas (27-12-2026)

Felipe: *«la idea es arrendar viernes, sábado y domingo. En caso de que haya ocupación, bueno, se
arrienda de una»*.

| Pide solo… | Bela |
|---|---|
| Domingo a jueves | La vende |
| El viernes | 2 noches, salvo que el sábado queden menos libres de esa cabaña |
| El sábado | 2 noches, salvo que el viernes queden menos libres de esa cabaña |
| El 31 de diciembre | Siempre 2 noches; soltarlo lo decide una persona |

- **El mínimo vive en el calendario de Aloha:** los viernes y sábados del 1-01 al 27-02-2027 y el
  31-12-2026. Desde marzo no hay. Al equipo Aloha solo se lo avisa.
- **La excepción la aplica Eventia** (`nocheSuelta`, en `estadias.service.ts`): compara cuántas de ese
  tipo quedan cada noche, no una cabaña en particular. Aloha y las OTAs siguen pidiendo 2 noches.
- **La reserva usa la misma consulta,** así que lo que se ofrece se puede reservar.
- Si la consulta de la otra noche falla, vale el mínimo.
- Bela no propone partir el fin de semana por su cuenta: la suelta se ofrece a quien pide esa noche.
- El caso: la cabaña para 2 del viernes 1-01-2027, con el sábado vendido, no se le ofreció a quien
  pedía justo esa noche.

El sábado salió en los PR #619, #621 y #622; el viernes, en la rama `viernes-suelto`, sin migración.

## 96. El recordatorio con su valor, y a quien corresponde (27-12-2026)

De 21 recordatorios de cabaña del 27-12, 6 fueron a quien solo saludó o preguntaba por otra cosa: el
saludo de Bela («¿alojar en cabaña, venir por el día o hacer un evento?») contaba como hablar de cabaña.

| En qué quedó (§51 y §85) | Recordatorio |
|---|---|
| Sus fechas, y Aloha dice que sigue libre | «La cabaña para 4 personas del 9 al 11 de enero sigue libre: $260.000 las dos noches, con desayuno. ¿Se la dejamos lista?» |
| Cabaña, sin una fecha con cupo | «¿Siguen buscando cabaña? Cuéntennos qué días les acomodan y cuántos son…» |
| Solo saludó o preguntó por otra cosa | «¿Les podemos ayudar con algo más de su consulta?» |

- **El valor es el total de solo desayuno que da Aloha en ese momento.** Si no viene, sale el segundo.
- La pregunta que ofrece la cabaña junto a venir por el día no cuenta (`hablaDeCabana`, en `que-toca.ts`).

Rama `recordatorio-con-valor`, sin migración.

## 97. Un solo responsable por chat (28-12-2026)

Un cliente preguntó de noche por los peces de la laguna. Bela lo pasó a Recepción y siguió vendiéndole
la cabaña: el chat decía «Para Recepción» y arriba «Responde Bela». Felipe: *«no se entiende eso…
busquemos la forma que una vez este asignado recepción siga recepción»*. Cambia el §33 y el §83.

| Un chat que Bela pasó | Quién responde | Qué se ve |
|---|---|---|
| De 9:00 a 19:00 | Solo Recepción | «Recepción» y «Pendiente: …» |
| De noche | Solo Bela | «Bela» y «A las 9:00 pasa a Recepción: …» |
| A las 9:00 | Pasa a Recepción | «Recepción» y «Pendiente: …» |

- **Lo que solo ve una persona** (reclamo, pago, cambio, empresa; `puede_seguir: false`) es de Recepción
  al tiro, también de noche. Igual si Bela no pudo contestar.
- **Si nadie contestó en el día,** esa noche Bela vuelve a atender si el cliente escribe. Si alguien
  contestó, lo tomó o se lo asignaron, sigue siendo de esa persona.
- **De día vuelve a Bela** solo con «Que siga Bela».
- Sigue en «Por atender» hasta que una persona conteste, también de noche: nada se pierde.
- **No hay un reloj que lo traspase:** lo dicen la hora y `espera_equipo_en` (`atiendeBelia` para
  contestar, `loLlevaBelia` para mostrar). El motivo es la última nota de Bela al pasarlo (`conMotivo`):
  ya trae lo que seguía pendiente.
- Abrir el chat ya no borra `vuelve_a`.

Rama `un-responsable-por-chat`, sin migración.

## 98. Los chats, dentro de la cotización (29-12-2026)

En «Respaldos comerciales» se subían pantallazos de chats que ya están en Comunicaciones. Felipe:
*«¿cómo podemos vincular las conversaciones del módulo?»*. El cuadro pasa a llamarse «Conversaciones y
respaldos», en la ficha de la cotización y en Post-Venta: arriba los chats, abajo los archivos de siempre.

| Qué chats salen | Cómo se reconocen |
|---|---|
| Los del cliente | `client_id` del chat |
| WhatsApp | El teléfono del contacto; si no tiene, el del cliente |
| Correo | El correo del contacto y el del cliente |
| Donde se pidió | `cotizaciones_de_conversacion` |

- **El chat es del cliente, no de la cotización:** sale en todas las suyas, y el cuadro lo dice.
- **Cada persona ve los canales que ya ve** en Comunicaciones (§14). Sin ese permiso, solo los archivos.
- **«Vincular un chat»** lo busca por nombre, correo o teléfono y lo une al cliente. Uno que ya es de
  otro cliente se muestra con su nombre y no se cambia aquí: se cambia en Comunicaciones.
- **«Abrir chat» abre otra pestaña:** la cotización queda donde estaba (Felipe, 29-12).
- En producción no salen los ensayos de Bela. Solo se lee: abrir la ficha no marca el chat como leído.

Rama `chats-en-la-cotizacion`, sin migración.

## 99. «Sin asignar» en un chat de Bela (29-12-2026)

Un cliente mandó un solo mensaje por Instagram y lo borró. La lista decía «Sin asignar» y el chat,
«Responde Bela». Felipe: *«me dice sin asignar, pero está asignado a Bela»*. Al borrarlo, el chat seguía
como si el cliente esperara: a los 5 minutos entró a «Por atender» (§88), y ahí la lista no miraba a Bela.

| Caso | Qué se ve en la lista |
|---|---|
| Borró lo único que escribió | Nada: no hay a quién contestar ni cuenta en «Por atender» |
| Borró el último, y antes hay otros | Lo último que sigue escrito, de quien sea (`lo-que-queda.ts`) |
| Le toca a Bela y lleva más de 5 minutos callada | «Bela no contestó» |
| Le toca a una persona y nadie lo tomó | «Sin asignar» |

La barra de la lista tiene su propio ancho: la flotante de Mac tapaba la fecha y el responsable.
Los chats borrados antes de este cambio quedan como estaban; se cierran a mano.

Rama `bela-no-dice-sin-asignar`, sin migración.

## 100. Bela puede repetir el precio que ya dio (31-12-2026)

Bela dio una cabaña en $130.000. La clienta preguntó otra cosa, Bela repitió el valor sin consultar
Aloha de nuevo y el control la frenó: «no está entre los precios aprobados». Del 26 al 31-12 pasó 5
veces, siempre con el precio correcto y dado ese mismo día. Felipe: *«Sí, corrígelo»*.

| El precio que escribe | Qué pasa |
|---|---|
| Está en sus reglas, o Aloha lo entregó recién | Sale, como antes |
| Lo dio Bela en ese chat hace menos de 24 horas (`preciosQueYaDio`) | Sale |
| Lo dio una persona, lo escribió el cliente o tiene más de un día | Lo ve una persona |
| No lo ha dado nadie | Lo ve una persona |

- La regla de Bela no cambia: consulta Aloha aunque el valor ya se haya dicho.
- **Lo que el control no ve:** si cambian las fechas y ella repite el valor anterior sin consultar.

Rama `bela-repite-su-precio`, sin migración.

## 101. La reserva sale sola aunque Bela pase el chat (1-1-2027)

Una clienta pidió una cabaña de $364.000 el 31-12 y mandó sus datos a las 14:25. Bela, con «Reservar cabañas
con cobro» prendido, la dejó para que la aprobara Recepción; a las 18:41 la cabaña ya se había vendido por
una plataforma. Pasó también con las del 29-12 y del 1-1. Felipe: *«¿por qué la tenemos que aprobar
nosotros? ¿No la apruebas tú mismo?»* y *«Sí, corrígelo»*.

**La causa:** sus reglas le pedían decir «recepción te confirma», y otra, pasar el chat cada vez que promete
que alguien va a confirmar (§83). La reserva salía sola solo si contestaba sin pasarlo.

| Caso | Qué pasa ahora |
|---|---|
| Datos completos y cabaña libre | Reserva y manda el link, también si además pasa el chat |
| Además pidió algo que ve una persona | Reserva, pasa el chat y deja en la nota lo que falta |
| La reserva quedó lista antes de nuestro último mensaje (`recienPedida`) | No la toma: un «gracias» o un «mejor no» no reserva |
| Es una empresa, el interruptor está apagado, llega hoy y ya son las 19:00, o Aloha falla | La ve una persona |

- Sus reglas ya no dicen que la aprueba recepción: contesta y el link sale con el aviso fijo (§26).
- Por correo no cambia: lo que pasa a una persona queda como borrador (§78).

Rama `bela-reserva-al-tiro`, sin migración.

## 102. Lo que se contesta por WhatsApp en la bandeja de Meta (1-1-2027)

Dos respuestas escritas en Business Suite no aparecían en el chat, y Bela sugería lo contrario de lo que
ya se había dicho. Felipe: *«que por favor lo que se escribe por Meta se vea»*.

| Dónde se contesta | Qué llega a Eventia |
|---|---|
| Teléfono del número o un dispositivo vinculado | El texto (`smb_message_echoes`) |
| Messenger e Instagram, en la bandeja de Meta | El texto |
| **WhatsApp, en la bandeja de Meta** | Solo que salió un mensaje, a quién y a qué hora |

**El texto no se puede traer:** en la documentación de Meta, el eco de WhatsApp cubre solo la app del
teléfono y sus dispositivos. No hay otra vía documentada. Corrige el §10.1, que lo daba por hecho.

- **Queda una marca** (`contestado-desde-meta.ts`): «Se contestó desde la bandeja de Meta…», firmada
  «Fuera de Eventia». El chat pasa a una persona, deja de esperar al equipo y Bela se calla.
- **De dónde sale:** el aviso `sent` de un mensaje que Eventia no conoce, 3 segundos después.
- **No se marca** una plantilla, un saludo automático, un aviso al equipo, algo nuestro que se cortó, ni a
  quien no tiene chat. También marca lo que se contesta en Aloha por el 5424.
- Si era del teléfono y el texto llega después, reemplaza la marca.
- **Por confirmar** con una respuesta real en producción: la hora y el orden de los avisos del 1-1 calzan,
  pero su contenido no queda registrado.

Rama `feature/contestado-desde-meta`, sin migración.

## 103. Bela retoma un chat tras 24 horas de silencio (2-1-2027)

Un chat que llevaba una persona seguía siendo suyo hasta que se cerraba solo, a las 48 horas (§51). Entre
medio nadie contestaba de noche: el 30-12 a las 21:16 una clienta quiso reservar dos cabañas y esperó casi
12 horas. Y al revés, un reclamo que se cerraba solo se reabría con Bela. Felipe: *«después de 24 horas sin
interacción, debería volver a retomar automáticamente… excepto en los casos donde haya alguna disputa o
alguna pelea o algún reclamo»*.

| El cliente vuelve a escribir | Quién contesta |
|---|---|
| 24 horas o más después de lo último nuestro, y no queda nada abierto | Bela |
| Hay un reclamo, una pelea, una devolución o un cobro en disputa sin resolver | La persona, sin plazo |
| Quedamos de responderle algo, o es una empresa | La persona |
| La IA no lo tiene claro, o falla | La persona |
| Su mensaje anterior quedó sin contestar, o el chat está en «Por atender» | La persona: se lo debemos |
| Antes de las 24 horas | La persona |

- **Se mira cuando el cliente escribe** (`volvioTrasElSilencio`), no con un reloj: a los chats quietos no
  les pasa nada y Bela no les escribe.
- **Lo lee `SigueLaPersona`** con Sonnet: las notas del equipo y los últimos 40 mensajes. Contesta pregunta
  por pregunta y decide el código (`elCaso`). Con Haiku y una sola etiqueta, en el ensayo tomó un reclamo
  abierto. **Un reclamo solo se cierra si el cliente dijo que quedó conforme,** no porque le respondimos.
  El chat va con una línea que marca dónde volvió: sin ella contaba la pregunta nueva como algo pendiente.
- **Vale también para el que se cerró solo y se reabre,** si lo último se lo dijo una persona.
- **Si lo retoma Bela,** queda sin encargado y con una nota que dice quién lo llevaba. Si sigue con la
  persona, entra a «Por atender» con la nota del porqué y no se revisa de nuevo con cada mensaje.
- Si alguien lo toma o le contesta mientras se lee, no se toca.
- «Que siga Bela» sirve igual que antes para devolvérselo a mano.
- Solo WhatsApp, Instagram y Messenger, donde Bela contesta sola. Por correo no cambia nada (§78).

Rama `feature/bela-retoma-24h`, sin migración.

## 104. Cuatro ajustes de Bela (2-1-2027)

Salen de la revisión diaria de los chats. En cuatro días, 88 de 165 recordatorios pedían «qué días y
cuántos son», muchas veces a quien ya lo había dicho.

| Qué pasaba | Ahora |
|---|---|
| El recordatorio volvía a pedir lo ya contado | Pide solo lo que falta, según nuestra última pregunta; si ya vio el valor, no pide nada |
| Le hablaba de cabaña a quien terminó preguntando por el día | Manda el último tema; el saludo de Meta no cuenta |
| «Del viernes 1 al domingo 3 no queda», con el viernes libre | Ofrece primero la noche que sí queda de las dos |
| «Paga una noche; el resto, al llegar» en una sola noche | «Paga el total», sin hablar de un resto |
| Recepción contestaba «un ejecutivo la atiende» y el chat salía de los pendientes | Sigue en «Por atender» hasta que alguien conteste de verdad |

- **La noche suelta** usa la regla del §95 (de esa cabaña quedan menos libres la otra noche) y solo si
  las dos juntas no quedan. El 31 de diciembre no se suelta. Vive en `nochesQueQuedan` (`estadias.service.ts`).
- **Prometer no es contestar** (`promete.ts`): mira si el texto de una persona dice que un ejecutivo o
  recepción hará algo. Con una condición («cuando mandes el comprobante…») no cuenta: le toca al cliente.
  Vale también para lo que se contesta desde el teléfono. El caso: el chat 1006, del 27-12-2026.
- Los textos del recordatorio son fijos: no gastan IA (`que-toca.ts`).

Rama `ajustes-de-bela`, sin migración.

## 106. Las capturas del Mac no salían (2-1-2027)

Al adjuntar «Captura de pantalla … 4.36.10 p.m..png», el archivo subía y al enviar decía «Ese archivo no
es de este chat.». La revisión rechazaba cualquier ruta con dos puntos seguidos, y el Mac en español los
pone en el nombre de toda captura («p.m.» más «.png»). Los paréntesis y los espacios no influían.

- **Ahora** `estaEnLaCarpeta` (`storage.service.ts`) exige que el archivo esté justo en la carpeta del chat,
  con un nombre como los que deja la subida: letras, números, punto, guion y guion bajo. Sigue sin pasar
  uno de otro chat, de otra empresa o con `../`, y tampoco con `%2e%2e`, que antes sí pasaba.
- Vale para WhatsApp, Messenger, Instagram y correo, que usan la misma revisión, y para el PDF de una
  respuesta guardada (§41), que tenía el mismo defecto.

Rama `fix/adjunto-captura-de-pantalla`, sin migración.
