# MÓDULO DE GESTIÓN DE PERSONAS

> **En el menú se llama "Personal"** (renombrado por Felipe el 15-08).
> La dirección interna sigue siendo `/personas`.
>
> **El mapa de módulos quedó así el 15-08**: *Proveedores* (ex Logística:
> compras, insumos, proveedores, servicios externos — todo lo que se le
> COMPRA a alguien) · *Inventario* (el mobiliario: lo que ya es nuestro) ·
> *Personal* (la gente). Los cargos se administran SOLO en Personal →
> Cargos; los servicios externos SOLO en Proveedores.

**Acordado el 14 de agosto de 2026, en conversación con Felipe.**

> ⚠ **ANTES DE CONSTRUIR CUALQUIER PARTE DE ESTE MÓDULO, LEER ESTE
> DOCUMENTO COMPLETO.** Incluye el capítulo 10, que es lo que enseñó el
> Excel tras horas de análisis. Pedido expreso de Felipe el 14-08: una
> conversación se pierde, esto no. Si algo acá contradice lo que uno cree
> recordar, **manda el documento**.

---

## 1. PARA QUÉ ES

Hoy los pagos a la gente viven en un Excel de nueve hojas llamado
**"04 Nomina de Pagos"**. Se analizaron las nueve. Esto es lo que se
encontró, y es lo que el módulo tiene que resolver:

| Lo que pasa hoy | El número |
|---|---|
| No hay **ningún** RUT ni **ninguna** cuenta bancaria de ninguna persona | 0 en las 9 hojas |
| La columna "Cuenta Corriente" existe, pero está vacía | 123 filas de 123 |
| El RUT y la cuenta se teclean a mano en el portal del banco | cada semana |
| Todas las filas dicen "Pagado" — nunca aparece "pendiente" | 100% |
| Personas escritas dos veces por un espacio o una tilde | 11 pares, $9.520.018 |
| Nada amarra una jornada a un evento: solo la fecha | 0 columnas |
| Propina anotada que nunca se asignó a nadie | $4,46 millones |

En una línea: **el Excel calcula bien, pero no identifica a nadie, no sabe
lo que se debe, y no sabe a qué evento pertenece ningún gasto.**

El objetivo no es reemplazar el Excel. Es **medir la rentabilidad real de
cada evento** y dejar de perseguir datos.

---

## 2. LOS CONCEPTOS

### La persona

Una ficha que se llena **una vez** y se usa siempre.

- Nombre, RUT, teléfono
- Banco, tipo de cuenta, número de cuenta
- **Cargo por defecto** y **planta o freelance por defecto**
- Estrellas, y estado: activa · no disponible · bloqueada

**El cargo y el tipo son valores por defecto, no propiedades fijas.** Se
cambian en el día que corresponda. Esto no es un capricho: en los datos,
Soledad Molina pasó de freelance a planta a mitad de agosto, y Camila
Carvajal, siendo cajera de planta, cobró jornada dos días de agosto porque
trabajó en su día libre. Si el tipo fuera fijo, el sistema le dejaría de
pagar jornadas que sí trabajó.

Desde el 17-11-2026, **cambiar el tipo por defecto lleva fecha**: la
ventana «Desde» y el historial de tipo (§12).

### El día

La unidad de todo. **No es el evento: es el día del evento.**

Joker No 1 duró 6 días, pasaron 10 personas, y **nadie trabajó los 6
días**. El día 4 hubo un relevo casi completo. Siete de los nueve eventos
Joker cruzan de una semana a otra.

Cada asignación de una persona a un día guarda: cargo, tipo, hora de
entrada, hora de salida, colación (30 min o 1 hora), horas trabajadas,
estado, jornada y propina.

### La ficha

El contenedor. Hay dos clases y funcionan igual salvo en dos cosas:

⚠ **Simplificado el 15-08**: el restaurante ya no es una ficha aparte —
es parte de **"Personal de planta"**, el evento permanente de la sábana (quotation NULL) — que también cubre patio, recepción y cualquier trabajo sin evento. Vive siempre ahí,
sin fecha de inicio ni término, y solo se le liquidan los pagos. La
etapa 7 quedó absorbida por la 3.

**Dos bandas, por el tipo de cada jornada (21-10-2026).** En la sábana,
lo que no es de un evento se muestra en dos bandas: **«Personal de
planta»** arriba, con las jornadas de planta, y **«Personal Staff»**
abajo, con las freelance. Antes (15-08) la banda la decidía el cargo:
un cargo con alguien de planta iba entero arriba, y así Cecilia,
freelance de Personal aseo, quedó en planta. Felipe: *"si es staff (o
freelance) queda siempre abajo; si es planta, queda en planta, y arriba
en eventos ambos dependiendo a quién citemos"*. Un cargo con gente de
los dos tipos sale en las dos bandas. El resumen del día sigue la misma
regla: personal de eventos, de planta y staff, en ese orden.

| | Ficha de **evento** | **Restaurante** (evento permanente) |
|---|---|---|
| De dónde salen los días | De la cotización | No tiene: está siempre |
| Período | Lo que dure el evento | **Indefinido** |
| Cuántos pozos de propina | **Uno para toda la ficha** | **Uno por día y por local** |
| ¿Suma al costo de un evento? | Sí | No |

**La planta se carga sola, sin botón (15-08)**: en la ficha de cada
persona de planta se marcan sus **días laborales** de la semana (en la
base se guardan los libres: `people.days_off`, 0=domingo…6=sábado — la
vista solo invierte). Al **abrir la sábana o mover el rango**, el
backend extiende la planta activa hacia adelante hasta el final
visible, saltándose los libres de cada uno; esas jornadas nacen
**confirmadas** (es su horario normal, no una oferta). La carga es solo
**hacia adelante** — desde hoy o desde el último día ya cargado de cada
persona — así que un día borrado a mano **no se recrea**. A alguien de
libre igual se le puede poner a mano en un día — a veces se le paga ese
día aparte — pero el buscador de la casilla lo avisa con "⚠ LIBRE este
día".

**Mover de día (15-08)**: "pasa mucho que cambiamos días para
adecuarnos al trabajo" — en la casilla abierta, cada asignado lleva un
botón de calendario que despliega los días del rango visible; se pincha
el nuevo y la asignación se muda con su horario y todo. Los libres de
la persona salen en ámbar, y si en el día de destino ya estaba, el
backend lo rechaza con aviso. Los relojes de todo el sistema van **de a
15 minutos**.

### Las sillas (17-08): el plan y la realidad viven en UNA tabla

⚠ **Rediseñado por Felipe el 17-08, en el QA previo a producción.** El
plan del personal vivía en `event_resources` (cargo, día, cantidad,
valor) y la realidad en `event_staff` (persona, día, monto), sin cable
de vuelta: poner un cuarto garzón o acordar $32.000 con alguien no
movía a Gestión. Sus palabras: *"¿seguro que son dos tablas, y no una
tabla que primero se rellena parcialmente solo con cargos, días, valor,
y luego en planificación se le pone apellido a esos cargos? Así la
tabla siempre se mantiene actualizada, siempre leen el mismo
repositorio de datos."*

Desde la migración 84, una fila de `event_staff` puede ser una **silla
vacía**: cargo, día y valor estimado, sin nombre (`person_id NULL`).

- **Gestión** cuenta sillas por cargo y día, y edita el plan: crear
  sillas, moverlas de día, valorizarlas. No ve nombres.
- **Planificación** las sienta: poner a alguien **consume** una silla
  vacía del cargo (primero la del día exacto, luego una "por ubicar");
  si no queda, nace una más — planificaste 3 y pusiste 4: son 4.
  Sacar a alguien desde la planificación **libera** la silla (el cupo
  queda); borrar de verdad es bajar el plan o "no se presentó".
- **El costo es UNO por construcción**: sillas con nombre al monto
  acordado, vacías al estimado. Sin propina, jamás.
- **La silla vacía vale lo que vale su cargo** (Felipe, 04-11-2026, con la
  522: *"como estamos solamente planificando y aún no tiene nombre, debe
  sumar el total y multiplicarlo por el valor de cada uno"*). Una silla
  puesta antes de que el cargo tuviera valor nacía sin monto y se quedaba
  así cuando el valor llegaba por otra puerta (el monto de la persona en
  Planificación): la grilla mostraba «Valor c/u $28.000» y el subtotal, el
  margen y el Dashboard la sumaban en $0 ($287.000 donde iban $571.000).
  Ahora una silla vacía **sin monto** toma el valor de su cargo en el
  evento: al nacer, y cada vez que una fila freelance del cargo recibe
  monto. Un estimado ya escrito no se pisa, lo acordado con una persona
  tampoco, y la asignación extra de la planta no cuenta como precio del
  cargo. Después manda lo real: nombres, montos ajustados y la
  liquidación, que retira las vacías.
- **El gris** (acotado el 18-08): con todas las sillas sentadas y
  confirmadas, el **valor c/u** pasa a ser el promedio real, en gris y
  de solo lectura — para no cruzar precios. Pero NO apaga la sección:
  Felipe necesitó agregar a alguien que no había considerado y estaba
  bloqueado. *"Se debería bloquear solo cuando se marca como realizado
  o bien se liquidan los pagos, esas son las reglas."* Esos son los dos
  candados de Gestión → Personal: evento **realizado** o ficha
  **liquidada**. Sigue siendo dinámico: una silla nueva vuelve el valor
  editable.
- **Reglas de fierro**: una silla vacía JAMÁS llega a liquidación ni a
  nómina; al cerrar la ficha, las que siguen vacías se retiran y el
  costo converge a lo real. En los eventos con ficha ya cerrada la
  migración no creó sillas: su historia no se toca.

`event_resources` queda solo con arriendos y servicios externos.

**La planta que la ficha trae a un evento (18-08) — NO es una silla.**
Felipe: *"puede pasar que la propina que deje un evento la repartamos
con el personal de planta, o que le demos una asignación de diez o
veinte mil a cada persona de planta… lo haría como en el restaurante:
aparecen todos y yo marco sin propina."* Al abrir la ficha de un evento,
la planta con turno de restaurante en sus días entra a la ficha como
filas de `event_staff` del evento con `kind = 'planta'`, horario del
día, monto en cero (la asignación extra) y con propina; su turno de
restaurante no se toca (dos pozos). No duplica a quien ya está por
Planificación; idempotente. Y la regla que las separa del plan es
limpia, medida en producción: **en un evento, lo planificado es SIEMPRE
freelance** (la silla vacía y la persona puesta desde la casilla nacen
`freelance` por `esJornadaExtra`), así que **`kind = planta` dentro de
un evento = viene de la ficha = solo liquidación**. La sábana, la
grilla de Gestión y la ficha de la persona la filtran con
`esPlanificacion`; el costo del evento la suma (la asignación extra sí
es costo real); la nómina la paga (paga toda fila con monto, no solo
freelance). El 18-08 se me cruzaron los cables justo acá — la sábana
mostró la planta del 423 como cupos — y por eso queda escrito.

Desde el 22-09-2026 la ficha trae también a los **citados como staff**
esos días (fila solo-de-propina con «sin propina» marcado, la caja dice
«staff»), y desde el 19-11-2026 a la **gente anotada en los otros eventos
de esos mismos días** (§13).

### El personal es UN número que se afina (reescrito el 17-08)

⚠ Esta sección hablaba de "tres números" (estimado en Recursos, plan
en la grilla, real al cerrar) que se permitía que no calzaran. Con las
sillas quedó obsoleta: **hay un solo número, y se afina del plan a la
realidad** — Felipe, 17-08: *"si sube de planificación o baja de
planificación el costo es el mismo y siempre es el costo del evento; no
hay un costo real con nombres y un cotizado"*.

| Momento | Qué se hace | Dónde |
|---|---|---|
| Al vender | Se ponen las **sillas**: cargo, día, cantidad, valor | Gestión |
| Antes del evento | Se **sientan** nombres en las sillas; se ajusta el monto de quien pidió distinto | Planificación |
| Al cerrar | Las sillas vacías se retiran; el costo queda en lo real | Liquidación |

**Un cargo NO lleva precio.** El valor de referencia por cargo se sacó
el 17-08 (*"si eso lo asignaremos día a día, caso a caso"*): el monto
vive en cada silla. En Gestión, la primera silla de un cargo nace en
blanco, se le pone el valor una vez, y las siguientes lo copian. Al
sentar a alguien, hereda el monto de la silla salvo que se le ponga
otro. Las columnas de precio siguen en la tabla de recursos porque las
comparten los arriendos; Personal no las lee ni las escribe.

Si al armar la grilla falta un cargo que no se costeó, **se agrega desde la
grilla misma** — no tiene sentido mandar de vuelta a Recursos.

### La nómina

**No es una semana: es un selector de qué se liquida.**

La columna "semana" del Excel se desordenó justamente porque dejó de ser
una semana y pasó a ser una etiqueta de tanda — en la hoja de compras, 109
de 241 filas no calzan con la semana real.

Entonces no se guarda ninguna semana. Cada fila queda marcada con la
nómina que la pagó, y **pendiente = lo que todavía no entró en ninguna
nómina**. No hay que acordarse de nada.

#### Repartir y liquidar son dos pasos distintos (16-08)

Felipe: *"la idea es que todo lo que se liquide quede listo para pagar
en nómina, y luego toma todas las liquidaciones pendientes y crea una
nómina"*. De ahí salen tres reglas que antes estaban mezcladas:

1. **Repartir** deja la plata asignada a cada persona. **Liquidar** la
   manda a cobrar. Van separados porque entre medio uno recorre los
   días con ‹ › **validando** lo que acaba de repartir. Mientras eran
   el mismo acto, el día desaparecía de la lista al repartirlo y no
   había dónde volver a mirarlo.
2. **Un día sale de la lista cuando llega a la nómina, no cuando se
   reparte.** En el rato intermedio se muestra en verde: repartido,
   esperando nómina. Un día marcado "sin propina" sí se va al toque —
   no hay nada que mandar.
3. **La liquidación NO crea nóminas.** El día de restaurante y la ficha
   de evento solo dejan su plata *lista para pagar*; con eso aparecen
   solas en "Liquidaciones por pagar". Hubo un botón que sí creaba la
   nómina desde el día, y duró un día: se saltaba entera la revisión de
   datos bancarios (Felipe, 16-08: *"mandé unos días a liquidación y
   pasó directo a nómina de pago"*). Quien crea nóminas es un solo
   lugar — la pestaña Nómina — porque ahí es donde se revisa antes de
   subir al banco.

   La nómina igual acepta una lista de días sueltos, como modo
   excluyente —sin eventos, solo esos días—: es lo que permite elegir
   "estas liquidaciones" sin que un rango de fechas arrastre los
   eventos de esa misma semana.
4. **A la nómina solo entra lo liquidado.** Antes bastaba con tener
   monto y no estar pagado: medido en laboratorio el 16-08, eso metía
   $100.000 en 4 filas de eventos a medio liquidar. "Liquidado" es
   distinto según el origen — un evento, cuando su ficha está cerrada;
   un día de restaurante, cuando su propina ya se resolvió — y por eso
   la regla vive como función pura (`estaLiquidado`) con su spec, no
   como una condición escondida en la consulta.

#### Las dos etapas de la nómina

Ya construidas: **la carga**, donde se ve cada persona con su RUT,
banco, cuenta y monto; y **el pago**, donde se va marcando uno a uno a
quién ya se le pagó, con barra de avance. El pago se hace a mano en el
portal del banco, así que el sistema acompaña, no transfiere.

## El cajón (pendientes acordados, en orden)

1. **La revisión se revalida al generar la nómina** (25-08, PRIMERO):
   la noche del 24-08 el reparto del #400 se rehizo entre abrir "Revisa
   antes de liquidar" y apretar Aprobar — se aprobó una foto vieja (el
   total calzó de suerte porque el pozo no cambió). Guardia: al generar,
   comparar lo mostrado contra la base; si difiere, "los números
   cambiaron, revisa de nuevo".
2. El cruce de personas **nombra** dónde está la persona (25-08:
   Alejandra bloqueada por una fila traer-planta invisible en la sábana
   — "Esa persona ya está puesta ese día" sin decir dónde; Felipe no
   pudo entender el error). Debe decir: "Ya está en el N° 400 ese día
   (Cocina, traída por la ficha de liquidación)".
3. El aviso de choque de fechas **nombra** con quién choca (dos veces
   hubo que ir a la base a adivinar: #493/#460 y #493/#491) y distingue
   solicitud de evento agendado.
4. La ficha de liquidación avisa si los **pagos del evento traen
   propinas anotadas** (la #486 se cerró en $0 con $16.510 anotados en
   sus pagos, que se repartieron en el #400).
5. La nómina alerta **jornadas con monto ridículo** (< $1.000): el $1 y
   $2 de relleno de Soledad antes del cambio de día.
6. En "Cómo se reparte", mostrar **horas junto al monto** de cada cargo.
7. `traer-planta` una sola vez por ficha; ámbar del calendario.

#### El cambio de día de la planta (24-08, migración 89)

Soledad libra domingo y lunes; Felipe le cambió los días — trabaja el
23-24, descansa el 25-26 — y el sistema la traía como freelance
pidiendo monto, y la proyección anual además deshacía el cambio. Las
reglas que quedaron:

- **El origen decide** (Felipe): desde el **calendario de la persona**
  es un cambio de día de planta — viene de planta, sin plata, su sueldo
  lo cubre. Desde **Planificación** sigue siendo refuerzo freelance con
  monto (la jornada extra del 15-08 no cambia).
- El ajuste vive en la jornada (`ajuste`): `'trabaja'` = día agregado a
  mano; `'descansa'` = día quitado (la fila queda dormida, no se
  muestra en ninguna pantalla y el día no la cuenta).
- **La proyección pasa de largo** ante cualquier jornada con ajuste, en
  las dos direcciones: ni borra el día agregado ni recrea el quitado.
- Quitar desde el calendario un día agregado a mano (`trabaja`) sí lo
  borra de verdad; quitar un día del patrón lo deja dormido.

#### Histórico de pagos: Liquidación es puramente operativa (24-08)

Pestaña nueva en Personal (Planificación · Liquidación · Nómina ·
**Histórico de pagos** · Staff), pedida por Felipe: *"así la pestaña
Liquidación es puramente operativa"*. Las reglas:

- **Liquidación muestra solo lo que pide acción**: días de restaurante
  sin resolver (chips ámbar) y eventos por liquidar. Sin pliegues, sin
  verdes.
- **Nada desaparece**: todo lo resuelto vive en Histórico — eventos
  liquidados y días de restaurante con su marca (verde esperando
  nómina, gris "sin propina", candado si ya entró a una nómina). Los
  "sin propina" tienen **reabrir** a un clic (antes se esfumaban y un
  error no tenía arreglo). Reabrir usa el endpoint existente
  (`payrolls/reabrir`). **En nómina no hay vuelta atrás** (Felipe,
  24-08): cualquier jornada o propina con sello de nómina pone candado
  — la pantalla no ofrece el botón (la ficha viaja con `en_nomina`) y
  el backend lo rechaza igual. Da lo mismo si la nómina ya se pagó en
  el banco o no: entró a nómina, se bloqueó.
  **Desde el 23-12-2026 hay una salida: reabrir la nómina entera, solo si
  nadie está pagado ni seleccionado (§29).**
- **Arriba, tres gráficos** (elegidos el 24-08): en nóminas por mes
  (jornadas vs propinas, barras apiladas), quiénes más reciben (top 5,
  6 meses), y propina promedio por día de restaurante contando SOLO los
  días con propina. Endpoint `historico/graficos`, función pura con
  pruebas.
- En el modal del día, **cada día muestra lo suyo** (monto y
  porcentajes leídos de su pozo — migración 87) y **repartir avanza**
  al día siguiente (revierte la decisión del 16-08, a pedido de Felipe:
  para revisar se retrocede con ‹).

#### Los invitados del evento al pozo del día (24-08)

La regla, con palabras de Felipe: *"un garzón que viene a un evento,
eventualmente si llegan un par de mesas puede atenderlas — son dos
propinas distintas que se distribuyen de forma distinta. El turno del
garzón es el mismo; solo que cuando no estuvo atendiendo el evento,
tuvo que atender otras mesas."*

- **La planificación no se toca.** La persona está asignada a UNA cosa
  ese día (el cruce del 15-08 sigue); el calendario muestra **una sola
  jornada** — no son dos trabajos.
- **La regla vive en el reparto del día de restaurante**: los que
  vinieron a un evento aparecen **dentro de la misma tabla "Quiénes
  trabajaron"** — horario del evento en gris bloqueado, asignación
  extra con "evento" de fondo (usable: el extra optativo por las mesas
  que atendió se paga por nómina) y el chip "sin propina". **Entran al
  pozo del día por defecto**, pesando con su mismo horario del evento;
  se excluye al que no corresponde marcándole "sin propina" (Felipe,
  24-08, corrigiendo el diseño anterior de checkbox aparte: "yo lo
  hubiera dejado dentro de la lista de quiénes trabajaron... confirmo
  el cambio de default").
- Por dentro, el incluido recibe una **fila solo-de-propina** (migración
  88): `quotation_id null`, sin pago (`amount null`), `solo_propina =
  true`, horario copiado del evento. Invisible en planificación,
  calendario y ficha de persona (`esPlanificacion`); la nómina la suma
  como cualquier propina. Volver a repartir con otra selección crea y
  borra estas filas solo (nunca una con propina ya en nómina); sacar a
  la persona del evento la borra también y reabre el pozo del día.
- El garzón traído **solo para el restaurante** sigue entrando por
  Personal Staff, como siempre.

#### Todo evento pasado se liquida; el historial es lo que Felipe liquida (21-08)

Dos decisiones de Felipe que cierran la lista "Eventos por liquidar":

- **"Todo se debe liquidar."** Un evento pasado aparece por liquidar
  aunque no tenga personal cargado; nada se oculta. El flujo de un
  evento sin gente no se ha probado todavía en producción — *"esperemos
  que pase y veamos cómo se comporta"*.
- **El pliegue "ya liquidados" es su historial.** *"Quería tener el
  historial de lo que voy liquidando, pero esos 14 son anteriores a esta
  implementación."* Las 110 fichas cerradas por SQL al arrancar el
  módulo (17/18-08, sin gente ni plata) quedan marcadas
  `cierre_administrativo` (migración 86) y la lista no las muestra. NO
  se usa "sin gente" como regla: un evento que él liquide vacío mañana
  sí es historia suya y se ve. Ninguna ficha nueva nace con la marca.

#### La revisión antes de liquidar (18-08)

Felipe: *"cuando pincho liquidar evento, podría traerme preliminarmente
el mismo modal que me mostrará después en nómina, así puedo tener una
instancia de revisión con los totales para aprobar… si apruebo paso a la
evaluación de la gente."* Al pinchar **"Liquidar este evento…"** se
abre **"Revisa antes de liquidar"**: la MISMA tabla de Nómina —por
persona: RUT, banco, cuenta, jornadas, propinas, total, totales al pie
y avisos— con lo que **quedaría** por pagar de ese evento si se cierra
ahora (`previa-preliminar`: la misma consolidación por RUT, sin
preguntar si la ficha está cerrada). **Aprobar** pasa a la evaluación
del equipo y al cierre; **Volver** deja en la ficha para seguir
ajustando, sin reabrir nada. El cuerpo de la revisión es una pieza
compartida (`RevisionDeNomina`) para que Nómina y la ficha digan
exactamente lo mismo. Sin RUT no bloquea liquidar (solo avisa); el
bloqueo sigue siendo al generar la nómina.

#### Reabrir una liquidación (18-08)

Felipe, revisando la nómina del 423: *"la idea de ese botón es que
elimine la liquidación por pagar y la regrese a liquidaciones para
liquidarlo otra vez (volver a repartir propina o ajustar pago por
jornada)… es un ajuste, no todo de nuevo."* Una liquidación que está
**por pagar** se puede **reabrir**: un evento vuelve de ficha *cerrada*
a *trabajado*, un día de restaurante vuelve a pozo *sin repartir*. Nada
se borra —horarios, jornadas, propina repartida y pozo quedan escritos—
solo se destraba la ficha para corregir y liquidar de nuevo. **Regla
de fierro:** se reabre solo si nada de esa liquidación entró ya a una
nómina; lo pagado no se deshace, se ajusta en la nómina siguiente. La
acción vive en cada liquidación de la lista de por pagar y, cuando se
revisa una sola, en el modal de revisión. En ese modal no hay
"Actualizar datos" ni "Volver": los datos se releen solos al abrir y
la X cierra.

---

#### Los tres estados: Liquidación · Nómina · Histórico (08-09-2026)

Definidos por Felipe revisando el Histórico de pagos (*"un hito es
pagado, es un sello que no debería tener reapertura"*). Mandan sobre
las notas anteriores donde se contradigan.

- **Liquidación** es el estado donde se toma un evento o un día de
  restaurante y se valida que la información esté correcta. Muestra
  solo lo pendiente — tenga o no pago (un día de restaurante sin
  nada también se resuelve acá).
- **Nómina** es el estado de los eventos y días validados y
  disponibles para pago: se toman varias liquidaciones y se crea una
  nómina. Ahí viven lo liquidado esperando nómina ("Liquidaciones por
  pagar", con **Devolver a Liquidación** mientras nada se haya pagado)
  y las nóminas en el banco con gente aún sin pagar.
- **Histórico de pagos** es la historia de lo que YA SE PAGÓ: nóminas
  con las personas pagadas y su sello **"Pagado el …"**. Una nómina
  parcialmente pagada aparece solo con las personas pagadas. Nada de
  lo que espera pago se ve acá, y **nada se reabre**: un pago es un
  hito; lo que haya que corregir se ajusta en la nómina siguiente.
- **La excepción: los días de restaurante sin propina.** No hay pago
  que hacer, así que pasan de Liquidación derecho al Histórico, en su
  propia sección, con sello "sin propina" y un **Devolver a
  Liquidación** (con confirmación) para corregir un marcado por error.
  No toca dinero, y la pantalla lo dice.
- La palabra "Reabrir" desaparece del módulo: siempre "Devolver a
  Liquidación", nunca visible donde haya un pago hecho.
- **Una nómina abierta en el Histórico lista QUÉ PAGÓ, no a quién**
  (Felipe, 08-09: *"más que el detalle de las personas, deberían ser
  qué eventos y días están pagados ahí… el detalle de cada nómina
  vive correctamente en la pestaña Nómina"*): una fila por evento
  ("N° · cliente · fecha") o por día de staff ("Staff · fecha"), con
  cuánta gente, jornadas, propinas, total y sello Pagado el… /
  Parcial / Sin pagar. Como el pago se marca por persona, lo pagado
  de un concepto es la suma de lo que sus personas ya cobraron
  (`porConcepto.ts`).
- **"Día de staff", no "día de restaurante" (Felipe, 08-09-2026)**:
  en TODAS las pantallas (Liquidación, Nómina, Histórico, calendario
  chico, planificación) el día sin evento se llama día de staff — el
  mismo nombre que ya tenían la pestaña Staff del directorio y la
  revisión de la nómina. Este documento y el código siguen diciendo
  "restaurante" en muchas partes: es la misma cosa, no se reescribió.

---

## 3. EL CICLO DE UNA FICHA

⚠ **Simplificado el 15-08.** Este ciclo de cuatro pasos se diseñó
cuando la pestaña acompañaba al evento **desde antes**. Con la
Liquidación entrando solo a eventos **ya ocurridos**, los pasos
"armando" y "confirmado" no significaban nada —un evento del mes
pasado no se está armando— y obligaban a pinchar botones sin sentido.
Felipe: *"el armado se hace en la planificación; acá solamente debería
estar la gente que vino, el monto que se le está pagando, la propina y
cómo se reparte. Es solo una pantalla que tiene todo."*

En pantalla quedan **dos estados: por liquidar y liquidado**. El armado
y la confirmación de nombres viven en Planificación, donde cada persona
tiene su "por confirmar". La columna `status` conserva los cuatro
valores por si alguna vez se quiere el detalle.

| | Qué pasa | Qué se puede tocar |
|---|---|---|
| **1. Armando** | Sé que necesito 3 garzones × 6 días. Salgo a conseguirlos | Todo |
| **2. Confirmado** | Ya tengo nombres y horarios | Todo |
| **3. Trabajado** | Pasó el evento. **Se ajustan las horas reales** | Solo horas |
| **4. Cerrada** | Se reparte la propina y queda lista para la nómina | Nada |

El paso 3 es el que hoy no existe, y es la razón de que el Excel no sirva
para saber a quién se le debe: la marca de pagado se pone después, cuando
ya salió la plata.

---

## 4. LAS REGLAS

### La liquidación (flujo cerrado el 15-08)

La pestaña se llama **Liquidación** y separa los dos caminos:

- **Eventos**: solo los que **ya pasaron** ("no pago un evento de
  diciembre en agosto"), el más viejo primero, los liquidados plegados.
  Adentro es UNA pantalla: se confirman horas y asistencia (quien no
  vino se saca), se ingresa la propina una vez, se eligen los cargos
  que tocan y su %, se reparte y se liquida. De ahí queda para nómina.
- **Días de restaurante**: un modal DIARIO — "se reparte diario según
  quiénes tocaron propina ese día". Muestra quiénes trabajaron, pide el
  pozo y los % por cargo (sin plantillas por defecto: se escriben según
  el día), reparte y pasa solo al día siguiente. **Un día sin propina
  también se liquida** (botón "sin propina"); si no, los días flojos
  quedarían pendientes para siempre.
- El reparto dentro del cargo es **por horas** — no se podía en el
  Excel; mejora ratificada por Felipe el 15-08.
- La propina puede no existir; **el pago del staff siempre**: la deuda
  que el sistema registra son los staff no pagados.
- Los datos bancarios aparecen al **pagar** (cargar al banco, con su
  check); en el resumen de la nómina van nombre, RUT, monto y si se
  pagó — sin datos bancarios.

### El reparto de la propina

⚠ **Cambiado el 21-08-2026: el reparto es POR PUNTOS.** El porcentaje de
un cargo es **el valor de su hora**, no su tajada del pozo. Cada jornada
junta puntos = horas × % de su cargo, y el pozo se reparte entre los
puntos de todos. Consecuencias, con palabras de Felipe:

- **Mismas horas y mismo cargo, misma propina** — sean 1 o 10 en el cargo.
  Antes la plata se partía por cargo y recién ahí se miraban las horas: en
  la #423 (Joker) cocina 45 / garzón 45 pagaba $767 y $712 la hora porque
  los garzones sumaban más horas. *"Es lo más defendible y refleja mejor
  el espíritu de cómo queremos repartir esto."*
- **Un cargo con poca gente nunca se lleva "su mitad"**: 1 cocinera y 3
  garzones al 50/50 con las mismas horas ganan los cuatro lo mismo. Si se
  quiere premiar a un cargo, se le sube el valor de la hora (cocina 60,
  garzón 45), no una tajada fija.
- **La pantalla no cambia**: los mismos porcentajes, sumando 100, en el
  mismo lugar (*"es más familiar que hablar de puntos"*). Un texto bajo la
  grilla dice qué significa el %, y la plata por cargo del preview sale de
  sus horas. Los porcentajes se **guardan en el pozo** (migración 87)
  porque ya no se pueden deducir de lo repartido.
- La explicación para el equipo, con el ejemplo de $104.000 y 60/30/10,
  vive en las pruebas (`reparto-por-puntos.spec.ts`): Luis 8 h garzón
  $48.000, Carla 4 h garzón $24.000, Ana 8 h cocina $24.000, Pedro 8 h
  aseo $8.000.

Lo que sigue abajo es la regla original (15-08), vigente en todo lo que no
contradiga lo anterior.

- Se reparte **por horas**.
- **Los cargos son solo una lista de nombres.** Ninguno trae escrito si
  lleva propina o no.
- Al repartir aparecen **todos los cargos que estuvieron ese día**, con su
  porcentaje ya puesto según la plantilla. **Cero = no lleva.**
- Si se le sube el porcentaje a uno, los demás bajan parejo — que es lo que
  ya pasa cuando entra el desconche (55/35/10 sin desconche queda 60/40).
- Plantillas guardadas: *el de siempre* 60/40, *con desconche* 55/35/10,
  *solo garzones* 100.
- **Siempre se puede forzar a mano.** De 176 días registrados, 141 fueron
  60/40 y **35 no lo fueron**: hay 8 días de 50/50, 8 de 100/0, 6 de 0/100,
  uno de 40/30/30 y uno de 40/40/20.
- **No quedan sobrantes.** El redondeo reparte los pesos que faltan de a
  uno. En el Excel quedaban $8 sin repartir en Joker No 1, y en 8 de 9
  eventos había descuadre.
- **El pozo puede llegar en dos entregas**, separadas por semanas. ⚠
  Corregido el 15-08: en pantalla es **UNA sola caja** (pedido de
  Felipe). Cuando llega el resto se suma al mismo campo — para repartir
  lo que importa es el total. La segunda columna sigue en la base por
  si algún día se quiere el desglose.
- **El candado es interno**: si la plata repartida no suma el pozo, el
  botón no se puede apretar. Sin panel de advertencia ni semáforo. El Excel
  validaba que los porcentajes sumaran 100 —y daban 100 en las 176 filas—
  mientras el 24 de enero quedaban $15.715 en el aire.

### El pago

- **No se genera archivo para el banco.** Santander lo cobra. Se paga a
  mano, con una pantalla de una persona a la vez.
- **Siempre se transfiere a la persona, nunca a un tercero.**
- **La marca de pagado se pone cuando el banco aprueba**, no al
  seleccionar la transferencia (§22, 05-12-2026; antes: «en el momento»).
  Por eso existen "pendiente" y "seleccionada".
- **Jornada y propina se pagan por separado.** El Excel ya tiene dos
  columnas de estado justamente por esto: como los eventos cruzan de
  semana y la propina llega al final, los días se pagan antes de que la
  propina exista.
- **La nómina no bloquea** si hay propina sin repartir: simplemente la deja
  fuera, y muestra qué dejó fuera. Quien bloquea es el cierre de la ficha.
- Conviene acumular por persona y pagar de una vez: la comisión de
  Santander a otro banco es UF 0,03 + IVA (~$1.458), y en los datos hay
  propinas de $208.

### Las estrellas y los estados

Son tres cosas distintas y no se mezclan:

| | Qué dice | Reversible |
|---|---|---|
| **Estrellas** | Qué tal trabaja | Cambia con cada evaluación |
| **Bloqueada** | No llamar nunca más | Sí, con motivo escrito |
| **No disponible** | No está ahora | Sí, de un clic |

- Se evalúa **al cerrar la ficha**, una evaluación por persona por evento,
  con botón de saltar.
- Se muestra el **promedio simple**, más las **últimas evaluaciones a la
  vista**, para que se vea a quien va bajando. Sin fórmulas ponderadas
  escondidas.
- Las notas se pueden poner **sin bajar la estrella** ("solo fines de
  semana", "no maneja").
- **Bloquear no borra nada y no impide pagar.** Se paga lo trabajado.
- **Sin evaluar no es lo mismo que malo.** De las 186 personas, 98 salieron
  a $100.000 o menos en total: van a quedar sin estrellas mucho tiempo.

### Los datos bancarios

Orden de los campos: **nombre → RUT → banco → tipo de cuenta → número de
cuenta.** El RUT va antes porque si la persona tiene CuentaRUT de
BancoEstado, el número de cuenta **es** el RUT sin el último dígito y se
llena solo.

- **Banco**: lista cerrada, nunca texto libre. Los 18 bancos vigentes de la
  CMF, con los que usa la gente arriba. Ya no existen Banco Security
  (ahora BICE), BBVA / "Scotiabank Azul" (ahora Scotiabank), Chek (ahora
  Ripley), MACH (ahora Bci), Corpbanca (ahora Itaú). Sí entran Tenpo,
  **Mercado Pago** y Coopeuch.
- **Tipo de cuenta**: cuatro opciones — CuentaRUT, corriente, vista,
  ahorro. La CuentaRUT **es una cuenta vista**, se muestra aparte solo
  porque autocompleta. No son opciones "chequera electrónica", "Cuenta
  Pro", "cuenta joven": son nombres de marketing de la cuenta vista.
- **Número de cuenta**: solo dígitos, sin puntos, **guardado como texto**.
  Si se guarda como cifra se comen los ceros del principio y hay cuentas
  chilenas reales que parten en `0051...`. No hay largo fijo: aceptar de 5
  a 20 dígitos y avisar si se ve raro, nunca bloquear.
- **RUT**: se revisa el dígito verificador. La K va en mayúscula. **Hay que
  bloquear a mano el `55.555.555-5`**, que es el RUT reservado del SII para
  "extranjero sin RUT" y pasa la revisión matemática.
- **No se puede verificar que una cuenta exista.** Chile no usa IBAN. La
  primera nómina va a traer rebotes.

---

## 5. LAS PANTALLAS

### Las DOS grillas — desenredo final (15-08)

Hubo un enredo con dónde vivía "la grilla", y la respuesta es que **son
dos, para dos momentos distintos**:

| | **Gestión** (por evento) | **Personas → Semana** |
|---|---|---|
| Qué se hace | Planificación **preliminar, sin nombres** | Los **nombres** |
| Contenido | Días × cargos con cantidades y **valores** | La semana entera, con los huecos de **todos** los eventos |
| Ahí se puede | Agregar cargos, agregar/quitar días (preparativos, desarme), poner el valor de cada cargo | Buscar gente, ponerla, confirmarla, cambiar planta/freelance del día |
| Pregunta | *"¿qué equipo necesita este evento y cuánto cuesta?"* | *"¿a quién tengo que conseguir esta semana?"* |

La semanal corre de **domingo a sábado**, como la semana real del negocio
(capítulo 10). Es la mesa del lunes: Felipe no se sienta a llenar el Joker
No 1, se sienta a llenar la semana.

Se pincha una casilla y se abren las personas de ese día: quién va, su
tipo (planta/freelance del día), su monto, confirmada o por confirmar.

Los cupos sin día asignado se avisan en la semanal y **se reparten en la
grilla del evento**, no ahí.

**Los días se pueden agregar aunque la cotización diga otra cosa** — hacen
falta para los días de preparativo y de desarme, que hoy no están en
ninguna parte del costo (en el correo real aparece "Preparativos evento
Municipalidad, $25.000").

### La sábana en tres secciones y lo que cuesta el día (09-11-2026)

Felipe, el 09-11-2026, al ver que Camila ponía la gente de los eventos en
Personal Staff: *"dios mío no sé cómo dejar más simple el sistema para
evitar estos errores"*. Medido ese día: un evento sin sillas en Gestión no
aparecía en la sábana (entre el 11-10 y el 30-11 había 13 así, como la
#460 del 29-10), y el único «+» a la vista era el de Staff. Ahí quedaron
David Iturra (garzón) y Yuri Miller (cocina) el 29-10, y lo que va en
Staff no llega al costo del evento. Lo acordado, con la maqueta aprobada
(*"si dale así me parece bien todas las imágenes propuestas"*):

- **Tres secciones** con título y color: **Eventos** (verde), **Personal
  de planta** (azul) y **Personal Staff** (lila), los colores de sus
  celdas. Las dos bandas del 21-10 viven dentro de las dos últimas. El
  título de cada sección es una pestaña de color fuerte con letra blanca y
  una línea fina del mismo color, también en los bloques del resumen del
  día (Felipe, 09-11-2026: *"los títulos de las secciones se confunden con
  los colores de cada evento… ¿alguna otra forma de separarlos sin perder
  visualmente las secciones?"*; de dos maquetas eligió *"la 2"*). Antes
  era una franja pastel, igual a la de cada evento. El «+ cargo» de Staff
  pasó a ser un botoncito lila pegado a su título.
- **Dos semanas por defecto, o los próximos 30 días** (Felipe, 09-11-2026:
  *"¿y si vemos solo 2 semanas adelante por defecto?"*, *"y un botón para
  ver los próximos 30 días"* y *"las flechas que avancen de 1 en 1"*).
  Reemplaza la vista mensual fija del 15-08: la sábana parte el domingo de
  la semana, muestra 14 días y, con el selector «2 semanas · 30 días» al
  lado de «hoy», 30. Las flechas mueven una semana y cada vez que se entra
  parte en dos semanas. Por dentro se piden al menos 28 días, la clave que
  comparte con la ficha de la persona, y las filas se arman solo con lo de
  los días que se ven.
- **Los eventos van en cascada** (Felipe, 09-11-2026: *"del que se va a
  realizar antes al último, cosa de irlo viendo en cascada y no así como
  saltados"*): primero el que parte antes; mismo día, el que termina antes;
  y después el número. Antes iban por número de cotización.
- **Más color, menos gris** (Felipe, 09-11-2026: *"todavía siento que hay
  muchos grises"*; maqueta aprobada: *"si hazlo así"*): cada evento lleva su
  color en una banda con una línea a la izquierda y una barra sobre sus
  días. Número, cliente y fecha van en una sola línea, con su «+ cargo»
  chico al lado, y la línea de color baja por todas las filas del evento
  (Felipe, 09-11-2026: *"¿no será mejor que esté todo en la misma fila? y
  que el borde del color tome todas las filas relacionadas al evento"*). Los colores se reparten en orden por la cascada, así dos
  eventos seguidos nunca llevan el mismo (sacarlos del número de la
  cotización repetía colores vecinos: la #384 y la #456, la #460 y la
  #454). El título de cada evento lleva un fondo suave de su color y su
  «+ cargo» es un botoncito del mismo color. La línea de «Eventos», la de
  Planta, la de Staff y la de cada evento parten del mismo borde (Felipe,
  09-11-2026: *"¿que la línea de eventos y los eventos no esté
  alineada?"*). Hoy se marca solo arriba, con el número en un círculo azul
  (*"no sé si vale mucho marcar el día actual para abajo, quizás solo
  arriba en la fecha"*); el mes va una sola vez. (Hubo una línea antes de
  cada domingo para separar las semanas; Felipe la sacó ese mismo día:
  *"¿por qué hay una raya del sáb 14 al dom 15?"*.) La grilla y el resumen del día van sobre blanco; el gris
  del fondo es de todo el sistema y no se tocó (*"si lo cambiamos se
  cambia todo"*). El
  «+» de antes y después va callado, sin cajita, en el color del evento
  (la cajita aparece al pasar el mouse); el «+» vacío de planta en azul y
  el de Staff en lila; fuera del evento, en blanco (sin el puntito). El verde y el
  ámbar de las casillas siguen diciendo completo o falta gente, y los
  colores de los eventos evitan esos dos, el azul y el lila.
- **Todo evento del rango se ve, tenga o no gente.** Un evento sin cargos
  sale con una fila «Elige el cargo»: su «+» pregunta el cargo (un botón
  por cargo) y abre la casilla de ese día. Cada evento lleva su «+ cargo»,
  igual que Staff; un cargo sumado así y sin nadie se quita con su ✕.
- **El «+» en cada día del evento, y también hasta 4 días antes y 4
  después** (*"¿no deberíamos poner más en todas las filas? así si llamé
  gente antes vinculada a un evento se puede"*): ámbar los días del
  evento, gris punteado los de antes y después. Es el mismo tope con que
  Gestión agrega días. Esa gente queda en el evento y en su costo
  (Gestión, Servicios y Dashboard suman el `amount` de sus filas), y la
  casilla no se cierra con un freelance sin monto, así que no entra en $0.
- **El seguro de Staff** (*"ok me parece con seguro"*): al poner a alguien
  en Personal Staff un día que tiene evento, la casilla pregunta **«Ese día
  hay evento — ¿Va para un evento?»**, con un botón por evento de ese día
  y «No, es staff del día». Si va a un evento, entra con el cargo de su
  fila y la casilla salta a la del evento para ponerle el monto ahí. Si
  no, sigue como siempre (y si es un planta en un día que no le toca,
  viene la pregunta del día extra del capítulo 11).
- **El resumen del día suma lo que cuesta** (*"así puedo comprobar cuánto
  me está costando el día completo"*): columna **Pago** con lo de cada
  persona ese día; la planta va en blanco salvo que se le haya puesto un
  adicional; la silla vacía sale como «Falta por conseguir» con su valor
  estimado. Cada bloque lleva su color y su subtotal, y abajo va el
  **Total del día**. La gente de un evento anulado no suma.
- **Salió el recuadro «Qué hay que hacer»** del resumen. Las notas ya
  escritas siguen en `day_notes` y el motor sigue sirviendo
  `/people/day-notes`; ninguna pantalla las muestra.
- Lo ya cargado en Staff no se movió. Visto ese día: David Iturra, el
  29-10, tiene $25.000 en Staff y otros $25.000 en su fila de invitado de
  la #460, ninguno en nómina todavía. Si se liquidan los dos, se le paga
  dos veces. Lo decide Felipe.

### La liquidación (flujo cerrado el 15-08)

La pestaña se llama **Liquidación** y separa los dos caminos:

- **Eventos**: solo los que **ya pasaron** ("no pago un evento de
  diciembre en agosto"), el más viejo primero, los liquidados plegados.
  Adentro es UNA pantalla: se confirman horas y asistencia (quien no
  vino se saca), se ingresa la propina una vez, se eligen los cargos
  que tocan y su %, se reparte y se liquida. De ahí queda para nómina.
- **Días de restaurante**: un modal DIARIO — "se reparte diario según
  quiénes tocaron propina ese día". Muestra quiénes trabajaron, pide el
  pozo y los % por cargo (sin plantillas por defecto: se escriben según
  el día), reparte y pasa solo al día siguiente. **Un día sin propina
  también se liquida** (botón "sin propina"); si no, los días flojos
  quedarían pendientes para siempre.
- El reparto dentro del cargo es **por horas** — no se podía en el
  Excel; mejora ratificada por Felipe el 15-08.
- La propina puede no existir; **el pago del staff siempre**: la deuda
  que el sistema registra son los staff no pagados.
- Los datos bancarios aparecen al **pagar** (cargar al banco, con su
  check); en el resumen de la nómina van nombre, RUT, monto y si se
  pagó — sin datos bancarios.

### El reparto

Muestra el pozo, los cargos que estuvieron, el porcentaje de cada uno
(el valor de su hora, desde el 21-08) y cuánto le toca según sus horas.
Cuadra o no avanza.

### La nómina

Se arma eligiendo qué liquidar: todo lo pendiente hasta una fecha, un
rango de días, o eventos sueltos. Muestra **qué deja fuera**.

Tiene dos partes, que son exactamente las dos tablas que la administradora
arma hoy a mano en un correo:

- **Resumen** — una línea por persona: días trabajados, propinas, total.
  Es lo que va al banco.
- **Detalle** — de qué se compone cada total, agrupado por cargo.

La glosa ("Propina restaurante", "Evento Municipalidad") **se escribe
sola**: el sistema sabe el evento y sabe si la línea es jornada o propina.
Hoy se teclea a mano y el mismo evento aparece escrito de tres formas
distintas.

### El pago

Una persona a la vez, grande, con botón de copiar en cada dato, y barra de
progreso. «Seleccionada en el banco» la deja seleccionada y pasa a la
siguiente (antes «Ya la pagué», que la daba por pagada); las flechas la
saltan y queda pendiente. Las seleccionadas se pagan juntas con «Pagos procesados» (§22).

### El detalle para el trabajador

Qué días trabajó, qué propina le tocó y **por qué** ("Cocina 40%, entre 3",
"2 de 28 turnos"). **Sin ningún dato bancario** — es un papel que se le
muestra a alguien.

Si la persona es de planta, la sección de trabajo no aparece: se muestran
solo las propinas. Y si ese período hizo un turno extra pagado, aparece.

### La ficha de la persona

Los datos, las estrellas con sus últimas evaluaciones, y el estado.

---

## 6. LO QUE CAMBIA EN LO QUE YA EXISTE

### Recursos

- **Personal y arriendo llevan día.** Hoy dicen "10 garzones" y "1 toldo";
  tienen que decir qué días. Para el arriendo no es lo mismo un día que
  tres.
- **El tipo "compra" desaparece** (decidido el 14-08). Quedan dos:
  **personal** y **servicios externos** — ahí caben los toldos,
  las vans, el audiovisual, los masajes: todo lo que se contrata afuera.
  *"Las compras no tienen sentido"*. Medido en producción antes de
  decidirlo: 7 cosas en el catálogo y **cero usos** desde que existe.

### Gestión — reformulada entera (14-08)

**Una sola columna ancha**, no dos, dividida en bloques de trabajo uno
debajo del otro:

| | Bloque | Cuándo aparece |
|---|---|---|
| 1 | **Personal** | Siempre. La grilla preliminar completa: cargos × días, cantidades y valores, con enlace "Poner nombres →" a la semanal |
| 2 | **Servicios externos** — la MISMA grilla de días que personal | **Solo si hay alguno** — llega por un fijo vendido que lo trae, o a mano con el botón |
| 3 | **Insumos** — resumen de dos líneas | Siempre, chico |
| 4 | **Mobiliario** | Abajo |

**El bloque 2 no aparece vacío.** Los arriendos llegan de dos maneras: por
la venta de un servicio fijo que los tiene asignados, o a mano con un botón
que ofrece esas dos opciones. Recién ahí se dibuja su grilla — *"así no
llenamos innecesariamente la pantalla"*.

- El costo de personal **deja de ser una estimación y pasa a ser lo que
  realmente se pagó**. Aparece la diferencia contra lo cotizado.
- El costo de recursos se abre en **personal · arriendos**.
- **La propina no entra al margen** — el cliente la paga y va entera al
  equipo. Felipe prefiere que ni siquiera aparezca en Gestión: *"es plata
  que entra y sale, somos intermediarios"*.
- **Insumos deja de ocupar media pantalla**: pasa a ser una línea con un
  botón que abre un modal.

### La matemática de los arriendos (15-08)

El día es la unidad que multiplica (opción A: *"para el arriendo no es lo
mismo un día que tres"*), **pero en los servicios mixtos el fijo es POR
EVENTO**, no por día — solo la parte por persona multiplica:

| Tipo | Fórmula | Ejemplo (80 personas) |
|---|---|---|
| Solo fijo (toldo) | fijo × unidades-día | $100.000 × 3 días = $300.000 |
| Solo variable (masajes) | variable × personas × unidades-día | $8.000 × 80 × 2 = $1.280.000 |
| **Mixto** (catering) | **fijo UNA VEZ** + variable × personas × unidades-día | $50.000 + $1.000 × 80 × 2 = $210.000 |

Cuando un fijo vendido trae un arriendo: en un evento de **un día** cae a
ese día solo; en uno de varios cae "sin día" y Felipe lo ubica.

⚠ Los arriendos viejos sin día están contados UNA vez; al repartirlos en
varios días su costo sube — que es lo correcto, pero el margen de ese
evento se mueve.

### El modal de insumos

| Se cambia | Se mueve | No se mueve |
|---|---|---|
| **Cantidad a pedir** | El costo de este evento | **La receta, nunca** |

⚠ **Corregido el 14-08: los precios NO se tocan acá.** Se había acordado
que el modal actualizara el catálogo; Felipe lo repensó operativamente:
*"en compras debe estar la actualización de precios y cantidades, que es
donde trabajamos esta parte del evento"*. El modal de Gestión es **solo
informativo** (decisión final de Felipe, 15-08): cantidad según receta y
costo, **agrupado por proveedor con subtotales**. Las cantidades a pedir
y los precios se trabajan en Logística → Compras.

El resumen en Gestión son dos líneas:

    INSUMOS                                       $ 680.000
    34 insumos · 3 con cantidad por confirmar      [ revisar ]

El número accionable es cuántos están por confirmar; el total solo se mira.

El precio actualiza el catálogo a propósito: si no, los precios quedan
estáticos y actualizarlos se vuelve una tarea aparte que nadie hace. El
precio recién pagado es el mejor dato que existe. Con aviso cuando el
salto es grande, para que una compra de apuro en el almacén de la esquina
no contamine todas las cotizaciones futuras.

Esto ya lo hace el sistema para los **recursos** (`last_price`): se trata
de extender el mismo patrón a insumos, no de inventar uno nuevo.

**La división queda así:** Gestión decide qué comprar · Compras compra ·
Ficha de cocina saca de bodega.

---

## 7. LAS PIEZAS DE LA CASA

Este es el primer módulo que se construye después de que existe el kit. La
regla es que **no invente nada que ya exista, y que lo que sí invente nazca
compartido**.

### Se reusan tal cual

| Para qué | Pieza |
|---|---|
| Banco, tipo de cuenta, cargo, estado | `SelectWithSearch` |
| Agregar personas a un día | `AgregadorDeItems` |
| Los montos | `NumberInput` |
| Los avisos | `Toast` |
| Confirmar un bloqueo | `ConfirmInline` |
| El teléfono | `utils/phone` |
| Las fechas | `utils/dates` |
| Buscar personas | `utils/searchMatch` |
| Quién ve el módulo | `PermissionGuard` |

### Se crean, y nacen en el kit

| Pieza | Estado hoy |
|---|---|
| **Campo de RUT** | No existe ninguno |
| **Estrellas** | No existe |
| **Campo de hora** | Hay **uno hecho a mano** en la ficha de cocina de Post-Venta. Se hace la pieza y **se migra ese** |
| **Diccionario de estados de persona** | Igual que `utils/estadoCotizacion.ts` |

Y `SelectWithSearch` debería poder **esconder el buscador cuando hay pocas
opciones** — el tipo de cuenta tiene cuatro. Eso se arregla en la pieza,
no con una copia, y lo heredan las 17 pantallas que ya la usan.

### El portero

Cuatro líneas nuevas, **antes de que exista la primera copia**. Es la
primera vez que se puede poner el candado al derecho.

| Regla | Techo |
|---|---|
| Campo de RUT a mano | 0 |
| Estrellas a mano | 0 |
| `type="time"` a mano | **1**, y baja a 0 al migrar el de Post-Venta |
| Nombre o color de estado de persona a mano | 0 |

---

## 8. LAS ETAPAS

Cada etapa se prueba sola y no rompe lo anterior.

| | Qué | Qué se puede probar |
|---|---|---|
| **1** | La ficha de la persona: datos y bancarios. Campo de RUT y los dos desplegables | Cargar gente y dejar de pedirle los datos al garzón |
| **2** | Estados y estrellas | Bloquear, marcar no disponible, ordenar por estrellas |
| **3** | Recursos con día. La grilla preliminar en **Gestión** y la semanal con nombres en **Personas** | Asignar personas a días y ver la cobertura |
| **4** | Horas, colación, ciclo de la ficha | Ajustar horas reales y cerrar |
| **5** | El reparto de propinas | Repartir con plantillas y que cuadre al peso |
| **6** | La nómina, el pago y el detalle | Pagar una tanda completa |
| **7** | La ficha de restaurante | Repartir propinas del restaurante |
| **8** | Gestión: costo real, modal de insumos | Ver el margen con el costo verdadero |

**La etapa 1 necesita que Felipe aplique una migración a mano en Supabase.**
Las migraciones nunca las corre el sistema.

> **Estado al 15-08-2026**: la ESTRUCTURA de todas las etapas está
> construida y en el laboratorio (etapas 1–6 y 8; la 7 quedó absorbida
> por la 3). Pestañas de Personal: Planificación · Fichas · Nómina ·
> Directorio. Falta el pulido de detalles y navegabilidad, que Felipe
> hará por partes. Producción sigue esperando el paquete de
> migraciones 68→77 con su OK.

---

## 9. LO QUE QUEDÓ ABIERTO

- **La cajera.** Es la que más propina recibe en proporción (83 de 101
  días, una sola persona) y no es una de las tres bolsas del restaurante.
  Se resolvió dejando que todos los cargos pregunten cada vez, así que ya
  no bloquea — pero vale la pena entender por qué.
- **El ajuste de insumos antes de comprar**: si es algo que de verdad se
  hace o si estaríamos inventando trabajo para justificar una pantalla.
- **Si el detalle además se manda** (correo, WhatsApp) o solo se muestra.
- **Los $20.134** en que la fila de total del Excel no cuadra consigo
  misma, en tres filas: Andrea Vidal, Fernando Garrido y Nayareth Alvarez.

---

## 10. LO QUE ENSEÑÓ EL EXCEL

Se analizaron las **nueve hojas** de "04 Nomina de Pagos" (Google Sheets),
tabla por tabla, con dos rondas de verificación adversarial. Estas son las
conclusiones que **el sistema tiene que respetar**. Cada número está
medido, no estimado.

### 10.1 Los cuatro agujeros que el módulo existe para tapar

| Qué pasa hoy | Medido |
|---|---|
| **No hay ningún RUT ni ninguna cuenta bancaria** de ninguna persona | 0 en las 9 hojas. El RUT solo aparece en la hoja de proveedores |
| La columna "Cuenta Corriente" existe y **nunca se llenó** | 123 filas de 123 vacías |
| **Todo dice "Pagado", nunca "pendiente"** | 100% de las filas. Por eso el Excel dice a quién se le pagó, pero no a quién se le debe |
| **Nada amarra una jornada a un evento** | 0 columnas. Solo la fecha. Por eso la rentabilidad por evento hoy no se puede medir |

Y el que más cuesta: **11 pares de la misma persona escrita dos veces**
(por un espacio o una tilde), con **$9.520.018** repartidos en dos
montones. Ejemplo textual: `Valentina Salgado | $2.433.690` y
`Valentina Salgado ` (con espacio invisible) `| $194.533`.

**Total del archivo:** 197 líneas de pago = **186 personas reales**.
Jornadas $54.257.005 + propinas $9.791.833.

### 10.2 El reparto de propinas, verificado

| | **EVENTOS** | **RESTAURANTE** |
|---|---|---|
| El pozo | Uno por evento. Llega en "primera" y "segunda entrega", que **suman exacto el total en los 29 casos** | Uno **por día y por local** |
| La fórmula | **pozo ÷ cantidad de filas persona-día**, redondeado | **pozo × % del área ÷ personas de esa área ese día** |
| Verificado | Joker No 1: $121.500 ÷ 28 jornadas = $4.339 ✓ | En 120 de 125 grupos día-recinto-cargo |
| El reparto es | **Por turno**: el que fue 6 días se lleva 6 veces lo del que fue 1 | Por turno **y por grupo** |

**La regla se adapta a quién estuvo, y eso está probado:**

| Regla usada | Quiénes estuvieron realmente |
|---|---|
| 55/35/**10** | **7 de 7 días** tenían garzones, cocina **y desconche** |
| 60/40 | 48 de 50 tenían garzones **y** cocina |
| 100/0 | **2 de 2 días había solo garzones** |

De 176 días, **141 fueron 60/40 y 35 NO**: 8 de 50/50, 8 de 100/0, 6 de
0/100, uno de 40/30/30 y uno de 40/40/20. **Por eso el reparto tiene que
poder forzarse a mano**: si el sistema reparte solo y sin preguntar, esos
35 días no se pueden hacer.

El 10% del desconche sale **5 y 5** de garzones y cocina: por eso 55/35/10
sin desconche queda exactamente en 60/40. **El desconche empezó a cobrar
propina el 1 de enero de 2026**; antes la casilla está vacía en 37 filas.

### 10.3 Los casos borde que obligan a decidir algo

| # | Qué pasa | Ejemplo real |
|---|---|---|
| 1 | **El cargo es del día, no de la persona** | Camila Ganga fue Recepción el 2 de agosto y Garzón el 6. Pasa en 5 de cada 15 personas |
| 2 | **Planta o freelance cambia en el tiempo** | Soledad Molina cobró jornada hasta el 11 de agosto; desde el 17, solo propina |
| 3 | **Y tiene excepciones el mismo día** | Camila Carvajal, cajera de planta, cobró $20.000 de jornada el 6 y 7 de agosto |
| 4 | **El precio se negocia por día** | Javier Escobar, siempre garzón: $25.000 el 2, $60.000 el 6 y $50.000 el 8 de agosto |
| 5 | **No todos los que trabajan reciben propina** | 28 de septiembre: trabajaron 10, recibieron 4 |
| 6 | **Un cargo que "nunca" recibe, a veces recibe** | Ana Fuentes, mucama, recibió propina 4 veces ($25.702) |
| 7 | **Una persona, dos jornadas el mismo día** | Soledad Molina el 1 de mayo: $350 por Joker 5 y $2.356 por Joker 9 |
| 8 | **El redondeo casi nunca cuadra** | De 9 eventos, solo 1 calza exacto. Joker No 1 dejó $8 sin repartir |
| 9 | **$4,46 millones de propina sin dueño** | 117 días de restaurante y 20 eventos con pozo anotado y nadie asignado |
| 10 | **La validación miraba lo que no era** | 24 de enero: pozo $22.450, reparto 60/40, solo Matías Zapata con $6.735. **$15.715 en el aire** y la casilla decía 100% en verde — revisaba los porcentajes, no la plata |
| 11 | **Los eventos cruzan de semana** | 7 de 9 eventos Joker. Por eso jornada y propina se pagan por separado |
| 12 | **Hay días de preparativo** | "Preparativos evento Municipalidad, $25.000" — un día de trabajo antes del evento |

**El caso 10 es la lección de diseño más importante del archivo:** hay que
revisar que **la plata repartida sume el pozo**, no que los porcentajes
sumen 100.

### 10.4 La forma del negocio, en números

| | |
|---|---|
| Personas en el historial | **186** |
| Las 20 más grandes | **$35,3 millones — el 55% de toda la plata** |
| La mitad más chica (98 personas) | $4,3 millones entre todas |
| Lo que recibió la persona mediana **en todo el historial** | **$100.000** |

**Hay un núcleo chico que trabaja siempre y una cola larguísima de gente
que pasó una vez.** De ahí dos consecuencias de diseño:

- No hace falta cargar 186 personas para partir: con 20 o 30 se cubre más
  de la mitad del volumen.
- **"Sin evaluar" NO es lo mismo que "malo"**: casi la mitad de la lista
  va a quedar sin estrellas por mucho tiempo, y no puede aparecer en el
  fondo del ranking por eso.

Cargos, contados sobre el archivo:

| Cargo | Días | Personas | Días con propina | |
|---|---|---|---|---|
| Cocina | 165 | 9 | 95 | 58% |
| Garzón | 101 | 16 | 36 | 36% |
| **Cajera** | 101 | **1 sola** | **83** | **82%** |
| Mucama | 52 | 7 | 7 | 13% |
| Recepción | 5 | 2 | 0 | — |
| Patio | 3 | 2 | 0 | — |

### 10.5 Cómo se paga hoy, y dónde se sale del Excel

Alguien trabaja un día → se anota a mano en "trabajadores" (nombre
tecleado, fecha, cargo, recinto, monto) → si hubo propina se calcula en la
hoja que corresponda y **se copia a mano** a la columna Propina de
"trabajadores" → "Nomina Personal" agrupa por persona con una tabla
dinámica → **se mira esa lista y se teclea en el portal del banco**.

**El punto exacto donde se sale del Excel es el último**, y no hay ningún
dato que acompañe al nombre. Quien paga tiene que saber de memoria, o
buscando en la libreta del banco, a qué cuenta corresponde cada persona.

Y hay un segundo salto silencioso: **se paga mirando una hoja y se marca
pagado en otra**, fila por fila.

### 10.6 Dos cosas que el Excel ya hacía bien y hay que conservar

1. **Jornada y propina se pagan por separado** — la hoja tiene DOS
   columnas de estado. No es una rareza: como los eventos cruzan de semana
   y la propina llega al final, los días se pagan antes de que la propina
   exista.
2. **La aritmética cuadra al peso** en las 123 filas de Trabajadores y las
   304 del detalle individual. El problema del Excel nunca fue calcular.

### 10.7 Lo que se descartó, y por qué

| Descartado | Motivo |
|---|---|
| Compras a proveedores | *"no es necesario reflejar acá"* (Felipe) |
| Generar el archivo del banco | Santander lo cobra. Se paga a mano |
| Transferir a un tercero | *"prefiero que siempre se le transfiera a la persona"* |
| La propina en el margen de Gestión | *"es plata que entra y sale, somos intermediarios"* |
| Bitácora de llamadas | Solo un estado: confirmado · por confirmar · en búsqueda |
| Reconstruir el historial viejo | *"no es necesario reescribir todo, que funcione de ahora para adelante"* |

### 10.8 Reglas de datos que salieron de acá

- **Sin fecha de término, el evento dura un día.** (387 cotizaciones tienen
  inicio; solo 18 tienen término.)
- **La cantidad de un recurso es el TOTAL del evento, no por día.** Se
  reparte entre los días; el costo no cambia al repartir.
- **La semana corre de domingo a sábado** — pero dejó de significar una
  semana: en la hoja de compras, 109 de 241 filas no calzan, porque se usa
  como etiqueta de tanda de pago. Por eso la nómina **no es un período,
  es un selector de qué se liquida**.
- **El número de cuenta se guarda como texto**: hay cuentas chilenas
  reales que parten en `0051`.
- **El RUT `55.555.555-5` pasa el cálculo del módulo 11** y es el que el
  SII reserva para extranjeros sin RUT. Igual que los de un dígito
  repetido, del 11111111-1 al 99999999-9: **todos dan válidos**.

## 11. LA PREGUNTA DEL DÍA EXTRA (04-09-2026 — reemplaza dos reglas)

Definida por Felipe el 04-09, tras el caso Alejandra/Soledad: un
intercambio de turnos de cocina terminó con la persona equivocada
recibiendo la propina de un evento, porque dos reglas automáticas e
invisibles decidieron por él (el freelance automático del día libre y
"el origen decide"). Sus palabras: *"creo que las reglas están mal,
quizás es más fácil preguntar… así se simplifica la forma"*.

**La regla: el sistema deja de adivinar y PREGUNTA.**

Al poner a una persona **de planta** en un día que no le corresponde
(su día libre, o fuera de su patrón), desde **cualquier puerta** — la
ficha de la persona o el calendario de Planificación, se comportan
IGUAL — el sistema pregunta:

> **¿Este día va como planta o como freelance?**

La ventana es MÍNIMA: solo las dos opciones. Ni monto ni cálculo de
horas ahí — en ese momento todavía no hay jornada definida para el día
(no se sabe si vendrá 5, 10 o 12 horas), así que cualquier suma sería
inventada (segunda vuelta de Felipe, 04-09).

- **Planta**: jornada de planta, sin monto. Nace confirmada (es su
  jornada, movida de día). Sus horas SÍ cuentan en la semana laboral:
  el exceso son horas extra que se pagan a fin de mes — o una falta
  laboral. Por eso la **advertencia de horas** es de ESTE lado.
- **Freelance**: acuerdo aparte — no toca su semana laboral. Nace por
  confirmar y sin monto; el monto se pone al confirmar la jornada, y
  ahí manda el candado que ya existía del 15-08: **sin monto no se
  confirma** (lo frena la pantalla y lo rechaza el motor). Y la
  casilla de Planificación **no se deja cerrar** mientras haya un
  freelance sin monto: la cajita vibra en cada intento (Felipe, 04-09,
  probándolo: sin salida). Las salidas son ponerle el monto o sacarlo
  con el basurero. El hoyo del
  caso Alejandra era que la regla automática vieja hacía NACER la
  jornada confirmada, saltándose ese candado; con la pregunta, ningún
  freelance del restaurante nace confirmado.

**La advertencia de horas vive donde se asignan las horas**: en los
editores de horario del día (el del calendario de la persona y el de
la casilla de Planificación). Con las horas REALES puestas, si la
semana queda sobre su jornada definida aparece la línea ámbar —
*"queda con X h esta semana: Z h extra sobre sus Y definidas"* — en el
momento de la gestión, cuando el número ya es de verdad.

**La semana laboral se suma con las jornadas de PLANTA de la
planificación.** Las jornadas freelance son acuerdos aparte y no suman.
La jornada definida sale de la ficha: días no libres × horario
habitual.

⚠ **Corregido el 10-11-2026 (caso Sofía, con el OK de Felipe).** Antes
decía *"estén donde estén (restaurante, o un evento adonde la llevó el
imán)"*. Pero la fila de planta que la liquidación trae a un evento
existe solo para la propina o la asignación extra, y repite el turno de
ese día, que sigue en el día de staff (§2, "La planta que la ficha trae
a un evento"). Contarla sumaba dos o tres veces el mismo turno: la
casilla de Planificación le daba a Sofía 128 h en la semana del 1 al 7
de noviembre, que en verdad fue de 51 h. La ficha de la persona ya la
dejaba fuera con `esPlanificacion`. Desde ese día el cálculo
(`resumenSemanaDePlanta`) usa la misma regla, y las dos pantallas
cuentan igual.

**El reloj rojo** (tercera vuelta, 04-09): además de la línea en los
editores, el calendario marca A LA VISTA los días extraordinarios de
una semana pasada — los trabajados fuera de patrón y los de patrón con
horario alargado — con un reloj rojo en la celda. La marca sigue el
neto de la semana: un día extra compensado (se quitó otro día) no se
marca, y el reloj se queda en el día que originó el exceso. Un solo
cálculo alimenta la línea y el reloj, y las dos vistas del calendario
(ficha y modal de Planificación) lo muestran igual por ser la misma
pieza.

**Quitar un día vale igual desde cualquier puerta** (mismo movimiento):
la regla del cambio de día vive en el MOTOR — sacar una jornada planta
de patrón del restaurante la DUERME ('descansa') en vez de borrarla,
para que la proyección no la recree; el día 'trabaja' y el freelance
sí se borran. Antes la ficha dormía y el modal borraba: el día quitado
desde el modal resucitaba al abrir la sábana.

**Reglas retiradas por esta** (quedan en la historia, no en el motor):

- El freelance automático del día libre (17-08): `esJornadaExtra` ya no
  decide el tipo — queda solo como el detector de CUÁNDO preguntar.
- "El origen decide" (24-08, migración 89): las dos puertas del
  calendario pasan a comportarse igual. Lo que SÍ sobrevive de la
  migración 89: el mecanismo `ajuste` ('trabaja'/'descansa'), la fila
  dormida y que la proyección pase de largo.

**Lo que este caso además destapó (fixes del mismo movimiento):**

- `plantaEnDias` (el imán traer-planta-al-evento) no filtraba las
  filas dormidas: trajo a Soledad al día 25 estando de descanso y le
  repartió propina. La fila dormida "no la cuenta ninguna pantalla" —
  ahora el imán también lo cumple.
- Re-agregar un día quitado desde Planificación chocaba con la fila
  dormida ("esa persona ya está puesta ese día"): ahora TODA alta la
  revive, igual que ya lo hacía la ficha de la persona.
- Los eventos no cambian: la planta entra por el imán como planta; un
  refuerzo puesto a mano en un evento sigue naciendo freelance con su
  aviso de pago.

## 12. LA VENTANA «DESDE» AL CAMBIAR DE TIPO (17-11-2026)

Felipe, 17-11-2026: *"la ventana desde desarrollemos en el laboratorio"*.
Aprobado con maqueta vista. Caso real: **Sofía pasó a planta el 01-11,
pero se registró después**. Hasta ese día, cambiar el tipo en la ficha
regía desde el día en que se guardaba, y no había dónde decir «desde el
01-11».

**La regla, como la aprobó Felipe:**

| Caso | Qué hace el sistema |
|---|---|
| Al cambiar el tipo en la ficha | Se abre una ventana que pregunta «Desde» qué fecha rige, con hoy por defecto, editable |
| Fecha pasada | Sus días de staff desde esa fecha toman el tipo nuevo. Lo que ya está en una nómina o liquidación NO se toca, y la ventana avisa cuántos días quedan sin tocar |
| Fecha futura | Sigue como estaba hasta ese día. La ficha dice «Pasa a planta el 01-11» y, desde esa fecha, el sistema le carga sus días de planta |
| De planta a freelance | Desde la fecha se le quitan los días de planta que puso el sistema. Los que ya trabajó quedan como freelance, esperando que se les ponga el monto |
| Eventos | Los días de eventos NO cambian |
| Registro | Cada cambio queda en un «Historial de tipo» en la ficha: tipo, fecha desde, quién lo registró y cuándo |

**La decisión de diseño: el tipo de un día se DERIVA del historial, sin
reloj.** Cada cambio es una fila de `historial_de_tipo` (migración 210)
con el tipo nuevo, el que regía antes (`anterior`), el día `desde` y
quién lo registró. El tipo que rige un día es el del último cambio con
`desde` <= ese día; antes del primer cambio, su `anterior`; sin
historial, el `default_kind` de siempre (`utils/tipo-vigente.ts`). Así
**un cambio a futuro no necesita un proceso programado**: la proyección
de la planta ya mira un año hacia adelante, y ahora pregunta el tipo de
cada día — Sofía, si se registra hoy «planta desde el 01-12», recibe sus
días de planta desde el 01-12 y ni uno antes. Al leer a una persona, el
motor deja `default_kind` en el tipo de HOY (un cambio que ya llegó se
ve sin que nadie guarde nada) y, al abrir la sábana, lo pone al día
también en la base (`ponerAlDia`).

**Qué les pasa a los días ya cargados** (solo los de staff; los de
eventos y la fila solo-de-propina no se tocan):

- **A planta**: el día freelance pasa a planta, sin monto (su sueldo lo
  cubre, como «pasar a planta borra el monto» del 18-08) y confirmado (es
  su turno). Si cae en su día libre queda marcado como día puesto a mano
  (`ajuste='trabaja'`) para que la proyección no lo borre; en un día de
  su patrón queda sin marca, como cualquier día de planta (revisión del
  17-11: con la marca, quitarlo lo borraba y la proyección lo volvía a
  poner).
- **A freelance**: lo que puso el sistema y todavía no llega (después de
  hoy, sin plata) se quita, igual que el día dormido que viene. Lo que ya
  trabajó (hasta hoy) y lo puesto a mano pasa a freelance, por confirmar
  si no tiene monto: el candado de siempre («sin monto no se confirma»)
  pide el monto.
- **Lo liquidado o en nómina no se toca**: la jornada con `payroll_id` o
  `tip_payroll_id`, y la de un día de staff cuya propina ya se resolvió
  (lo mismo que `estaLiquidado` llama liquidado). La ventana dice
  cuántos días quedan así, en ámbar.
- **El pasado no se rellena**: un día pasado sin fila no se inventa (la
  proyección nunca toca el pasado, §2). Los días de planta que faltan de
  hoy en adelante los pone la proyección.

**La pantalla.** En la ficha, elegir el otro tipo abre la ventana
(`VentanaDesde`): la fecha, el tipo de antes y el nuevo en sus colores,
lo que pasa con sus días (la cuenta la hace el motor:
`GET /people/:id/tipo/previa`) y «Los días de eventos no cambian».
Confirmar llama `POST /people/:id/tipo`. Guardar la ficha ya no cambia
el tipo; un PATCH que trae otro tipo (una pantalla vieja o una llamada
directa) queda igual en el historial, desde hoy. Junto al tipo de la
cabecera, en ámbar, «Pasa a planta el 01-11» mientras el cambio no
rige; debajo de los datos, «Historial de tipo», lo más nuevo arriba y lo
que no rige con «Pendiente». Si pasa a planta más adelante, sus días y
su horario se pueden dejar listos desde ya. Mismo permiso que editar la
ficha (`personal`): no hay permiso nuevo.

**Lo que queda abierto para que Felipe confirme:**

1. Un día pasado sin fila no se crea al pasar a planta con fecha pasada
   (si Sofía vino días que nadie anotó, se anotan a mano).
2. «Hoy» cuenta como trabajado al pasar a freelance: el día de hoy queda
   freelance esperando su monto, no se quita.
3. Lo «liquidado» que no se toca incluye el día de staff con la propina
   ya resuelta aunque todavía no esté en una nómina (no solo lo que ya
   está en una nómina).
4. El día extra que se pone a mano para una fecha posterior a un cambio
   a futuro todavía no registrado como vigente pregunta según el tipo de
   hoy (`esJornadaExtra` lee `default_kind`), no el de ese día.

### 12.1 El historial nunca vacío y «Anotar desde cuándo» (19-11-2026)

Felipe, 19-11-2026: *"ok me parece bien hagámoslo; la gente de planta
toda está (a excepción de Sofía) desde que empezamos con el sistema"*.

**El problema.** Quien ya figuraba como planta antes del 17-11 no tenía
ninguna línea en su «Historial de tipo», y la ventana no dejaba anotarla
hacia atrás: sin historial el sistema la considera planta desde siempre,
así que «planta desde el 01-11» respondía «Ya es de planta el
01-11-2026». Con Sofía hubo que insertar la línea a mano en la base.

**La decisión:**

| Caso | Qué hace el sistema |
|---|---|
| Sin historial | El historial muestra una línea **derivada** (no se escribe nada): su tipo de hoy «desde que empezó en el sistema · Sin cambios registrados», en el mismo lugar y con el mismo aspecto que una línea real, pero sin «registró…». Vale igual para un freelance |
| Con historial | Al final de la lista va la línea de origen: el `anterior` del primer cambio, «desde que empezó en el sistema · Hasta el cambio del 01 nov 2026» |
| Anotar desde cuándo | Solo sin historial: junto a la línea derivada, «Anotar desde cuándo» abre la misma ventana «Desde» en su modo «Desde cuándo es planta». Fecha obligatoria, pasada o de hoy, nunca futura |
| Qué registra | SOLO una fila de `historial_de_tipo` con `kind` = su tipo de hoy y `anterior` = el otro, desde esa fecha, con quién |
| Sus días | **Ningún día cambia**, ni desde la fecha ni antes. La ventana informa sin alarma: «3 días desde el 01-11 figuran como freelance: quedan como están» y «12 días de antes del 01-11 quedan como están»; si no hay ninguno, no dice nada de eso. Sin aviso ámbar de nómina: no se toca nada |
| `default_kind` y la proyección | No cambian: su tipo de hoy en adelante es el mismo de antes, y la proyección solo mira de hoy en adelante. Con la fila nueva, el tipo derivado de un día anterior a la fecha pasa a ser el otro, pero nada del motor reescribe filas pasadas al leer el historial |
| Anotar con historial | No se puede: corregir es un cambio normal con su fecha |
| Carga masiva | No hay: con la línea derivada, «planta desde que empezamos con el sistema» ya queda dicho en pantalla. Ningún script ni migración rellena `historial_de_tipo` |

**Por qué solo un registro (revisión del 19-11-2026).** La primera versión
aplicaba a los días desde la fecha la regla de §12. Pero un planta puede
tener, desde esa fecha, días de staff freelance legítimos con monto (el
día extra en su día libre nace freelance y se paga, `esJornadaExtra`), y
no hay cómo distinguirlos de un resto de antes del cambio: pasarlos a
planta les borraba el monto, plata por pagar. Por eso anotar el origen no
toca nada; si algún día quedó mal, se corrige a mano.

**Por qué no rompe el rechazo normal.** Va por su propia puerta
(`GET /people/:id/tipo/origen/previa` y `POST /people/:id/tipo/origen`,
`TipoDePersonaService.previaDelOrigen` / `anotarOrigen`), no aflojando
`tipoALaFecha`: el cambio de verdad al mismo tipo sigue respondiendo «Ya
es de planta el …». La vista previa usa la misma cuenta (`planear`) solo para
contar; la escritura de anotar es solo `registrar`. Mismo permiso
que editar la ficha (`personal`). Sin migración.

**Lo que queda abierto para que Felipe confirme:**

1. La línea de origen dice «desde que empezó en el sistema» para todos,
   también para quien se cargó después del inicio (no se usa la fecha de
   creación de la ficha).
2. Con historial, la línea de origen no tiene «Anotar desde cuándo»: si
   el primer cambio quedó mal, se corrige con un cambio normal.
3. Anotar desde cuándo no toca ningún día: lo que figure con el otro
   tipo desde la fecha (por ejemplo, un resto freelance de antes de que
   pasara a planta) se corrige a mano en la casilla.

## 13. LA GENTE DE LOS OTROS EVENTOS DEL DÍA (19-11-2026)

**En el laboratorio y en producción desde el 19-11-2026 (PR #388), sin
migración.** Probado en pantalla en el laboratorio con los eventos #426 y
#400.

Decidido por Felipe el 19-11-2026. Cuando hay dos o tres eventos los
mismos días, el personal trabaja en todos, pero la propina se liquidaba
evento por evento y solo con la gente anotada en ese evento (más la
planta y el staff del día): quien quedó anotado en el evento de poca
propina salía castigado. Sus palabras: *"todos participan en todo… a los
que están asignados a B se les castiga respecto a la A, y ambos
trabajaron en todo"*.

**La regla.** Al abrir la ficha de liquidación de un evento, además de la
planta (§2, «La planta que la ficha trae a un evento») y de los citados
como staff (22-09), **se trae sola a la gente anotada en los OTROS eventos
de la misma empresa en esos mismos días**. Llega igual que el citado como
staff:

| | Qué hace el sistema |
|---|---|
| La fila | Una fila de `event_staff` en ESTE evento: `solo_propina`, sin monto, **«sin propina» ya marcado** (`no_tip`), confirmada, con el cargo y el horario (entrada, salida, colación) de su jornada real en el otro evento ese día. Felipe la desmarca si le quiere dar |
| Qué días | Solo los días en que coincidió. Quien ya tiene fila en este evento ese día (anotado, planta traída o staff traído) no se repite; abrir la ficha dos veces no duplica |
| A quién | Solo a quien tiene jornada REAL en el otro evento: con persona, que no sea silla vacía, ni solo-de-propina (un traído no se vuelve a traer en cadena), ni dormida, ni la planta que la ficha del otro evento trajo (`kind = 'planta'` en un evento). En la práctica, los freelance anotados en el otro evento. Y solo de eventos aceptados o realizados: la gente que quedó puesta en un evento anulado no trabajó ahí |
| Staff y otro evento el mismo día | Entra como «staff», como desde el 22-09: no se duplica |
| La caja del monto | Vacía, dice de dónde viene: **«evento 522»** (el número del otro evento), como hoy dice «staff» o «planta»; al pasar el mouse, «su jornada se paga en el evento 522». Si coincidió con más de un evento ese día, el de número menor (y su horario) |
| Un monto escrito ahí | Es un adicional de ESTE evento: va a la nómina como cualquier monto y suma al costo de este evento. Su jornada se paga en el otro evento y no se repite. No es el precio del cargo: no valoriza las sillas vacías |
| La propina | Independiente en cada evento: lo de A no se toca ni se copia. Si en B se le desmarca «sin propina», entra al reparto por puntos de B con las horas de sus días coincidentes, y en la nómina se suman las dos |
| La planta y el citado como staff | Exactamente como antes |
| Lo cerrado o en nómina | No se toca: con la ficha cerrada no se trae ni se borra nada, y no hubo migración de datos |

**La etiqueta sin migración.** La fila traída no guarda de dónde vino.
El motor lo deriva al leer el staff del evento (`GET /people/staff?evento=`
devuelve `origen_evento` en cada fila: el número del otro evento donde esa
persona tuvo jornada real ese día, o null), y la tabla lo usa fila por fila,
con «staff» de respaldo. Del otro evento solo sale el número.

**Las traídas que se quedan sin origen.** Si a la persona la sacan del otro
evento (o del staff), su traída en este evento se va con ella, siempre que
nadie la haya tocado: sin monto, sin propina, sin sello de nómina y con
«sin propina» todavía marcado (el mismo molde con que salir de un evento ya
borraba la fila solo-de-propina del día). Lo que se mueve de día, o lo que
se saca sin pasar por ahí, se limpia al abrir la ficha. Nunca se borra una
fila con monto, propina o sello, ni una de una ficha cerrada.

**Lo que no cambia.** La planificación, la sábana, Gestión, el calendario
de la persona, las horas de la semana y el costo del evento no ven estas
filas (son solo-de-propina; `esPlanificacion`). El día de staff tampoco:
una fila solo-de-propina de un evento no invita al pozo del día, así que
nadie aparece dos o tres veces como invitado. BelIA no las cuenta como
turnos.

Piezas: `utils/propina-de-otros-eventos.ts` (las decisiones, con prueba),
`PropinaDeOtrosEventosService` y su repositorio (aparte porque
`people.service.ts` está congelado), `TablaDeJornadas` (la palabra de la
caja). Mapas 07 y 08.

## 14. LA PROPINA NO SE DESHACE A MEDIAS (19-11-2026)

**En el laboratorio desde el 19-11-2026, sin migración.** Felipe: *«ok
arreglemoslo»*.

**Qué pasó.** La noche del 19-11 se repartieron $20.000 en el día de
staff del 14-11 entre cinco personas. Minutos después ese día se devolvió
a Liquidación, el pozo se bajó a $0 y se marcó «sin propina». El día quedó
«sin propina» con pozo $0, pero los $20.000 siguieron escritos en las
cinco filas, rumbo a la nómina y sin verse en ninguna pantalla: ni bajar
el pozo ni «sin propina» borraban lo repartido, y reabrir no avisaba que
había plata adentro. Era el riesgo 5 del mapa 08, escrito el 11-09 y sin
probar. Fue el único caso en producción.

**Las reglas**, en el motor:

| Qué se hace | Qué pasa con lo repartido |
|---|---|
| Bajar el pozo de un día o de un evento a $0 | Se borra antes, y el pozo vuelve a «sin repartir». Nunca queda reparto guardado con el pozo en $0 |
| Marcar «sin propina» | Se borra antes. Nunca queda reparto guardado en un pozo «sin propina». Sigue valiendo que con plata en el pozo no se salta (15-08) |
| Devolver a Liquidación con propina repartida adentro | No se borra nada (18-08: es un ajuste, no todo de nuevo), pero antes se avisa cuánto hay y entre cuántas personas, y hay que confirmar. El motor responde 409 hasta que llegue la confirmación |
| Cambiar el pozo a un monto que sigue cubriendo lo repartido | Nada cambia |
| Bajar el pozo a menos de lo repartido | Se borra lo repartido, igual que con $0: no puede quedar más repartido que el pozo |

**La regla única y el segundo candado** (Felipe: *«me preocupa el error
de fondo que se generó acá»*). Una sola regla, escrita en un solo lugar
(`descalceDelPozo`): **lo repartido de un pozo nunca suma más que el
pozo, y un pozo en $0 o «sin propina» no tiene reparto.** La usan las
puertas que cambian el pozo y la nómina. Si aun así una propina llegara
descalzada (por un arreglo a mano en la base, por ejemplo), no llega a un
pago: en Nómina → «Liquidaciones por pagar» esa línea dice *«No se puede
pagar: $20.000 de propina repartida con el pozo en $0. Corrígelo en
Liquidación.»* y no se puede marcar; y «Revisar y generar» y generar la
nómina se rechazan en el motor nombrando la línea («Staff · 14/11/2026»
o «N° 478»). Que falte por repartir no es descalce: eso lo frena el
cierre de la ficha, como siempre.

**Lo que no se toca.** Si algo de lo repartido ya entró a una nómina,
bajar a $0 y «sin propina» se rechazan con un mensaje claro y no se borra
nada: en nómina no hay vuelta atrás (24-08). En un evento con la ficha
cerrada tampoco se borra: primero se devuelve a Liquidación.

**En pantalla.** «Reabrir para corregir» (Nómina, en la lista y en la
revisión) y «Devolver a Liquidación» (Histórico, días sin propina)
preguntan con el aviso dentro: *«Tiene $20.000 de propina repartida entre
5 personas: queda escrita. Si después bajas el pozo a $0 o marcas «sin
propina», se borra.»* En el modal del día, «Sin propina este día» sobre un
día repartido con plata pregunta antes: *«Este día tiene propina
repartida: se borra y queda sin propina.»*

Piezas: `utils/propina-repartida.ts` (cuánto hay repartido y qué total
queda, con prueba), `PropinaRepartidaService` y su repositorio (aparte
porque `people.service.ts` está congelado: `updatePool` y
`marcarSinPropina` se mudaron ahí y el techo del gigante bajó a 2013),
`GET /people/payrolls/reabrir/aviso` y `ConfirmarReabrir` en la pantalla.
La plata del caso real (el día 14-11 y la #478) no se movió con este
cambio: espera la decisión de Felipe.

## 15. EL CANDADO A LO PAGADO (20-11-2026)

**En el laboratorio desde el 20-11-2026.** Felipe: *«Pongamos un bloqueo
entonces que cuando los días ya se encuentren pagados no se pueda agregar
ni editar los pagos, ni sumar, ni bajar el dinero. Una vez que el día se
paga y se liquida, ya no se puede editar, ni sumar, ni nada. Si no, va a
pasar esto, que se van a modificar los días para atrás, que ya están
pagados, y el sistema va a quedar en un bucle porque no se puede pagar y
no se puede borrar y no se sabe por qué pasó esto.»*

**Qué pasó.** El día de staff 09-11 se pagó en la nómina del 10-11. El
11-11 se anotó a una persona más en ese día desde la sábana: quedó como
pendiente suelta, sin poder pagarse ni devolverse a Liquidación («ya hay
pagos de esta liquidación en una nómina»). Y el 19-11 una fila ya pagada
bajó de $25.000 a $20.000 desde la casilla de Planificación. Ninguna de
esas puertas miraba el sello de la nómina; solo lo miraban sacar a
alguien, repartir y devolver a Liquidación.

**La regla, una sola.** Un día de staff o un evento con **cualquier**
fila en una nómina (jornada o propina) queda congelado entero: no se
agrega, no se cambia y no se borra ninguna de sus filas — ni plata, ni
horas, ni colación, ni cargo, ni tipo, ni estado, ni ajuste, ni propina.
Es el mismo grupo que ya usaba «Devolver a Liquidación»: lo que no se
puede devolver tampoco se puede tocar.

| Puerta | Qué pasa en un día o evento pagado |
|---|---|
| Agregar a alguien (sábana, casilla, ficha) | Se rechaza con el mensaje |
| Cambiar una fila (monto, horas, colación, cargo, tipo, estado, ajuste, propina) o moverla a un día pagado | Se rechaza con el mensaje |
| Sacar o borrar a alguien | Se rechaza con el mensaje |
| El invitado del evento al día de staff | Se rechaza si el día está pagado |
| La propina: cambiar el pozo, «sin propina», repartir | Se rechaza con el mensaje |
| Lo automático en lote: la proyección de la planta, traer gente a una ficha, los invitados al repartir | Deja fuera en silencio lo que cae en un día o evento pagado: un recálculo nunca toca lo pagado |
| Cambiar el tipo de una persona | Ya saltaba lo sellado y los días liquidados (§12); ahora además el candado lo respalda |
| El valor de un cargo | Solo da valor a sillas vacías, que nunca están en una nómina |

**El mensaje**, en un Toast de la casa: *«Este día ya se pagó en la
Nómina 10-11-2026: no se puede agregar, cambiar ni borrar nada. Si falta
pagar algo, anótalo como ajuste en un día abierto.»* (o «Este evento…»).

**Si alguien trabajó un día ya pagado y se olvidó anotarlo**, se le paga
en la nómina siguiente: se anota en un día abierto con la nota «ajuste:
trabajó el 09-11». No hay todavía un botón «Agregar ajuste» en Nómina
(decisión de Felipe, 20-11).

**Dónde vive.** `CandadoDeNominaRepository` (con las reglas puras en
`utils/candado-de-nomina.ts`), llamado por todas las escrituras de
jornadas de `PeopleRepository`: `addStaff`, `updateStaff` y `removeStaff`
rechazan; `addStaffEnLote` y `removeStaffEnLote` dejan fuera lo sellado.
Así ninguna puerta nueva ni ningún recálculo pasa por el lado. Quedan
fuera a propósito sellar la nómina (`stampRows`) y borrar propinas
(`clearTips`, con su propio candado de nómina, §14). La propina pasa
además por `PropinaRepartidaService.exigirPozoAbierto`, y el invitado
del día por `exigirDiaDeLaJornadaAbierto`. Sin migración.

### 15.1 La foto de lo pagado (20-11-2026, migración 213)

**En el laboratorio desde el 20-11-2026.** La nómina no guardaba montos:
`payroll_people` solo tiene las marcas de pagado, y cada pantalla sumaba
el monto de HOY de cada fila sellada. Por eso, cuando el 19-11 una fila
pagada (la 2912) bajó de $25.000 a $20.000, la nómina 11 pasó a decir $20.000
aunque el banco pagó $25.000, y lo pagado de verdad solo quedó en el
registro del motor.

**La regla.** Al sellar una fila en una nómina se guarda lo que se pagó
(`monto_pagado` y `propina_pagada`, con los mismos montos con que se armó
la nómina), y todo lo que muestra o suma una nómina lee esa foto, no el
valor de hoy: la lista de nóminas y su total, el detalle de una nómina,
el Histórico de pagos y sus gráficos, lo pagado por mes del panel y la
pestaña Pagos de la persona. Con el candado (§15) una fila sellada ya no
cambia; la foto es la segunda red, por si algo la cambia por fuera (un
arreglo a mano en la base).

**Las filas selladas antes de la 213** se rellenaron con el valor que
tenían el día de la migración y quedan marcadas `foto_reconstruida`: es
una reconstrucción, no lo medido al pagar. Si una de ellas cambió después
de su nómina, su foto quedó con el valor nuevo. Son estas 11, medidas el
20-11-2026 (los nombres, en el informe a Felipe); ninguna se corrigió,
decide Felipe:

| Fila | Día | Nómina | Qué se sabe |
|---|---|---|---|
| 2912 | Staff 09-11 | 11 | Bajó de $25.000 a $20.000 el 19-11 a las 23:19 (registro del motor). El banco pagó $25.000 |
| 2183 | Staff 11-10 | 7 | Tocada el 24-10 a las 13:52, dos días después de su nómina. Hoy: $30.000 y $12.817 de propina. No se sabe qué cambió |
| 2184 | Staff 12-10 | 7 | Tocada el 24-10 a las 13:52. Hoy: $25.000 y $1.200 de propina. No se sabe qué cambió |
| 1353, 1354, 1355, 1356 | Staff 21 al 24-08 | 1 | Propinas tocadas el 29-08, cuatro días después de su nómina. Hoy: $464, $1.039, $225 y $92 |
| 571, 572, 1748, 1752 | Staff 21 al 24-08 | 1 | Propinas tocadas el 29-08. Hoy: $464, $1.038, $225 y $92 |

Piezas: `utils/foto-de-lo-pagado.ts` (`conFoto`), `sellarConFoto` en
`PeopleRepository` (reemplaza a `stampRows` en `createPayroll`; el techo
de `people.service.ts` bajó a 2005) y la migración 213 con su relleno
(`213_foto_de_lo_pagado.sql` y `.backfill.sql`), que va **antes** que el
motor que la lee.

## 16. LA HOJA IMPRESA DEL DÍA (28/29-11-2026)

Felipe, 28-11-2026: *"necesito imprimir esto y que tenga una columna de
tareas AM, una de tareas PM, y un check para marcar si finalmente llegó
o falló… también el cargo donde está citado"*. El 29-11 lo afinó: las
horas sobran (va la colación), una sola casilla, nombres y cargos cortos
para que cada persona quepa en una fila, y *"las tareas solo las escribo a
mano y listo"*.

- **La hoja** (`ResumenDelDia` → `imprimirHoja`): cargo abreviado en cada
  fila (Adm., Aseo, Mant.…), persona con un nombre y un apellido
  (`pages/personas/hojaDelDia.ts`), horario, colación, **Tareas AM** y
  **Tareas PM en blanco** para escribir a mano, y una casilla angosta
  «Llegó» (sin totales al pie: se ve uno a uno, 29-11-2026). Sin
  tipo, estado, horas ni pago.
- **En la pantalla la tabla sigue igual**: lo de la hoja vive escondido
  con `data-solo-hoja` y lo de la pantalla sale con `data-no-imprimir`.
- **Sin datos nuevos.** Las tareas no se guardan en Eventia (se probó una
  migración 218 con `tareas_am`/`tareas_pm` y se retiró el mismo día por
  decisión de Felipe). La asistencia ya tiene su lugar: en Liquidación, a
  quien no vino se le saca (§8).
- **Reemplazado en parte por el §21 (05-12-2026):** las tareas ahora se
  escriben en el Plan del día y salen impresas; vacías, siguen en blanco
  para el lápiz. Lo de la casilla sigue sin tareas.

## 17. LO YA TRABAJADO, EL EVENTO REALIZADO Y QUITAR UN PUESTO (30-11-2026, EN PRODUCCIÓN desde el 30-11-2026)

Tres reglas que Felipe pidió el 30-11-2026, mirando la ficha de
Margarita Rosales (mostraba unos $400.000 «se le debe», con $62.000 de
días que aún no trabajaba y $30.000 de la #199 de 2025).

1. **«Se le debe» es solo lo ya trabajado.** *«Lo que diga se le debe
   siempre mire de días pasados a la fecha, no días futuros… así yo ya
   sé que lo que se le debe ya vino a trabajar, porque finalmente es
   gente freelance.»* Cuenta hasta hoy, **con hoy incluido** (ese día ya
   está trabajando; Felipe aprobó la propuesta). Los días que vienen
   siguen en el gráfico del año. Solo pantalla (`PagosDePersona`).
2. ~~En un evento realizado no se carga gente~~ — **reemplazada el
   03-12-2026 por el §19**: el realizado ya no cierra el personal; lo
   cierra la liquidación, y agregar a un realizado sin liquidar pide
   confirmar. (La regla del 30-11 nació porque el 09-11-2026 se cargaron
   dos personas en la #199 de 2025, realizada y nunca liquidada.)
3. **Quitar un puesto desde la Planificación.** El «0/1» es una silla
   vacía de Gestión. Al abrir la casilla de un día, la caja ámbar «Falta
   N por conseguir» trae «Quitar un puesto», que borra una silla vacía
   (sin `liberar`), igual que el «−» de Gestión. Con varios días
   elegidos no se ofrece.

## 18. EL ANTICIPO ES UNA NÓMINA DE UNA PERSONA (30-11-2026, EN PRODUCCIÓN desde el 30-11-2026; migración 219 en las dos bases)

Felipe: *«Camila entra, dice pagar anticipo, selecciona los días, pone
pagar y hace el mismo proceso que hace cuando carga la nómina. Muestra
los datos de la cuenta corriente… deja modificar la hora, deja modificar
los montos… Selecciona generar nómina y a mí me parece que hay una
nómina generada solo de esa persona. Yo le pongo pagar».* Aprobó la
maqueta el mismo día (*«Sí, prográmalo»*).

- **Dónde**: ficha de la persona → Pagos → «Pagar anticipo» (bajo «Se
  le debe»). Elige días **ya trabajados** (hoy incluido, la regla del
  §17), con monto y sin nómina. **Solo la jornada**: la propina no se
  anticipa, porque se calcula al repartir.
- **La revisión** es la de la nómina (`CuerpoDeRevision`: RUT, banco,
  cuenta, total), con las horas y el monto de cada día a mano.
- **«Generar nómina»** crea una nómina `tipo = 'anticipo'` («Anticipo ·
  Nombre», migración 219) que sella esas jornadas con su foto
  (`sellarConFoto`, §15.1) y aparece en Nómina con el chip «Anticipo».
  Se paga igual que todas («Pagar una a una»). Sin RUT no se genera.
- **El candado (§15) cambia para el anticipo**: una nómina de anticipo
  **no congela el evento ni el día**; congela solo sus jornadas
  (`exigirJornadasSinSello`: ni monto, ni horario, ni día, ni borrarla;
  la propina sí se le reparte). Por eso el evento se sigue liquidando, y
  reabrir no se frena por un anticipo (`hayPagosEn`). En Liquidación
  esa fila sale con el chip «anticipo» y quieta.
- **Después**: al liquidar, la jornada anticipada ya no está pendiente
  (tiene `payroll_id`), así que la nómina normal lleva solo su propina.
  Nada se paga dos veces.

## 19. TODO SE ACHURA CUANDO SE LIQUIDA (03-12-2026, en el laboratorio; reemplaza el §17.2)

Felipe, 03-12-2026: *«hagamos esa regla, dejemos que en realidad se achure
cuando estén liquidados. Que cuando un evento se marque realizado siga
bloqueando como el evento finalmente, las compras, los costos, la cantidad
de personas, lo del evento. Y la liquidación que se achure cuando se
liquiden, o sea, el evento se liquida y se achura, el staff se liquida y se
achura, el personal de planta lo mismo, todo se achura cuando se liquida».*

**La regla, una para todo el personal.** Un evento, un día de staff y un
día de planta quedan cerrados para el personal (agregar, cambiar, sacar) y
achurados en Planificación **cuando se liquidan**:

| Qué | «Liquidado» en la base | Se vuelve a abrir con |
|---|---|---|
| Evento | su ficha cerrada (`staff_sheets.closed_at`), al apretar «Liquidar este evento» | «Devolver a Liquidación», mientras nada esté pagado |
| Día de staff y de planta (el mismo grupo: las filas sin evento de ese día) | su propina resuelta (`tip_pools.distributed_at`): repartida o «sin propina» | «Devolver a Liquidación», mientras nada esté pagado |

Son las mismas dos marcas que usa la nómina para saber qué se puede pagar
(`estaLiquidado`, «Los tres estados»). **Liquidado y «en una nómina» no son
el mismo momento**: lo liquidado espera en Nómina → «Liquidaciones por
pagar» hasta que se arma la nómina. Pero lo pagado siempre estuvo liquidado
antes: medido en producción el 03-12-2026, **ningún** evento ni día está en
una nómina sin estar liquidado. Por eso «pagado» queda como el caso más
fuerte del mismo cierre (su mensaje nombra la nómina y no se reabre nunca,
§15) y «liquidado» es el que manda.

**El realizado sigue cerrando lo del evento** — servicios, montos, compras,
costos, cantidad de personas, fecha (`QuotationsService.update`, Gestión) —
pero **ya no cierra el personal**: un evento realizado y sin liquidar se
corrige en Planificación.

**El resguardo de la #199.** Agregar gente (silla vacía o persona) a un
evento realizado y sin liquidar pide confirmar: al abrir su casilla, la
sábana pregunta *«Este evento ya se realizó: ¿agregar igual?»* (una vez por
evento y visita). El alta viaja con `confirmar_realizado` y el motor la
rechaza sin eso (`exigirConfirmacionSiRealizado` en `addStaff`). Sacar y
cambiar no preguntan.

**El anticipo** sigue como el §18: no liquida nada, así que no cierra el
evento ni el día; congela solo su jornada.

**La propina mira solo lo pagado.** Volver a repartir, cambiar el pozo,
«sin propina» y los invitados del evento al día son la liquidación misma:
un día repartido se puede volver a repartir mientras no se pague
(`soloLoPagado`). Lo que ya no se puede en un día repartido es cambiar
horas o sacar a alguien: eso pide antes «Devolver a Liquidación» (la ficha
del día lo dice). Antes de esta regla, la ficha dejaba cambiar horas y
pedía volver a repartir.

**Una sola fuente.** El candado del motor (`CandadoDeNominaRepository`, con
las reglas puras en `utils/candado-de-nomina.ts`: `juntarCierres` y el
mensaje) decide en todas las escrituras de jornadas, y la sábana pinta lo
que él dice (`GET /people/staff/cerrados` → `cerradosEnRango`). Salieron:
el uso de `esEventoCongelado` en la sábana, la regla de días pagados que la
sábana calculaba con las nóminas, y el rechazo por «realizado» en
`addStaff` (`noEsEventoRealizado`). El mensaje: *«Este evento ya se liquidó:
no se puede agregar, cambiar ni sacar a nadie. Si hay que corregir algo,
devuélvelo a Liquidación (Nómina → Liquidaciones por pagar).»* (o «Este
día…»).

**Lo que cambia, medido en producción el 03-12-2026** (solo lectura,
empresa 1):

| Qué | Hoy achurado | Con la regla | Cambian |
|---|---|---|---|
| Eventos realizados sin liquidar | sí | no (abiertos con confirmación) | **12** (11 con gente; #790 solo con sillas): #500, #754, #715, #711, #787, #536, #392, #493, #384, #543, #790, #564 |
| Eventos liquidados (20, de ellos 15 ya pagados) | sí, por realizados | sí, por liquidados | 0 |
| Eventos aceptados liquidados | — | — | 0 (no hay) |
| Días sin evento liquidados y sin pagar | no | sí | **46** (11 de los últimos 60 días, 2 con staff; 35 más viejos, solo planta) |
| Días sin evento ya pagados | sí | sí | 0 (53) |
| Días sin evento sin liquidar | no | no | 0 (14, todos de los últimos 60 días) |

Pruebas: `personal-se-cierra-al-liquidar.spec.ts` y
`evento-realizado-sin-gente-nueva.spec.ts`. Sin migración.


## 20. LA SÁBANA SE LEE SIN PINCHAR (04-12-2026, en el laboratorio)

Tres pedidos de Felipe del 04-12-2026 en Planificación. Solo pantalla:
no se pide nada nuevo al motor (todo lo que muestran ya venía en
`GET /people/staff` y en la lista de eventos) y no hay migración.

1. **El nombre del evento sin fecha y con personas** (*«sí, quita la
   fecha y suma las personas»*). La banda decía «#771 · Fundación
   educacional Sagrado Corazón de Jesús · mar 1 dic»; ahora dice «#771 ·
   Fundación educacional Sagrado Corazón de Jesús · 120 pers.», y con
   niños «· 443 pers. (120 niños)». Las personas son el total de la
   cotización (`people_count`, niños incluidos) y los niños van entre
   paréntesis, como en el resumen del día. La barra de color ya marca los
   días; la fecha sigue en el globo al pasar el mouse por el nombre. Solo
   cambia la banda: los diálogos (elegir el cargo, la pregunta del evento,
   la casilla abierta) siguen nombrando el evento con su fecha.
   `rotuloDeLaBanda.ts` (`personasDelEvento`, `detalleDeLaBanda`,
   `fechasDelEvento`) y el cuarto parámetro de `barraDelEvento`.
2. **Los días siempre a la vista al bajar** (*«para alcanzar a ver el
   día, puede ser que el scroll sea en los eventos»*). La grilla se
   desplaza por dentro, con un alto que calza con la pantalla bajo la
   cabecera y la barra de semana (`max(20rem, 100vh − 21rem)`), y la fila
   de los días queda pegada arriba. La barra «hoy · 2 semanas · 30 días»
   queda a la vista porque la página ya no baja. El desplazamiento de lado
   de la vista de 30 días vive en el mismo contenedor y sigue igual.
   `altoMaximo` de `GrillaDeDias` (Gestión no lo usa y queda como
   siempre).
3. **Quién está, qué horario y cuánto, sin pinchar** (*«cuando paso el
   hover por el día donde ya hay garzones, puede mostrar quién, qué
   horario y cash sin pinchar»*). Toda casilla con gente lleva el globo de
   la casa con cada persona (✓ o «por confirmar»), su horario «18:00–02:00»
   y su monto (la planta dice «planta»), abajo el **Total del día** de ese
   cargo y, si faltan sillas, **«Faltan N»** (lo realizado no cuenta en
   «Faltan», igual que arriba). En las achuradas el globo dice primero
   «Evento liquidado…» o «Día liquidado…» y no lleva «Faltan». Las vacías
   no tienen globo. `GloboDeLaCasilla.tsx` (`ConGlobo`) y
   `resumenDelGlobo.ts`. Reemplaza el `title` nativo con los nombres
   (15-08).

**El globo flotante de la casa.** El `Tooltip` de la casa se abría con
CSS dentro de la tabla, y la grilla, que ahora se desplaza por dentro, lo
cortaba en las filas de arriba y de abajo. Creció con `flotante`: se dibuja
sobre la página (fuera de la tabla), se abre hacia arriba si hay lugar y
si no hacia abajo, se apoya en el borde en las últimas columnas, se cierra
al desplazar y no lleva el `title` del navegador. `bloque` hace que el
disparador ocupe la casilla entera. Sin `flotante`, el globo es el de
siempre en sus otras cinco pantallas.

Pruebas: `rotuloDeLaBanda.test.ts`, `GloboDeLaCasilla.test.tsx` y
`components/grilla/GrillaDeDias.test.tsx`. Revisado en el laboratorio con
la semana del 29-11 al 12-12 (cinco eventos, «1000 pers. (400 niños)» en
el #462), a 1440×850 y a 1366×768, en 2 semanas y en 30 días.


## 21. EL PLAN DEL DÍA: SU NOMBRE, LAS TAREAS Y LAS ESTRELLAS SIN PLANTA (05-12-2026, en el laboratorio; migración 231)

Tres pedidos de Felipe del 05-12-2026.

1. **El nombre de la hoja** (*«vamos con el título, plan del día, luego la
   fecha; que salga este título en la impresión igual, para ponerle nombre
   a esta hoja»*). El detalle del día dice **«Plan del día · sábado 5 de
   diciembre»**, en la pantalla y en la hoja impresa, y el PDF se guarda
   como «Plan del día - sábado 5 de diciembre» (antes «Personal - …»).

2. **Las tareas, en el Plan del día** (*«lo que me generaba choque era que
   estuviesen en el lugar donde se confirma el horario de la persona. Es
   otra etapa del proceso. Una vez que está confirmada toda la gente, abajo
   se empiezan a asignar las tareas. La mejor parte donde ponerlo es ahí
   donde aparece el detalle del día»*). NUNCA en la casilla donde se
   confirma horario y monto (eso se probó el 28/29-11 con la 218 y se
   retiró).
   - **Tarea AM y Tarea PM** en la fila de cada persona del día (eventos,
     planta, staff y los huérfanos). Son **por persona y día**: quien hace
     dos turnos el mismo día tiene una sola Tarea AM y una sola Tarea PM, y
     lo que se escribe en una fila aparece en la otra. La silla vacía no
     lleva tareas.
   - **«Notas del día»** (antes «Tareas generales del día»): un recuadro
     bajo el «Total del día», uno por empresa y día.
   - **Cada tarea es una línea con su punto** (Felipe, 05-12-2026: *«si yo
     aprieto Enter, me debería agregar un punto o algo y agrandar la
     fila… si en el resto es 11, acá sea 9… dejamos cada línea de esa
     cantidad de caracteres»*). Tarea AM y Tarea PM son
     listas «•»: Enter abre otra línea con su punto (no guarda); borrar al
     lado del punto junta la línea con la de arriba, y si está vacía la
     quita. **Letra 9** (12 px = 9 pt, en pantalla y en papel); el resto de
     la tabla sigue igual. **Tope por línea: 22 caracteres** en las
     casillas AM y PM, el mismo en pantalla y en la hoja. Lo fija el papel
     (medido el 05-12 con la hoja A4 en Chrome): sin anchos fijos la tabla
     apretaba las tareas a ~3 cm y cada línea bajaba a dos renglones; ahora
     la hoja tiene anchos fijos (`data-tabla-gente`, `data-hoja-col`) y
     cada columna de tarea mide 48 mm, donde caben 22 letras hasta en
     MAYÚSCULAS (≈7,1 px por letra). En la pantalla la columna tiene 213 px
     y sobra. Si un nombre es largo, en la hoja baja de renglón; el horario
     nunca. Nada se corta con «…». En la base se guarda el texto sin los
     puntos, una tarea por línea (`ListaDeTareas.tsx`, `tareasEnLineas.ts`).
   - **Hasta 2 líneas de 22 por tarea** (Felipe, 05-12-2026: *«recuerda
     que el máximo de texto son 2 líneas de 22 caracteres»*). Cada tarea
     ocupa hasta 2 líneas de 22 (44 en total). La 2.ª sigue la misma
     tarea: sin «•» nuevo y con sangría bajo el texto (un espacio «en» más
     un espacio: 9,4 px contra 9,0 px del «• », medido en Chrome). El
     corte va por palabras (`envolver`), el mismo en la casilla, en solo
     lectura y en la hoja impresa (`LineasDeTareas`), y la fila crece con
     eso. Una palabra más larga que la línea se parte a la mitad. Al
     llegar a 44, o cuando por palabras ya no cabe en 2 líneas, no se
     escribe más: se sigue con Enter, que abre otra tarea con su punto.
     Borrar al inicio de la 2.ª línea borra lo que la separa de la 1.ª.
     Lo pegado que no cabe se parte solo en tareas, por palabras.
   - **La fila crece con sus líneas:** la casilla no tiene barra propia;
     crece la fila entera de la persona con su casilla más larga, y todas
     las celdas van alineadas arriba para leerla en orden.
   - **Las Notas del día, con la pieza de notas de la ficha de cocina**
     (Felipe, 05-12-2026: *«esas notas, así mismo, notas del día, el mismo
     cuadro, el mismo agregar»*; y después: *«las tareas AM y PM me gustaba
     cómo estaban… solamente las notas del día queden así»*). La lista de
     «Notas del evento» de la ficha de cocina salió a un componente común,
     `components/ListaDeNotas.tsx`, que usan la ficha (Notas del evento y
     las de cada día, sin cambiar cómo se ven) y el recuadro **«Notas del
     día»** del Plan (antes «Tareas generales del día»): casilla gris con
     «+ Agregar» arriba, la lista ámbar debajo, cada nota con su cuadradito
     ■ y su «x»; Enter agrega y **guarda al tiro**; una nota no se edita,
     se borra y se escribe de nuevo; hasta 200 letras cada una. En el Plan
     va **compacta**: el cuadradito un poco más chico y la fila más baja
     (*«achica un poquitito el punto… para que no sea tan grande el tamaño
     de la fila»*). Las tareas AM y PM se quedaron con su lista «•».
   - **El nombre y el horario no se aprietan:** en pantalla el nombre va
     corto (un nombre y un apellido, el completo al pasar el mouse), como
     ya iba en la hoja, y el horario no se parte.
   - **Al imprimir, los bloques no se parten** (*«que el personal completo
     de un evento quede junto, o el personal completo de planta, o el
     staff… que los bloques se muevan juntos»*): cada evento (su título y
     su gente), la planta, el staff y las tareas generales llevan
     `data-bloque-hoja` y saltan enteros a la página siguiente si no
     caben. Solo un bloque más largo que una hoja completa se parte, con
     los títulos de columna repetidos arriba, y empieza donde va (la hoja
     lo mide antes de imprimir: no deja la página anterior en blanco). Las
     filas nunca se parten. Probado con PDF de Chrome: un día con 9
     garzones manda el staff y las generales enteros a la página 2; uno
     con 20 parte el evento y repite los títulos.
     *Desde el §25 (10-12-2026) el bloque que salta entero es el cargo:
     ya no hay bloques de evento, planta ni staff.*
   - **Las tareas se guardan al salir de la casilla** (Escape deshace),
     sin botón; al guardar solo se pone verde el borde un momento (roja si
     falló). Las Notas del día, al agregar o borrar cada una. Vaciar las
     dos tareas de una persona, o borrar la última nota, borra su fila.
   - **La hoja se imprime en tamaño carta** (Felipe, 05-12-2026: *«hoja
     en carta»*), vertical y con márgenes de 12 mm (192 mm útiles de
     ancho); antes era A4.
   - **En la hoja impresa sale lo escrito**: las tareas con su punto, las
     Notas del día con su cuadradito, sin «x» ni casillas; lo vacío sale en
     blanco, con su raya, para escribir a mano como antes, y sin notas del
     día sale un cuadro en blanco.
   - **Quién las edita:** quien tiene el permiso de **Personal** (doc 22),
     que es donde vive Planificación; no hay un interruptor aparte para
     Planificación. Sin ese permiso se ven escritas, sin casillas. El motor
     lo cumple (`@Permiso('personal')` en las tres rutas).
   - **Un día liquidado o pagado se sigue pudiendo anotar** (decisión del
     05-12-2026, como sugirió el chat gerente): las tareas no tocan plata,
     así que no pasan por el candado del §19. Por eso viven **fuera de
     `event_staff`**, en sus propias tablas: ninguna escritura de tareas
     roza una jornada.
   - **Datos (migración 231):** `tareas_de_la_persona` (empresa, fecha,
     persona, `tareas_am`, `tareas_pm`; única por empresa, fecha y persona)
     y `tareas_generales_del_dia` (empresa, fecha, texto). Las columnas
     `event_staff.tareas_am/pm` que dejó la 218 en el laboratorio no se
     usan. Rutas: `GET /people/plan-del-dia/:fecha/tareas`,
     `PUT /people/plan-del-dia/:fecha/tareas/:personId` (las dos tareas
     juntas) y `PUT /people/plan-del-dia/:fecha/generales`
     (`TareasDelDiaService`). Pantalla: `TareasDelPlan.tsx`
     (`CeldasDeTareas`, `TareasGeneralesDelDia`, con `components/ListaDeNotas`) dentro de `ResumenDelDia`.
     Largo máximo en el motor: 500 letras por tarea, 4.000 el recuadro (la pantalla corta antes: 22 por línea, 200 por nota).

3. **En los eventos no se evalúa a la planta** (*«ahora en los eventos no
   es necesario evaluar al personal de planta»*). Al cerrar la ficha de un
   evento (Liquidación → «¿Qué tal trabajó el equipo?»), las estrellas se
   piden **solo al freelance** con nombre (`aEvaluar.ts`).
   **Y solo a la gente asignada a ESE evento** (Felipe, 05-12-2026: *«que
   cuando me pida la evaluación solo sea la gente asignada al evento,
   nadie más»*): una jornada de verdad en esa ficha (`quotation_id` del
   evento y no `solo_propina`). Quedan fuera la gente que la ficha trae de
   un día de staff o de otro evento del mismo día para el pozo (filas
   `solo_propina`, §13), la planta traída, la silla vacía y quien se sacó
   porque no vino (ya no tiene fila). Medido en el laboratorio antes de
   cambiarlo: la #413 (16-08-2026) le pedía estrellas a un freelance que
   ese día era staff sin evento y que la ficha había traído solo para la
   propina. Quien trabajó un
   día del evento como freelance y otro como planta (cambio de tipo, §12)
   sí se evalúa. Si solo trabajó planta, el modal lo dice y se cierra
   igual. Las evaluaciones ya guardadas no se tocan, y desde la ficha de la
   persona (pestaña Evaluaciones) se puede seguir evaluando a cualquiera.

Pruebas: `tareas-del-dia.spec.ts` (motor), `TareasDelPlan.test.tsx`
(Enter, 2 líneas de 22 por tarea, el tope de 44, borrar una línea, lo pegado, en fila, sin permiso,
Notas del día con su «x» y «+ Agregar», la hoja),
`tareasEnLineas.test.ts`, `imprimirHoja.test.ts` (los bloques enteros) y
`aEvaluar.test.ts` (planta, `solo_propina`, otro evento) (pantalla).

## 22. EL PAGO SIGUE AL BANCO (05-12-2026; EN PRODUCCIÓN desde el 05-12-2026, PR #479; migración 233)

**Lo que pasó.** El 05-12-2026, pagando la Nómina 05-12-2026 (payroll 17),
Santander Office Banking se cayó a mitad de camino: **7 personas quedaron
pagadas en Eventia sin haber recibido nada**, y se arreglaron por SQL.
«Ya la pagué» marcaba pagado al SELECCIONAR la transferencia, pero el
banco paga en dos tiempos:

1. Felipe carga las transferencias en el banco como pendientes.
2. Recorre «Pagar una a una» y **selecciona** cada una en el banco.
3. **Aprueba** hasta 20 juntas con Santander Pass.

Entre el 2 y el 3 el banco se puede caer, y lo seleccionado no se pagó.

**La regla.** Tres estados por persona en una nómina:

| Estado | Qué es | En la base (`payroll_people`) |
|---|---|---|
| pendiente | no se ha tocado en el banco | sin las dos marcas, `selected_at` nulo |
| seleccionada | seleccionada en el banco, sin aprobar | `selected_at` con la hora, sin las dos marcas |
| pagada | el banco la aprobó | `jornada_paid` y `propina_paid` en true, `paid_at` con la hora de la aprobación |

La nómina **sigue «En el banco»** hasta que todas quedan pagadas: una
seleccionada no cuenta como pagada (`estadoEnElBanco`, que usa
`findPayrolls`). No hay columna de estado en `payrolls`: se deduce, como
antes. Solo se agrega `selected_at timestamptz` (nula) a
`payroll_people`, migración 233.

**Los botones.**

- **«Seleccionada en el banco»** (pago uno a uno, antes «Ya la pagué»;
  el botón verde de borde, arriba a la derecha del pie): pone
  `selected_at` y pasa a la siguiente. Sin nadie por seleccionar se
  apaga. El recorrido muestra solo las
  pendientes. El modal espera a que la nómina se refresque antes de
  soltar el botón, para no seleccionar dos veces a la misma.
- **El contador «N de 20 seleccionadas»**, en la misma línea del
  subtítulo («X de Y por seleccionar · N de 20 seleccionadas»). En 20 se
  pone ámbar con «tope del banco, aprueba antes de seguir». **Avisa, no
  bloquea**.
- **«Pagos procesados · N»** (antes «Aprobé en el banco»; Felipe,
  05-12: *«deja el botón azul de abajo que diga pagos procesados»*): en
  el pie, el botón azul de abajo, a todo el ancho; sin seleccionadas se
  apaga, no desaparece. Pide confirmar en su misma fila (`ConfirmInline`
  verde, «¿Los N pagos quedaron procesados en el banco?», «Sí,
  procesados»; con uno, en singular).
  Paga a todas las seleccionadas en **un solo UPDATE**, con la **misma**
  `paid_at`, la hora de la aprobación. Ese `paid_at` es el que decide el
  mes del panel de caja (mapa 08, zona 14). Solo toca las que siguen
  seleccionadas: lo que la pantalla mande de más no se paga.
- **«Se cayó el banco»**: pide confirmar (`ConfirmInline` rojo) y
  devuelve todas las seleccionadas a pendiente. Las pagadas no se tocan.
  **La pregunta sale donde se apretó** (Felipe, 05-12, en el lab: le
  salía arriba del verde, *«¿no podría ser ahí mismo…?»*): ocupa su fila
  desde la izquierda, donde estaba el botón rojo, y el verde, que no cabe
  al lado, vuelve al contestar.
- **El pie del pago uno a uno, apilado** (05-12, dos capturas de Felipe
  en el lab): arriba, «Se cayó el banco» a la izquierda y el verde
  «Seleccionada en el banco» a la derecha; abajo, a todo el ancho, el
  azul «Pagos procesados · N». En una sola fila no cabían: el azul se
  salía de la tarjeta. **Cada botón queda siempre en su lugar** mientras
  se recorre; cada pregunta reemplaza solo a la fila de su botón.
- **Solo en el pie del modal.** Estuvieron también en la cabecera de la
  nómina abierta y salieron el mismo 05-12 (Felipe, en el lab: *«¿por
  qué aparecen esos botones ahí si finalmente solamente se pueden
  seleccionar cuando uno pincha pagar una a una?»*). La cabecera queda
  con el resumen «X pagadas · Y seleccionadas · Z pendientes» y «Pagar
  una a una», que sigue prendido mientras quede alguien sin pagar,
  también con todas seleccionadas; el modal no se cierra solo mientras
  haya seleccionadas.
- **En la tabla de la nómina abierta**, cada persona dice su estado: chip
  verde «✓ pagada» con el día y la hora de la aprobación, chip azul
  «seleccionada» o «pendiente» en gris. A la seleccionada se la puede
  **«Quitar»** (vuelve a pendiente); a la pagada, **«Desmarcar»**,
  con confirmación. Desmarcar la deja pendiente con `paid_at` **nulo**,
  así que sale del panel de caja. Antes se arreglaba solo por SQL.
- Cabecera: «X pagadas · Y seleccionadas · Z pendientes». La lista de
  nóminas suma «· N seleccionadas».

Lo descartado en la maqueta (Felipe, 05-12: *«que no se junten tantas
cajas»*): una banda aparte para el grupo seleccionado. Quedaron el
contador en una línea y los botones en el pie, y la confirmación
reemplaza a la fila de botones.

**Desmarcar ya no pisa `paid_at`.** Antes, toda escritura de
`PATCH payrolls/:id/pago` ponía `paid_at = ahora`, también al desmarcar;
la fila seguía con fecha aunque no sumara. Ahora (`cambiosDelPago`): si
alguna marca queda en true, `paid_at` es ahora; si las dos quedan en
false, `paid_at` es nulo; si viene una sola en false, no se toca. Siempre
borra `selected_at`.

**Dónde vive.** Motor: `PagoEnElBancoService` y
`PagoEnElBancoRepository` (aparte porque `people.service.ts` está
congelado en su techo), con sus reglas puras en
`utils/seleccion-del-banco.ts`. Rutas, todas con
`@Permiso('personal')`:

- `PATCH /people/payrolls/:id/seleccion`, con
  `{ person_ids, seleccionada }`: seleccionar, «Quitar» y «Se cayó el
  banco».
- `POST /people/payrolls/:id/aprobar`, con `{ person_ids }`: «Pagos procesados».
- `PATCH /people/payrolls/:id/pago`: «Desmarcar» y la marca a mano. Se
  mudó de `PeopleService` a `PagoEnElBancoService`.

Cada una pregunta primero si la nómina es de la empresa (`findPayroll`).

Pantalla: `PagoUnoAUno.tsx` (`PagoUnoAUno`, `BotonesDelBanco`,
`TOPE_DEL_BANCO`), `DesgloseDePago.tsx` (sacado de `NominaTab` tal cual),
`estadoDelPago.ts` (los tres estados) y `NominaTab.tsx` (`EstadoPago`,
`AccionDelPago`). `ConfirmInline` ganó el tono `"exito"`, en verde.

**Producción.** La 233 se corre **antes** de subir el motor: sin la
columna, el motor nuevo falla al leer los pagos. **En producción desde
el 05-12-2026** (PR #479; la 233 en las dos bases, en Cotizador-dev
antes de fusionar).

Pruebas: `seleccion-del-banco.spec.ts` (motor). Cubre los tres estados; a
quién toca cada botón; `cambiosDelPago`; que seleccionar no paga y la
nómina sigue en el banco; que aprobar pone la misma hora y no toca a la
ya pagada; que «Se cayó» devuelve a pendiente sin soltar a la pagada; que
aprobar sin seleccionadas se rechaza; que con todas pagadas la nómina
queda «pagada»; que desmarcar deja `paid_at` nulo y fuera de
`pagadoDePersonalPorMes`; y que la nómina de otra empresa se rechaza.
En la pantalla, `estadoDelPago.test.ts` («seleccionada en el banco»).

## 23. EL PLAN DEL DÍA EN VIVO (06-12-2026; EN PRODUCCIÓN desde el 06-12-2026, PR #482; migración 236)

Felipe, 06-12-2026: *«cuando estemos trabajando en la planificación del
día, lo que vaya escribiendo Camila lo puedo ir viendo yo en tiempo real y
lo que vaya escribiendo yo lo puede ver ella para que no nos pisemos. Algo
así como funciona el Google Sheet»*. Entre «cada 3 segundos» y «al
instante», eligió **al instante**.

- **Qué se ve.** Junto al título, «En vivo con Camila» cuando otra persona
  tiene abierto el mismo día. En la Tarea AM o PM donde otro está
  escribiendo: su nombre («✎ Camila escribiendo…», ámbar) y su texto
  **letra por letra**. Esa casilla **queda quieta** para los demás hasta
  que salga: así nadie se pisa. Al guardar él, los demás releen lo
  guardado; las Notas del día se releen apenas otro agrega o borra una.
- **Al salir se guarda solo la casilla que escribiste**; la del lado va con
  lo último guardado, porque otro pudo cambiarla mientras tanto (antes
  iban las dos como estaban en tu pantalla y podían borrar lo del otro).
- **Cómo.** Un canal **privado** de Supabase Realtime por empresa y día,
  `plan-del-dia:<empresa>:<AAAA-MM-DD>` (`pages/personas/planEnVivo.ts`):
  *presence* (quién mira y en qué casilla está) y *broadcast* («tecleo»,
  cada 120 ms como mucho, y «guardado»). **Nada se guarda por el canal**:
  guardar sigue yendo al motor con `@Permiso('personal')` (§21). Quien se
  va a medio escribir (cerró la pestaña) se suelta a los 4 segundos y
  vuelve lo guardado. Sin canal (sin sesión, o si falla), la pantalla
  funciona igual que antes.
- **La llave (migración 236).** Políticas en `realtime.messages`: solo
  entra quien tiene sesión y es de la **misma empresa** que dice el nombre
  del canal (`public.empresa_de_la_sesion()`, de solo lectura, desde
  `user_profiles`). **No** se agregó ninguna tabla a la publicación
  `supabase_realtime` ni se abrió ninguna tabla de `public`. El canal no
  distingue el permiso de Personal: quien solo mira también ve en vivo,
  pero no puede escribir (no tiene casillas) ni guardar (el motor lo
  rechaza).
- Lo compartido sin conexiones (la clave de la caché y la forma del «en
  vivo») vive en `planDelDia.ts`; `TareasDelPlan.tsx` recibe `vivo` por el
  contexto del plan (`PresentesEnVivo` junto al título).

Pruebas: `TareasDelPlan.test.tsx` («En vivo»: la casilla ocupada con su
nombre y sin campo, lo tecleado por otro en una casilla libre, y que
avisa dónde estás, lo que tecleas y que guardaste).

## 24. EL TURNO ROTATIVO (06-12-2026; migración 237) — EN PRODUCCIÓN desde el 07-12-2026, PR #483

Felipe, 06-12-2026: *«la recepcionista tenemos que revisar porque ahí
estamos en un turno de 4x4. Entonces como que se va corriendo, no es
fijo… los recepcionistas van a estar 4x4 hasta febrero»*. Hasta ese día
la planta solo tenía días fijos de la semana (`days_off`, §2) y Camila
armaba el 4x4 a mano, día por día, con «trabaja» y «descansa» en el
calendario de cada persona. Aprobó la maqueta: *«Sí, en el lab»*.

| | Qué hace |
|---|---|
| Dónde se anota | En la ficha de la persona de planta, bajo «Días que trabaja y a qué hora»: «Cómo se reparten sus días» con dos botones, **Días fijos de la semana** (lo de siempre) y **Turno rotativo** |
| El turno | Trabaja N días seguidos y descansa M (1 a 14), desde una fecha (ese día trabaja) hasta otra (vacía = sin fin). Se guarda en `people.turno_rotativo` (jsonb, migración 237, con su revisión de forma en la base) |
| La regla | Una sola pregunta, «¿ese día es libre?» (`esDiaLibre`): dentro de desde..hasta manda el ciclo contado desde «desde»; fuera, los días fijos. Vive en `api-rest/src/people/utils/dia-libre.ts` y su gemela en `frontend/src/utils/diaLibre.ts` |
| Quién la usa | La proyección de la planta (`leTocaPlanta`), el día extra (`esJornadaExtra` y `esDiaExtra`: venir en su descanso del turno pregunta planta o freelance), el cambio de tipo (`planDelCambioDeTipo`), la lista de la casilla de la sábana (quién está libre, «libre este día»), el calendario de la persona y el reloj de horas de la semana |
| Lo cambiado a mano | Sigue mandando: la proyección pasa de largo ante cualquier `ajuste` (§ «El cambio de día de la planta») |
| Al guardar | Guardar la ficha vuelve a proyectar su año (`proyectarSiCorresponde`): pone los días que ahora le tocan y quita los que la máquina puso y ya no (solo los sin plata, sin propina y sin nómina, `laPuedeQuitarLaProyeccion`) |
| La vista previa | Las próximas 4 semanas, azul trabaja y gris descansa; con borde punteado los días fuera del turno (rigen los fijos) |

Lo que NO hace: no cambia los días ya pasados (la proyección nunca toca
el pasado) ni reparte entre dos recepcionistas: cada una lleva su turno
con su propia fecha de partida.

Pruebas: `api-rest/src/people/tests/dia-libre.spec.ts` (el ciclo, la
ventana, sin fin, sin turno, y que la proyección y el día extra lo usan)
y `frontend/src/utils/diaLibre.test.ts` (la gemela y la pregunta del día
extra).

## 25. EL PLAN DEL DÍA POR CARGO (10-12-2026, en el laboratorio)

Felipe, 10-12-2026: para coordinar el día quiere ver a la gente **agrupada
por cargo** —toda la cocina junta, todos los garzones juntos— y el evento
como una etiqueta chica en cada fila. Del orden: *«mantener siempre junto
a cocina y garzón, que es lo más jodido. Y aseo, al final mantención»*.
Aprobó la maqueta: *«Sí, en el lab»*. La vista por cargo **reemplaza** a
la anterior, sin botón para elegir, en la pantalla y en la hoja impresa.
Solo pantalla, sin migración.

- **Una sola lista.** Los bloques «Personal de eventos» (por evento),
  «Personal de planta» y «Personal staff» del Plan del día se funden en
  una lista agrupada por cargo con toda la gente del día que no es
  huérfana. Cada grupo lleva su título (franja gris, el cargo en negrita)
  con «· N personas · N h», el **«n de m»** si algún evento del día pide
  ese cargo (suma lo que piden todos; ámbar si falta) y, a la derecha, el
  **subtotal del cargo** (sin dinero en la hoja).
- **El orden de los cargos** (`planPorCargo.ts`, `compararCargos`;
  **cambió el 14-12-2026, manda el §28**):
  primero lo que contiene «cocina», después «garz», el resto por
  abecedario, penúltimo «aseo» y último «manten» (sin tildes ni
  mayúsculas: «Ayudante de cocina» va junto a Cocina).
- **Dentro del cargo**, por hora de entrada (sin hora, al final); a igual
  hora, por nombre; la silla vacía («Falta por conseguir») al final.
- **Las columnas en pantalla:** Persona · Evento · Tipo · Horario · Horas
  · Tarea AM · Tarea PM · Estado · Pago. El evento es una píldora verde
  «#703» (el verde de los eventos en la sábana; el cliente al pasar el
  mouse); el tipo, «planta» en azul o «freelance» en lila.
- **Un cargo pedido sin nadie** igual aparece como grupo, con una fila
  ámbar «nadie puesto todavía» y la etiqueta de cada evento que lo pide.
- **El pie:** antes del «Total del día», el costo de cada evento («#705
  $31.000») y «Sin evento» si la gente sin evento suma. El total no
  cambia: todo lo que no es huérfano.
- **Sin cambios:** las tarjetas de los eventos, los huérfanos aparte en
  ámbar (con la misma tabla, sin subtotal), las tareas en vivo, las Notas
  del día y lo marcado `data-dinero` fuera de la hoja.
- **La hoja (carta):** las mismas agrupaciones y el mismo orden; Persona ·
  Evento («#703» como texto) · Horario · Colación · Tarea AM · Tarea PM ·
  Llegó. Arriba, los eventos del día en una línea cada uno («#705 ·
  Cliente · N personas»), porque las tarjetas no se imprimen y la hoja
  perdía a qué corresponde cada número. Cada cargo es un bloque
  `data-bloque-hoja` que salta entero. La columna «cargo» de 15 mm pasa a
  ser «evento» de 13 mm; las tareas siguen de 48 mm (`imprimirHoja.ts`).
- **Qué reemplaza:** del §16, el cargo abreviado en cada fila de la hoja
  (`cargoCorto` se borró: el cargo es el título del grupo); del §21, los
  bloques que saltaban enteros (cada evento, la planta, el staff). También
  salió `BloqueDelResumen.tsx`.

Pantalla: `ResumenDelDia.tsx`, `TablaPorCargo.tsx` y `planPorCargo.ts`
(agrupar, ordenar, la cobertura sumada y el costo por evento). Pruebas:
`planPorCargo.test.ts` (el jueves 10-12-2026: Cocina $25.000, Garzón
$93.000, #705 $31.000 y #703 $87.000; el empate de hora, la silla vacía,
la cobertura entre dos eventos), `TablaPorCargo.test.tsx` (la etiqueta
del evento, «nadie puesto todavía», la hoja sin tipo ni dinero) e
`imprimirHoja.test.ts` (los anchos).

## 26. EL DÍA QUITADO Y EL DÍA DE MÁS (10-12-2026, en el laboratorio; sin migración)

**El caso.** Alejandra Vega, planta de cocina con libres martes y
miércoles, cambió el jueves 10-12 por el martes 8. Camila le agregó el
martes y le quitó el jueves desde Planificación. Después hubo que
llamarla igual el jueves, para el evento #703, y el buscador de la
casilla del evento no la mostraba: miraba la semana de su ficha («el
jueves trabaja») y no que ese jueves ya se lo habían quitado. El motor
no rechazó nada; era solo la lista.

**Las reglas (Felipe, 10-12):** *«lo que debería filtrar el buscador es
si está en su calendario de planta»*.

1. **En un evento manda su calendario de planta de ese día, no su
   ficha.** Con jornada de planta ese día no se ofrece (primero se le
   quita el día en Personal Staff). Sin ella —su libre, o un día que le
   quitaron (la fila dormida, `ajuste='descansa'`)— se ofrece y entra al
   evento como freelance con monto, como todo refuerzo. Sigue valiendo
   la salvedad del 18-08: un día de patrón todavía sin proyectar cuenta
   como turno. Pieza: `tieneElDiaQuitado` (`diaDeMas.ts`), dentro de
   `conTurnoDeRestaurante` de `CasillaAbierta`.
2. **Volver al día quitado SIN evento pregunta si la semana queda con un
   día de más.** Es la misma ventana del §11 («¿planta o freelance?»),
   con el motivo «Con este día su semana queda con un día de más», en
   las dos puertas (casilla de Planificación y calendario de la ficha).
   Se cuentan los días con jornada de planta de la semana (dom a sáb)
   contra los días que le tocan por su ficha; lo freelance no cuenta.
   Planta = hora extra a fin de mes; freelance = día aparte con monto.
   Si la semana no se pasa (le devolvieron el jueves sin haberle
   agregado otro día), no pregunta: vuelve como planta, como antes.
   Pieza: `semanaConUnDiaDeMas` (`diaDeMas.ts`). `esDiaExtra` y su
   gemela `esJornadaExtra` no cambian.
3. **El día de patrón que volvió y se quita otra vez, vuelve a quedar
   dormido** (motor, `removeStaff` → `esSuDiaDePatron` y
   `DORMIR_EL_DIA` en `utils/alta-de-jornada.ts`). Antes, el freelance y
   el día `trabaja` se borraban siempre; en un día de su patrón eso hacía
   que la proyección le devolviera la jornada de planta sola. En su día
   libre se siguen borrando.

**Protocolo que queda.** El cambio de día se hace en Personal Staff
(agregar un día, quitar otro; sin plata). Si la vuelven a llamar el día
quitado, se la agrega donde va a trabajar: en el evento entra como
freelance; en Staff, si la semana se pasa, el sistema pregunta.

Pruebas: `diaDeMas.test.ts` (la semana real de Alejandra) y
`alta-de-jornada.spec.ts` (los tres casos de quitar).


## 27. EL LINK PARA CONFIRMAR TURNOS (en producción desde el 12-12-2026, PR #506; migración 246)

**El pedido (Felipe, 12-12):** *«crear en Eventia como un link para
enviarle a la gente y que la gente pueda entrar y confirmar sus horarios y
su monto. No puede editar ni los horarios ni el monto, solamente confirmar
su asistencia. […] un link cortito que no parezca un virus y que tenga un
formato para verse por WhatsApp»*. Maqueta aprobada el mismo día.

**Cómo funciona.** El link está en dos partes: la **ficha de la persona** y,
en **Planificación**, el botón «N por confirmar · N no puede», que abre la
lista de todos los de esos días. Se prepara solo al mirarlo; «Enviar» abre
WhatsApp con el mensaje escrito. **Eventia no envía nada sola.** La persona
abre `/t/<código>`, ve sus turnos y responde «Confirmo» o «No puedo ir». Lo
confirmado se pone verde en la sábana y el «no puede» en **rojo**: hay que
buscar reemplazo. Partió como una pestaña aparte; Felipe la sacó el mismo
día porque repetía lo que ya dice Planificación.

**Las reglas:**

1. **Solo freelance, solo lo suyo, solo de hoy en adelante.** Fuera: la
   planta, la fila de solo propina, el día quitado y los eventos anulados o
   rechazados.
2. **Responde sí o no, nada más.** El motor rechaza cualquier otro campo. El
   horario y el monto salen siempre de `event_staff`.
3. **Confirmar es `status='confirmado'`**, por `PeopleService.updateStaff`:
   sin monto no se confirma y lo liquidado no se toca. «No puedo» la deja
   `por_confirmar` y no borra nada: el reemplazo lo decide el equipo.
4. **Manda el estado de la jornada.** Lo que el equipo confirmó por teléfono
   aparece confirmado en el link.
5. **Si cambia, se confirma de nuevo.** Cada respuesta guarda la firma del
   día, horario y monto que la persona vio. Al cambiar algo de eso
   desde Eventia, vuelve a `por_confirmar` (`trasElCambio`). Lo confirmado a
   mano por el equipo no se reabre. Y si cambió mientras la persona miraba,
   el motor no acepta la respuesta y le muestra lo nuevo.
6. **Lo confirmado no se cambia desde el link** (Felipe, 02-01-2027, §27.3;
   reemplaza el «Cambiar» que desconfirmaba). «Cambiar» quedó solo para el
   «no puedo», **hasta responder todos**; después, escribe por WhatsApp.
7. **Un link por persona.** Mientras está vigente conserva el código y se
   alarga con los días nuevos; vencido, el próximo nace con otro. Cuánto dura
   lo dice el §27.1. Una persona bloqueada no puede abrirlo.
8. **La página muestra lo justo** (Felipe, 12-12, al ver la primera
   versión): primer nombre, día, horario, cargo y monto a la vista. Ni el
   evento ni el apellido salen del motor hacia esa página; el equipo sí ve el
   evento en Planificación. Salieron la marca de agua y «Ver montos».

**Las capturas de pantalla no se pueden impedir en una página web.** Solo
queda que no se pueda seleccionar ni imprimir, y que el link vence.

**El código** son 10 letras y números al azar (31 posibles por lugar), con
límite de intentos. Se guarda tal cual, no su huella, para poder recordar con
el mismo link; la tabla es solo del motor. Viaja en el cuerpo (no en la
dirección) al hablar con el motor, y la página no se mide en Google.

**La vista previa de WhatsApp** sale de `turnos.html`, una copia de la
portada que arma `vite.config` y que `_redirects` sirve en `/t/*`. Es genérica
(«Tus turnos»), sin el nombre de la empresa: la página es una sola para todas.

**Orden para producción:** migración 246 ANTES del motor (editar una jornada
consulta la tabla nueva).

Pruebas: `confirmar-turnos.spec.ts` (motor) y `confirmaciones.test.ts`.

### 27.1 El calendario y «Mis pagos» (en producción desde el 13-12-2026, PR #507; migración 247)

**El pedido (Felipe, 13-12, sobre la maqueta):** *«Construye como las maquetas
y me parece correcto tus dos cambios que haría en el link.»* Los dos cambios
son la clave y la duración.

La página tiene dos pestañas. **«Mis turnos»**: el mes, de lunes a domingo
(confirmado verde, por confirmar ámbar, trabajado azul, «no puedo» rojo), y
abajo la lista de siempre, de hoy en adelante. **«Mis pagos»**: lo pendiente de
pago y dos grupos, «Pendiente de pago» y «Pagado».

**Lo trabajado es deuda** (Felipe, 13-12, al verla en producción): *«Si está
trabajado, si se vino, no lo eliminamos, no lo ajustamos, debería aparecer como
pendiente de pago.»* Salió el grupo «En revisión», que dejaba el saldo en $0.

**Lo pagado va por transferencia** (Felipe, 13-12): *«agruparlo por el pago, para
que la gente cuando vea el saldo que se transfirió en el banco, pueda ver qué
días se pagaron y que eso coincida con lo que se abonó.»* Una nómina o anticipo
pagado es una transferencia, con su fecha, su total y sus días adentro. Para que
el total calce va **todo lo sellado en esa nómina**, también la propina de un día
de planta o un día que después se quitó. Dos nóminas del mismo día son dos.

**En qué está cada peso** (`turnos/mis-pagos.ts`; la jornada y la propina por
separado, porque pueden ir en nóminas distintas):

| Estado | Cuándo | ¿Suma? |
|---|---|---|
| Pagado | Su marca en `payroll_people` (§22), con la foto y el `paid_at` en día de Chile | No |
| Pendiente de pago | Trabajado, esté o no liquidado, o ya en una nómina o anticipo sin procesar | **Sí** |

1. **La propina** aparece cuando se reparte: hasta entonces no hay monto.
2. **Trabajado** es un día que ya pasó: el de hoy se debe desde mañana. No
   cuenta el día que avisó que no podía y nadie volvió a confirmar.
3. La fila de solo propina va solo si tiene propina, y se junta con la jornada
   de ese día cuando están en el mismo estado.
4. Sin monto dice «Por definir» y no suma.
5. **Ningún monto trabajado viaja sin la clave.** El calendario recibe solo los
   días. Sigue valiendo la regla 8: ni evento, ni cliente, ni apellido, y
   tampoco RUT ni datos bancarios.

**La clave** son los 4 últimos números del RUT, antes del guion. La comprueba
el motor, no se guarda ni se escribe en los registros, y viaja en el cuerpo.
Cuatro números son pocos: **5 fallos por link y se bloquea una hora**, contados
en la base (`gastar_intento_de_clave`). El intento se gasta ANTES de mirar la
clave, en un solo paso, para que probar muchas a la vez no sirva. Sin RUT en la
ficha, la página pide que el equipo lo complete y no muestra nada.

**Cuánto dura.** Hasta 30 días después de su último pago o de su último turno,
lo que sea posterior, y **no vence mientras tenga algo pendiente de
pago**. Se calcula al abrir (`sigueVigente`): los links de antes siguen con
su mismo código. `enlaces_de_turnos.hasta` quedó como «el último turno que el
link ya le mostró» y solo decide si hay que prepararlo de nuevo.

**Orden para producción:** migración 247 ANTES del motor.

Pruebas: `mis-pagos.spec.ts` (motor) y `mesDeTurnos.test.ts`.

### 27.2 El link de cada uno, siempre a la vista (15-12-2026; sin migración)

**El pedido (Felipe, 15-12):** *«¿No todos deberían tener el botón con su
propio link y yo decidir a quién enviárselo? […] Y que en la parte donde dice
por confirmar aparecieran solamente cuando hay por confirmar.»*

1. **«Copiar link» sale junto con la ficha**, sin esperar al link: si todavía
   viene en camino, el clic lo espera. Lo tiene toda persona freelance no
   bloqueada, con o sin turnos por venir. La planta, solo si tiene un turno
   freelance por venir.
2. **Lo crea `TurnosService.linkDe`** (POST `/turnos/enlaces/:persona`). El
   vigente conserva su código. Sin turnos, los 30 días de gracia del §27.1
   corren desde hoy; y enviarlo (copiar o WhatsApp) le da al menos 30 más.
3. **La ficha lo pide en un solo lugar.** Si lo crearan dos a la vez, el
   copiado podría no ser el que quedó guardado.
4. **La franja de la ficha y la lista de Planificación muestran solo lo que
   falta:** quien tiene algo por confirmar o avisó que no puede
   (`conAlgoPendiente`). Sin nadie pendiente, el botón de Planificación no sale.

Pruebas: `confirmar-turnos.spec.ts`, `LinkDeConfirmacion.test.tsx` y
`ConfirmacionesDePlanificacion.test.tsx`.

### 27.3 Lo confirmado es firme (en producción desde el 02-01-2027; sin migración)

**El pedido (Felipe, 02-01):** *«que cuando una persona confirme un turno no lo
pueda desconfirmar».*

1. **Desde el link no hay vuelta atrás.** El motor rechaza «no puedo» y
   «Cambiar» sobre un turno confirmado (`TurnosService.responder`, 409), falten
   otros por responder o no. Si viene junto con otras respuestas, no guarda
   ninguna. Vale también para lo que confirmó el equipo por teléfono.
2. **La página lo dice antes y después:** «Lo que confirmes ya no se puede
   cambiar» sobre la lista, y en lo confirmado «¿Tienes un problema? Habla con
   quien te citó», sin botón.
3. **El equipo conserva todo**: desde Eventia saca a la persona, cambia el
   turno o lo vuelve a `por_confirmar`. Reabierto, la persona responde de nuevo.
4. **Si cambia el día, el horario o el monto**, sigue la regla 5: lo que ella
   confirmó vuelve a «por confirmar» y puede responder sí o no.
5. **El «no puedo» se puede cambiar** igual que antes: mientras le falte alguno.

Pruebas: `confirmar-turnos.spec.ts` y `MisTurnosPage.test.tsx`.

## 28. LA HOJA DEL PLAN DEL DÍA CON EL FORMATO DE LA CASA (14-12-2026; sin migración)

Felipe: *«quedó como muy plana cuando se imprime»*. Vio tres maquetas; la
de un color por cargo era *«mucho color»* y *«se escapa mucho de los
diseños que tenemos»*. Eligió la A: *«es como más acorde a lo que nosotros
hacemos o a los demás fichas»*.

- **El lenguaje de la Ficha de Cocina**, solo en la hoja: el logo, la raya
  del color de la marca, «Plan del día» con la fecha a la derecha y los
  datos del día (personas, jornadas si alguien hace dos, eventos, horas y
  «por confirmar» en ámbar si queda alguien). Secciones «Eventos del día»
  (en dos columnas), «Equipo del día» y «Notas del día». Cada cargo va en
  una franja del color suave de la marca.
- **Los colores son los de la empresa** (`companies.colors`), con los mismos
  de respaldo que la Ficha de Cocina si no tiene.
- **El orden de los cargos, en la pantalla y en la hoja** (reemplaza al del
  §25): Cocina, Desconches, Garzón, Aseo, el resto por abecedario (guardia,
  salvavidas…), Administrador, Recepción y Mantención.
- **Sin cambios:** las columnas, sus anchos, los bloques que saltan enteros,
  la hoja carta y que salga sin dinero.

Piezas: `utils/estiloDeLaHoja.ts` (los estilos), `EncabezadoDeLaHoja.tsx`,
`imprimirHoja(nodo, titulo, marca)` y `lugarDelCargo` en `planPorCargo.ts`.

## 29. REABRIR LA NÓMINA QUE NO SE CARGÓ AL BANCO (23-12-2026, en producción desde el 24-12-2026, PR #570; migración 270)

Felipe: *«la nómina 23-12-2026, me pasó lo mismo: pinché y no cargué al
banco. Tenemos que hacer un botón de reabrir o una confirmación de que
estás seguro que cargaste esto al banco»*. Eran 50 personas por
$5.791.625. El 18-12 le pasó con la nómina 18 (50 personas, $3.931.500) y
se deshizo por SQL. Quedaron las dos cosas:

- **«Generar nómina» pregunta primero.** Donde estaba el botón sale
  «Nómina 23-12-2026 · 50 personas · $5.791.625. ¿Ya la cargaste al banco?».
  «Sí, ya la cargué» genera; «No» deja la ventana abierta. El anticipo no
  pregunta: se genera y se paga después, desde la nómina.
- **«Reabrir», en la nómina abierta**, al lado de «Pagar una a una». Pregunta
  en una sola línea, «¿Reabrir? Solo si no la cargaste al banco.» (Felipe,
  24-12: el aviso en caja era «muy invasivo»). Sus eventos y días
  vuelven a «Liquidaciones por pagar», todavía liquidados.

**Cuándo no se puede:** si una sola persona está pagada o seleccionada en el
banco, si es un anticipo o si ya se reabrió. El botón no sale, el motor lo
rechaza y la base lo vuelve a revisar con las filas tomadas.

**Queda registro.** La nómina no se borra: `payrolls` guarda
`reabierta_at`, `reabierta_por`, `reabierta_por_id`, `reabierta_personas` y
`reabierta_total`, y la lista la muestra como «Reabierta», sin abrirse. Una
pestaña vieja no puede pagar en ella (`exigirVigente`).

**Todo o nada:** la función `reabrir_nomina` suelta los sellos y la foto de
lo pagado (§15.1) y quita a su gente en una sola transacción.

**Quién puede:** el que puede generar la nómina (`@Permiso('personal')`).

Reemplaza en parte el *«en nómina no hay vuelta atrás»* del 24-08: sigue
valiendo desde que alguien está pagado o seleccionado.

Piezas: `reabrir-nomina.service.ts`, `utils/reabrir-nomina.ts`,
`PagoEnElBancoRepository.reabrirNomina`; en la pantalla `GenerarNomina.tsx` y
`ReabrirNomina.tsx`. Pruebas: `reabrir-nomina.spec.ts` y
`ReabrirNomina.test.tsx`. La 270 va **antes** del motor.
