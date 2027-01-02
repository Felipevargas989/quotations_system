# 19 · Facturación electrónica (boletas y facturas desde Eventia)

> **§9.84 (11-12-2026): lo marcado «No emitir» es una nota de venta en
> «Emitidos»**, con «✓ Emitir» para volverla a su pendiente. «Por facturar»
> queda solo con lo pendiente. Motor y pantalla, sin migración, solo en el
> laboratorio.
>
> **§9.67 (07-12-2026): se retira la casilla «requiere factura»**
> (`requires_invoice`, migración 238). «¿Está facturado?» sale de las
> facturas reales, en «Por facturar». En el laboratorio; producción la
> sube Felipe: motor, vitrina y al final la 238.
>
> **Desde el 08-11-2026 también en producción (PR #315, sin migración):**
> «Ver» abre el visor apenas llega el PDF, y el XML sin contratar lo dice
> en una línea (§9.33). Felipe: *"sí a ambos"*.
>
> **§9.27 «El RUT arriba» y §9.31 a §9.33 EN PRODUCCIÓN desde el
> 08-11-2026** (Felipe: *"sí, hazlo, pruébalo y luego a producción"*;
> PR #314; sin migración): el RUT primero con lo que trae achurado,
> «Por facturar» con el buscador y la revisión una por una, «Corregir»
> con la pieza de «Nuevo DTE», la fecha de emisión elegida hasta el
> último día del mes, dos pasos para emitir, el PDF que llega solo y el
> XML con su botón. Probado antes en el ambiente de prueba de
> facturacion.cl con una factura fechada el 30-11 (§9.32).
>
> **§9.26 a §9.28 EN PRODUCCIÓN desde el 08-11-2026** (Felipe: *"a
> producción"*; PR #312; las migraciones 192 y 193 en las dos bases,
> vacías y antes del motor; la nómina del SII se carga con «Cargar la
> nómina del SII» después del motor). Medido esa mañana en producción:
> la nómina, cargada (1.709.121 empresas en 3,5 minutos); las 8 OC de
> «Por facturar», leídas solas; y «Recibidos», sin servicio: facturacion.cl
> dice que el módulo WSPANELDTE se contrata aparte (§9.28; lo decide
> Felipe).
>
> **EN PRODUCCIÓN desde el 07-11-2026** (Felipe: *"a producción"*; PR #310;
> las migraciones 184, 187, 189 y 191 en las dos bases, antes del motor).
> Conectado a facturacion.cl desde la noche del 07-11 (Felipe cargó las
> credenciales en Railway; facturas desde la N° 381). Las boletas, en
> pausa hasta que facturacion.cl las habilite (OT 377564).
>
> **Estado: en construcción (04-11-2026).** Felipe aprobó el plan v2 (*"si
> avanza así"*). **Paso 1a en el laboratorio desde el 04-11:** la migración
> 184 (`razones_sociales`, varias por cliente; `ordenes_de_compra` con el
> RUT de cada OC; y `documentos_tributarios` con su cadena) y la tarjeta
> «Datos de facturación» de la ficha del cliente, con la lista de razones
> sociales y «Referencias que pide» (§9.12).
> **Paso 1b construido el 04-11** (sin rutas ni pantallas, no cambia nada a
> la vista): los armadores del archivo y facturacion.cl simulado (§9.13).
> El 1a se rehízo esa tarde con la lista de razones sociales (§9.12,
> Felipe: *"si vamos avancemos"*).
> **Paso 2a construido el 04-11 en la noche** (Felipe: *"que estamos
> esperando?"*): la pestaña «Facturación» de Post-Venta con las órdenes de
> compra del evento, solo con el módulo propio `facturacion` (§9.14).
> **Paso 2b construido esa misma noche:** «✨ Leer con BelIA» el PDF de
> la OC (§9.14). Probado en el laboratorio (evento #423): llenó la OC de
> prueba y con un informe dijo que no es una orden.
> **Paso 2c construido esa misma noche:** «Facturar» en cada OC (o sin OC):
> el borrador de BelIA como la maqueta, «Editar a mano», «Ver cómo sale» y
> «Emitir factura» contra facturacion.cl simulado, con la lista de lo
> emitido (§9.15). Probado en el laboratorio con CCU (#408): la factura
> simulada N° 1.
> **Paso 3a construido el 05-11** (Felipe: *"si avancemos con el paso 3"*):
> «Por boletear» en el evento y la sección «Boletas» de recepción, con el
> reparto por cabaña y una boleta por cabaña (§9.16). La D3 quedó decidida.
> Probado en el laboratorio con el evento #423: las boletas simuladas N° 1,
> 2 y 3. **Paso 3b construido el 05-11** (Felipe: *"si avancemos con el
> 3b"*): la boleta suelta con el tarifario y la pantalla del tarifario
> (§9.16). **Paso 4 construido el 05-11** (Felipe: *"puedes avanzar
> haciendo tú todas las pruebas hasta completar el trabajo"*): la lista de
> Facturación con la cadena de anulaciones, las notas de crédito y de
> débito, «Comprobar» y el reporte (§9.17). **Paso 5a construido el 05-11**
> (Felipe: *"avancemos con el paso 5"*): la conexión de verdad por el SOAP
> de facturacion.cl, dormida hasta que Felipe cargue las credenciales en
> Railway; «Probar la conexión»; y los candados para no mezclar ambientes
> (§9.18). Lo que queda: las credenciales, el paso 0 en el ambiente de
> pruebas, la certificación y el «a producción». **El 05-11, una sola
> sección «Facturación»** con pestañas por cargo (§9.19). **Esa tarde, la
> pestaña del evento es «Emitir DTE»** (Felipe: *"ok, vamos programa"*):
> factura o boleta, se llena desde la OC que BelIA lee sola de Documentos o
> desde la cotización, y se edita a mano (§9.20). **El 06-11, el paso 0
> hecho en el laboratorio** con las credenciales de prueba: una boleta, una
> factura, la NC que la anula y la ND que anula la NC salieron de verdad en
> el ambiente de prueba de facturacion.cl, con su PDF; la tabla está en el
> §9.18 (5b). Lo que queda: que Felipe lo revise en el Libro de Ventas, la
> certificación y el «a producción». **El 07-11, todo se factura en
> Facturación** (§9.23, Felipe: *"ok hazlo"*): la pestaña del evento en
> Post-Venta salió; recepción emite boletas y facturas con el tarifario, y
> operaciones y el administrador facturan los eventos. **Esa tarde,
> «Ya está facturado»** en «Por facturar» y la boleta solo a un
> particular (§9.24, migración 191): las boletas, en pausa.
>
> **Plan v2 (04-11-2026).** El 04-11 Felipe sumó la factura armada por IA desde el evento, la nota de
> pedido, las boletas por cabaña de recepción y el circuito de anulación: va
> en el §9, que reemplaza los pasos del §6.
>
> **Estado anterior: PLAN para aprobar (26-10-2026).**
> El proveedor es facturacion.cl (Desis). Felipe pidió: *"armemos el plan,
> pero revisa bien las limitaciones de la api de facturación.cl"*. Las
> limitaciones están en la §3; se revisaron contra el manual completo y
> contra el servicio en vivo. Este documento manda sobre la memoria.

## 1. Por qué

Felipe, 26-10-2026:

- *"revisa esto para ver si podemos empezar a facturar desde el sistema"*.
  Lo dijo junto con la respuesta de soporte de facturacion.cl (OT cerrada,
  enviada a felipe@): para automatizar facturas y boletas hay que contratar
  el **Servicio de Integración**.
- Datos de facturación: *"pedimos el [RUT] en caso de pedir factura, razón
  social como los datos de facturación. En el cliente va a tener que crear
  una parte que se llama datos de facturación, con el correo y todo el
  cuento"*.
- Órdenes de compra: *"en caso de que hayan órdenes de compra, necesitamos
  referenciar la orden de compra como se debe hacer (…) que traiga (…) la
  descripción, el monto y qué porcentaje de la orden de compra vamos a
  facturar"*.
- Boletas: *"también la idea es poder emitir boletas electrónicas. Desde el
  perfil de recepción (…) un botoncito de emitir boleta o quizás hacer un
  módulo de facturación (…) las boletas de las cabañas las voy a empezar a
  emitir por ahí"*.

**Lo que hay hoy en Eventia.** No emite nada. En Documentos del evento
guarda el PDF de la factura y el de la OC, en las categorías `facturas` y
`ordenes_compra`. También tiene la casilla `requires_invoice`, que ningún
evento aceptado tiene marcada desde julio (se retiró el 07-12-2026, §9.67).

## 2. Cómo se conecta facturacion.cl

**Contratación y credenciales**
- El **Servicio de Integración** se contrata en la plataforma: Inicio →
  Cotiza y compra aquí → Comprar en línea → Servicios de Integración. El
  precio no es público. Incluye el enrolamiento ante el SII y el diseño
  inicial del impreso.
- Al pagar, llega un correo de bienvenida al **técnico registrado** con las
  credenciales: primero las de prueba y, al final, las de producción. Son
  distintas de la clave de la plataforma web.

**Cómo se emite**
- Eventia arma un **archivo** por documento, en texto plano (TXT) o XML, lo
  manda en Base64 y recibe el folio y el enlace o el PDF.
- Si el archivo trae el correo del cliente, facturacion.cl le manda el
  documento solo, apenas se genera.
- Hay dos puertas:
  - **Servicio web SOAP**: `https://wss.facturacion.cl/WSDS/wsplano.asmx`.
    Es el de siempre y su manual está completo.
  - **API REST**: `https://rest.facturacion.cl`. Su manual es la versión
    1.0, de julio de 2026. El 26-10 el servidor respondió versión 1.2.8.1.

**Pruebas y paso a producción**
- El ambiente de pruebas tiene su propio acceso web, donde se ve lo emitido
  en «Contabilidad/Libro de Ventas».
- La certificación toma de 3 a 5 días hábiles.
- El paso a producción lo pide el técnico con el botón «Solicitar» de la
  plataforma.

**Lo que Felipe hace en facturacion.cl antes de partir**

La plataforma ya funciona. Felipe, 26-10: *"Facturación.cl ya está
funcionando, eso está ok"*. Falta lo de la integración y lo de las
boletas:

- Cargar el **certificado digital** (la firma electrónica) en la
  plataforma. Lo carga él. Eventia nunca lo ve ni lo guarda, porque
  facturacion.cl firma cada documento con ese certificado.
- Dejar listos en facturacion.cl los **folios de boleta**: tipo 39, y 41
  si hubiera boletas exentas. Hasta hoy las boletas salían por Facto, con
  folios cargados en Facto. Hay que preguntarle a soporte cómo se piden y
  se cargan.
- Contratar el Servicio de Integración con su correo como técnico (D2).
- Cuando las boletas de Eventia funcionen, Facto deja de emitir boletas.

## 3. Limitaciones (revisadas el 26-10-2026)

Se revisaron tres fuentes:
- las 17 páginas del manual de integración;
- la definición del servicio web (WSDL), bajada en vivo;
- la respuesta de soporte.

| # | Limitación | Qué significa para Eventia | Cómo se maneja |
|---|---|---|---|
| L1 | La API REST es nueva (julio de 2026) y su manual se contradice. El documento va en un **GET**: unos ejemplos lo ponen en el cuerpo y otros en la dirección. | El `fetch` del motor no permite cuerpo en un GET, y una dirección larga suele tener tope. Una factura con varias líneas podría no caber. | Se usa el **servicio web SOAP**, que va por POST y es el maduro. La REST queda como plan B si en pruebas responde igual. |
| L2 | La REST no consulta folios. Para **facturas**, el manual pide que el folio *"coincida con el folio siguiente almacenado"*. Para **boletas**, basta 0, y la plataforma lo asigna sola. | Sin saber el próximo folio no se puede emitir una factura. | Antes de cada factura se llama a `ConsultarCAF` (SOAP, incluido), que entrega `foliosiguiente`. En el paso 0 se prueba si 0 también sirve para facturas. |
| L3 | Si alguien emite en la plataforma web al mismo tiempo, el folio avanza y la respuesta es *"Ya existe el Documento del TipoDTE = 33 con Folio = N"*. | Choque de folios. | El folio se consulta justo antes de emitir. Si choca, se consulta una vez más; si vuelve a chocar, se avisa. **06-11 (paso 0):** lo mismo si responde *"fuera del rango que tiene autorizado"* (hay varios rangos y usa otro): una vez más, con el folio de otro rango. |
| L4 | No hay una forma incluida de saber si el **SII** aceptó o rechazó un documento. `Procesar` solo dice si facturacion.cl lo generó. `ConsultaLibroVentas` (acuse del cliente) se paga aparte. `ConsultarEstado` existe en el servicio pero no aparece en el manual: es para el envío masivo asíncrono. | Eventia sabe que un documento se emitió, no que el SII lo aceptó. | Eventia lo marca **emitido**, y un rechazo del SII se ve en la plataforma. Hay que preguntarle a soporte por `ConsultarEstado`. La cuadratura se paga solo si hace falta (D7). El SII sí lo informa directo, pero pide el certificado digital (D9). |
| L5 | Si la conexión se corta a mitad, no se sabe si el documento salió. | En las boletas (folio automático), reintentar puede **duplicar**. | Nunca se reintenta solo: el documento queda **«por confirmar»** y se revisa en la plataforma. Las facturas, con folio fijo, no se duplican, porque un folio repetido se rechaza. |
| L6 | Lo emitido no se borra. `EliminarDoc` sirve solo para documentos **no electrónicos**, y `AnularGuia` solo para guías. | Un error queda emitido. | Siempre hay **vista previa y confirmación** antes de emitir. Para anular se emite una **nota de crédito** (tipo 61) que referencia al documento, con código 1. |
| L7 | Límites de texto y de tamaño (detalle abajo). | Un texto largo o con ";" rompe el archivo. | El armador limpia y corta los textos, y la vista previa muestra cómo quedan. |
| L8 | La factura se arma desde el **neto**: IVA = neto × 19%. | Como en Eventia todo va con IVA, puede haber $1 de diferencia. | El armador calcula el neto y el IVA, revisa que el total cuadre y avisa antes de emitir si no cuadra. La boleta va con IVA incluido y no tiene este problema. |
| L9 | El manual no dice cómo deben venir los acentos y la ñ. | «Cabaña» o «Quillón» podrían salir mal. | Se prueba en el paso 0, antes de construir pantallas. |
| L10 | `ObtenerLink` entrega un **enlace público**: quien lo tenga puede bajar el PDF. Además, el PDF existe recién después del envío al SII. | No conviene repartir esos enlaces. | Eventia guarda **su propia copia del PDF** (`ObtenerPdf` en Base64) y lo muestra desde Eventia. Si el PDF todavía no está, se pide más tarde. |
| L11 | Si el archivo trae un correo, facturacion.cl le manda el documento al cliente **solo**. | En las pruebas se podría escribir a un cliente real. | En el ambiente de pruebas, el correo va vacío o con uno de la casa. |
| L12 | Varios servicios se pagan aparte (detalle abajo). | Ninguno es necesario para partir. | Para partir basta con el Servicio de Integración. |
| L13 | La boleta no lleva referencias tributarias: las suyas solo salen impresas, así que no puede referenciar una OC. Si no se conoce al cliente, se usa el RUT auxiliar 66666666-6. | Una empresa con OC necesita factura. | La OC se usa solo en facturas. |
| L14 | El manual no documenta topes de uso, ni por minuto ni por día. | No se sabe cuánto aguanta. | Un documento por llamada; nada masivo. |
| L15 | El proceso de certificación menciona DTEPlanoWS, que es un programa de Windows. | No corre en el Mac. | No hace falta: se valida mandando archivos al ambiente de pruebas. |

**Detalle de L7 (límites de texto y de tamaño)**
- El **";"** está prohibido en los textos, porque separa los campos.
- Descripción de cada línea: 80 letras, más una descripción larga de 1.000.
- Factura: razón social 100, giro 40, dirección 60, comuna 20, ciudad 20 y
  correos 200.
- Boleta: razón social 40 y dirección 70.
- Hasta 60 líneas por factura (1.000 por boleta) y 40 referencias.
- Los montos van en números enteros.

**Detalle de L12 (lo que se paga aparte)**
- el Servicio de Integración;
- `getXMLDte`, `ConsultaLibroVentas` y `LibroVentasDetallado`;
- el ticket térmico (FETICKET/BETICKET);
- la boleta sin conexión;
- el servicio web de compras.

## 4. Decisiones

**Tomadas por Felipe (26-10-2026):**
- **Las boletas y las facturas salen por Eventia a través de
  facturacion.cl.** Hasta hoy, las facturas iban por facturacion.cl, las
  boletas por Facto y las del restaurante por Fudo. Felipe: *"quiero
  empezar a sacar boletas y facturas por Eventia a través de
  facturación.cl"*.
- La ficha del cliente tiene «Datos de facturación»: RUT, razón social,
  giro, dirección, comuna, ciudad y correo.
- La factura referencia la OC *"como se debe"*: código **801** = orden de
  compra, con el N° y la fecha. Además trae la descripción, el monto y el %
  que se factura.
- Recepción emite las boletas de las cabañas.

**Pendientes (con recomendación):**

| # | Pregunta | Recomendación |
|---|---|---|
| D1 | ¿Las boletas del restaurante siguen saliendo por Fudo? | Sí. Fudo es la caja del restaurante, y los dos sistemas pueden convivir si cada uno tiene sus propios folios. |
| D2 | ¿Se compra el Servicio de Integración, y quién queda como técnico registrado? | Sí, con felipe@ como técnico: las claves le llegan a Felipe y él las carga en Railway. |
| D3 | ¿De dónde sale el valor de la boleta de cabaña? Hoy el catálogo no tiene las tarifas de las cabañas: solo «Alojamiento temporada…» por persona y una «Cabaña 3H 2B». | **DECIDIDA el 04-11** (Felipe: *"tarifario aparte puede ser cabañas, ticket diario, otros"*): un tarifario propio de las boletas, fuera del catálogo del cotizador (migración 187, §9.16). Que solo el administrador pueda escribir el monto a mano. |
| D4 | En una factura sin OC, ¿el % se calcula sobre el total del evento? | Sí. |
| D5 | ¿Quién emite cada documento? | Boletas: de recepción hacia arriba. Facturas y notas de crédito: el administrador. |
| D6 | ¿Los eventos de particulares (matrimonios) también se boletean desde la ficha del evento? | Sí, en el paso 3. |
| D7 | ¿Se paga `ConsultaLibroVentas` para cuadrar solos con el libro de ventas? | No al partir; se ve después del primer mes. |
| D8 | ¿El monto de la OC se anota con IVA incluido? | Sí, como todo en Eventia. La OC de Mercado Público trae el neto, el IVA y el total. |
| D9 | **CERRADA el 04-11** (Felipe: *"Si se van al SII, (…) solamente debes tener como resultado de facturación.cl"*): Eventia no le pregunta al SII ni guarda el certificado; guarda lo que responde facturacion.cl. Lo de abajo queda como historia. ¿Eventia le pregunta directo al SII si aceptó cada documento? (Felipe, 27-10.) El servicio `QueryEstDte` del SII recibe el RUT, el tipo, el folio, la fecha y el monto, y responde: recibido (DOK), recibido con datos que no coinciden (DNK), no recibido (FAU), no autorizado (FNA), anulado (FAN), o modificado o anulado por una nota de crédito o débito. Pero exige la «autenticación automática» con un **certificado digital**: Eventia tendría que guardar el certificado y su clave en el servidor. | Al partir, no: Eventia sigue sin ver el certificado. Primero se le pregunta a soporte de facturacion.cl si `ConsultarEstado` entrega el estado del SII. Guardar el certificado en Eventia lo decide Felipe (son sus claves). |

## 5. Cómo funciona en Eventia

### 5.1 Pantallas

**Boletas (recepción)**
- Es una sección nueva del menú, para recepción en adelante.
- El formulario es corto:
  - qué se cobra (cabaña o servicio del tarifario);
  - cuántas noches o unidades;
  - el valor;
  - el correo del huésped, opcional.
- Después viene la vista previa y el botón «Emitir boleta». Al final queda
  el PDF para imprimir o descargar.
- No pasa por un requerimiento.

**Ficha del cliente**
- Tiene una sección nueva, **«Datos de facturación»**: RUT (con dígito
  verificador), razón social, giro, dirección, comuna, ciudad y correos.

**Ficha del evento** (`/negocio/:id`)
- Bloque **«Órdenes de compra»**: N°, fecha, descripción, monto y el PDF si
  lo hay. Con un N° de Mercado Público se llena solo y propone los datos de
  facturación del comprador.
- Botón **«Emitir factura»**:
  - se elige la OC y el %, o el % del total si no hay OC;
  - la vista previa muestra lo ya facturado de esa OC;
  - al emitir, el PDF queda en Documentos → Facturas.
- ~~La casilla `requires_invoice` («pide factura») vuelve a tener uso: si está
  marcada y faltan los datos de facturación, la ficha lo avisa.~~ Nunca se
  construyó: la casilla se retiró el 07-12-2026 (§9.67) y «¿está facturado?»
  sale de «Por facturar».

**Facturación (administrador)**
- Es la lista de todo lo emitido: boletas, facturas y notas de crédito.
- Tiene filtros, el PDF y el estado de cada documento, y el botón «Anular
  con nota de crédito».

### 5.2 La base de datos

Va en una migración, en las dos bases. El número se toma al construir:
el siguiente libre ese día, avisando a las sesiones de Oportunidades.
La 166 estaba reservada, pero el 27-10 Oportunidades la usó para la
decisión 97 (`por_que` en `oportunidad_generacion`), y se la dejamos.

**`razones_sociales`** (tabla nueva, 04-11; §9.12): a quién se le factura,
VARIAS por cliente, cada una con:
- `rut`;
- `razon_social`;
- `giro`;
- `direccion`;
- `comuna`;
- `ciudad`;
- `correo_facturacion`;
- `referencias_exigidas`, las que pide en su factura.

`clients.address` es un dato muerto y no se reusa.

**`ordenes_de_compra`** (tabla nueva) guarda:
- la empresa y la cotización;
- el N°, la fecha y la descripción;
- a nombre de quién viene (RUT y razón social, como los imprime la OC);
- el monto con IVA;
- el origen (manual o Mercado Público);
- el PDF (opcional);
- quién la creó y cuándo.

**`documentos_tributarios`** (tabla nueva) guarda:
- la empresa;
- el tipo (39, 41, 33, 34 o 61);
- el folio y la fecha;
- el estado: emitido, por confirmar o error;
- los datos del receptor tal como se mandaron al emitir;
- el neto, el IVA, el exento y el total;
- la cotización, y la OC con su %, si los hay;
- el documento que anula, si es nota de crédito;
- el archivo enviado y la respuesta, para auditoría;
- el PDF;
- quién lo emitió.

Es único por empresa, tipo y folio.

Todo lleva `company_id` y las mismas reglas de aislamiento que el resto
(mapa 22).

### 5.3 El motor (módulo `facturacion`)

**La conexión.** `FacturacionClCliente` usa el servicio SOAP: `Procesar`,
`ObtenerPdf`, `ConsultarCAF` y `Online`. Si se puede, sin librerías nuevas:
el sobre SOAP es corto.

**Los armadores.** Son funciones **puras** y llevan pruebas:
- uno para la boleta;
- uno para la factura, con la referencia 801 de la OC, y HES si se pide;
- uno para la nota de crédito.

Todos limpian los ";", cortan los textos, calculan el neto y el IVA y
validan el RUT. En las observaciones del documento ponen el N° de la
cotización y la fecha del evento.

**Las rutas**
- vista previa y emisión de boleta, de factura y de nota de crédito;
- la lista de documentos y el PDF de cada uno;
- las OC de una cotización: crear, editar y leer desde Mercado Público.

**Los candados**
- confirmación explícita antes de emitir;
- un solo envío a la vez por cotización y por OC;
- nunca pasar del 100% de una OC;
- nunca reintentar `Procesar` solo.

**Las credenciales.** Van en variables de Railway, que carga Felipe:
- `FACTURACIONCL_USUARIO`;
- `FACTURACIONCL_RUT`;
- `FACTURACIONCL_CLAVE`;
- `FACTURACIONCL_AMBIENTE` (prueba o producción);
- `FACTURACIONCL_EMPRESA` (sumada el 05-11): el N° de la empresa de
  Eventia dueña de esas credenciales, la 1 para Valle del Sol. Ninguna otra
  empresa emite con ellas (§9.18).

Por ahora hay una sola empresa: Valle del Sol. El laboratorio usa **solo**
las credenciales de prueba; las de producción van solo en el motor de
producción.

**La OC de Mercado Público.** Se reusan `bajarOrdenDeCompra` y
`leerOrdenDeCompra` (`api-rest/src/oportunidades/oferente/orden-de-compra.ts`).
Se amplían para que lean también los «Datos de Pago y Facturación» (razón
social, RUT, dirección de facturación y comuna) y las líneas de la OC. El
giro no viene en la OC.

**Lo que no hace**
- No manda correos: eso lo hace facturacion.cl.
- No lleva contabilidad.
- No reemplaza la plataforma web.

## 6. Pasos (sprints cortos) — reemplazados por el §9.9

**Paso 0. Conexión con el ambiente de pruebas, sin pantallas.**
- Qué se hace: `Online`, `ConsultarCAF`, una boleta y una factura de prueba.
  Se mide:
  - los acentos y la ñ (L9);
  - el folio 0 en facturas (L2);
  - los tiempos;
  - el PDF (L10).
- Qué entrega: una tabla con lo medido.
- Qué necesita:
  - el Servicio de Integración pagado;
  - el certificado digital y los folios de boleta cargados en
    facturacion.cl (§2);
  - las credenciales de prueba cargadas en Railway, en el motor del
    laboratorio.

**Paso 1. Boletas desde recepción, en el laboratorio.**
- Incluye el tarifario si D3 dice que sí, y una prueba de punta a punta en
  el ambiente de pruebas.
- Necesita D3 y D5.

**Paso 2. Facturas con OC.**
- Datos de facturación, órdenes de compra y «Emitir factura» con el 801 y
  el %.
- Incluye la lectura de las OC de Mercado Público.
- Necesita D4 y D8.

**Paso 3. Lista y anulaciones.**
- La lista de Facturación y las notas de crédito para anular.
- La boleta de eventos de particulares.
- Necesita D6.

**Paso 4. Paso a producción.**
- Se aprieta «Solicitar» en facturacion.cl.
- Felipe pega las credenciales productivas en Railway.
- La primera boleta real se emite mirándola juntos.
- Necesita la certificación lista.

**Después, si hace falta**
- la cuadratura automática con `ConsultaLibroVentas` (se paga aparte);
- recibir las facturas de proveedores con el servicio web de compras (se
  paga aparte);
- que otras empresas de Eventia facturen con sus propias credenciales.

## 7. Mapas del atlas que cambian al construir

- 00: el índice.
- 02: la ficha del evento.
- 09: clientes.
- 15: secciones y cargos.
- 18: base de datos.
- 19: las variables de Railway.
- 20: la conexión nueva y su riesgo.
- 22: el aislamiento de las tablas nuevas.
- 24: el lector de OC que se reusa.

## 8. Fuentes

- La respuesta de soporte de facturacion.cl a felipe@ (OT cerrada,
  26-10-2026).
- El manual de integración: https://www.facturacion.cl/manualintegracion/
  Se leyeron la API REST, el servicio web, el TXT de factura y el de boleta,
  el XML, la ficha técnica, las credenciales y DTEPlanoWS.
- La definición del servicio web en vivo:
  https://wss.facturacion.cl/WSDS/wsplano.asmx?wsdl (26-10-2026). Además de
  los métodos del manual, trae `ConsultarCAF`, `ConsultarEstado`,
  `ProcesarWSMasivo`, `AltNum`, `RegIP` y `getIP`.
- El manual del SII para consultar el estado de un DTE (`QueryEstDte`,
  versión 1.10 de 22-12-2010):
  https://www.sii.cl/servicios_online/docs/estado_dte.pdf (leído el
  27-10-2026). Exige la autenticación automática con certificado digital.
- Las referencias: `TipoDTERef` 801 = orden de compra y HES = hoja de
  entrada; `CodigoRef` 0 para las referencias informativas.

## 9. Plan v2 (04-11-2026): la factura con IA, la nota de pedido, las boletas por cabaña y la anulación

> Lo de los §2 a §5 sigue valiendo, salvo donde esta sección lo cambia. Las
> maquetas se mostraron en el chat el 04-11: la factura armada por BelIA
> con la pregunta de la nota de pedido, la vista previa, las boletas por
> cabaña y la lista con las anulaciones en cadena.

### 9.1 Lo que pidió Felipe (04-11)

- *"cuando meto facturación, me debe generar automáticamente con IA la
  factura. En caso de que exista una orden de compra cargada, debe tomar el
  archivo de la orden de compra y poner el detalle (…), el total (…) de la
  orden de compra y referenciar la factura (…) con la orden de compra"*.
- *"Existen algunos casos como CCU que piden, además del número de orden de
  compra, la nota de pedido, y eso no siempre está en la orden de compra
  (…) hay que hacer alguna pregunta"*.
- *"la recepcionista debería poder ver el módulo de facturación para poder
  hacer la emisión de boletas (…) de las cabañas (…) que yo le pueda
  colocar como el total y que ella coloque la facturación por cabaña"*.
- *"El resto lo vemos nosotros desde el evento. Debe ser algún botón de un
  evento ya realizado o previo a realizar"*.
- *"dejar al tiro resuelto el circuito para (…) anular las facturas con
  notas de crédito y anular las notas de crédito con notas de débito"*.
- *"Si se van al SII, entonces ahí solamente debes tener como resultado de
  facturación.cl"*: **la D9 queda cerrada** (§4).
- *"Cuando una factura se anule, debería quedar anulada y también debería
  quedar como vinculada a su crédito, cosa de poder ver cuál va con cuál en
  caso de algún reporte"*.
- *"sería bueno quizás que fuéramos desarrollando, avanzando esto, y luego
  lo montamos"*.

### 9.2 La factura la arma BelIA, desde el evento

> Desde el 05-11 la pestaña es «Emitir DTE» (§9.20): la factura o la
> boleta, con sus líneas (descripción, personas y precio con IVA). BelIA
> lee sola las OC de Documentos al abrirla, y el % del evento dejó de ser
> una casilla: el monto lo dan las líneas. Lo demás de esta sección sigue
> valiendo para la factura.

**Dónde y quién.** En la pestaña «Facturación» de la ficha del evento, con
el evento aceptado (antes de hacerse) o ya realizado. La emite el
administrador (D5).

**Lo que hace BelIA** (una sola IA, doc 20 §15):
1. Lee la cotización, los datos de facturación del cliente y las órdenes de
   compra de Documentos (`ordenes_compra`). La lectura del PDF es la que ya
   usa Oportunidades para los respaldos de Post-venta
   (`oportunidades/oferente/respaldos-de-post-venta.ts` y
   `EventiaRepository.documentosDeExperiencia`).
2. Arma el borrador:
   - **con OC:** el detalle es el de la OC; el neto, el IVA y el total son
     los de la OC; va la referencia 801 con su N° y su fecha;
   - **sin OC:** el detalle sale de la cotización («Servicio de [tipo] del
     [fecha], [N] personas, según cotización N° X»), por el % del total
     que se elija (D4).
3. Pregunta lo que falta: una referencia que el cliente exige y no está en
   la OC (CCU: la nota de pedido, 802), o un dato de facturación (el giro,
   la comuna). Lo que se responde queda guardado: la próxima vez ya sabe
   que CCU pide nota de pedido.
4. Muestra la vista previa igual al PDF, con lo ya facturado de esa OC y los
   avisos (la OC no calza con la cotización, la OC ya está al 100 %…).

**Lo que BelIA no hace:** emitir sola, poner montos que no salgan de la OC o
de la cotización, ni inventar un N° de referencia. Cada dato dice de dónde
salió: la OC, la ficha del cliente o la persona.

**Al emitir:**
- el folio y el PDF en Documentos → Facturas;
- la nota de BelIA en la bitácora («A pedido de Felipe Vargas: emitió la
  factura N° 1235 por $5.355.000, OC 4500918822»);
- el estado que devuelve facturacion.cl.

### 9.3 Las referencias (formato DTE del SII, versión 2.2)

| Código | Qué es | Cuándo |
|---|---|---|
| 801 | Orden de compra | Siempre que haya OC (también la de Mercado Público) |
| 802 | Nota de pedido | Si el cliente la pide (CCU) |
| 803 | Contrato | Si el cliente factura contra un contrato |
| HES | Hoja de entrada de servicio | Si el cliente la pide. Es un código propio: el SII no lo valida |
| 805 y 806 | Proceso y ficha ChileCompra | Opcionales en compras públicas |
| 33, 61 y 56 | Factura, nota de crédito y nota de débito | En las notas del circuito de anulación (§9.5) |

- Caben hasta 40 referencias por documento. El N° de la referencia admite
  hasta 18 letras o números, y la razón hasta 90.
- **Lo que pide cada cliente** queda en su ficha («Referencias que pide»).
  Si al facturar falta una, BelIA la pregunta.

### 9.4 Recepción: las boletas de las cabañas

- Sección «Boletas» en el menú, de recepción hacia arriba (D5). Recepción no
  ve las facturas ni los montos de los eventos: solo lo que tiene que
  boletear.
- **Por boletear.** El administrador deja un cobro con su total, desde el
  evento (el alojamiento de una delegación) o suelto. Recepción lo reparte
  por cabaña, con el correo del huésped si lo da, y emite una boleta por
  cabaña. Eventia no deja emitir si lo repartido no suma el total.
- **Boleta suelta.** La cabaña y las noches, con el valor del tarifario
  (D3). Escribir un monto a mano es solo del administrador (las reglas de
  la casa: los precios nunca a dedo).
- **La boleta:** tipo 39, con IVA incluido y sin referencias (L13). Lleva el
  RUT 66666666-6 si el huésped no da el suyo. Si va su correo,
  facturacion.cl se la manda sola.
- Desde agosto de 2022 el SII no pide el resumen diario de boletas (L18):
  «Emitidas hoy» es solo control de la casa.

### 9.5 El circuito de anulación

Nada se borra (L6). Cada nota referencia **un solo** documento y queda
amarrada a él en Eventia.

| Para | Se emite | Código de referencia | Monto |
|---|---|---|---|
| Anular una factura completa | Nota de crédito (61) | 1: anula | El total de la factura |
| Rebajar una parte (devolución, menos personas) | Nota de crédito | 3: corrige montos | Lo que se rebaja |
| Corregir un texto (el giro, la dirección) | Nota de crédito | 2: corrige texto | $0 |
| Anular una nota de crédito | Nota de débito (56) | 1: anula | El de la nota de crédito |
| Anular una nota de débito | Nota de crédito | 1: anula | El de la nota de débito |
| Devolver una boleta | Nota de crédito que referencia la boleta (39) | 1: anula, entera (el SII no deja rebajar una boleta; §9.66) | El total de la boleta, con IVA (MntBruto) |

**Los plazos del SII**
- Para anular un error propio: el mismo mes o el siguiente (Res. Ex. 45 de
  2003). Después, el débito ya pagado solo se recupera con una petición
  administrativa (formulario 2117).
- Para rebajar por devolución o por término del contrato: hasta 6 meses
  (Ley 21.398, arts. 21 y 70 de la Ley del IVA). Después, la nota sale
  «sin derecho a rebajar el débito» (`IndNoRebaja` = 1).
- Eventia muestra el plazo en el botón y avisa antes de que venza.

**Cómo queda en Eventia**
- Cada documento guarda cuál modifica (`modifica_id`) y con qué código.
- El estado sale de la cadena:
  - una factura queda vigente, rebajada (con lo que le queda), corregida o
    **anulada por la NC N° …**;
  - una nota de crédito queda vigente o **anulada por la ND N° …**.
- La lista de Facturación muestra la cadena (factura → NC → ND). El reporte
  la exporta con dos columnas: el documento y el que lo anuló o rebajó.
- Una nota nunca pasa del saldo de lo que modifica: las notas de crédito de
  una factura no suman más que su total.
- Si un evento se anula con reembolso (Post-Venta), la ficha propone la nota
  de crédito de su factura.

### 9.6 Lo que hacen los facturadores grandes, y lo que toma Eventia

| Práctica | Dónde se ve | En Eventia |
|---|---|---|
| Borrador y vista previa igual al PDF antes de emitir | Bsale, Nubox, Defontana | Sí |
| Una clave única por emisión, para que un reintento no duplique | Bsale (`salesId`) | Sí: una por borrador. Si se corta, «por confirmar» (L5) |
| Referencias como lista, con el código del SII | Bsale (`references` con `codeSii` 801) | Sí (§9.3) |
| El documento llega solo al correo del cliente | Bsale (`sendEmail`), facturacion.cl | Sí: lo manda facturacion.cl (L11) |
| El estado ante el SII de cada documento | Bsale (`informedSii` y `responseMsgSii`) | Solo lo que diga facturacion.cl (D9 cerrada) |
| Nunca se borra: se anula con nota de crédito, y la de crédito con una de débito | SII, Nubox, LibreDTE | Sí (§9.5) |
| Facturación parcial contra la OC, con el saldo a la vista | Defontana, Bsale | Sí: % por OC, nunca más del 100 % |
| Datos del cliente validados (RUT con dígito verificador) | Todos | Sí |
| Aviso de folios por agotarse | Facto, Bsale | Sí, en la lista |
| Lectura de la OC con IA, con confirmación | Lo nuevo | Sí: cada dato con su origen, y la persona confirma |

### 9.7 Limitaciones nuevas

| # | Limitación | Cómo se maneja |
|---|---|---|
| L16 | El manual REST sigue en la versión 1.0 de julio de 2026 (releído el 04-11): no documenta referencias ni notas, y el archivo sigue yendo en un GET (L1). | Se sigue con el SOAP. |
| L17 | Una OC que trae solo el total con IVA puede no cuadrar al peso con el neto más el IVA (L8). | Se usan el neto y el IVA de la misma OC. Si no los trae, se calculan y se avisa si queda $1 de diferencia. |
| L18 | El SII eliminó el resumen diario de boletas desde el 01-08-2022 (Res. Ex. 53 de 2022). | No hay nada que mandar; el cierre del día es solo control interno. |
| L19 | La IA puede leer mal un N° o un monto de una OC escaneada. | Nunca emite sola. Cada dato muestra su origen, y los montos tienen que cuadrar con los totales de la misma OC. |
| L20 | Los plazos del SII para anular y rebajar (§9.5). | Eventia muestra el plazo y avisa antes. |
| L21 | No se sabe si facturacion.cl acepta por el TXT la nota de crédito de una boleta, ni la nota de débito que anula una nota de crédito. | **Resuelta.** La ND que anula una NC, aceptada el 06-11 (§9.18). La NC que anula una boleta, aceptada el 03-12-2026 en el ambiente de prueba (NC N° 9.999.975.055 de la boleta N° 9.300.014.175, §9.66): solo anula, con las líneas con IVA y a nombre del cliente con RUT o, si no, de la empresa. |
| L22 | En la boleta, el manual pide el neto y el IVA solo cuando las líneas van en neto. Las de la casa van con IVA (IndMntNeto 0). | El armador los deja vacíos y la vista previa muestra el desglose. Se confirma en el paso 0. |
| L23 | Las páginas del manual vienen en latin-1 aunque dicen UTF-8: el archivo seguramente también va en latin-1 (L9). | El armador entrega el texto; la codificación la pone la conexión y se prueba en el paso 0 con «Cabaña» y «Quillón». **05-11:** el manual del XML pide ISO-8859-1 (latin-1); la conexión manda el TXT igual, y lo que no cabe en latin-1 (un emoji, otro alfabeto) se quita con aviso en la vista previa. Se confirma en el paso 0. |
| L24 | El manual no dice si el código de la línea puede ir vacío. | Sin código va «SERV». Se confirma en el paso 0. |
| L25 | La fórmula del manual para lo exento es ambigua (el valor de la línea suma el exento). | La factura exenta (34), la boleta exenta (41) y las líneas exentas no se arman todavía. Se prueban en el paso 0. |
| L26 | El manual del TXT no nombra `IndNoRebaja` (la nota que rebaja después de los 6 meses sale sin derecho a rebajar el débito). | La nota se emite igual y la vista previa lo avisa. Se confirma en el paso 0. |

### 9.8 Decisiones nuevas (tomadas por Felipe el 04-11)

| # | Pregunta | Decisión de Felipe |
|---|---|---|
| E1 | Con OC, ¿la factura va siempre por el total de la OC, aunque la cotización diga otra cosa? | *"si siempre por el total"*. La vista previa avisa la diferencia con la cotización. |
| E2 | ¿Qué referencias pide cada cliente? | Se aprenden al facturar: la primera vez se pregunta y queda en la ficha (CCU: la OC y la nota de pedido). |
| E3 | Boletas de cabañas: ¿el administrador deja el total y recepción solo lo reparte? | *"debe ser editable"*: el total y lo de cada cabaña se pueden cambiar en la pantalla, y queda anotado quién cambió qué. |
| E4 | ¿Se puede facturar antes del evento, o por otro monto? | *"si un % pero debe quedar el registro (…) también puede ser que se facture un monto diferente al evento y eso no debería ser una limitante, debe mandar la OC, y finalmente ser editable a mano, Belia arma todo y luego se confirma a mano"*. Se factura por un % o por un monto, sin tope contra el total del evento. Si hay OC, manda la OC. Todo es editable a mano antes de emitir, y queda el registro de lo facturado contra el evento y contra la OC. Desde el 05-11 (§9.20), el monto lo dan las líneas del DTE (cantidad por precio con IVA), editables a mano; el % y «un monto» dejaron de ser casillas, y el % de la OC o del evento queda calculado en el documento |
| E5 | ¿Quién anula? | *"solo el administrador"*: las notas de crédito y de débito. |

Felipe cerró con *"si avanza así"*: se parte con el paso 1 del §9.9.

### 9.9 Pasos v2 (sprints cortos)

Felipe: *"que fuéramos desarrollando, avanzando esto, y luego lo
montamos"*. Los pasos 1 a 4 se construyen en el laboratorio con
facturacion.cl **simulado**: responde como dice el manual y no emite nada.
La conexión de verdad es el paso 5.

| Paso | Qué | Necesita |
|---|---|---|
| 1 | **1a, en el laboratorio desde el 04-11** (migración 184): «Datos de facturación» y «Referencias que pide» en la ficha del cliente, y las tablas. **1b, pendiente:** los armadores y el simulado. Los datos: «Datos de facturación» y «Referencias que pide» en la ficha del cliente; las tablas de OC y de documentos tributarios, con su cadena (`modifica_id`); los armadores puros del TXT (factura con referencias, boleta, nota de crédito y de débito) con sus pruebas; y facturacion.cl simulado. | Nada de afuera. |
| 2 | La factura con BelIA en el evento: la lectura de la OC, las preguntas, la vista previa y «Emitir» (simulado). En tres tramos: **2a** las OC del evento a mano (hecho el 04-11, §9.14); **2b** BelIA lee el PDF de la OC y llena sus datos para confirmarlos (hecho el 04-11, §9.14); **2c** la factura armada, la vista previa y «Emitir» (hecho el 04-11, §9.15). | E1, E2 y E4. |
| 3 | Las boletas de recepción: el cobro por boletear repartido por cabaña y la boleta suelta con el tarifario. En dos tramos: **3a** «Por boletear» con el reparto por cabaña y «Emitidas hoy» (hecho el 05-11, §9.16); **3b** la boleta suelta y el tarifario (hecho el 05-11, §9.16). | D3 (decidida el 04-11) y E3. |
| 4 | La lista de Facturación, la cadena y el circuito de anulación (notas de crédito y de débito), con los plazos y el reporte (hecho el 05-11, §9.17). | E5. |
| 5 | La conexión de verdad: el paso 0 del §6 (el ambiente de pruebas de facturacion.cl) y la certificación. Con el «a producción», las credenciales productivas y la primera boleta y factura reales, mirándolas juntos. **5a, hecho el 05-11 (§9.18):** la conexión por SOAP, dormida hasta las credenciales, con «Probar la conexión» y los candados de los ambientes. | El Servicio de Integración pagado (D2); el certificado y los folios de boleta cargados en facturacion.cl; las credenciales en Railway (las carga Felipe). |

### 9.10 El desafío: integrarse bien a facturacion.cl

Felipe, 04-11: *"nosotros facturamos a través de facturación.cl (…) ellos
resuelven con el servicio (…) internos. Nuestra dificultad o nuestro
desafío tecnológico es integrarnos bien a la API de facturación.cl y qué
cosas podemos hacer nosotros a nivel de interfaz y de usabilidad con las
limitaciones que tiene esta API"*.

Eventia habla **solo** con facturacion.cl, y facturacion.cl firma, numera y
se entiende con el SII. Cada límite de su API tiene su respuesta en la
pantalla:

| Lo que la API no da | Lo que hace la pantalla de Eventia |
|---|---|
| Ni borrador ni vista previa: `Procesar` emite al tiro (L6) | La vista previa se arma en Eventia, igual al PDF, y nada sale sin «Emitir» |
| El folio de la factura hay que saberlo antes, y choca si alguien emite en la web (L2, L3) | Eventia pide el folio justo antes de emitir. Si choca, prueba una sola vez más y avisa |
| Si la conexión se corta, no se sabe si salió (L5) | Queda «por confirmar» con el botón «Comprobar»: Eventia mira si el folio avanzó y trae ese documento para compararlo. Nunca reintenta solo |
| No dice si el SII lo aceptó (L4) | La pantalla dice «Emitida por facturacion.cl», nunca «aceptada por el SII» (D9 cerrada) |
| No se puede borrar (L6) | El circuito de anulación del §9.5, con la cadena y los plazos a la vista |
| El PDF sale después y su enlace es público (L10) | Eventia trae su propia copia y la vuelve a pedir sola si todavía no está; mientras, dice «PDF en camino» |
| Si va un correo, facturacion.cl lo manda solo (L11) | Antes de emitir, la vista previa dice a qué correo llegará. En el laboratorio va vacío |
| Textos con tope y sin «;» (L7) | Los campos se limpian y se cortan con su contador, y la vista previa muestra cómo quedan |
| Montos enteros; el IVA se calcula desde el neto (L8, L17) | Neto, IVA y total cuadrados en pantalla, y aviso si queda $1 de diferencia |
| Sin topes de uso documentados (L14) | Un documento a la vez: el botón queda en «Emitiendo…» hasta la respuesta |
| La boleta no lleva referencias (L13) | Si hay OC, Eventia ofrece factura, no boleta |
| El ambiente de pruebas es otro (§2) | En el laboratorio, un letrero «Modo prueba» en todo Facturación |

Lo que suma Eventia sobre la plataforma web de facturacion.cl: el borrador
armado por BelIA desde la OC, las referencias que pide cada cliente, todo
amarrado al evento y a sus pagos, la cadena de anulaciones para los
reportes, y la pantalla corta de recepción.

### 9.12 Un cliente, varios RUT (Felipe, 04-11, en la tarde)

Felipe: *"si tenemos OC cargada los datos de facturación Belia los debería
extraer directo de ahí, si no preguntarlos antes de facturar y luego
guardarlos (…) es posible como en CCU que algunas facturas sean a un rut y
otras a otro (…) ve el caso santo tomas tiene 3 OC a 2 rut por 1 evento"*.

**El caso, medido en producción el 04-11 (evento #481, solo lectura).** En
Eventia es un solo cliente, «Instituto Profesional Santo Tomás»:

| OC | La emite | RUT | Factura |
|---|---|---|---|
| 1 de 3 (menú) | Corporación Centro de Formación Técnica Santo Tomás | 65.175.242-6 | N° 375, con la dirección de Talca y no la impresa en la OC |
| 2 de 3 (carro de palomitas) | La misma corporación del CFT | 65.175.242-6 | Sin factura todavía |
| 3 de 3 (menú) | Corporación Instituto Profesional Santo Tomás | 65.175.239-6 | N° 374 |

- Las dos facturas van por menos que su OC (E4) y con el giro «EDUCACION»:
  el de la OC («853202-ENSEÑANZA SUPERIOR EN CENTROS DE FORMACION
  TECNICA») pasa de los 40 caracteres.
- El evento trae el «Instructivo para facturar» de Santo Tomás: la
  referencia 801 lleva **solo el N° de la OC**, sin texto agregado, con la
  fecha de la OC.

**Lo que cambia (decidido el 04-11; Felipe: *"si vamos avancemos"*):**
- Un cliente tiene una **lista de razones sociales**: RUT, razón social,
  giro, dirección, comuna, ciudad, correos y referencias que pide. Reemplaza
  al juego único de datos del paso 1a. La tarjeta «Datos de facturación» de
  la ficha muestra la lista.
- Cada OC guarda a nombre de quién viene (el RUT y la razón social leídos de
  la OC). La factura de esa OC va a ese RUT.
- **Con OC:** BelIA saca los datos de la OC. Si ese RUT ya está en la lista
  del cliente, usa lo guardado: lo confirmado manda sobre lo impreso en la
  OC (la dirección de Talca de la N° 375). Si no está, propone lo de la OC,
  la persona lo confirma y al emitir queda guardado.
- **Sin OC:** con una sola razón social, va esa; con varias, BelIA pregunta
  a cuál; sin ninguna, pregunta los datos antes de facturar y los guarda.
- La migración 184 se rehízo antes de producción, con `razones_sociales`.
  En el laboratorio, la `184b` (solo laboratorio) mudó los datos de prueba
  de CCU a la lista y quitó las columnas de la primera versión: no se perdió
  nada.

### 9.13 Lo que quedó del paso 1b (04-11)

En `api-rest/src/facturacion/`, sin rutas ni pantallas todavía:

| Pieza | Qué hace |
|---|---|
| `archivo/factura.ts` | Arma el archivo de la factura (33), con sus referencias (801, 802, 803, 805, 806, HES), y de las notas de crédito (61) y de débito (56). Revisa lo que pide el SII: en la factura, la razón social, el giro, la dirección y la comuna; toda nota modifica UN documento y dice cómo (1, 2 o 3); la que anula o corrige un texto lleva una sola referencia; la que corrige un texto va en $0; la de débito solo anula una nota de crédito. |
| `archivo/boleta.ts` | Arma la boleta (39): folio 0, «ventas y servicios», líneas con IVA, el RUT auxiliar 66666666-6 sin el del huésped y su correo si lo da. |
| `archivo/montos.ts` | El neto, el IVA y el total como el SII (L8): el IVA desde el neto y, para un total con IVA, el neto que más se acerca y cuánto se aleja. |
| `archivo/texto.ts` | Limpia los textos (sin «;» ni saltos), corta lo que no cabe y lo AVISA: la vista previa muestra cada corte. |
| `facturacion-cl/facturacion-cl.ts` | La interfaz con facturacion.cl: `enLinea`, `folioSiguiente`, `procesar` (nunca reintenta: si se corta, `EnvioSinRespuesta` = «por confirmar») y `obtenerPdf`. |
| `facturacion-cl/simulado.ts` | facturacion.cl simulado: revisa el archivo como el manual (campos, orden, totales), sigue la numeración de la base, rechaza el folio repetido con el mensaje de L3 y entrega un PDF que dice «SIMULADO». |

- Los armadores no leen la base ni llaman a nadie: reciben los datos ya
  confirmados y devuelven el archivo con sus avisos, o la lista de lo que
  falta.
- Las pruebas usan la factura N° 374 de Santo Tomás (neto $2.201.621, IVA
  $418.308, total $2.619.929), y todo lo armado pasa la revisión del
  simulado.

### 9.14 Lo que quedó del paso 2a (04-11)

- **La pestaña «Facturación» de la ficha del evento** (`/post-venta/:id`,
  `FacturacionTab.tsx`), entre Documentos y Servicios. La ven operaciones y
  el administrador, y solo la empresa con el módulo propio `facturacion`
  (migración 184, la empresa 1): sin él ni se nombra.
- **Las órdenes de compra del evento**: el N° (hasta 18), la fecha, a nombre
  de quién viene (una de las razones sociales del cliente, u otra con su
  RUT), el total con IVA, el neto y el IVA si la OC los trae, el detalle y
  su PDF de Documentos. Agregar, editar y quitar.
- **Las rutas**: `GET`, `POST`, `PATCH` y `DELETE
  /quotations/:id/ordenes-de-compra` (`api-rest/src/facturacion/`). Revisan
  que la cotización sea de la empresa, que el PDF sea de los documentos del
  mismo evento y que la fecha exista. La misma OC dos veces en un evento, o
  quitar una con documentos tributarios, responde 409 con palabras.
- **«✨ Leer con BelIA» (paso 2b).** Arriba de la lista, los PDF de órdenes
  de compra de Documentos que todavía no son una OC. BelIA (Haiku, unos
  US$0,002 por documento, como los respaldos de Oportunidades) lee el PDF
  con una estructura fija y llena el formulario: el N°, la fecha, el
  comprador (su RUT y razón social, nunca los de la propia empresa), los
  montos y el detalle. Arriba del formulario, en ámbar, los avisos (un RUT
  que no es válido, un neto con IVA que no cuadra con el total, un N° de
  más de 18, la OC ya cargada) y lo que dice la OC del comprador (giro,
  dirección, comuna) y de otras referencias (la nota de pedido). Nada se
  guarda solo: la persona revisa y guarda (L19), y la OC queda con origen
  «pdf». La ruta: `POST /quotations/:id/ordenes-de-compra/leer`.
- **El detalle es solo la descripción** (Felipe, 08-11: *"en descripción
  puso más del texto que trae la descripción de la OC"*). Se pedía «qué se
  compra, en una o dos frases», y BelIA juntaba la descripción con las
  otras columnas: «ALMUERZO QUILLÓN SINDICATOS, 1,000 SRV, fecha de
  entrega 26.10.2026.» en la #554, y lo mismo en las 8 OC leídas en
  producción. La factura copia ese texto tal cual. Desde el 08-11 se pide
  solo el texto de la descripción de cada línea (en Mercado Público, el
  producto y la especificación del comprador), sin cantidad, unidad,
  precio, fecha ni lugar de entrega, nombre de la orden, notas ni
  referencias a otros documentos; varias líneas, separadas por « · ».
  Lo cubre `leer-orden-de-compra.spec.ts`. Probado en el laboratorio con
  tres OC de verdad (la #423, la #384 y la #473, sin guardar). **En
  producción desde el 08-11-2026** (PR #318, solo el motor). Las 8 ya
  leídas se corrigen con la misma regla, con el OK de Felipe sobre cómo
  quedan.

### 9.15 Lo que quedó del paso 2c (04-11, en la noche)

**En la pantalla** (pestaña «Facturación», como las maquetas del 04-11):
- **«Facturar»** en cada OC, y **«Facturar sin OC»** (un % o un monto del
  evento, D4 y E4). Abre el **borrador de BelIA**: de dónde leyó (el PDF de
  la OC, la cotización, la ficha del cliente), el total de la OC con lo ya
  facturado y el % de esta factura, el receptor, el detalle, el neto y el
  IVA, y las referencias.
- **Lo que falta se pregunta en ámbar**, ahí mismo: la referencia que pide el
  receptor y no viene en la OC (CCU: la nota de pedido, con su N° y su
  fecha, y «Pedírmela siempre en las facturas de CCU»); el giro, la
  dirección o la comuna de un RUT nuevo; a cuál razón social va si no hay
  OC y el cliente tiene varias. El aviso «Falta N datos» se va cuando está
  todo.
- **«Editar a mano»** abre todo (E4): el receptor con sus contadores, el
  detalle (la glosa de 80 y la descripción larga de 1.000), el monto (un %
  o un monto con IVA) y las referencias (agregar, quitar y «siempre»).
- **«Ver cómo sale»** muestra la factura tal como saldrá: el emisor, el N°
  que sigue, el receptor, el detalle, las referencias, la observación
  (cotización y fecha del evento) y los totales, con «Emitir factura» solo
  para el administrador (D5).
- **«Documentos emitidos»** abajo, con el PDF. Arriba, el letrero «Modo
  simulado» mientras no esté la conexión de verdad (§9.10).

**En el motor** (`api-rest/src/facturacion/facturas/`):
- `borrador.ts` (puro): `armarBorrador` propone desde la OC y el evento, y
  `revisarFactura` revisa lo que falta, los largos de la factura (lo que se
  guarda en la ficha cabe entero), nunca más del 100 % de una OC (con $1 de
  redondeo), los avisos de E1 (las OC no suman lo de la cotización) y E4
  (lo facturado pasa el total del evento) y arma el archivo con
  `armarFactura`. La vista previa y la emisión pasan por la MISMA revisión.
- Las rutas: `GET /quotations/:id/facturas` (lo emitido y el ambiente),
  `POST …/borrador`, `POST …/revisar` y `POST …/emitir` (solo el
  administrador).
- **Emitir:** el registro en `enviando` (uno a la vez por evento), el folio
  que sigue, `procesar` sin reintentos (si se corta, «por confirmar», L5;
  si el folio ya existe, otro folio una sola vez, L3) y `emitido` con la
  respuesta. Después, sin tumbar la factura si algo falla: la copia del PDF
  en Documentos → Facturas, la razón social en la ficha (nueva, o completada
  con lo que le faltaba y las referencias «siempre») y la nota de BelIA en
  la bitácora («A pedido de …: emitió la factura N° … por $… a …, OC …»).
- `conexion.ts`: la conexión de cada empresa. En los pasos 1 a 4, siempre
  el simulado, siguiendo la numeración de la base en el ambiente
  `simulado`.

**Lo que se sumó a los pasos 2a y 2b:**
- La OC guarda **lo que BelIA leyó del comprador** (`comprador`: giro,
  dirección, comuna y ciudad; la 184 suma la columna, todavía no está en
  producción). La primera factura a un RUT nuevo lo propone.
- Medido en el laboratorio con la OC de Mercado Público de la Municipalidad
  de Quillón: la orden no trae «Dirección del demandante», pero sí
  «Dirección de envío factura». BelIA ahora toma esa cuando no hay otra
  (§5.3: «la dirección de facturación y comuna»). El giro no viene en las OC
  de Mercado Público: se pregunta.

**Queda para después:** «Comprobar» una factura por confirmar y volver a
pedir un PDF que no llegó (paso 4, con la lista de Facturación); que las
notas de crédito resten de lo facturado de la OC (paso 4).

### 9.16 El paso 3: las boletas de recepción (04-11 y 05-11)

**Lo que decidió Felipe (04-11, en la noche):**
- **D3:** *"tarifario aparte puede ser cabañas, ticket diario, otros"*. Un
  tarifario propio de las boletas (`tarifario_de_boletas`), fuera del
  catálogo del cotizador. Lo medido en producción ese día: el catálogo
  tiene el alojamiento **por persona** (temporada baja $18.000, media
  $22.000 y alta $28.000), las tinajas ($30.000 las 4 horas) y una «Cabaña
  3H 2B» desactivada; no hay tarifa por cabaña y noche.
- **La cabaña la escribe recepción** (*"Recepción la escribe"*): texto
  libre, sin una lista de las 14 cabañas.
  ⚠ **Sacada de la boleta suelta el 13-11-2026** (Felipe: *"eso está en
  Aloha quién se alojó… eliminémosla no más"*): «Nueva boleta» ya no
  tiene la sección «Huésped» ni el campo de la cabaña, y queda en «Qué se
  cobra» y «Pago y envío». La pantalla manda la cabaña vacía y el motor
  no cambia; las boletas ya emitidas tampoco.

**3a, hecho el 05-11** (migración 187; maqueta del 04-11):
- **En el evento** (pestaña Facturación): «Por boletear» con «Dejar para
  boletear» (solo el administrador: qué se cobra, hasta 55, y el total con
  IVA) y lo que va boleteado de cada cobro.
- **La sección «Boletas»** del menú, de recepción hacia arriba (D5) y solo
  con el módulo propio `facturacion` (sin él, el ítem sale con candado como
  Oportunidades). «Por boletear»: cada cobro con «Total puesto por …», lo
  boleteado y lo que falta, y sus cabañas (la cabaña hasta 22, el monto y
  el correo del huésped). Se guarda al salir de cada casilla. «Emitir N
  boletas» se prende solo cuando lo repartido suma el total, y pide
  confirmación. «Emitidas hoy»: las boletas del día y su total (L18).
- **E3:** el total y cada cabaña se cambian antes de emitir, y cada cambio
  queda en `cobros_por_boletear_cambios` con el antes, el después y quién
  («Ver cambios»). Lo que ya tiene boleta no se toca, el total no baja de
  lo boleteado y un cobro con boletas no se borra.
- **Una boleta por cabaña** (39, folio 0, con IVA, el RUT 66666666-6 y el
  correo del huésped si lo dio): la glosa es la cabaña y el cobro
  («Cabaña 8 · Delegación Vilcún · alojamiento 12 al 15-11»), que cabe
  entera en 80. Cada una con los candados de la factura: `enviando` antes
  de mandarla, la cabaña amarrada a su boleta ANTES de `procesar` (un corte
  no la emite dos veces), sin reintentos (si se corta, «por confirmar» y se
  detiene) y, si facturacion.cl la rechaza, la cabaña vuelve a quedar por
  emitir. El PDF va a Documentos → Facturas del evento.
- En el motor, `api-rest/src/facturacion/boletas/`, y la copia del PDF
  compartida con la factura en `facturas/copia-del-pdf.ts`.

**3b, hecho el 05-11:**
- **«Tarifario»** (pestaña de «Boletas», solo el administrador): cada ítem
  con su nombre (hasta 60, sale en la boleta), su precio con IVA y su unidad
  (noche, persona, día, hora o unidad), «Activo», editar y quitar. Una
  boleta guarda su propia copia de lo cobrado: cambiar o quitar un ítem no
  cambia ninguna boleta emitida. Parte vacío: los precios los pone Felipe.
- **«Boleta suelta»** (recepción hacia arriba): una o varias líneas del
  tarifario por su cantidad (la descripción larga dice «2 noches»), la
  cabaña que escribe recepción (va al comienzo de la descripción de cada
  línea, «Cabaña 4 · …»: el PDF de la boleta no imprime las observaciones,
  paso 0 del 06-11) y el
  correo del huésped si lo da. El total sale del tarifario; «Emitir boleta»
  pide confirmación. «Línea a mano» (qué se cobra y su monto) es solo del
  administrador: el motor la rechaza a los demás (D3, los precios nunca a
  dedo).
- La boleta suelta pasa por la misma emisión que las del reparto
  (`emitirBoleta`): `enviando`, sin reintentos, «por confirmar» si se corta
  y la copia del PDF, que sin evento va a `c<empresa>/documentos-tributarios/`.
  Sale también en «Emitidas hoy».
- Las rutas, en `api-rest/src/facturacion/boletas/`: `GET`, `POST`, `PATCH`
  y `DELETE /boletas/tarifario` y `POST /boletas/sueltas`.

### 9.17 El paso 4: la lista de Facturación y las notas (05-11)

Como la maqueta del 04-11 («la lista de Facturación muestra cada factura con
la nota de crédito que la anuló o rebajó, y la nota de débito que anuló a
esa nota, en cadena»). Solo el administrador (E5).

**La sección «Facturación»** del menú (`/facturacion`):
- Arriba, lo facturado del mes neto de notas de crédito, cuántos documentos
  (facturas, boletas y notas) y cuántos esperan «Comprobar». El mes se
  elige; los filtros son Todo, Facturas, Boletas y Notas.
- Cada documento con su estado en la cadena: la factura «Vigente»,
  «Rebajada: queda $…», «Corregida por NC …» o «Anulada por NC …»; la nota
  «Código 1 · 04-11» o «Anulada por ND …». Las notas van debajo de lo que
  modifican (factura → NC → ND). Una factura de la misma OC que reemplaza a
  una anulada dice «reemplaza a la …». Una nota anulada no cuenta: si la ND
  anula la NC, la factura vuelve a quedar entera (`notas/cadena.ts`).
- «Anular o rebajar…» en una factura abre el panel de la maqueta: «Anular
  completa» (NC por el total, código 1), «Rebajar un monto» (NC parcial,
  código 3, nunca más de lo que le queda) o «Corregir un texto» (NC en $0,
  código 2, con el receptor como debe decir). En una NC, «Anular…» la anula
  con una nota de débito; en una ND, con una de crédito. Cada nota lleva
  UNA referencia con su código y el motivo como razón (90). La ND le
  devuelve a la factura lo que la NC anuló o rebajó: si esa OC ya se volvió
  a facturar, no sale (nunca más del 100 %, §5.3); primero se anula la
  factura que la reemplazó (05-11, encontrado al probar).
- **Los plazos del SII** se ven en el panel: para anular o corregir, el mes
  de la factura o el siguiente; para rebajar, 6 meses. Si venció, «Ver cómo
  sale» lo avisa: la nota sale igual, pero el débito ya pagado solo se
  recupera con el formulario 2117, o la rebaja sale sin derecho a rebajar
  el débito.
- «Comprobar» (L5): lo que se cortó al mandarlo. Si en facturacion.cl el
  folio ya pasó el que se mandó (el del archivo; en la boleta, el que le
  tocaba, guardado al mandarla), salió con ese folio; si no, «No salió» y se
  puede emitir de nuevo (la cabaña de un cobro vuelve al reparto).
- «Pedir el PDF» si la copia no llegó (L10), y «Reporte (CSV)»: el mes con
  cada documento y su estado (el que lo anuló o rebajó), con `;` y acentos
  que Excel abre bien.

**Lo facturado ahora sigue la cadena:** cada factura vale lo que le queda.
Una OC con su factura anulada se puede volver a facturar, y el tope de la OC
cuenta las rebajas. También en la pestaña Facturación del evento: el motor
le entrega lo facturado de cada OC (`facturado_por_oc`, la misma cuenta del
candado) y el estado de cada documento en la cadena («Anulada por NC 1», y
en cada nota lo que hace). La pantalla no suma por su cuenta: la primera
versión lo hacía, y en la prueba del 05-11 la OC de CCU, con su factura
anulada, seguía «Facturado $1.428.000 de $1.428.000» y sin «Facturar».

**En el motor:** `api-rest/src/facturacion/notas/` (las rutas
`/facturacion/documentos`), y `facturas/emision.ts`: el recorrido de mandar
un documento con folio (`enviando`, sin reintentos, el folio repetido una
vez), que ahora comparten la factura y las notas.

**Probado en el laboratorio el 05-11 (madrugada), con CCU #408:** la NC 1
anuló la factura simulada N° 1 ($1.428.000) y lo facturado del mes bajó de
$2.313.000 a $885.000; la OC se volvió a facturar (factura N° 2, «reemplaza
a la Factura 1»); la ND para anular la NC 1 no salió («la OC volvería a
sumar $2.856.000 facturados de $1.428.000»); la NC 2 anuló la factura 2 y
entonces la ND 1 sí salió: la factura 1 volvió a quedar vigente y la NC 1
«Anulada por ND 1». Al final, la NC 3 rebajó $119.000 de la factura 1
(«Rebajada: queda $1.309.000») y la OC volvió a ofrecer «Facturar» por lo
que falta. Cada nota con su PDF en Documentos → Facturas y la nota de BelIA
en la bitácora. El reporte (CSV) sale con BOM y `;`; desde ese día la NC
resta también en el neto y el IVA, para que las columnas sumen en Excel.

**Lo que queda para el paso 0 (L21 resuelta el 03-12, §9.66):** que facturacion.cl
acepte por el TXT la nota de débito que anula una nota de crédito (en el
simulado ya se arma y se emite), la nota de crédito de una boleta (no se
ofrece todavía) e `IndNoRebaja` (L26, nueva: el manual del TXT no lo
nombra; la rebaja fuera de plazo solo se avisa). Los folios libres de cada
tipo (la maqueta los mostraba) llegan con `ConsultarCAF` en el paso 5: el
simulado no los tiene.

### 9.18 El paso 5: la conexión de verdad (05-11)

Felipe, 05-11: *"avancemos con el paso 5"*. Sin las credenciales no se
puede emitir nada de verdad, así que el paso 5 va en tramos: **5a** (hecho)
deja la conexión lista y dormida; **5b** es el paso 0 en el ambiente de
pruebas, apenas estén las credenciales; **5c** la certificación y el «a
producción».

**5a, hecho el 05-11** (en `api-rest/src/facturacion/facturacion-cl/`):

| Pieza | Qué hace |
|---|---|
| `soap.ts` | `FacturacionClSoap`, el SOAP `wsplano.asmx` sin librerías: `Online`, `ConsultarCAF` (el folio que sigue y los libres), `Procesar` (el TXT en latin-1 y en Base64, `formato` 1) y `ObtenerPdf` (en Base64, para la copia propia). Las credenciales van en Base64, como pide el manual, y nunca van a un error ni al registro. No se pide `IncluyeLink`: el enlace es público (L10). |
| `configuracion.ts` | Qué conexión usa cada motor, con las variables de Railway (§5.3). |
| `sin-conexion.ts` | La que no emite: producción sin credenciales, o credenciales en el motor que no es. Dice por qué, y nunca deja nada «por confirmar». |

**Los candados:**
- El laboratorio emite **solo** con las credenciales de prueba, y producción
  **solo** con las de producción. Producción se reconoce por `NODE_ENV` o
  por su base. Si el laboratorio pareciera producción, queda sin emitir: el
  error va hacia el lado seguro.
- Producción **nunca** usa el simulado: sin credenciales no emite y lo dice
  en un letrero rojo.
- Las credenciales son solo de la empresa de `FACTURACIONCL_EMPRESA`. En el
  laboratorio las demás empresas siguen simuladas; en producción, sin
  conexión.
- `Procesar` nunca se reintenta (L5). Un corte, una demora (60 segundos) o
  una falla del servidor de facturacion.cl dejan «por confirmar». Son un
  rechazo solo la falla `soap:Client` (no leyó el pedido) y un carácter
  fuera de latin-1 (no se mandó). Una respuesta que dice que sí pero no
  trae el folio también queda «por confirmar».
- **Cada documento en su ambiente.** «Comprobar», «Pedir el PDF» y las notas
  usan la conexión del ambiente donde salió el documento. A una factura
  simulada no se le emite una nota de prueba, y la lista ni lo ofrece. Lo
  facturado de una OC cuenta solo lo del ambiente donde se emite: una
  factura simulada no factura una OC de verdad.
- **L11:** en el ambiente de prueba el correo va vacío y la vista previa lo
  avisa. El laboratorio tiene los correos de clientes reales.
- **L23:** lo que no cabe en latin-1 se quita y se avisa (`texto.ts`). El
  conector tiene un último resguardo antes de mandar.

**En la pantalla:**
- El letrero de arriba (`LetreroDelAmbiente`, en Facturación, Boletas y la
  pestaña del evento) dice «Modo simulado», «Modo prueba» o, en rojo, «No
  se puede emitir: …».
- Lo emitido en prueba dice «(de prueba)», y su PDF en Documentos, «(prueba)».
- **«Probar la conexión»** en Facturación (`GET /facturacion/conexion`,
  solo el administrador, no emite nada) muestra:
  - si facturacion.cl responde desde el motor, en cuánto, y su versión;
  - conectado, los folios que quedan de facturas, notas de crédito, notas
    de débito y boletas. Son los folios libres de la maqueta (§9.17).

**Medido en vivo el 05-11 (sin credenciales, solo lo público):**
- `Online` respondió «Online=1» en 0,2 s, y `Version` respondió «1.2.8.3».
- La conexión de Eventia, desde el Mac, contestó «en línea» en 0,4 s, con
  las dos llamadas.
- Una acción que no existe responde HTTP 500 con `soap:Client`. Así queda
  probado el formato de las fallas.
- El esquema es `elementFormDefault="qualified"` con el espacio
  `http://tempuri.org`, sin barra al final.
- El parámetro de `ConsultarCAF` se llama `tipoDTE` en la definición del
  servicio (el manual dice `tipodte`). Manda la definición.
- La forma exacta de lo que responden `ConsultarCAF` y `ObtenerPdf` no está
  en el manual. La lectura es tolerante y se confirma en el 5b.

**Medido en vivo el 06-11 (con las credenciales de prueba, en el
laboratorio):**
- Las credenciales sirven: el motor anotó «conectado en prueba para la
  empresa 1».
- `ConsultarCAF` responde un bloque `<CAF>` por cada rango, con `idcaf`,
  `tipodte`, `fecha` y `fechavencimiento` en DD-MM-AAAA («NO APLICA» en las
  boletas), `rangodesde`, `rangohasta`, `cantidad` y `foliosiguiente`. El
  manual no dice `rangodesde` ni `rangohasta`: la primera lectura buscaba
  `foliodesde` y `foliohasta` y respondía «sin folios».
- Llegan varios rangos por tipo, y algunos agotados: el folio que sigue
  quedó fuera del rango (la nota de débito: 1 a 292.099, con el siguiente
  en 292.100). Vale, entre los rangos con folios, **el cargado primero**
  (el `idcaf` más bajo); los libres suman todos los rangos con folios.
  Medido ese mismo día, con todos los rangos de la misma fecha:
  - a la boleta (folio 0) facturacion.cl le puso el siguiente del rango 59
    (9.300.006.564), no el del 90 (745.814);
  - la factura con el siguiente del rango 67 (292.282) fue rechazada: «El
    folio que esta enviando se encuentra fuera del rango que tiene
    autorizado». Con el del 6 (9.999.839.213) salió;
  - la nota de crédito salió con el del 12 (9.999.974.794);
  - la nota de débito con el del 73 (292.104) fue rechazada igual que la
    factura, y con el del 10 (9.999.742.766) salió.

  En el ambiente de prueba el cargado primero es también el de números más
  altos (los otros rangos los cargó después alguien más); en una empresa de
  verdad es el que se está usando, y el que se carga después sigue cuando
  se acaba. Por si en producción fuera de otra manera, la emisión que
  recibe «fuera del rango» pide una vez más el folio de otro rango (L3).
  «Probar la conexión» anota en el registro del motor todos los rangos de
  cada tipo, tal como los lista facturacion.cl.
- La empresa de prueba es compartida por muchos integradores: los folios
  van en los miles de millones y avanzan solos. Por eso importa reintentar
  una vez si el folio ya existe (L3).

**En el laboratorio desde el 05-11:**
- `pruebas` d6dc2bc7 y 89fb492e (la lista sin acciones fuera de su
  ambiente), con la vitrina 6aec83bc.
- Al arrancar, el motor del laboratorio anotó «facturacion.cl: simulado
  (sin credenciales)». Sigue simulado y no se tomó por producción.

**5b, el paso 0 (necesita las credenciales de prueba).** Lo que hace Felipe:
1. Contratar el Servicio de Integración (D2), con felipe@ como técnico.
2. Esperar el correo de bienvenida con las credenciales de prueba.
3. Cargar el certificado y los folios en facturacion.cl.
4. En Railway, en el motor del **laboratorio**, cargar las cinco variables:
   - `FACTURACIONCL_USUARIO`, `FACTURACIONCL_RUT` y `FACTURACIONCL_CLAVE`,
     las de «Ambiente Prueba»;
   - `FACTURACIONCL_AMBIENTE` = `prueba`;
   - `FACTURACIONCL_EMPRESA` = `1`.

   El motor toma las variables al reiniciar.

Después, en el laboratorio:
- «Probar la conexión»: los folios de cada tipo;
- una boleta y una factura con «Cabaña» y «Quillón» (L9 y L23);
- el folio 0 en una factura (L2);
- la ND que anula una NC y la NC de una boleta (L21);
- el neto y el IVA vacíos en la boleta (L22);
- «SERV» como código (L24);
- `IndNoRebaja` (L26);
- los tiempos;
- el PDF.

Lo emitido se revisa en «Contabilidad/Libro de Ventas» del acceso web de
prueba. Lo que se encuentre se arregla en el laboratorio y se anota acá.

**Resultado del paso 0 (06-11, en el laboratorio, con las credenciales de
prueba de Felipe).** Lo emitido sale con los datos de la empresa de prueba
de facturacion.cl («RAZON SOCIAL PRUEBA», RUT 1-9), no con los de Valle del
Sol: es así en ese ambiente.

| Qué | Resultado |
|---|---|
| La conexión | Conectado en prueba para la empresa 1; `Online` y `Version` (1.2.8.3) en 1 s |
| Los folios (`ConsultarCAF`) | Llegan los cuatro tipos, con varios rangos cada uno: vale el cargado primero (arriba) |
| Boleta | N° 9.300.006.564, $130.000. Con folio 0: el folio lo pone facturacion.cl. 1 s en facturacion.cl y 3,5 s con el PDF |
| Factura | N° 9.999.839.213, $119.000, al receptor Valle del Sol Quillón SpA. El primer intento, con el folio de otro rango, fue rechazado (arriba). 0,9 s en facturacion.cl y 6 s con el PDF |
| NC que anula la factura | N° 9.999.974.794, código 1. 0,7 s en facturacion.cl y 4,9 s con el PDF |
| ND que anula la NC (L21) | N° 9.999.742.766, código 1: **facturacion.cl la acepta**. La factura vuelve a quedar vigente. 1,3 s y 5,7 s |
| «Cabaña» y «Quillón» (L9 y L23) | **Bien en latin-1**: la razón social, la dirección y la descripción salen con su tilde y su ñ. La comuna la imprime facturacion.cl en mayúsculas y sin tilde («QUILLON») |
| Neto e IVA vacíos en la boleta (L22) | Aceptado: el IVA lo calcula facturacion.cl y sale en el PDF ($20.756) |
| «SERV» como código (L24) | Aceptado |
| El PDF (L10) | Llega por `ObtenerPdf` y queda guardado en Eventia en los cuatro documentos |
| La cabaña en la boleta | Iba en «Observación» y facturacion.cl la aceptaba, pero **el PDF de la boleta no la imprime** (el de la factura sí trae el cuadro «Observaciones»). Felipe: *"si ponlo en la descripción"*: ahora va al comienzo de cada línea («Cabaña 4 · Cabaña 4 personas…»), como en «Por boletear» |
| La forma de pago | El PDF de la factura dice «CREDITO» |
| El folio 0 en una factura (L2) | No se probó: con el folio de `ConsultarCAF` no hace falta |
| La NC de una boleta (L21) | **03-12: facturacion.cl la acepta.** Boleta N° 9.300.014.175 ($25.000) y su NC N° 9.999.975.055, código 1, con MntBruto (neto $21.008 + IVA $3.992), a nombre de la empresa. Ver §9.66 |
| `IndNoRebaja` (L26) | No se puede probar todavía: pide una nota más de 6 meses después de su factura |

Lo arreglado en el laboratorio ese día (`pruebas` c22e8097, c4bc8189 y
3845ddf1, y el del cargado primero): la lectura de los rangos con su forma
de verdad, el rango que vale y el reintento con otro rango. Queda para
Felipe: revisar lo emitido en el Libro de Ventas del acceso web de prueba y
pedir la certificación con «Solicitar» (5c).

**El Libro de Ventas, revisado el 07-11** (Felipe entró al acceso web de
prueba, www.facturacion.cl/plano/, con el usuario y la clave del cuadro
«Ambiente Prueba Acceso Web»; Contabilidad → Libro Ventas, noviembre de
2026): están los 8 documentos de las pruebas y cuadran con Eventia. Las
facturas 9999839213 ($119.000) y 9999839219 ($107.100, con el descuento de
$10.000), las boletas 9300006564 y 9300006566 ($130.000 cada una) y
9300006574 ($25.000, al RUT 66.666.666-6), las NC 9999974794 (−$119.000)
y 9999974795 (−$1.000) y la ND 9999742766 ($119.000). En total, neto
$428.656 e IVA $81.444. Solo se ven los nuestros. El recuadro «Estado
certificación empresa», con el botón «Solicitar», no está en ese acceso
de prueba: según el manual (Ficha técnica, paso 5) está en la pantalla de
inicio del sistema de siempre de facturacion.cl.

**El «Solicitar», buscado el 07-11 en la cuenta de Valle del Sol.** No
está: ni en el inicio (tampoco escondido en la página), ni en el acceso de
prueba, ni en Integración → Configuración. El recuadro del manual
(`manualintegracion/img/certificacionintegracion.png`) dice *"Para comenzar
a utilizar el sistema, confirmar que ha finalizado las pruebas necesarias y
solicitar el paso a producción"*: es para la empresa que todavía no emite,
y la ficha agrega que la resolución ante el SII no se cursa hasta terminar
las pruebas. Valle del Sol ya emite sus facturas en producción con
facturacion.cl, y el cuadro «Ambiente Producción» de las credenciales ya
está lleno. El manual dice que, terminadas las pruebas, se pasa a
producción con esas credenciales (DTEPlanoWS: *"se deberán ingresar las
credenciales de 'Ambiente Productivo'"*; servicio web: *"Ya terminadas las
pruebas se proporcionan las que se deben utilizar para el entorno
productivo"*). Falta que soporte confirme que ya están activas. Lo demás
medido ese día:
- **Las boletas no están habilitadas en facturacion.cl.** Las órdenes de
  trabajo lo cuentan: el 09-06 se pidió sacar las boletas (*"emitir
  únicamente facturas"*, OT 349422), el 10-06 se dio de baja el boleteo
  porque iba por otro sistema (OT 349547) y el 27-08 se reclamó un cobro
  por boletas no contratadas (OT 359438). El 06-11 Felipe pidió sumarlas
  (OT 377564, *"Solicito sumar la boleta electrónica"*): sigue
  «Ingresada», sin respuesta.
- La tienda (Inicio → Cotice y compre en línea → Comprar en línea) no
  tiene un módulo de boletas: un tipo de documento nuevo se pide en
  «Documentos adicionales», como *"Certificación de Documento Adicional"*,
  de 3 días hábiles. En «Servicios de integración» está la «Emisión de
  Boletas offline», que es otra cosa (emitir sin conexión).
- El certificado digital está *"en proceso de verificación"*: facturacion.cl
  valida la cédula para cargarlo (aviso del inicio).
- El correo de la compra del Servicio de Integración (06-11, de
  contacto@facturacion.cl a felipe@, «Confirmación de pago y habilitación
  de módulo») solo remite a la misma ficha técnica. Las OT 377562 (la
  compra) y 373116 (la consulta del 24-10) esperan que Felipe las apruebe.

**5c, la certificación y el «a producción»** (el paso a paso, revisado
el 05-11):

*Medido ese día:*
- En producción no hay ninguna tabla de facturación y Valle del Sol no
  tiene el módulo.
- Las migraciones 184 y 187 tienen su número libre en `main` (y la 189, de
  la condición de pago, §9.22); la 187 trae
  también el tarifario.
- La rama va 2 commits detrás de `main`, y al juntarlas solo chocan dos
  mapas del atlas, el 09 y el 18. El código no choca.

*Antes, sin tocar producción:*
1. Felipe pide el paso a producción con «Solicitar», en la pantalla de
   inicio de facturacion.cl (el recuadro «Estado certificación empresa»:
   *"confirmar que ha finalizado las pruebas necesarias y solicitar el paso
   a producción"*). Antes tiene que estar listo el 5b (hecho el 06-11, y el
   Libro de Ventas revisado el 07-11). **07-11: el recuadro no aparece**,
   porque Valle del Sol ya emite (ver arriba); en su lugar se le pregunta a
   soporte si las credenciales de producción ya sirven, y se sigue la OT
   377564 de las boletas.
2. La certificación toma de 3 a 5 días hábiles.
3. Al terminar llegan las credenciales de producción.

*El día del «a producción», en este orden:*
1. **Respaldo:** `modulos_propios` de la empresa 1, en
   `02_RESPALDOS/cambios_de_datos`.
2. **Base de producción:** las migraciones 184, 187 y 189 (la 184b es solo del
   laboratorio). Así quedan las tablas y el módulo de Valle del Sol.
3. **Motor:**
   - se junta `main` en la rama y se resuelven los dos mapas;
   - el PR va a `main`, y al fusionarlo Railway publica solo;
   - se verifica que `/health` muestre el commit nuevo;
   - si se cae al fusionar, «Deploy Latest Commit», no «Redeploy».
4. **Vitrina:** se arma desde `main` y se publica en www.eventi-app.com.
5. **Sin credenciales todavía:** el registro del motor dice «sin conexión:
   facturacion.cl todavía no está conectado» y la pantalla muestra el
   letrero rojo. Nada se emite.
6. **Felipe carga las credenciales de producción** en Railway → api-rest →
   Variables (07-11: ya están emitidas, en facturacion.cl → Administrador →
   Integración → Configuración → Credenciales, cuadro «Ambiente
   Producción»; el cuadro «Ambiente Prueba Acceso Web» trae el enlace y el
   acceso para revisar lo emitido en prueba):
   - las tres de «Ambiente Producción» (RUT, clave y usuario);
   - `FACTURACIONCL_AMBIENTE` = `produccion`;
   - `FACTURACIONCL_EMPRESA` = `1`.

   Después aprieta «Deploy». El registro tiene que decir «conectado en
   produccion para la empresa 1».
7. **«Probar la conexión»** muestra los folios de producción de cada tipo.

**Hecho el 07-11-2026** (Felipe: *"a producción"*), pasos 1 a 5: el
respaldo en `02_RESPALDOS/cambios_de_datos/2026-11-07_facturacion_a_produccion_PROD.json`;
las migraciones 184, 187, 189 y 191 en producción (ahí Supabase le da todo
a `service_role` en cada tabla nueva: se le quitó explícito el DELETE de
`documentos_tributarios` y el UPDATE y el DELETE de
`cobros_por_boletear_cambios`, como en el laboratorio); y la rama
`feature/facturacion-a-produccion`, con los 73 commits de Facturación
encima de `main` (el trozo del radar municipal de 977c490b, solo del
laboratorio, quedó fuera), por el PR #310. **Los pasos 6 y 7, esa misma
noche:** Felipe cargó las cinco variables y apretó «Deploy» (22:43); el
registro dijo «conectado en produccion para la empresa 1». «Probar la
conexión» respondió en 0,9 s: facturas, 51 folios (sigue la N° 381, el
rango vence el 19-02-2027); notas de crédito, 11 (sigue la 115, vence el
27-04-2027); notas de débito y boletas, «NO EXISTE CAF VIGENTE» (sin
folios: la nota de débito solo sirve para anular una nota de crédito, y
las boletas esperan la OT 377564). El diseño del PDF lo pone facturacion.cl
con el formato de la empresa (el logo y el encabezado verde de la factura
N° 379, emitida a mano en su web); Eventia escribe la línea, las
observaciones y la referencia. Felipe vio la maqueta y dijo *"déjalo
así"*.

*Después:*
- Felipe pone los precios del tarifario de boletas (parte vacío).
- La primera boleta y la primera factura reales se emiten mirándolas
  juntos: el folio, el PDF y el Libro de Ventas de facturacion.cl. En
  producción, facturacion.cl le manda el documento al correo del cliente.
- Cuando las boletas de Eventia funcionen, Facto deja de emitir boletas
  (D1).
- **Si algo sale mal:** se le saca el módulo `facturacion` a Valle del Sol
  y Facturación desaparece. Lo ya emitido no se borra: se anula con nota de
  crédito (L6).

### 9.19 Una sola sección «Facturación» (05-11)

Felipe, 05-11: *"Yo hubiese hecho uno solo y que dependiendo del usuario,
qué es lo que puede ver (…) Operaciones y administrador debería poder ver
facturación y boletas. Creo que es demasiado poner dos"*. El módulo ya era
uno (el derecho `facturacion`); lo que eran dos eran las entradas del menú,
«Boletas» y «Facturación». Ahora hay una sola, «Facturación», y adentro
cada cargo ve sus pestañas:

| Cargo | Qué ve |
|---|---|
| Recepción (y el vendedor, como hasta ahora) | «Boleta suelta», «Por boletear» y «Emitidas hoy» |
| Operaciones | Lo de recepción, más «Documentos»: todo lo emitido del mes, el reporte y «Pedir el PDF» (Felipe: *"Ver, reporte y PDF"*) |
| Administrador | Todo, más el «Tarifario», «Comprobar», «Probar la conexión» y anular o rebajar con notas (E5) |

- La pestaña Facturación de cada evento en Post-Venta no cambia (cambió
  esa tarde: §9.20). La dirección vieja `/boletas` lleva a `/facturacion`.
- **En el motor:** la lista (`GET /facturacion/documentos`) y «Pedir el
  PDF» pasaron a operaciones y arriba. Las notas, «Comprobar» y «Probar la
  conexión» siguen solo del administrador, y cada puerta de
  `NotasController` dice su cargo. La lista no le ofrece a operaciones
  anular, rebajar, corregir ni «Comprobar».
- **Lo que cubren las pruebas:**
  - `facturacion/tests/notas.spec.ts`: lo que ve cada cargo y las puertas
    del motor;
  - `pages/facturacion/FacturacionPage.test.tsx`: las pestañas de cada
    cargo y dónde parte cada uno.
- **El vendedor** sigue viendo las boletas, como hasta ahora. Felipe lo
  decidirá con los interruptores de «Permisos por cargo».
- **Desde el 05-11 en la noche (doc 22 §7), cada pestaña es un
  interruptor** de Mi empresa → Usuarios → Permisos por cargo: «Boletas»,
  «Documentos y reporte», «Anular o rebajar» y «Tarifario y conexión». De
  fábrica, la tabla de arriba. Sus puertas del motor llevan `@Permiso` o
  `@DentroDe`; la lista ofrece anular o rebajar con `facturacion_notas` y
  «Comprobar» con `facturacion_ajustes` (`NotasService.lista`), y
  `FacturacionPage` elige las pestañas por permiso. Las acciones finas de
  las boletas (la línea a mano, el cobro nuevo, borrar un cobro) siguen del
  administrador: son de la tanda 2.

Ese mismo día Felipe aprobó la maqueta de **«Permisos por cargo»** (*"si me
parece perfecto"*): una pestaña en Gestión de usuarios con un interruptor
por permiso y por cargo. Lo de fábrica es lo de hoy, lo cumple también el
motor, el administrador nunca se deja afuera y el plan manda arriba. Es un
proyecto aparte, porque toca los permisos de todos los módulos; la
facturación se sumará a él con sus pestañas como permisos.

### 9.20 «Emitir DTE» en el evento (05-11)

> Desde el 07-11 (§9.23) este «Emitir DTE» se abre solo desde Facturación →
> «Por facturar»: la pestaña del evento en Post-Venta salió, y emite quien
> tiene «Facturar eventos» (operaciones y el administrador).

Felipe, 05-11, al revisar la pestaña Facturación del evento: *"el agregar
la orden de compra creo que está mal e innecesario. Si yo en documentos
tengo subido los documentos, se siguen subiendo todos en documentos. Si en
documentos existe un documento cargado como orden de compra, Bel ya debe
leerlo automáticamente y traer la información"*. Y después: *"finalmente
esto es emitir DTE. Y yo puedo elegir si el DTE es una factura, una boleta
y punto. No estos procesos distintos. Luego, el DTE que tiene una
descripción, tiene un precio neto, un precio, una cantidad de personas, un
precio total, el IVA y el total a pagar. Entonces, eso o se completa solo
de la orden de compra o se completa de la información que tiene Eventia, o
bien se edita a mano. Y eso es todo"*. Aprobó el modelo devuelto con *"ok,
vamos programa"*.

**Cómo queda la pestaña Facturación del evento:**

1. **«Emitir DTE».** Al abrir, BelIA lee las órdenes de compra que están en
   Documentos (categoría «Órdenes de compra») y todavía no leyó, y las
   guarda tal como las leyó. Lo que no pudo leer lo dice en ámbar (sin la
   fecha o sin el total no se guarda) y lo vuelve a intentar la próxima
   vez. La OC leída cuyo PDF se quita de Documentos se va con él, salvo que
   ya tenga documentos tributarios.
2. **Factura o Boleta.** Propone la factura si el evento tiene OC o el
   cliente razones sociales; si no, la boleta.
3. **Se llena desde** cada OC, con lo que le queda, o desde la cotización.
   La boleta no va contra una OC (Felipe: *"por la orden de compra van
   contra facturas"*): se llena desde la cotización, con el correo del
   contacto del evento.
4. **Las líneas:** la descripción, la cantidad (las personas), el precio
   con IVA y su total; abajo el neto, el IVA y el total a pagar, como los
   calcula el motor. Todo se edita a mano y se pueden agregar líneas. Si va
   todo el evento y sin niños, BelIA pone las personas por su precio cuando
   cuadra al peso; si no, una línea por el monto con las personas en el
   texto.
5. **«Ver cómo sale»** y «Emitir factura» o «Emitir boleta», solo el
   administrador (D5). Abajo queda lo emitido.

Salen de la pestaña el bloque de las OC («Agregar OC», «Leer con BelIA»,
editar y quitar), «Facturar sin OC (un % o un monto)» y «Por boletear». El
reparto por cabaña de recepción sigue en la sección Facturación.

**Lo que ajustó Felipe al probarlo (05 y 06-11):**
- Las casillas en orden y de un solo alto: la razón social a todo el
  ancho, el RUT con el giro, la dirección con la comuna y la ciudad; las
  referencias en una grilla (tipo en su caja, N°, fecha y quitar) y
  «+ Agregar referencia» como botón azul chico.
- **Sin los checks de «pedir siempre»** (*"saca el check no tiene
  sentido"*; el 06-11, *"ok a ambas"* también para el de la pregunta
  ámbar). Lo que pide cada cliente se cambia solo en su ficha (Datos de
  facturación → «Referencias que pide»); la pregunta ámbar sigue pidiendo
  la referencia que falta. Emitir ya no cambia lo que pide el cliente.
- **La descripción larga, plegada en cada línea:** «+ Descripción larga»
  la abre y «Quitar» la saca del DTE; si BelIA trae el texto largo de la
  OC, ya viene abierta. La buena práctica: el nombre de la línea corto y
  claro (80, lo que se lee en la factura) y la larga (1.000) solo cuando
  el cliente necesita el detalle; para cuadrar, el cliente mira el N° de
  la OC y el monto.

**En el motor:**
- `POST /quotations/:id/facturas/preparar` lee las OC de Documentos
  (`OrdenesDeCompraService.deDocumentos`) y dice de dónde se puede llenar
  y qué tipo se propone.
- El borrador, la revisión y la emisión reciben el `tipo` (33 o 39) y las
  `lineas`, con el precio entero con IVA.
- La factura lleva sus líneas en neto con seis decimales (`precioNetoDe`):
  78 menús de $55.000 suman exacto $4.290.000. L17 queda como aviso: si la
  factura de la OC entera no repite el neto y el IVA de la OC, se dice.
- La boleta sale por el camino de las de recepción
  (`BoletasService.emitirDelEvento`): folio 0, «por confirmar» si se corta,
  la copia del PDF en Documentos y la nota de BelIA en la bitácora.
- Lo ya emitido del evento cuenta también sus boletas.
- E4 sigue igual: sin tope contra el evento (se avisa), nunca más del 100 %
  de una OC, y queda el registro (el % de la OC o del evento se calcula y
  se guarda en el documento).

**Lo que cubren las pruebas:**
- en el motor, `borrador-de-factura.spec.ts`, `facturas.spec.ts`,
  `ordenes-de-compra.spec.ts` y `boletas-sueltas.spec.ts`;
- en la vitrina, `EmitirDte.test.tsx`.

### 9.21 La sección Facturación con «Nuevo documento» (06-11)

Felipe, 06-11, en la noche: *"en el modo facturación, primero lo pondría
abajo de dashboard, segundo eliminaría esto boleta suelta, el por
boletear, emitidas hoy. Creo que el tarifario lo podría dejar. Pero el
resto pondría como abajo el detalle, pondría un botón de crear nuevo DTE
que me pregunte si va a ser nota de crédito, débito, factura, boleta, y
crearla de cero con quizás la misma estructura que tiene el, en
facturación de, de postventa. Y así se pueden armar las boletas y la
factura. Y quizás dejaría un por facturar (…) los eventos que no se hayan
facturado (…) y los pudiera como facturar de acá, hacer una facturación
masiva, etc. Y el otro, un botón arriba que diga, no boleta suelta, sino
que nuevo documento y queda ahí la recepcionista pueda como emitir las
boletas de las cabañas. Hagamos ese cambio y yo me voy a acostar"*.

**Cómo queda la sección:**
1. «Facturación» va en el menú **justo debajo de Dashboard**.
2. Arriba, **«Nuevo documento»** pregunta el tipo, y cada uno ve solo lo
   que puede emitir (sus interruptores de Permisos por cargo, doc 22 §7).
   Con una sola opción (recepción, la boleta) va directo:
   - **Factura** (el administrador con «Documentos», D5): de cero, sin
     evento ni OC. Primero el RUT: si ya es la razón social de un cliente,
     se llena con su ficha y pide las referencias que ese cliente exige; si
     es nuevo, se escribe. Después, el mismo DTE de Post-Venta (las
     líneas, el receptor, las referencias, «Ver cómo sale» y «Emitir
     factura»). No toca ninguna ficha ni bitácora: no es de un evento.
   - **Boleta** (permiso «Boletas»): lo del tarifario por su cantidad, la
     línea a mano solo del administrador, la cabaña y el correo del
     huésped; abajo el neto, el IVA y el total a pagar; «Emitir boleta».
     Es donde la recepcionista emite las boletas de las cabañas.
   - **Nota de crédito o de débito** (permiso «Anular o rebajar»): una
     nota siempre modifica un documento (§9.5), así que primero se elige
     cuál, del mes que se quiera (el motor dice qué admite cada uno), y
     sigue el panel de siempre.
3. Abajo, **el detalle**: «Documentos», «Por facturar» y «Tarifario».
4. **«Por facturar (N)»**: los eventos aceptados o realizados de los
   últimos 90 días y los que vienen a los que les queda algo por emitir
   (lo de antes se facturó fuera de Eventia). Cada uno con su total, lo
   emitido (facturas y boletas, con la cadena: una anulada ya no cuenta) y
   lo que queda. «Facturar» abre ahí mismo el «Emitir DTE» del evento, el
   mismo de Post-Venta. Lo ve quien ve «Documentos»; emite el
   administrador (D5).
   - **La facturación masiva:** el administrador marca varios (o todos) y
     «Facturar los N marcados». BelIA arma el DTE de cada uno como lo haría
     «Emitir DTE» al abrirse (sus OC de Documentos, la factura o la boleta,
     desde la OC que queda por facturar o desde la cotización), sin
     correcciones a mano. Cada evento dice «Lista» o lo que le falta (ese
     se factura uno por uno). «Emitir las N listas» pide una sola
     confirmación con el total y las emite una tras otra; si una queda por
     confirmar o no sale, se detiene ahí, como las boletas de un cobro: lo
     emitido queda emitido.
5. Salen «Boleta suelta», «Por boletear» y «Emitidas hoy». Los cobros por
   boletear quedan en el motor sin pantalla: no se borra nada.

### 9.22 La factura de «Nuevo documento» como la maqueta (06-11)

Felipe, 06-11, con los pantallazos de otro facturador: *"no digo que este
flujo sea la panacea, se puede mejorar, pero para no inventar todo"*. Se
armó una maqueta que se puede usar (artifact «Maqueta de Facturación», con
datos de ejemplo), y la aprobó: *"está perfecto (…) me gusta toda la
usabilidad, todo. Podemos replicar con el mismo formato"*. Va en tres
sprints cortos:

| Sprint | Qué |
|---|---|
| 1 | Crear la factura: la ventana que pregunta qué se emite, y la factura en su propia pantalla |
| 2 | La lista: el resumen que sigue los filtros, el buscador, los filtros por tipo, estado y fechas, y la descarga directa |
| 3 | La boleta y las notas con la misma pantalla y la misma vista previa |

«Recibidos» y la descarga del XML dependen de que facturacion.cl los
entregue: se averiguan antes de prometerlos.

**El sprint 1, la factura nueva:**
- «Nuevo documento» abre una ventana con lo que cada uno puede emitir
  (`NuevoDocumento`); con una sola opción va directo. El documento se arma
  en su propia pantalla, con «← Documentos» para volver.
- **Documento:** la fecha de emisión (la de hoy en Chile) y la condición de
  pago. Felipe: *"por defecto la factura debe ser emitida en crédito a 30
  días... o 45 o 60 (…) no es en cualquier fecha"*. Contado (no queda por
  cobrar) o crédito a 30, 45 o 60 días; el vencimiento es la emisión más el
  plazo. Va en el archivo (`->FormaPago<-`, sin glosa, y
  `->FechaVencimiento<-`) y queda en el documento (migración 189:
  `forma_de_pago` y `vencimiento`). Medido el 06-11: facturacion.cl rechazó
  la glosa «Crédito a 30 días» («solo admiten caracteres alfanuméricos»,
  por las tildes); el plazo ya lo dice el vencimiento. Sin decir nada, crédito a 30 días,
  también en la factura del evento (Post-Venta). No es una regla del SII:
  es la ley de pago a 30 días (Ley 19.983), que pone 30 días corridos desde
  la recepción como máximo; más, hasta 60, solo con las bases de una
  licitación pública o con un acuerdo escrito inscrito en el Ministerio de
  Economía (y no se puede si una pyme le vende a una empresa grande, salvo
  casos puntuales). A 45 o 60 la pantalla lo avisa. facturacion.cl solo
  pide que el vencimiento no sea antes de la emisión.
- **Destinatario:** se busca en Clientes por el nombre o por el RUT, con o
  sin puntos (`GET /facturacion/clientes`: cada cliente con sus razones
  sociales y su contacto principal). Un cliente sin datos de facturación
  también sale y se completan ahí. «Crear cliente nuevo» pide los datos de
  facturación, el tipo de cliente (los de Mi empresa) y el contacto
  (Felipe: *"para que quede en nuestro módulo de clientes"*); se guarda con
  el gancho de Recepción, el cotizador y Clientes (`useCrearCliente`: el
  mismo aviso de «cliente parecido»), y la razón social en su ficha. Un
  RUT que ya está en Clientes no se duplica: se ofrece usar ese cliente. Al
  emitir, lo editado a mano queda en la ficha del cliente (con evento, como
  antes, solo se llena lo que faltaba).
- **Ítems:** los de Post-Venta (`LineasDelDte`), con el descuento en % por
  ítem (Felipe: *"un porcentaje de descuento y el total"*): va sobre el
  neto de la línea, con su % en PorcDescto y su monto en ValorDescto del
  archivo, como lo cuenta el SII, y la suma de los descuentos en
  ValorDesctoTot de los totales (medido el 06-11: en cero, facturacion.cl
  rechaza «no cuadran los montos del detalle y la cabecera»); menos de
  100 % y con dos decimales. Solo
  en la factura (también la del evento); la boleta no lo lleva. Las notas
  copian las líneas con su descuento.
- **Referencias:** las mismas en el evento y acá (`ReferenciasDelDte`): el
  tipo angosto y el folio ancho (Felipe: *"el tipo más chiquito el folio
  más grande"*), la fecha y el motivo, opcional, hasta 90 (RazonRef).
- **Totales:** el neto, el IVA y el total del motor, lo que falta, y
  «Crear documento», que abre la factura tal como saldrá (con la condición
  de pago y los motivos) para emitirla ahí.
- Los largos son los del manual de facturacion.cl: la descripción del ítem
  80, la descripción larga 1.000, el motivo de la referencia 90, y hasta 40
  referencias.

**El sprint 2, la lista (06-11, en la noche):**
- «Documentos» (`ListaDeDocumentos`), como la maqueta: arriba «Emitidos» y
  «Recibidos», y el resumen de lo que se ve, que sigue a los filtros: el
  neto, el IVA y el total (las notas de crédito restan), cuántos documentos
  de cada tipo y cuántos «por confirmar» (enviados sin respuesta: no suman).
- Los filtros: buscar por N°, por cliente (sin importar las tildes) o por
  RUT (con o sin puntos); el tipo (facturas, boletas, notas de crédito o de
  débito); el estado (vigentes, rebajadas, anuladas o por confirmar; la
  corregida vale entera, así que cuenta como vigente; lo dice el motor en
  `situacion`); y el rango de fechas, este mes si no se dice (desde el 08-11, los filtros
  quedan al ir a anular o emitir y volver: viven en la página; Felipe,
  anulando la 377 y la 378 de octubre: *"el sistema me borra los filtros de
  fecha"*). El motor da
  hasta un año por vez (`GET /facturacion/documentos?desde=&hasta=`, las
  dos incluidas) y lo trae por páginas de mil, para que un año de boletas
  no quede cortado. «Limpiar» vuelve a este mes.
- Cada documento: debajo del N° la fecha, la OC (o la primera referencia) y
  el N° del evento; el neto, el IVA y el total; el estado con su color; la
  factura con su condición de pago («Crédito 30 días · vence 06-12» o
  «Contado»); y las acciones: ver el PDF, descargarlo directo y el XML. Sus
  notas van debajo, y lo recién emitido queda marcado.
- «Reporte (CSV)» baja lo que se ve, con el RUT, la referencia, la
  condición de pago y el vencimiento.
- **Averiguado el 06-11 en el manual de facturacion.cl**, antes de
  prometerlos:
  - El XML existe (`getXMLDte`, en el SOAP), pero el manual lo marca como
    método adicional con costo, que se cotiza con su mesa de ayuda. El botón
    queda a la vista y apagado, con el porqué; se conecta si Felipe lo
    contrata.
  - Lo recibido (las facturas de los proveedores) no está en su
    integración: ni el SOAP ni la API REST traen compras, libro de compras
    ni acuse de recibo (`ConsultaLibroVentas` trae solo el libro de ventas
    y el de boletas). «Recibidos» lo dice tal cual; habría que preguntarle
    a su mesa de ayuda. **Corregido el 07-11 (§9.25):** sí existe, en un
    manual aparte, el «WebService de Compras» (el Libro de Compras y el
    Panel DTE Recibidos).

**El sprint 3, la boleta y las notas (06-11, en la noche):**
- Las dos en su propia pantalla, como la factura y la maqueta: arriba
  «← Documentos» y el título, el documento en secciones, «Crear documento»
  que lo muestra tal como saldrá en una ventana, y ahí «Emitir». Las tres
  usan las mismas piezas (`PiezasDelDocumento`: la cabecera y las
  secciones) y la misma vista previa (`VistaPreviaDelDte`), que desde ahora
  sabe dibujar la factura, la boleta y las dos notas.
- Como la maqueta, «Emitir» pregunta antes, en los cuatro documentos:
  «¿Emitir la factura N° … por $…?» (la boleta, sin el N°, que lo pone
  facturacion.cl). Emitido no se borra.
- **La boleta** (`BoletaNueva`): «Qué se cobra» (lo del tarifario por su
  cantidad, con el nombre de su unidad, y la línea a mano solo del
  administrador), «Huésped» (la cabaña, que sale al comienzo de cada
  línea, y el correo) y el total a pagar. Su vista previa la arma el motor
  con las mismas líneas y el mismo armado que al emitirla
  (`POST /boletas/sueltas/revisar`; las líneas, en `boletas/suelta.ts`,
  las comparten las dos). Quien no ve la lista (recepción, de fábrica) se
  queda en la boleta después de emitir, con la última a la vista y otra en
  blanco, para seguir con la próxima.
- **Las notas** (`NotaNueva`): primero qué documento modifica, buscando por
  N°, cliente o RUT entre las facturas y las notas del último año que la
  admiten (la lista con `tipos=33,56,61`: sin bajar las boletas); después
  cómo («Anular completa», «Rebajar un monto» con lo que queda por rebajar,
  o «Corregir un texto» con lo que debe decir), el motivo y el plazo del
  SII. La vista previa trae el emisor y lo que modifica («Corrige el monto
  de la factura electrónica N° … del … · motivo»). «Anular o rebajar…» de
  la lista abre esta pantalla con el documento ya elegido; una rebajada
  parte en «Rebajar», porque ya no se anula entera.
- Salieron la nota en un panel dentro de la lista (`NotaDeUnDocumento`), la
  que se elegía por mes (`ElegirDocumento` y `meses.ts`) y la boleta de
  antes (`BoletaSuelta`).
- **Probado el 06-11 en el ambiente de prueba de facturacion.cl:** la
  boleta N° 9300006574 (una tinaja, con la cabaña al comienzo de la línea)
  y la nota de crédito N° 9999974795, que rebaja $1.000 la factura
  N° 9999839219 (código 3; la factura quedó «Rebajada: queda $106.100»).
  Las dos con su PDF.
- **Medido ese día:** en el ambiente de prueba, la empresa de prueba de
  facturacion.cl es compartida: entre dos boletas de Eventia (6566 y 6574)
  se usaron siete folios que no son nuestros. Por eso el N° que anuncia la
  vista previa de una boleta puede adelantarse, y «Comprobar» una boleta
  que se cortó (L5) no es confiable en prueba: el folio pudo avanzar por
  otro. En producción el rango de folios es solo de la empresa.

**La lista ordenada (07-11):** Felipe, con un pantallazo del laboratorio:
*"hay que ordenar esa matriz"*. Con los folios de prueba de 10 dígitos se
partían el estado, el título de las notas y «Anular o rebajar…», y cada
fila quedaba de un alto distinto. Se dibujó antes de programar (aprobado:
*"exacto"*), y quedó así:
- Cada documento en dos líneas: arriba el N°, el cliente, los montos, el
  estado y los íconos; abajo, en letra chica, la fecha, lo que cambió el
  estado y la acción. Nada se parte; solo el cliente llega a dos líneas.
- En las notas, arriba solo «NC 9999974795»; lo que hace («rebaja la
  9999839219») va junto a la fecha. El motor lo manda aparte (`nombre` y
  `que_hace`); el `titulo` entero sigue en el reporte y en el buscador.
- El estado en una palabra (Felipe: *"que diga rebajada nomás y que abajo
  diga cuánto se rebajó (…) solamente anulada y abajo la nota que la
  anuló"*): «Vigente», «Rebajada», «Anulada» o «Por confirmar»
  (`estadoCorto`, en `cadena.ts`). Abajo, lo que lo cambió: «−$1.000 ·
  vence 06-12» (hasta el 07-11 en la tarde, «Se rebajaron $1.000»), «Por NC
  9999974794»; sin cambios, la condición de
  pago de la factura. Las notas en pie dicen «Vigente» (salió el «Código 3
  · 06-11»), y la factura con un texto corregido vale entera: «Vigente»,
  con «Corregida por NC …» abajo. Los montos no cambian: la nota resta en
  su fila y el resumen ya la descuenta. El filtro «Estado» no cambia.
- La línea de abajo del documento va siempre en una: si no cabe (los folios
  de prueba), termina en «…» y se lee entera al pasar el mouse. La nota
  dice solo la fecha y lo que hace; la OC y el N° del evento ya están en la
  fila de su factura. Si la vitrina llega antes que el motor, la lista se
  ve como antes (los campos nuevos van opcionales).
- **Probado el 07-11 en el laboratorio** (pantalla de 1.210 de ancho, como
  la de Felipe): cada fila en dos líneas (de 53 a 65 px de alto), el
  cliente en dos como máximo, y «Rebajada» con «Se rebajaron $1.000 ·
  vence 06-12», «Anulada» con «Por ND 9999742766» y la NC con «06-11-2026
  · rebaja la 9999839219». `pruebas` e41a341e, bf648b6e y dcbc3544; motor
  e41a341, vitrina 6aef35ed.
- Después, Felipe: *"creo que el botón de anular o rebajar debería estar
  en acciones"*. Dibujado y aprobado (*"si hazlo así"*): es un botón más de
  la fila de íconos, en rojo y al final («Anular o rebajar…» al pasar el
  mouse; «Anular…» en las notas). Donde no se puede (la boleta, lo ya
  anulado), su lugar queda vacío y los otros íconos no se mueven; quien no
  tiene el permiso no ve el lugar. «Pedir el PDF» y «Comprobar» siguen
  debajo, como texto.
- Y con un pantallazo (Felipe: *"¿hay alguna otra forma de dejar
  vinculados los documentos sin que se arme esta cascada infinita?"*;
  dibujado y aprobado, *"si hazlo así"*):
  - **Una sola sangría:** debajo de cada factura van todas sus notas (y
    las notas de sus notas) a la misma distancia, de la más vieja a la más
    nueva; lo que modifica cada una lo dice su línea de abajo («anula la
    NC 9999974794»). Así lo dibujaba la maqueta.
  - **Lo anulado, achurado en gris suave** de lado a lado (líneas finas;
    Felipe: *"plomita, un achurado más suave"*): la factura anulada sí, la
    nota que la anula no. Una nota va achurada solo si otra la anuló (la
    NC que anuló una ND).
  - **«−$1.000»** bajo «Rebajada», en vez de «Se rebajaron $1.000», y un
    poco menos de aire entre los montos: desde el cuarto botón la tabla no
    cabía y «Acciones» quedaba pegado al borde.
  - **La lista a todo el ancho de la pantalla** (Felipe: *"si ocupas el
    ancho completo de la pantalla podrías tener más espacio"*); el
    documento que se arma sigue con su ancho de formulario.

### 9.23 Todo se factura en Facturación (07-11)

Felipe, 07-11: *"No estoy seguro si me convence que en postventa hay una
parte de facturación (…) creo que se debería facturar todo desde el módulo
de facturación, así las funciones quedan bien repartidas. Y lo que podemos
separar es que el recepcionista solamente puede emitir boletas y facturas
de cabañas según el tarifario, y los de operación y administrador pueden
facturar los eventos que falten facturar"*. Se le propuso el reparto de
abajo, con el vendedor apagado, y respondió *"ok hazlo"*.

**Un solo lugar para facturar.** El mismo «Emitir DTE» estaba en dos
partes: la pestaña Facturación del evento y «Por facturar». La pestaña de
Post-Venta salió (`FacturacionTab` y `DocumentosEmitidos` borrados); el
evento se factura solo en Facturación → «Por facturar». Post-Venta se queda
con lo que es del evento: la OC se sube en Documentos (BelIA la lee al
facturar) y el PDF de cada documento sigue llegando a Documentos →
Facturas. Las puertas de las OC del evento (`/quotations/:id/ordenes-de-
compra`) quedan sin pantalla.

**Quién emite qué** (de fábrica; cada fila es un interruptor de Permisos
por cargo, doc 22 §3.1):

| Cargo | Qué emite | Dónde |
|---|---|---|
| Recepción | Boletas y facturas, solo con los precios del tarifario | Facturación → «Nuevo documento» |
| Vendedor | Nada (se le prende si hace falta) | — |
| Operaciones | Lo de recepción, más los eventos que faltan por facturar | Facturación → «Por facturar» |
| Administrador | Todo: líneas a mano, descuento, notas de crédito y débito, y el tarifario | Facturación |

- **Los interruptores:** «Boletas» pasó a llamarse «Boletas y facturas del
  tarifario» (la misma clave `boletas`; el vendedor, apagado de fábrica), y
  se sumó «Facturar eventos» (`facturacion_eventos`: operaciones y el
  administrador), con «Por facturar», la facturación masiva y la emisión
  del evento. **Cambia la D5:** los eventos ya no los emite solo el
  administrador. La E5 sigue: anular o rebajar, solo el administrador.
- **La factura del tarifario** (`facturas/del-tarifario.ts`, puro, lo usan
  la vista previa y la emisión): cada línea elegida del tarifario lleva su
  nombre y su precio con IVA de ahí, y la persona pone la cantidad y, si
  quiere, la descripción larga. La línea a mano y el descuento son del
  administrador, como en la boleta (D3). En la pantalla, recepción solo
  ve «Elegir del tarifario» con el precio fijo; el administrador escribe a
  mano y también tiene «+ Del tarifario».
- **El destinatario de recepción:** lo busca en Clientes o lo crea, como
  el administrador. Como no escribe en la ficha de los clientes, su razón
  social no se guarda al crearlo: la guarda la emisión.
- **Quien no ve la lista** (recepción) se queda en la factura después de
  emitir, con la última a la vista y su PDF, como en la boleta.
- **La entrada del menú** la ve quien tenga cualquiera de los cinco
  permisos de Facturación: apagar uno no deja afuera de los otros.
- **Lo que cubren las pruebas:** en el motor, `tests/del-tarifario.spec.ts`
  y `facturas.spec.ts` (recepción emite con el tarifario y no a mano);
  `permisos-de-fabrica.spec.ts` revisa que cada puerta diga lo mismo que el
  catálogo. En la vitrina, `FacturaNueva.test.tsx` (recepción y el
  administrador) y `FacturacionPage.test.tsx` (las pestañas por permiso).

### 9.24 Lo ya facturado fuera de Eventia y la factura a las empresas (07-11)

Felipe, 07-11 en la tarde, antes del «a producción»: *"la idea es empezar a
emitir (…) las boletas no, porque tenemos que esperar que nos activen las
boletas, pero mientras podemos hacer las facturas"*. Y sobre la lista:
*"lo que hay que facturar son los eventos que están aceptados y de eso yo
te puedo dar el check de lo que ya está facturado (…) primero montémoslo y
luego te voy diciendo cuáles ya están facturados"*. Las dos piezas de
abajo se le propusieron y dijo que sí.

**Medido ese día en producción** (solo lectura): «Por facturar» mostraría
48 eventos, $265 millones, porque Eventia no sabe lo que se facturó a mano
en la web de facturacion.cl ni lo que se boleteó en Facto: 20 ya
realizados y 28 que vienen. 11 ya tienen el PDF de la factura en
Documentos. Con la masiva, alguno se podría facturar dos veces.

**«Ya está facturado»** (migración 191, `eventos_facturados_fuera`):
- En «Por facturar», cada evento tiene «Ya está facturado», que pregunta
  antes, en el lugar del botón («¿Sacarlo? Sí · No» desde el 08-11, §9.31;
  `ConfirmInline` azul: se puede deshacer) y saca el evento de la
  lista y de la masiva. No emite ni anula nada: es la marca de lo que se
  hizo fuera.
- Lo marcado queda abajo, plegado, en «Facturados fuera de Eventia (N)»,
  con quién lo marcó y cuándo, y «Devolver», que lo trae de vuelta.
- Lo puede marcar quien tiene «Facturar eventos» (operaciones y el
  administrador, de fábrica): Felipe lo marca en la pantalla, o lo dice y
  se marca por él.
- **«Tiene factura en Documentos»**, en ámbar bajo el cliente (en el mismo
  lugar que sus OC): el evento tiene en Documentos el PDF de una factura
  subido a mano. Las copias que deja Eventia al emitir no cuentan: eso ya
  lo dice lo emitido. Es un aviso para revisarlo primero, no una marca.
- En el motor, «Por facturar» y lo nuevo salieron de `FacturasService` a
  `PorFacturarService` (`facturas/por-facturar.service.ts`): el servicio
  había pasado las 800 líneas.

**La boleta, solo a un particular.** BelIA proponía la boleta a todo evento
sin OC ni razón social, también a una empresa (Soprole #414, por ejemplo).
Con las boletas en pausa, la masiva habría intentado boletas que
facturacion.cl rechaza. Ahora propone la factura si hay OC o razones
sociales, o si el cliente no es particular; la boleta, solo a un cliente
cuyo tipo es particular (`client_types.es_particular`, doc 21). Un cliente
sin tipo no es particular. A una empresa sin datos de facturación le falta
su RUT: la masiva lo dice y se factura uno por uno, con «Crear cliente
nuevo» o los datos del receptor.

**Las boletas, en pausa.** No se construyó nada: facturacion.cl todavía no
tiene habilitada la boleta para Valle del Sol (la OT 377564 la pide, §9.18).
Recepción sigue con Facto; si alguien intenta una boleta en Eventia,
facturacion.cl la rechaza sin emitir, y «Probar la conexión» muestra las
boletas sin folios.

**Lo que cubren las pruebas:** `tests/por-facturar.spec.ts` (lo marcado va
aparte, el aviso del PDF y marcar o devolver solo un evento aceptado o
realizado de la empresa) y `facturas.spec.ts` (la boleta solo a un
particular). En la vitrina, `PorFacturar.test.tsx`.

### 9.25 Lo que sigue: lo recibido y el RUT que llena todo (07-11, en la noche)

Felipe, 07-11 en la noche, ya conectado en producción: *"¿ya trajiste las
facturas recibidas? ¿eso funcionará?"*; después, *"¿cómo lo podemos hacer
para que al momento de facturar, el sistema cargue todo solo con el RUT?
¿se podrá?"*, y *"deja el plan hecho"*. Este es el plan. **No se
construye sin su OK.** Aprobado esa misma noche (*"me parece perfecto el
orden, sumemos todo"*), junto con lo de las OC de §9.26.

**Lo recibido sí existe (corrige §9.22).** El manual de facturacion.cl
tiene un «Manual WebService de Compras» aparte
(`manualintegracion/archivomanualwscompras.php`), con dos servicios SOAP:
- **Libro de Compras** (`https://api.facturacion.com/WSFacturacion/Compra?wsdl`),
  método `ObtenerCompra`: los documentos del libro de compras de un mes
  (`periodo` AAAA-MM, obligatorio), con su XML y, con `Incluyelink` = 1,
  el enlace al PDF cedible. Filtra por RUT del emisor, tipo, folio, forma
  de pago y fecha de ingreso; `ConXML` = 1 trae solo los que llegaron con
  su XML de intercambio. Entra con el RUT y la clave de la empresa.
- **Panel DTE Recibidos** (`https://wss.facturacion.cl/WSDS/wspaneldte.asmx?wsdl`),
  con usuario, RUT y clave: `ConsultaPanelDte` (los pendientes de acuse:
  folio, tipo, RUT del proveedor, fecha de recepción en el SII, monto y si
  trae XML), `ObtenerPanelDte` (el XML de uno) y `Acuse` (aceptar o
  rechazar).
- El manual no dice que cuesten aparte (`ConsultaLibroVentas` y
  `getXMLDte` sí lo dicen). Se sabe probando.

**El plan de «Recibidos»**, en tres pasos:
1. **La prueba, solo lectura.** El motor le pide a `ObtenerCompra` el mes
   en curso con las credenciales de producción y muestra cuántos
   documentos trae, como «Probar la conexión». No guarda nada. Si responde
   que el servicio no está contratado, se le pregunta a facturacion.cl, y
   el costo lo decide Felipe.
2. **La lista del mes.** La pestaña «Recibidos» con el proveedor, su RUT,
   el tipo, el folio, la fecha, el neto, el IVA, el total y el PDF, con el
   mismo resumen y los mismos filtros de «Emitidos». Una copia en la base
   (`documentos_recibidos`, migración nueva) para no pedirle todo a
   facturacion.cl cada vez.
3. **Después, con otro OK:** «Aceptar» y «Rechazar» desde el panel
   (`Acuse`), dentro de los 8 días que da la ley para reclamar una factura.

**El RUT que llena todo.** Al escribir el RUT del cliente, Eventia llena la
razón social, el giro, la dirección, la comuna y la ciudad. Busca en este
orden:
1. **Lo guardado en Eventia.** Ya existe (§9.21, `GET
   /facturacion/razon-social?rut=`): la razón social guardada en cualquier
   cliente. Medido el 07-11 en producción: 0 guardadas, porque todavía no
   se factura nada desde Eventia; se llena sola con cada factura.
2. **Las facturas que ya emitió en facturacion.cl** (la última a mano fue
   la N° 379). El motor baja una vez sus PDF con `ObtenerPdf`, que viene
   incluido en el servicio, y lee el cuadro del cliente: Señor(es), RUT,
   giro, dirección, comuna y ciudad. Es texto del PDF, sin IA. Lo que calza
   por RUT con un cliente de Eventia queda como su razón social. Primero
   se prueba con una que `ObtenerPdf` también entregue lo emitido en la
   web.
3. **La nómina pública del SII** de las personas jurídicas
   (`sii.cl/sobre_el_sii/nominapersonasjuridicas.html`, actualizada en
   agosto de 2026): `PUB_NOMBRES_PJ` (la razón social), `PUB_NOM_ACTECOS`
   (las actividades, de donde sale el giro) y `PUB_NOM_DIRECCIONES` (las
   direcciones de la casa matriz y las sucursales). Una tabla con el RUT,
   la razón social, la actividad principal y la dirección de la casa
   matriz, para la empresa que nunca ha comprado. Antes de cargarla se
   mira el disco de producción (el 29-10 se llenó).
- Lo que llena el historial o el SII se ve antes de emitir y se puede
  corregir; lo corregido queda guardado en el cliente.

**Lo que no se puede:** preguntarle al SII en línea (su consulta de
terceros pide captcha), y la nómina no trae a las personas naturales: a
esas se les escriben los datos la primera vez, y desde ahí quedan
guardados.

### 9.26 Las OC que se leen solas y la factura por partes (07-11, en la noche)

**En producción desde el 08-11-2026** (PR #312). Medido esa mañana: al
abrir «Por facturar», BelIA leyó sola las 8 OC de Documentos en 6
segundos, y cada evento quedó con «Con OC», su número, su monto y su
estado. En la #460 (Municipalidad de Quillón) la OC dice $2.480.000 y la
cotización $1.640.000: lo revisa Felipe antes de facturar.

Felipe, 07-11 en la noche, con el plan de §9.25 aprobado (*"me parece
perfecto el orden, sumemos todo, lo dejo trabajando y lo reviso mañana
temprano"*):
- *"Con las órdenes de compra, cada vez que una se suba se debería leer y
  dejar todo listo para facturar."*
- *"Imagina la cotización de CCU, 20M, y el proveedor emite 2 OC, una por
  10 y otra por 10 (…) el sistema debe reconocer cuando esté por
  facturar, cuando esté facturado parcialmente y cuando esté todo
  facturado. Mismo caso: cliente emite OC por todo el monto pero pide
  facturar un % primero y otro % después (50 % y 50 % es un caso
  habitual, también puede ser 30 % y 70 %)."*
- *"De forma inicial deberíamos leer todas las OC y precompletar las
  facturas antes de colocar facturar… quizás un distintivo que diga con
  OC."*

**La OC se lee al subirla.** `POST /event-documents` con la categoría
`ordenes_compra` deja el documento y, si la empresa tiene Facturación,
BelIA lo lee por detrás (`OrdenesDeCompraService.leerAlSubir`, el mismo
`deDocumentos` de «Emitir DTE»). Quien sube no espera; lo que BelIA no
puede leer queda en el registro y se intenta de nuevo al facturar.
`QuotationsModule` importa `FacturacionModule` para eso (sin ciclo).

**La primera lectura.** Las OC que se subieron antes, o las que BelIA no
pudo leer, se leen solas al entrar a «Por facturar», una vez por visita
(`POST /facturacion/por-facturar/leer-ordenes`, tres eventos a la vez):
«BelIA está leyendo N órdenes de compra…», y bajo el cliente, en ámbar, la
que no pudo con su motivo. Lo que no pudo leer (un PDF que no es una OC,
una OC repetida) no se le vuelve a mandar a la IA en 12 horas: la primera
lectura repite el motivo; «Emitir DTE» y la subida sí lo intentan de nuevo.
Medido el 07-11 en producción: 9 PDF de OC en 7 eventos, ninguno leído. En
el laboratorio, esa noche, avisó los dos casos: el «Informe de evaluación
Crece 2026» subido como OC y una OC subida dos veces.

**Pendiente, parcial o facturado.** El evento y cada OC tienen su estado
(`estadoDeLaFacturacion`): pendiente si no se ha facturado nada, parcial si
algo, facturado si todo; $1 de redondeo se tolera. Lo facturado de cada OC
se cuenta con la cadena (`facturadoDeLasOC`): una factura anulada ya no
cuenta. En «Por facturar»:
- la columna «Estado»: «Pendiente», o «Parcial» con el % facturado debajo
  (una palabra y el detalle abajo, como pide Felipe);
- bajo el cliente, «Con OC» y una línea por OC: «OC 4500001 · $10.000.000
  · facturada», «… 30 % facturado» o «… pendiente»;
- bajo lo que queda, la OC que factura «Facturar»: la primera con saldo;
- los facturados completos en Eventia, abajo y plegados, en «Facturados en
  Eventia (N)».

**Cómo se porta con los casos de Felipe:**
- *Dos OC de $10M para una cotización de $20M:* el evento sale
  «Pendiente» con las dos OC pendientes. «Facturar» propone la primera OC
  por sus $10M, con su referencia 801. Emitida, el evento queda «Parcial,
  50 % facturado», la primera OC «facturada», y «Facturar» propone la
  segunda. Con la segunda, el evento pasa a «Facturados en Eventia». La
  masiva factura una OC por evento cada vez.
- *Una OC por todo, al 50 % y 50 % (o 30 % y 70 %):* en «Emitir DTE», bajo
  «Se llena desde», **«Qué parte»**: «Todo lo que queda», «50 %», «30 %» u
  «Otro %», de la OC elegida o de la cotización, con la base a la vista.
  BelIA arma esa parte (`parteDe`: el % de la base, al peso, nunca más de
  lo que queda), la OC y el evento quedan «Parcial, 50 % facturado», y la
  segunda vez «Todo lo que queda» es el otro 50 %. La factura parcial lo
  dice en una segunda línea de observaciones: «Factura parcial: 50 % de la
  OC N° 4500123» (o «de la cotización N° 523» sin OC). La primera línea
  sigue igual (Felipe aprobó el diseño esa noche: *"déjalo así"*).
- El candado de siempre: nunca más del 100 % de una OC (§5.3).
- *Una OC para dos eventos* (la Municipalidad de Quillón: la OC
  1213301-49-AG26, de $2.480.000, paga el foro de la #415 y el de la
  #460, $1.240.000 cada uno): **no se programa.** Felipe, 08-11: *"es un
  caso tan particular que es mejor no programarlo"*; y sobre facturar por
  partes: *"si es solo cambiar el monto lo cambio yo, listo, lo más
  simple siempre es lo mejor"*. Se factura cambiando el monto a mano en
  «Emitir DTE». Ojo: BelIA deja la OC entera en el evento donde la lee
  (en la #460 «Facturar» propone $2.480.000), y la misma OC en otro
  evento lleva su propia cuenta.

**Lo que cubren las pruebas:** `por-facturar.spec.ts` (los dos casos de
Felipe y la primera lectura), `borrador-de-factura.spec.ts` (el 50 %, el
30 % y el 70 %, el tope en lo que queda y la observación),
`event-documents-vendedor.spec.ts` (la OC subida se lee, otra categoría o
una empresa sin Facturación no). En la vitrina, `PorFacturar.test.tsx` y
`EmitirDte.test.tsx` («Qué parte»).

### 9.27 El RUT que llena todo: la nómina del SII (08-11, en la madrugada)

**En producción desde el 08-11-2026** (PR #312; migración 192 en las dos
bases).

El paso 3 del plan de §9.25 (*"me parece perfecto el orden, sumemos
todo"*). Los pasos 1 y 2 de ese orden:
- **Lo guardado en Eventia** ya existía (`GET /facturacion/razon-social`),
  pero ninguna pantalla lo usaba.
- **Las facturas ya emitidas en facturacion.cl** quedaron para después
  (solo se pueden probar en producción): hechas el 08-11, en §9.29.

**La nómina.** Migración 192: `sii_contribuyentes`, `sii_actividades` y
`sii_cargas`, sin `company_id` (datos públicos, de nadie). «Cargar la
nómina del SII» (`POST /facturacion/nomina-sii/cargar`, del administrador
con «Tarifario y conexión») corre por detrás:
1. baja de sii.cl los tres ZIP (unos 190 MB);
2. reparte los 3,37 millones de nombres por tramo de 100.000 RUT;
3. recorre los 3,8 millones de actividades y los 4,46 millones de
   domicilios, que vienen ordenados por RUT, de a tramo y con freno;
4. guarda una fila por empresa con actividades vigentes, de a mil, y al
   final borra las de otras cargas.

Medido el 08-11 con los archivos reales (sin la base): 1.709.121 empresas,
674 actividades, 28 segundos y unos 200 MB de memoria (con 256 MB de tope,
termina). Con readline se perdían líneas y la memoria llegaba a 764 MB: se
cambió por `lineasDelFlujo`. Queda fuera del respaldo diario. Una carga a la
vez; si falla, queda la anterior.

**Qué se toma de cada empresa** (`nomina-sii.ts`):
- **La razón social**, cortada a 100.
- **El giro.** El SII no marca la actividad principal: Valle del Sol tiene
  cuatro (hoteles, residenciales para turistas, restaurantes y compraventa
  de inmuebles), y CCU S.A., dos de oficina. Se propone la primera afecta
  a IVA (la de lo que vende); entre ellas, la más antigua. Va cortado a 40
  sin dejar un paréntesis abierto. Las demás se ofrecen con un clic.
- **La dirección.** El domicilio vigente más reciente: calle, número,
  bloque y oficina, cortado a 60. La comuna y la ciudad (o la comuna si no
  trae ciudad), a 20.

**En la factura** (`CamposDelReceptor`, en «Nuevo documento», «Crear
cliente nuevo» y «Editar receptor y referencias» del evento):
- con un RUT válido, busca lo guardado en Eventia y, si no, la nómina;
- llena **solo lo vacío**: lo escrito a mano no se pisa;
- dice de dónde salió: «Llenado con la nómina del SII» o «Llenado con la
  ficha de …»;
- del SII, sus otras actividades para cambiar el giro (desde el 08-11, en
  una lista: «El RUT arriba», al final de esta sección).

La búsqueda pasó a `@Permiso('boletas', 'facturacion_eventos')`, para que
sirva también al facturar un evento.

**«Nómina del SII»**, junto a «Probar la conexión» (el administrador):
cuántas empresas tiene y cuándo se cargó, «cargando… N empresas» mientras
carga, el motivo si falló, y «Cargar la nómina del SII» o «Cargar de
nuevo». El SII la pone al día una vez al año (los archivos de agosto).

**Lo que no hace:** las personas naturales no están en la nómina (se
escriben la primera vez), y no le pregunta al SII en línea (pide captcha).

**Lo que cubren las pruebas:** `nomina-sii.spec.ts` (el giro de Valle del
Sol, la dirección, la carga con ZIP de prueba, la falla del SII, la nómina
con pocas empresas, una carga a la vez y el dígito verificador),
`facturas.spec.ts` (lo de Eventia primero; si no, el SII) y, en la vitrina,
`CamposDelReceptor.test.tsx` y `NominaDelSii.test.tsx`.

**A producción:** primero el motor (que la deja fuera del respaldo),
después la 192 (mirando el disco: unos 300 MB) y la carga, de noche.
**Cargada en producción el 08-11 a las 05:05** (con la sesión de Felipe):
1.709.121 empresas y 674 actividades en 3 minutos y 28 segundos; la tabla
pesa 359 MB y la base quedó en 1,9 GB de 8. Probado en «Nuevo documento»
→ «Crear cliente nuevo» con el RUT 96.930.440-6, sin guardar ni emitir:
llenó la razón social, el giro, la dirección y la comuna, con «Otras
actividades en el SII».

**Cuando el RUT no trae nada, lo dice (16-11-2026).** Felipe escribió el 65.108.661-2, una agrupación que la nómina no trae (solo guarda a quienes tienen actividades vigentes), y *"no buscó nada"*: sí buscó, pero la pantalla callaba. Ahora `CamposDelReceptor` avisa en ámbar «No encontré datos para este RUT en Eventia ni en el SII: llénalos a mano. Al emitir quedan guardados en el cliente.», y «No pude buscar este RUT ahora…» si la búsqueda falla. El punto de más («65.108.661.-2») ya se limpiaba solo.

**Y desde el 16-11-2026 las agrupaciones entran a la nómina (§9.50):** las organizaciones sin fines de lucro (subtipos 811 a 820) sin actividades se guardan sin giro, y el 65.108.661-2 ya se llena solo.

**El RUT arriba (08-11; en producción desde el 08-11-2026, PR #314).** Felipe, después de probarlo
en producción: *"el rut debería aparecer arriba de los primeros para
ingresar, así el resto se rellena solo y se achura (¿es la mejor práctica
para evitar errores o lo dejamos editables?)"*; *"cuando hay más de 1 giro
detectado debería generarse una lista desplegable con una flechita para
elegir el giro"*; y que el correo quede en el cliente al emitir. Se le
recomendó achurar con una salida, vio la maqueta y dijo *"hazlo así"*.
- **El orden:** el RUT primero; después la razón social, el giro, la
  dirección con la comuna y la ciudad, y los correos.
- **Lo que trae el RUT, achurado** (en gris, con candado y sin contador),
  para no tocarlo por error. «Corregir datos» lo abre todo: el SII puede
  estar atrasado, o el cliente pide la dirección de una sucursal (la
  nómina trae la casa matriz). Lo que ya estaba o se escribe a mano queda
  abierto, y también lo que no cabe en la factura y, en el laboratorio,
  la razón social cortada de un PDF (§9.29).
- **El giro, de una lista** cuando el SII trae más de una actividad («N
  actividades en el SII»; la lista de la casa, con buscador). Reemplaza
  los botones de «Otras actividades en el SII». Otro giro se escribe con
  «Corregir datos».
- **Otro RUT** reemplaza lo que trajo el anterior y, si no lo encuentra,
  lo vacía. Lo escrito a mano se queda.
- **Los correos, siempre abiertos.** Ya se guardaban (`recordarReceptor`
  del motor): al emitir, la razón social con su correo queda en la ficha
  del cliente y el RUT la trae la próxima vez. Sin correo, la casilla lo
  dice: «Queda guardado en el cliente al emitir: la próxima vez se llena
  solo.»
- **Lo que cubren las pruebas:** `CamposDelReceptor.test.tsx` (el orden,
  lo achurado y «Corregir datos», la lista del giro, otro RUT y el aviso
  del correo).

### 9.28 «Recibidos»: el Libro de Compras (08-11, en la madrugada)

**En producción desde el 08-11-2026** (PR #312; migración 193 en las dos
bases).

Los pasos 1 y 2 del plan de «Recibidos» de §9.25, juntos: «Traer de
facturacion.cl» es la prueba (si el servicio no está contratado, lo dice
y no guarda nada) y, si responde, la lista del mes. El paso 3 (aceptar o
rechazar con `Acuse`) sigue esperando otro OK.

**El servicio** (`facturacion-cl/compras.ts`), visto en su definición
pública el 08-11 (`Compra?wsdl` y `?xsd=1`): SOAP en Java (JAX-WS) en
`https://api.facturacion.com:443/WSFacturacion/Compra`, método
`obtenerCompra` (espacio `http://api.facturacion.com/`, sin SOAPAction):
- pide `login` con `Rut` y `Clave` (en Base64, las mismas de la conexión),
  `periodo` AAAA-MM e `IncluyeLink` = 1;
- responde `WSPLANO` (`Resultado`, `Mensaje`, `Detalle`), con un
  `Documento` por cada recibido: su `XML`, el `RCV` (`recepcionSII`,
  `acuseSII`, `tipoCompra`) y el `LinkPDF`.

El XML se lee escapado, en Base64 (en ISO-8859-1, como lo emite el SII) o
en CDATA, sin confundir sus etiquetas con las del sobre. De cada uno se
toma quién lo emite (RUT y razón social), el tipo, el folio, la fecha, el
neto, lo exento, el IVA y el total.

**La copia** (migración 193, `documentos_recibidos`): una fila por emisor,
tipo y folio, con su mes, el enlace del PDF y lo del SII. Lo que vino sin
XML se cuenta y no se guarda.

**En la pantalla** («Documentos» → «Recibidos», `RecibidosDelMes`):
- el mes con sus flechas y «Traer de facturacion.cl» (con cuándo se trajo);
- cada documento con el proveedor y su RUT, el tipo y el folio, la fecha
  y cuándo lo recibió el SII, el neto, el IVA, el total y «PDF»;
- arriba, cuántos son y el total (las notas de crédito restan, en rojo);
- sin la conexión, el botón apagado y el porqué.

Lo ve y lo trae quien ve «Documentos» (`facturacion_documentos`:
operaciones y el administrador, de fábrica). Aceptar o reclamar lo recibido, en
§9.30.

**Lo que falta saber:** si su cuenta lo tiene habilitado o cuesta aparte.
Probado en el laboratorio el 08-11 (la empresa de prueba de
facturacion.cl, RUT 1-9): el servicio leyó el pedido y respondió
`Resultado` falso con «Empresa no Autorizada» (la pantalla lo muestra tal
cual y no guarda nada). O sea, el pedido está bien hecho y lo recibido se
habilita por empresa. La respuesta de Valle del Sol se ve en producción con
«Traer de facturacion.cl». Si también dice «Empresa no Autorizada», se le
pide a soporte de facturacion.cl que lo habilite; el costo lo decide
Felipe.

**Medido en producción el 08-11 (Valle del Sol), y cuesta aparte:**
«Traer de facturacion.cl» respondió *"No tiene activo el módulo
WSPANELDTE, este es un servicio adicional que debe ser contratado."* La
pantalla lo muestra tal cual y no guarda nada. Contratar el módulo lo
decide Felipe; sin él no hay lista de lo recibido. El acuse de §9.30 va
justo por ese servicio (`wspaneldte.asmx`).

**Lo que cubren las pruebas:** `recibidos.spec.ts` (el sobre sin las
credenciales a la vista, el XML en Base64, escapado y en CDATA, la
negativa, la falla del servidor, guardar lo traído y sin conexión) y, en
la vitrina, `RecibidosDelMes.test.tsx`.

### 9.29 Tus facturas anteriores: la segunda fuente del RUT (08-11, en la madrugada)

Felipe, 08-11, con la nómina del SII camino a producción: *"a producción y
luego con lo que falta... ¿qué pasó con buscar los datos solo con el
RUT?"*. Es el paso 2 del orden de §9.25, aprobado el 07-11.

**Por qué hace falta, medido el 08-11:**
- La agrupación de profesores jubilados de la factura N° 379 (la última
  que Felipe emitió a mano) **no está en la nómina del SII**. Las
  agrupaciones, juntas y clubes que no iniciaron actividades no salen ahí,
  y son clientes de siempre de Valle del Sol.
- Con las empresas, el SII da el giro que propone Eventia; la factura
  anterior trae el que se usó de verdad. A CCU, por ejemplo, el SII le
  propone «Alquiler de bienes inmuebles amoblados».

**Lo que hace:** «Leer mis facturas anteriores», junto a la nómina del SII
(lo ve el administrador, con «Tarifario y conexión»). Por detrás:
1. Pide a facturacion.cl cada factura (33) con `ObtenerPdf`, que viene
   incluido; el XML con `getXMLDte` cuesta aparte. Va desde la anterior a
   la siguiente que dice `ConsultarCAF`, hacia atrás, a lo más 1.000, una a
   la vez.
2. De cada PDF lee el cuadro del cliente (`texto-del-pdf.ts`, sin IA ni
   librerías). Los PDF de facturacion.cl los arma JasperReports con iText:
   cada texto viene con su posición. Se buscan «Señor(es)», «R.U.T.»,
   «Giro», «Dirección», «Comuna» y «Ciudad», y el valor que sigue a su «:»
   en la misma fila. Lo que no se puede leer (otro formato, un RUT que no
   calza) no se guarda.
3. Cada RUT queda con lo de su factura más nueva. La migración 194 trae
   `receptores_de_facturas_anteriores` y `lecturas_de_facturas_anteriores`
   (cuántas se pidieron, cuántas trajeron PDF y cuántos clientes salieron).
4. Si facturacion.cl deja de responder cinco veces seguidas, la lectura se
   corta y queda el motivo.

En el ambiente de prueba la empresa es compartida con otros integradores:
ahí solo se leen las facturas que emitió Eventia.

**El orden al escribir el RUT** (`GET /facturacion/razon-social`):
1. Lo guardado en Eventia, la razón social de un cliente.
2. Su última factura en facturacion.cl, con el aviso «Llenado con tu
   factura N° 379 del 01-11-2026: revisa que siga igual.».
3. La nómina del SII.

El PDF corta la razón social a 50 caracteres (medido en la N° 379). Si
llega con 50 y el SII la tiene entera, va la del SII. Si no, la pantalla
dice «La razón social viene cortada en el PDF: complétala.». Las
actividades del SII se ofrecen igual como giro.

**Lo que cambió del plan de §9.25:** decía que lo que calza por RUT con un
cliente de Eventia quedaba como su razón social. No se puede: desde la 184,
los clientes no tienen RUT (va en sus razones sociales, que en producción
eran 0 el 07-11). Lo leído queda por empresa y por RUT; al facturar a ese
cliente, la razón social se guarda en su ficha, como siempre.

**Probado** el 08-11, sin la base, con la factura N° 379 de producción (el
PDF que Felipe bajó el 07-11) y con la 9999839219 de prueba: los dos
formatos se leen enteros, con las tildes.

**Lo que cubren las pruebas:**
- `facturas-anteriores.spec.ts`: los dos formatos armados como los de
  facturacion.cl, uno de pdf-lib con el texto en hexadecimal, el RUT que no
  calza, de la más nueva a la más vieja, en prueba solo las de Eventia, sin
  conexión, una lectura a la vez y el corte.
- `facturas.spec.ts`: el orden y la razón social cortada.
- En la vitrina, `FacturasAnteriores.test.tsx` y
  `CamposDelReceptor.test.tsx`.

**A producción**, con su «a producción»: primero la 194 en la base, después
el motor y la vitrina, y al final «Leer mis facturas anteriores». Son unas
380 facturas, de 3 a 6 segundos cada una: media hora, por detrás.

### 9.30 Aceptar o reclamar lo recibido (08-11, en la madrugada)

El paso 3 del plan de «Recibidos» de §9.25 («después, con otro OK»).
Felipe, 08-11: *"a producción y luego con lo que falta"*. Lo construido se
prueba en el laboratorio; **usarlo con una factura de verdad es decisión
de Felipe**, porque tiene efecto legal.

**Por dónde va:** el «Panel DTE Recibidos» de facturacion.cl
(`https://wss.facturacion.cl/WSDS/wspaneldte.asmx`, medido el 08-11 en su
definición pública), un servicio ASMX aparte del de emitir, con la misma
entrada (`logininfo`: usuario, RUT y clave en Base64):
- `ConsultaPanelDte(login, folio, tipo, rutproveedor)` trae lo pendiente
  de acuse (sin filtros, todo): el folio, el tipo, el RUT del proveedor y
  la recepción en el SII.
- `Acuse(login, folio, tipo, rutproveedor, accion)`, con `a` para aceptar
  y `r` para rechazar (reclamar), responde verdadero o falso.
Lo demás del servicio (`ObtenerPanelDTE`, `ObtenerPdfDTE`, las guías) no
se usa.

**En «Recibidos»**, una columna «Acuse» con el estado en una palabra y el
detalle debajo:
- **Pendiente** (está en el panel), con el plazo: «quedan 3 días para
  reclamar», «hoy es el último día» o «ya no se puede reclamar (la ley la
  da por aceptada)». La ley 19.983 da 8 días corridos desde la recepción.
- Para el administrador (con «Documentos», `@DentroDe`), «Aceptar» y
  «Reclamar», cada uno con su confirmación: «¿Aceptarla ante el SII?
  Después no se puede reclamar.» y «¿Reclamarla ante el SII? El proveedor
  tendrá que anularla con una nota de crédito.». Vencido el plazo, solo
  «Aceptar».
- **Aceptada** o **Reclamada** desde Eventia, con quién y cuándo.
- Lo demás, lo que dice el libro del SII (`acuse_sii`), o «—».
- Si el panel responde que no («Empresa no Autorizada», por ejemplo),
  arriba: «Panel de recibidos: facturacion.cl dice «…»».

**Los resguardos del motor** (`RecibidosService.acuse`): solo un
documento que está en lo recibido de la empresa; una sola vez por
documento (si ya salió desde Eventia, 409 con quién lo hizo); reclamar
solo dentro de los 8 días; y cada intento, salga o no, queda anotado en
`acuses_de_recibidos` (migración 195: qué documento, qué se pidió, qué
respondió facturacion.cl, quién y cuándo; sin cambiar ni borrar).

**Medido el 08-11 en el laboratorio:** el panel SÍ responde para la
empresa de prueba (el Libro de Compras, no: «Empresa no Autorizada»,
§9.28), y no con el `WSPLANO` que muestra el manual, sino con una lista en
JSON: «[{"folio":"…","tipodte":"33","rutproveedor":"…","recepcionsii":
"2026-03-10T00:00:00Z","montototal":"…","xml":"True"}]». Se leen las dos
formas. Lo pendiente de la empresa de prueba es de otros integradores: no
se guarda ni se acusa (en el laboratorio no hay nada recibido que mostrar
en la lista).

**Lo que falta saber:** si la cuenta de Valle del Sol tiene el panel y el
Libro de Compras habilitados; se mira en producción con «Recibidos».
**Medido el 08-11 en producción (§9.28):** no los tiene. facturacion.cl
pide contratar aparte el módulo WSPANELDTE, el de este panel. Antes de
llevar §9.30 a producción, Felipe decide si lo contrata.

**Lo que cubren las pruebas:** `recibidos.spec.ts` (el ejemplo del manual,
la respuesta escapada, el sobre sin las credenciales a la vista, el acuse
con «a» o «r», la falla, el plazo de 8 días, aceptar con su anotación, la
negativa anotada, lo que no es de la empresa, dos veces, sin conexión y el
reclamo vencido) y, en la vitrina, `RecibidosDelMes.test.tsx`.

**A producción**, con su «a producción»: primero la 195 en la base, después
el motor y la vitrina.

### 9.31 «Por facturar»: el buscador y la revisión una por una (08-11)

**En el laboratorio y en producción desde el 08-11-2026** (PR #314). Felipe, mirando «Por facturar»
en el laboratorio, pidió cuatro cosas:
- *"buscador arriba, por rut, nombre cliente, persona contacto, nro de
  cotización etc. amplio"*;
- *"el botón ya no debería ser + nuevo documento, si no que facturar
  seleccionados, ahí debería desplegarse un modal con la misma estructura
  de documento (dejémoslo como pieza de estructura de factura/boleta) que
  ocupamos en nuevo documento, así puedo revisar una por una (como cuando
  reviso los pagos, con la flecha arriba con un botón de corregir y un
  botón de aprobar) y luego al final pinchar el facturar todas"*;
- *"abajo solo dejaría el botón ya está facturado, el facturar lo dejaría
  solo con el de arriba y si se va a facturar 1 solo, se selecciona y
  luego el botón facturar seleccionados"*;
- *"me parece extensa la cantidad de información por línea, el nro de OC
  está dos veces, quizás el resto de la información debería ser un
  recuadro que aparezca solo en el modal"*.

Se le dijo lo entendido con una maqueta y respondió *"sí, así"*.

**La lista:**
- **El buscador**, arriba: el N° de la cotización, el cliente, el
  contacto, el tipo de evento, el N° de cada OC y los RUT (de las razones
  sociales del cliente y de sus OC), con puntos, sin puntos o solo los
  números. Usa el criterio de todos los buscadores (`matchesSearch`: sin
  tildes, por palabras, en cualquier orden), y filtra también los dos
  plegados de abajo. Para esto, «Por facturar» trae de cada evento el
  contacto (el de la cotización, o el de la ficha) y los RUT del cliente
  (`eventosDesde`), y de cada OC su RUT (`ordenesDeLosEventos`).
- **«Facturar seleccionados (N)»**, junto al buscador. En esta pestaña
  reemplaza a «+ Nuevo documento», que sigue en «Documentos» y
  «Tarifario». Sin nada marcado, está apagado.
- **Cada fila, solo con sus columnas:** el evento con su tipo, el cliente
  con el distintivo «Con OC», la fecha, el estado, el total, lo emitido y
  lo que queda; y solo «Ya está facturado». Salieron «Facturar», las
  líneas de cada OC, la OC repetida bajo lo que queda, «N OC sin leer»,
  lo que BelIA no pudo leer y «Tiene factura en Documentos»: todo eso va
  en «Lo del evento», dentro de la revisión. Para facturar uno solo, se
  marca y se usa el botón de arriba. Los plegados de abajo también quedan
  sin las líneas de las OC.
- **Una factura por cada OC** (Felipe, 08-11, con la #481 de Santo Tomás:
  un evento, tres OC y tres facturas, *"una factura por cada OC"*). Un
  evento con varias OC con saldo entra a la revisión como un documento por
  OC, cada uno a nombre del comprador de su OC («1 de 3 · OC 33000132942»):
  se revisan, aprueban y emiten aparte, en la misma vuelta. BelIA lee el
  evento una sola vez (`revisarUnoParaLaMasiva` con la OC y una preparación
  compartida), «Lo del evento» marca la OC de esta factura y su barra
  cuenta lo de las anteriores del mismo evento. Lo cubren
  `RevisionDeLaFacturacion.test.tsx` y `revisarUnoParaLaMasiva.test.ts`.
  Probado en el laboratorio con la #423 y una segunda OC de prueba. **En
  producción desde el 08-11-2026** (PR #321, solo la vitrina).
- **Las columnas no se mueven** (Felipe, 08-11: *"se mueven todas las
  columnas cuando intento colocar algunas como facturadas"*). La pregunta
  «¿Ya se facturó fuera de Eventia? Sí, sacarlo · No» era más ancha que el
  botón y la tabla repartía las columnas según lo que traía cada fila.
  Ahora cada columna tiene su ancho (`table-fixed`); el cliente toma lo que
  sobra, con «Con OC» siempre a la vista y el nombre cortado con «…» si no
  cabe; y la pregunta cabe en el lugar del botón: «¿Sacarlo? Sí · No».
  Medido en el laboratorio a 1.440 px: las columnas quedan iguales al
  preguntar, al cancelar y al buscar. **En producción desde el
  08-11-2026** (PR #317, solo la vitrina).

**La revisión** (`RevisionDeLaFacturacion`), una ventana que **reemplaza a
la facturación masiva** de §9.21 (`FacturacionMasiva` se borró):
- BelIA arma el documento de cada evento marcado como «Emitir DTE» al
  abrirse (`revisarUnoParaLaMasiva`: factura o boleta, desde la OC con
  saldo o desde la cotización).
- **Uno por uno**, con las flechas arriba («#423 · cliente», y debajo «2
  de 5 · 1 aprobada»), como los días de las fichas en Personas.
- Arriba, **«Lo del evento»**: sus OC con su estado, las que BelIA no ha
  leído y por qué no pudo (lo de la primera lectura), «Tiene factura en
  Documentos», los avisos del motor y lo que falta. Gris si solo informa;
  ámbar si hay algo que mirar.
- Abajo, **el documento** con las secciones de «Nuevo documento»
  (`DocumentoDelDte`, la pieza de la factura y la boleta para leer, con
  `Seccion`): Documento (tipo, emisión, condición de pago y las
  observaciones), Destinatario, Ítems (precio con IVA y total, como en
  «Nuevo documento»), Referencias y Totales (los del motor). No muestra el
  N° que sigue: cada una toma el suyo al emitir.
- **«Corregir»** abría el «Emitir DTE» del evento; desde la tarde del
  08-11 abre el mismo documento con casillas (§9.32). Corregir uno ya
  aprobado lo deja sin aprobar hasta que se apruebe de nuevo.
- **«Aprobar»** lo deja listo tal como se ve y pasa al siguiente que
  falta. Lo que no está listo no se aprueba: el botón queda apagado y
  «Lo del evento» dice qué le falta.
- **«Facturar las N aprobadas»** pregunta antes («¿Emitir N documentos por
  $X en total? Emitidos no se borran.») y las emite una tras otra; si una
  se corta o no sale, se detiene ahí, y lo emitido queda emitido. Al
  final, la ventana dice qué salió de cada una («Factura N° … emitida»,
  «Por confirmar» o el error). Las que no se aprobaron no se emiten.
- Con algo aprobado, o emitiendo, la tecla Escape no cierra la ventana.

**Lo que cubren las pruebas:** en la vitrina, `PorFacturar.test.tsx` (la
fila solo con sus columnas, «Facturar seleccionados» con los marcados, lo
que BelIA no pudo leer llega a la revisión, y el buscador por contacto,
RUT con y sin puntos, N° y OC), `RevisionDeLaFacturacion.test.tsx` (las
flechas, aprobar y saltar, solo se emiten las aprobadas, lo que falta no
se aprueba, «Corregir» y si una no sale) y `EmitirDte.test.tsx`
(«Aprobar» devuelve lo corregido sin emitir). En el motor no cambia
ninguna regla: solo vienen más datos para buscar.

**En producción desde el 08-11-2026** (PR #314): solo el motor y la vitrina, sin migración.

### 9.32 «Corregir» con la pieza de «Nuevo DTE», y la fecha de emisión (08-11)

**En el laboratorio y en producción desde el 08-11-2026** (PR #314). Felipe, viendo «Corregir» en la
revisión (el «Emitir DTE» del evento): *"no me gustan todos estos chip...
se pueden mejorar, mira la cantidad de información, podemos replantear
esto"*. Se le mostró una maqueta (el mismo documento por secciones, con
casillas; los avisos una sola vez) y respondió *"me parece mejor, si
arreglas esta pieza también se arregla desde el botón + nuevo documento
(debería llamarse + nuevo DTE)"*. Y sumó: *"revisa cómo funcionan las
fechas de emisión, creo que se puede elegir qué fecha ponerle dentro de
ciertos límites (…) revisa cómo funciona a nivel SII, cómo funciona a
nivel facturacion.cl, e inclúyelo en este sprint"*.

**La pieza común.** La factura de «Nuevo DTE» (`FacturaNueva`) y
«Corregir» de la revisión (`CorregirDte`) usan las mismas secciones y las
mismas piezas:
- **Documento** (`SeccionDocumento`): el tipo (fijo en «Nuevo DTE»; en el
  evento, una lista: factura o boleta), de dónde se llena (solo el evento:
  sus OC con saldo o la cotización, en una lista), la fecha de emisión y
  la condición de pago (una lista: crédito a 30, 45 o 60 días, o
  contado). Debajo, solo el vencimiento, y el aviso de la Ley 19.983 si
  pasa de 30 días. Cambiar el tipo o la fuente le pide a BelIA el
  documento de nuevo, y se conservan la fecha y la condición elegidas.
- **Destinatario**: en el evento, la razón social del cliente en una lista
  si tiene varias (o «Otra razón social»), y los datos con el RUT arriba
  (`CamposDelReceptor`, §9.27). Lo que el SII pide y falta va **en rojo en
  su casilla** («Giro · falta»), en vez de un aviso aparte. La boleta,
  solo el correo.
- **Ítems** (`LineasDelDte`), **Referencias** (`ReferenciasDelDte`) y
  **Totales** (`TotalesDelDte`), las de siempre.
- Salieron los chips de «Factura / Boleta», «Se llena desde», «Qué
  parte» (50 %, 30 %, otro %: para facturar una parte se cambia el monto,
  Felipe, 08-11: *"si es solo cambiar el monto lo cambio yo"*), y los
  avisos repetidos («BelIA no pudo leer…» iba dos veces; lo que faltaba,
  tres). Los avisos van una sola vez, en «Lo del evento».
- En la ventana, corrigiendo, abajo: «Cancelar», «Listo» (vuelve al
  documento con lo corregido, sin aprobarlo) y «Aprobar» (apagado hasta
  que el motor diga que está listo). «Corregir» parte de lo que se está
  revisando (lo de BelIA o lo ya corregido): `revisarUnoParaLaMasiva`
  guarda la preparación y el borrador de BelIA para no pedírselos de
  nuevo.
- Se borraron `EmitirDte`, `EditarReceptor` y `CondicionDePago` (y sus
  pruebas): nadie más los usaba. El motor no cambia: las mismas rutas
  `preparar`, `borrador`, `revisar` y `emitir` del evento.
- El botón de arriba se llama **«+ Nuevo DTE»** (antes «+ Nuevo
  documento»), y su ventana, «Nuevo DTE».

**La fecha de emisión, medida ese día:**
- **El SII.** La fecha de emisión del DTE (`FchEmis`) es la «fecha de
  emisión contable del documento»; el formato solo pide una fecha válida
  entre 2003-04-01 y 2050-12-31 (Formato DTE v2.2). Su propio facturador
  la propone en el día y deja cambiarla (*"toma por defecto la fecha
  actual y puede ser modificada por el usuario"*, guía del Portal
  MIPYME). Aparte quedan la fecha y hora de la firma (`TmstFirma`, que
  pone facturacion.cl al firmar) y la de recepción en el SII, desde la
  que corren los 8 días para reclamar. La vigencia de los folios (6 meses
  desde su autorización) se mira contra la firma, no contra la emisión
  (rechazo CAF-3-517).
- **La ley del IVA** (DL 825, art. 55): la factura va en el momento de la
  venta; en los servicios, en el mismo período tributario (el mes) en que
  se paga o se pone a disposición; con guías de despacho, hasta el décimo
  día del mes siguiente, con fecha del mes de las entregas.
- **El Registro de Ventas** la pone en el mes de su fecha de emisión: una
  factura con fecha del mes anterior cae en el IVA de ese mes, que se
  declara en el F29 hasta el día 20 (los facturadores electrónicos que
  declaran y pagan por internet; el plazo general es el 12).
- **facturacion.cl** la recibe en `FechaEmision` (AAAA-MM-DD) y su manual
  no le pone otro límite. Eventia ya la mandaba, siempre con la de hoy.

**Lo que deja Eventia** (`facturas/fecha-de-emision.ts`, el más simple
que respeta todo eso): la de hoy si no se elige; **hasta el último día del
mes en curso**; **hasta el día 20, desde el 1 del mes anterior**; desde el
21, solo el mes en curso. Al partir no dejaba fechas futuras; Felipe
preguntó *"¿emitir con una fecha posterior, ejemplo hoy con fecha 30 de
noviembre, se puede?"*: el SII no lo prohíbe (un informe de Círculo Verde
de 2019 dice que su plataforma las acepta y que la factura vale desde ese
día; ninguna norma fija cuántos días), y dentro del mes no cambia el IVA
en que cae. Dijo *"sí, hazlo, pruébalo"*. El pedido lleva `fecha_emision` (solo la factura;
la boleta va con la del día), la revisión devuelve el rango (`emision`:
desde y hasta) para la casilla, y una fecha fuera del rango no deja
emitir («La fecha de emisión va del 01-10-2026 al 30-11-2026»). El
vencimiento, los plazos de las notas y lo facturado del mes salen de la
fecha elegida, porque es la que queda en el documento. Si Felipe declara
el F29 antes del 20, se puede bajar a 12 (`DIA_DEL_F29`).

**Probado el 08-11 en el ambiente de prueba de facturacion.cl:** la
factura N° 9999839228 de $1.000, emitida ese día con fecha 30-11-2026,
salió con esa fecha (en el archivo y en su PDF, que llegó solo; vence el
30-12). Dejó a la vista un error: Eventia anotaba como fecha del documento
la «Fecha» con que responde facturacion.cl, que es **cuándo lo procesó**
(el 08-11). Desde entonces se anota **la del archivo**: al emitir
facturas, notas y boletas, y al «Comprobar» lo que quedó por confirmar
(antes, el día en que se comprobaba). La de esa factura de prueba se
corrigió a mano en la base del laboratorio.

**Lo que cubren las pruebas:** en el motor, `fecha-de-emision.spec.ts`
(el rango, enero, la elegida, la futura y la anterior al rango),
`facturas.spec.ts` (fuera del rango no se manda nada), `emision.spec.ts`
(la fecha anotada es la del documento) y `notas.spec.ts` («Comprobar»
deja la fecha del archivo); en la vitrina,
`SeccionDocumento.test.tsx`, `CorregirDte.test.tsx` (las secciones sin
chips, lo que falta en rojo, lo corregido sube listo, otra fuente le pide
a BelIA), `FacturaNueva.test.tsx` (las listas y la fecha) y
`RevisionDeLaFacturacion.test.tsx` («Listo» y «Aprobar» de lo corregido).

**En producción desde el 08-11-2026** (PR #314): el motor y la vitrina, sin migración.

### 9.33 Dos pasos para emitir, el PDF solo y el XML a pedido (08-11)

**En el laboratorio y en producción desde el 08-11-2026** (PR #314). Felipe, después de emitir en
producción la factura N° 381 de $100 y la nota de crédito N° 115 que la
anula: *"3 aprobaciones para emitir un documento me parece raro"*; *"¿no
se puede descargar inmediatamente el PDF? el botón pedir PDF para cada
factura creo que no me pinche"*; y *"¿el XML no lo trae esto
facturación.cl?"*. Se le propuso lo de abajo y dijo *"ok"* a las dos
primeras, y del XML: *"debería ser solo en los pocos casos donde los pide
el cliente, con un botón (puede ser el mismo de ver XML, que si lo pincho
lo pide a facturacion.cl)"*.

**Dos pasos para emitir.** «Crear documento» muestra el documento tal
como saldrá (`VistaPreviaDelDte`), y su «Emitir» emite: ya no pregunta
«¿Emitir la factura N° … por $…?», porque la vista previa es la revisión.
Vale para los cuatro documentos de «Nuevo DTE». En la revisión de «Por
facturar», el botón dice cuántas y por cuánto («Facturar las 2 aprobadas ·
$1.190.000») y emite sin volver a preguntar: cada una ya se aprobó.

**El PDF, solo.** Medido en producción el 08-11 (registro del motor): la
factura N° 381 salió a las 10:19 sin su PDF, porque facturacion.cl todavía
no lo tenía; Felipe lo trajo con «Pedir el PDF» a las 10:21. La nota N° 115
también salió sin PDF. Felipe: *"debe ser un tema de cuánto se demora
facturación.cl en emitir y generar, entonces si es en el mismo acto no
está"*, y *"prueba con 5 a 10 segundos"*.
- Al emitir (factura, boleta y notas), si el PDF no llega, el motor lo
  vuelve a pedir solo, por detrás, a los 5 y a los 10 segundos, y después
  a los 20 y 40 segundos, al minuto y medio, a los 3 minutos y medio y a
  los 8 minutos y medio (`REINTENTOS_DEL_PDF_MS`,
  `guardarCopiaDelPdfAlEmitir` en `facturas/copia-del-pdf.ts`). Quien emite
  no espera. Si alguien ya lo trajo, no se pide de nuevo; si nunca llega,
  queda en el registro.
- La lista «Documentos» se pone al día sola cada 5 segundos mientras un PDF
  viene en camino (hasta 30 veces), así los íconos se encienden sin hacer
  nada.
- Salió el botón «Pedir el PDF». Si todavía no está, «Ver» y «Descargar»
  lo traen de facturacion.cl en el mismo clic (`POST
  /facturacion/documentos/:id/pdf`, que ahora devuelve dónde quedó); «Ver»
  abre el visor apenas llega (`abrirAlMontar` de `FileViewLink`).

**El XML, a pedido.** facturacion.cl lo entrega con `getXMLDte`, un método
que su manual marca con «Costo Adicional»; al emitir solo devuelve el
folio, el resultado y los enlaces al PDF. El ícono del XML de la lista
dejó de estar apagado: al pincharlo, el motor se lo pide a facturacion.cl
(`POST /facturacion/documentos/:id/xml`, `obtenerXml` del SOAP) y se baja
tal cual, en ISO-8859-1. No se guarda: se pide cada vez. Medido el 08-11
en el ambiente de prueba: facturacion.cl entregó el XML de la factura
9999839219, pero como Base64 solo, no dentro de «Mensaje» como dice su
manual; se leen las dos formas (`leerXml`). Si facturacion.cl
no lo entrega (por ejemplo, porque el método no está contratado), la
pantalla dice lo que respondió. El costo se suma a la OT de WSPANELDTE
(«4. El valor del método getXMLDte»), y lo decide Felipe.

**Lo que cubren las pruebas:** en el motor, `copia-del-pdf.spec.ts` (llega
al emitir, llega en un reintento, ya lo trajo alguien, nunca llega),
`soap.spec.ts` (el XML en Base64 y lo que responde si no) y `notas.spec.ts`
(la acción `xml` y su puerta); en la vitrina, `ListaDeDocumentos.test.tsx`
(sin «Pedir el PDF», el PDF en un clic y el XML con su botón),
`BoletaNueva`, `NotaNueva` y `RevisionDeLaFacturacion` (sin la pregunta).

**En producción desde el 08-11-2026** (PR #314): el motor y la vitrina, sin migración.

**Medido en producción ese mismo día:** «Ver» de la NC N° 115 trajo su PDF
de facturacion.cl en un clic (quedó guardado a las 12:23), pero el visor
no se abrió: la fila se refrescaba con el PDF antes de saber que había
que abrirlo, y `FileViewLink` solo miraba `abrirAlMontar` al montarse.
**Arreglado en el laboratorio** (08-11): el visor se abre también cuando
el pedido llega después, y `alCerrar` lo olvida al cerrarlo, para que no
se abra de nuevo si la fila vuelve a aparecer (`ListaDeDocumentos.test.tsx`:
«"Ver" trae el PDF que falta y abre el visor en el mismo clic», que falla
sin el arreglo). Probado en el laboratorio con la factura 9999839228 sin
su PDF: un clic lo trajo y lo abrió. **En producción desde el 08-11-2026**
(PR #315, la vitrina), con el OK de Felipe («sí a ambos»), junto con lo
del XML que sigue.

**El XML, medido en producción el 08-11** (con el OK de Felipe, en la
factura N° 381 y sin descargar nada): facturacion.cl respondió con una
falla, «Esta opcion es un servicio adicional solo para clientes que lo
contraten». No viene en el plan. **Lo que decidió Felipe:** él consulta
el precio; si lo cobran, el XML queda a pedido con su botón, como está, y
si no lo cobran, se trae solo al emitir, igual que el PDF. La pantalla
mostraba dos avisos equivocados: «El sistema no puede leer la base de
datos…», porque el motor respondía con un 503 y la vitrina avisa todo 503
como la base (`api.ts`), y «facturacion.cl no responde: Server was unable
to process request…». **Arreglado** (08-11; en producción desde el
08-11-2026, PR #315, el motor): la falla
de `getXMLDte` es su respuesta (`obtenerXml`) y la pantalla dice «El XML
es un servicio adicional de facturacion.cl y no está contratado.». Todo lo
demás de facturacion.cl, y la conexión sin credenciales, responde con un
502 y con lo que dijo, sin el envoltorio de .NET (`queDijo`): «facturacion.cl
respondió: …» o «facturacion.cl no responde: …». Lo cubren `soap.spec.ts`
y `xml-a-pedido.spec.ts`, que fallan sin el arreglo.

### 9.34 La barra de lo facturado en «Lo del evento» (08-11)

Felipe, 08-11, revisando la #460 de la Municipalidad de Quillón: *"acá
sería interesante tener el monto en valores del evento, quizás una
barrita de lo que ya está facturado (ejemplo Rudel debo meter una OC de
adelanto de 4M) y el resto queda pendiente"*. Vio la maqueta y dijo *"si
dale armalo"*.

- Arriba de «Lo del evento» (`LoDelEvento.tsx`, `BarraDeLoFacturado`):
  «Evento $10.000.000», una barra y debajo «Facturado $X · Esta factura
  $Y · Queda $Z». Verde lo ya facturado, azul lo de este documento y
  gris lo que queda. En la boleta dice «Esta boleta».
- Lo facturado es el `emitido` de «Por facturar» (la cuenta del motor,
  con las notas de crédito restando, §9.26); lo de este documento, el
  total de su revisión (`vista.montos.total`), también mientras se
  corrige. Solo pantalla: el motor ya mandaba las dos cifras.
- Si con este documento se pasa del total del evento (más de $1, el
  redondeo de siempre), lo dice en ámbar, «Con esta factura se pasa del
  evento por $840.000», y el recuadro queda ámbar. Pasó en la #460: la OC
  por $2.480.000 contra una cotización de $1.640.000. No frena: si hay
  OC, manda la OC (E4).
- El adelanto de Rudel: la factura de la OC de $4M deja el evento en
  «Parcial, 40 %», y lo que queda sigue en «Por facturar».
- Lo cubre `LoDelEvento.test.tsx`.
- **En producción desde el 08-11-2026** (PR #319, solo la vitrina), con el
  «ok» de Felipe.
- **El recuadro azul** (Felipe, 08-11: *"ese cuadro ámbar, podría ser un
  cuadro azul más bonito? lo encuentro todo fome en cuanto a diseño"*; con
  la maqueta: *"me parece bien el recuadro"*). Siempre azul: el total del
  evento grande arriba, la barra más gruesa, Facturado / Esta factura /
  Queda en columnas que no se mueven (sin el documento, «—»), y lo que hay
  que mirar en su propia franja ámbar (roja si no cuadra); las OC y los
  avisos abajo, en chico. **En producción desde el 08-11-2026** (PR
  #321, solo la vitrina).
- **El documento nuevo a todo el ancho** (Felipe, 08-11, con «Nueva
  factura electrónica»: *"acá deberíamos aprovechar el ancho también"*): la
  pantalla de la factura, la boleta y la nota ya no se queda en el
  `max-w-5xl`, igual que la lista. **En producción desde el 08-11-2026** (PR
  #321).

### 9.35 El nombre del PDF y sin la descripción larga (08-11)

**El nombre.** Felipe, 08-11: *"cuando descargo la factura el nombre puede
ser FXXXXX_ CLIENTE _ NRO COTIZACIÓN_OC SI TIENE"*. Queda
«F383_Municipalidad de Quillón_460_1213301-49-AG26.pdf»
(`facturas/nombre-del-pdf.ts`):
- La letra del documento con su folio: F (factura), B (boleta), NC (nota
  de crédito) y ND (nota de débito).
- El cliente como está en Eventia, más corto que la razón social; si el
  documento no es de un evento, la razón social, y en la boleta suelta, la
  cabaña.
- El N° de la cotización y la OC si tiene. Lo que falta no se pone.
- Sirve para «Descargar» y para el título del visor (el motor lo manda en la
  lista, `nombre_del_pdf`), y para la copia que queda en Documentos →
  Facturas del evento. En el balde va sin tildes ni espacios
  («F383_Municipalidad_de_Quillon_460_1213301-49-AG26.pdf»). Lo ya emitido
  cambia solo al descargarlo; su copia en Documentos conserva el nombre de
  antes.

**Sin la descripción larga.** Felipe, 08-11, con la factura N° 383: *"la
descripción corta y larga se pisan, quizás deba evitar usar la descripción
larga si no puedes tú darle espacio"*. La larga la dibuja facturacion.cl
encima de la raya del ítem y le cambia las comas por puntos; el diseño es de
ellos (el servicio incluye el «diseño inicial de impreso») y el archivo no
admite saltos de línea, así que desde Eventia no se le puede dar espacio.
Desde el 08-11:
- Eventia ya no la llena sola (`glosaYDescripcion`): todo va en la glosa de
  80, y lo que no cabe se corta en una palabra, sin «...».
- El detalle del evento sin OC deja primero la cotización (va igual en las
  observaciones) y después las personas, para caber en los 80.
- Si la descripción de la OC pasa de 80, la revisión avisa «La descripción
  de la OC pasa de 80 caracteres y va cortada: revísala.».
- «+ Descripción larga» queda para escribirla a mano. El arreglo de fondo es
  de facturacion.cl: Felipe lo suma a su consulta.

**Lo que cubren las pruebas:** `nombre-del-pdf.spec.ts`, `borrador-de-factura.spec.ts`
(la glosa cortada sin larga, el evento con niños y el aviso de la OC),
`facturas.spec.ts` (la copia en Documentos con el nombre nuevo) y, en la
vitrina, `ListaDeDocumentos.test.tsx` (el nombre al descargar).
**En producción desde el 08-11-2026** (PR #320, el motor y la vitrina, sin
migración), con el «ok» de Felipe y su *"vamos con todo lo demás"*.

### 9.36 Traer una factura emitida fuera de Eventia (08-11)

Felipe, 08-11, con la #481 de Santo Tomás: las N° 374 y 375 se hicieron
el 30-10 en la página de facturacion.cl, cada una por el 50 % de su OC, y
hay que anularlas para facturar una por OC. *"¿podrás traer estas facturas
para hacer las notas de crédito desde acá o las debo hacer desde
facturación?"*; con las dos opciones a la vista, *"ok vamos con la 2"*.

**Lo que hace:** en «+ Nuevo DTE», «Traer factura emitida fuera de Eventia»
(quien tiene las notas, el administrador). Se escribe el N°:
1. «Leer de facturacion.cl»: el motor le pide el PDF a facturacion.cl
   (`ObtenerPdf`, que viene incluido) y lo lee sin IA
   (`facturas-traidas/leer-factura-del-pdf.ts`, sobre los textos con su
   posición de `texto-del-pdf.ts` de §9.29). Medido en la N° 374 de
   producción: el N°, la fecha, el cuadro del cliente (cada valor hasta la
   columna de la derecha, donde van la condición de pago y el vencimiento:
   «CREDITO» no es parte del giro), la referencia («en ORDEN DE COMPRA :
   Nro. … del …»), el detalle bajo «Descripción · Cant. · Precio Unit. ·
   Total» (una fila sin montos sigue la descripción larga) y los totales
   («Exento:» y «Neto:» van en la misma fila).
2. Se mira lo leído: el cliente, la OC y su evento, los ítems y los
   totales.
3. «Traer a Eventia»: queda en la lista como emitida, con «traída de
   facturacion.cl» en su línea chica (`respuesta.traida`; la lista lee solo
   esa marca de la respuesta). Si su OC está en Eventia, queda en ese evento
   y cuenta en «Por facturar». Su PDF es el que ya estaba subido a
   Documentos → Facturas del evento (si el nombre trae su N°, como
   «F374.pdf»); si no, una copia propia con el nombre de §9.35.

Desde la lista se anula o rebaja con su nota, como cualquier otra: la nota
toma sus líneas, su receptor, su N° y su fecha.

**Lo que no se trae:** lo que no cuadra (el neto y el IVA que no suman el
total, un IVA que no es el 19 %, líneas que no suman el neto), un PDF que
no es una factura electrónica de facturacion.cl, una con descuento por
línea, una que ya está en Eventia y, en el modo simulado, nada. Mejor no
traer que traer mal. Sin vencimiento impreso, la condición de pago queda
sin decir.

**Lo que cubren las pruebas:** `facturas-traidas.spec.ts` (la N° 374 con
sus posiciones de producción y datos inventados, el precio con decimales,
la descripción larga, el vencimiento a la derecha del RUT, lo que no
cuadra, y traerla: con su evento, con el PDF ya subido o su copia, dos
veces no, otro N°, simulado) y, en la vitrina, `TraerFactura.test.tsx`.

**En producción desde el 08-11-2026** (PR #322, el motor y la vitrina,
sin migración).

**El nombre que facturacion.cl corta (08-11, esa misma tarde).** Leída en
producción, la N° 375 dijo «CORPORACION CENTRO DE FORMACION TECNICA
SANTO»: el PDF de facturacion.cl deja la razón social en un solo renglón y
lo que no cabe se pierde (el «TOMAS» no está en ninguna parte del PDF; la
N° 374, «CORPORACION INSTITUTO PROFESIONAL SANTO TOMAS», cupo justo). La
nota de crédito copia el nombre de la factura que anula, así que Felipe
eligió *«Sí, con nombre del SII»*: si la nómina del SII (§9.27) tiene,
para el mismo RUT, un nombre que empieza con las palabras del PDF y sigue,
va el del SII (`facturas-traidas/nombre-del-sii.ts`, sin importar tildes,
mayúsculas ni espacios); si dice otro nombre, o no lo tiene, queda el del
PDF. La pantalla lo dice bajo la razón social («Completo según el SII:
facturacion.cl lo cortó en su PDF») y el nombre del PDF queda anotado en
`respuesta.razon_social_del_pdf`. Y como la traída suele ser de un mes
anterior (la 374 es del 30-10 y se trajo el 08-11), la lista vuelve
desde ese mes hasta hoy, con la traída marcada (`ListaDeDocumentos`,
`desde`; si queda a más de un año, solo su mes). La N° 374 se trajo esa
tarde con el motor del PR #322; la 375 se trae con este arreglo.
**En producción desde el 08-11-2026** (PR #323, el motor y la vitrina,
sin migración).

**Las notas de crédito, también (08-11, esa noche).** Al anular la 374
desde Eventia, facturacion.cl respondió *«El documento Tipo 33, folio 374
ya fue anulado previamente»* (la nota quedó rechazada, sin folio). Leídas
la 376 a la 380 sin guardar: la 374 y la 375 se habían anulado en la
página de facturacion.cl y el 30-10 se volvieron a emitir como la 377 (CFT)
y la 378 (IP), con «MENU ADULTO | MENU NIÑO». Felipe: *"nos pidieron
anularlas porque no estaban bien emitidas… y la segunda que hay que emitir
son las que hay que anular… tráete las notas de crédito y las facturas"*.
Las facturas 377 a 380 se trajeron esa noche; para las notas, la puerta
del motor acepta `tipo` 61:
- la NC sale con la misma plantilla, medida en la NC N° 115 de producción
  y en las N° 113 y 114 de la página (que Felipe bajó esa noche: el título
  va en dos renglones, «NOTA DE CREDITO» y «ELECTRONICA», y se lee junto,
  sobre el N°) y, en la referencia, la razón y el
  documento que modifica («Test en FACTURA ELECTRONICA : Nro. 381 del
  08-11-2026»); la referencia se busca por los nombres conocidos, así una
  razón con «en» no se la come;
- el documento que modifica tiene que estar en Eventia (si no, «tráela
  primero»): la nota entra a su cadena (§9.5) con `modifica_id`, su evento
  y su OC, y la factura queda «Anulada por NC N° …»;
- el código de referencia no se imprime (el XML, que lo trae, se cobra
  aparte): se saca de los montos (`nota-traida.ts`): por el total del
  documento anula, en cero corrige un texto, por menos rebaja; por más, no
  se trae. La fila lo anota (`respuesta.codigo_por_los_montos`).

**Sin pantalla (08-11, esa noche).** Felipe: *"sin botón traer, solo
hazlo tú y cárgalo en producción: es un botón que solo se usará esta
vez"*. «Traer factura emitida fuera de Eventia» salió de «+ Nuevo DTE»
(`TraerFactura`, con su nota «Completo según el SII» y la lista que abría
desde el mes de la traída). Queda la puerta del motor
(`POST /facturacion/documentos/traer`, el administrador con el permiso de
las notas), que usó el asistente esa noche para traer la historia de la
#481; si algún día hace falta de nuevo, la pantalla está en la historia
del repositorio (PR #322 y #323). En la lista, lo traído sigue diciendo
«traída de facturacion.cl».

**En producción desde el 08-11-2026** (PR #324, el motor y la vitrina,
sin migración).

### 9.38 La barra de la OC aparte de la del evento (08-11)

Felipe, 08-11, facturando Santo Tomás por OC: *"las barritas de arriba me
mezclan el evento con la orden de compra. Entonces no sé de la orden de
compra cuánto tengo facturado y del evento cuánto tengo facturado. Son dos
cosas distintas"*; con la maqueta a la vista, *"sí, hazlo así"*. En «Lo
del evento» (`LoDelEvento`), cuando el documento va contra una OC, primero
la OC con su propia barra («OC 33000132942 · $5.611.559»: facturado de esa
OC, esta factura y lo que le queda), y debajo la del evento («Evento #481»,
como antes). Sin OC, solo la del evento. Abajo quedan las otras OC del
evento; la del documento ya no se repite ahí. La revisión le pasa la OC
del documento también cuando el evento va con una sola
(`orden_de_compra_id` del borrador). Solo pantalla.

### 9.50 Las agrupaciones en la nómina del SII (16-11)

Felipe, 16-11-2026: *"cuando agregué el rut 65.108.661-2 (por facturar y no
estaban los datos del cliente) y no buscó nada"*, *"como trabajo harto con
agrupaciones, ¿hay algún lado donde podamos traer esa info?"* y *"si carga
todas las agrupaciones por favor"*. El gerente decidió el alcance, el giro y
que va sin migración.

**Qué entra.** Hasta hoy la carga (§9.27) guardaba solo a quien tiene
actividades vigentes: 1.709.121 de 3.373.630 personas jurídicas. Ahora
entran también las **organizaciones sin fines de lucro sin actividades**:
los subtipos 811 a 820 de `CODIGO_TIPO_SUBTIPO` (junta de vecinos, club
deportivo, fundación, corporación, asociación gremial, sindicato,
cooperativa, «otra OSFL» y las dos educacionales de la ley 20.845). En la
nómina del 03-08-2026 son 408.583, y 347.699 sin inicio de actividades
(818: 200.730; 811: 88.563; 812: 29.622). **Las sociedades sin actividades
siguen fuera** (1,3 millones; dejaron de operar).

**Cómo queda la fila.** Igual que las demás, con `giro` nulo y
`actividades` vacío; la razón social y el domicilio vigente más reciente
como siempre (`elegirDomicilio`). Sin columna nueva: el subtipo solo decide
quién entra (`esSinFinesDeLucro`, `contribuyenteDe`). Una organización que
tiene actividades entra con ellas, como hoy, una sola vez (la llave es el
RUT): si una agrupación guardada sin actividades aparece después con ellas,
la carga siguiente la deja con sus actividades.

**La carga.** Los nombres se reparten por tramo con su subtipo; por tramo
entran los RUT con actividades y, además, las organizaciones sin fines de
lucro que no tienen (antes, un tramo sin actividades se saltaba entero, y
las agrupaciones viven en los 65 millones). Sigue sin vaciar la tabla: pone
al día fila por fila y al final borra las de cargas anteriores, así que la
búsqueda nunca queda sin datos. El registro dice cuántas organizaciones
entraron sin actividades.

**La pantalla.** `CamposDelReceptor` llena lo que viene; el giro queda
abierto y, al emitir, en rojo (la factura no sale sin giro:
`facturas/borrador.ts` y `archivo/factura.ts`). El aviso dice «Llenado con
la nómina del SII. El SII no trae su giro: escríbelo.» solo cuando la fila
viene sin giro; con giro, el de siempre. No hay giro propuesto por subtipo
(si Felipe lo pide, es otro encargo).

**Medido el 16-11 con los archivos del 03-08** (sin `PUB_NOM_ACTECOS`, que
no estaba bajado: las actividades se simularon con «tiene inicio de
actividades», que calza con lo guardado por 1.365 filas): entran 2.058.185
filas, 347.699 sin actividades (1.396 de ellas sin domicilio vigente), en
31 s sin la base contra 27 s antes, con la misma memoria. El 65108661-2
sale «AGRUPACION DE PROFESORES JUBILADOS DE SANTA JUANA», giro nulo,
«AV BERNARDO OHIGGINS 589 BLOCK INT», SANTA JUANA (gana el domicilio
vigente de 2018, no el de 2015; «INT» viene en la columna del bloque y
`elegirDomicilio` le antepone «BLOCK», como a todos).

**Al cargar en producción.** Unos 348 mil filas más, unos 70 a 75 MB (la
tabla, de 359 a unos 430 MB). La carga reescribe todas las filas: deja
unos 360 MB de versiones viejas hasta que la base las limpia sola, así que
**se mira el disco antes** (regla de los 100 MB). En producción la de
1,71 millones tardó 3,5 minutos; con 2,06 millones se calcula unos 4 a 4,5.
Sin migración. Evidencia: `api-rest/src/facturacion/tests/nomina-sii.spec.ts`
y `CamposDelReceptor.test.tsx`.

### 9.46 La factura de recepción, siempre como solicitud; la venta no depende del documento (10-11)

Felipe, 10-11, con el §9.45 en producción: *"creo que en recepción tanto
las boletas como las facturas deben seguir el mismo proceso... para que sea
consistente"*; *"no distingamos si la factura es contado o crédito... para
todos los efectos hacemos 2 DTE, factura y boleta, entonces 2 procesos"*; y
al ver una primera versión que dejaba fuera de la caja la factura con
crédito: *"la factura a crédito es lo común en emisión, inclusive si el
cliente ya pagó"*, *"para efecto de contabilizar la venta, no incide la
emisión del documento. Lo que hace recepción sencillamente es enviar la
solicitud de emisión. Punto. El resto se mantiene igual. La contabilización
y la revisión de lo vendido no depende de la condición de la factura ni si
el administrador o operaciones luego aprueba o no aprueba la factura"*.

**La regla:**
- En recepción hay dos documentos y dos procesos, la boleta y la factura, y
  los dos van como solicitud. Ya no hay una factura de recepción que se
  emita directo: recepción la arma, «Enviar solicitud», y la emite o la
  rechaza quien tiene «Aprobar y emitir solicitudes».
- **La «Condición de pago» es un dato de la factura, nada más** (contado, o
  crédito a 30, 45 o 60 días: lo común es crédito, aunque el cliente ya
  haya pagado). No cambia el proceso ni la caja.
- **La venta es de recepción y no depende del documento.** La factura de
  recepción pide siempre el medio de pago (con qué le pagaron), como la
  boleta, y con él su venta entra a la caja del turno y a «Lo vendido»
  desde que se manda la solicitud: se emita o no, se apruebe o se rechace,
  y si hay que emitirla de nuevo, la venta se mantiene (lo del §9.45,
  `conLasSolicitudes`, ahora para toda factura).
- Las dos piden la caja abierta. El resto, igual que en el §9.45. Los otros
  cargos emiten como siempre (el medio de pago, solo al contado, y sin
  turno).

**Cómo quedó** (sin migración):
- **El motor:** `caja/regla.ts` trae `conElMedioDeRecepcion` (la factura de
  recepción guarda el medio que viene, diga lo que diga la condición de
  pago; `normalizada` lo sigue quitando a los otros cargos si no es al
  contado) y `conElMedioExigido` (a la revisión le falta «el medio de pago»
  si recepción no lo puso). `FacturasService.pedidaSinEvento`,
  `revisarSinEvento` y `revisadaParaSolicitar` las usan;
  `emitirSinEvento` le dice a recepción que solicite en toda factura (403)
  y `revisarSinEvento` le pide la caja abierta en toda vista previa.
  `SolicitudesService.solicitarFactura` ya no rechaza la que no es al
  contado y exige el medio; `aprobar` la emite en su turno con ese medio.
  `caja/cuadre.ts` no cambió.
- **La pantalla:** `FacturaNueva` con `solicita` manda siempre la solicitud
  y le pasa `medioSiempre` a `SeccionDocumento`: «Medio de pago» a la vista
  con cualquier condición de pago, y cambiar la condición no lo borra.
- **Las pruebas:** «§9.46: la venta no depende del documento» de
  `solicitudes.spec.ts`, el caso de recepción de `facturas.spec.ts` y el de
  `FacturaNueva.test.tsx`.

**Lo que se probó y se sacó el mismo día:** una primera versión (migración
201, solo en el laboratorio) guardaba la factura con crédito sin medio de
pago y la dejaba fuera de la caja («no entró plata»). Felipe la corrigió:
la condición de pago no dice si se cobró. La 201 se deshizo en el
laboratorio y su archivo salió del repo; el número 201 queda sin usar.

En el laboratorio y **en producción desde el 10-11-2026** (PR #350; sin
migración).

### 9.47 La caja cerrada, con su check (10-11)

Felipe, la noche del 10-11, después del primer cierre de caja de producción
(21:00): *"cuando Recepción cerró la caja, se envió el correo, pero quedó
pegada la pantalla de la recepcionista… ¿podemos generar un check, ojalá con
movimiento, que diga la caja fue correctamente cerrada?"*

**Lo medido (registro del motor en Railway):** `POST /facturacion/caja/cerrar`
respondió 201 en medio segundo, el correo del cierre salió y no hubo ningún
error; después de eso el computador de recepción no pidió nada más. La
pantalla no se colgó: el aviso era una línea azul chica («Caja cerrada a las
21:00…») y debajo volvía a aparecer «Abrir la caja de recepción», así que
parecía que no había pasado nada.

**Lo que cambió (solo pantalla; la maqueta, aprobada: *"sí, hazlo así"*):**

- Al cerrar, `CajaCerrada` (pieza nueva): una tarjeta blanca con un check
  verde que se dibuja una vez (el círculo, el visto y el texto; con
  «movimiento reducido» sale completo, sin animación), «La caja fue cerrada
  correctamente», «Cerró {quien} · {hora}» y «La revisa el administrador.».
  Sin montos: el cierre sigue ciego.
- El formulario «Abrir la caja de recepción» ya no aparece solo después de
  cerrar: sale con «Abrir una caja nueva». Al entrar a la pestaña sin caja
  abierta (la mañana siguiente) se ve como siempre.
- De paso, al cerrar se descarta la consulta de la caja que viniera en
  camino (la que parte sola al volver a la ventana; esa noche partió 56 ms
  antes del cierre): no puede traer de vuelta la caja «abierta».
- Las animaciones (`caja-aparece`, `caja-trazo`, `caja-texto`) viven en
  `frontend/tailwind.config.js`, con las de BelIA.
- **La prueba:** «el cierre ciego…» de `CajaDeRecepcion.test.tsx`.

En el laboratorio desde el 10-11-2026 y **en producción desde el 10-11-2026**
(PR #356; sin migración, solo la vitrina).

### 9.48 Lo aprobado queda guardado para facturarlo después (11-11)

Felipe, 11-11: *"si dejo una factura aprobada, ¿queda guardada para facturar
después?"*. No quedaba: lo aprobado en «Facturar seleccionados» (§9.31) vivía
solo mientras la ventana estaba abierta. Lo pidió así: *"ya revisé y dejé la
facturación hecha, y estoy esperando que el evento termine, entonces la
próxima persona —puedo ser yo u otra— cuando decida facturar, la factura está
lista, llegar y pinchar no más"*. Y sin botón aparte (se le mostró una maqueta
con «Facturar las N aprobadas» en la lista): *"no sé si le metería otro botón
con otra funcionalidad porque creo que es complejizar más esto"*.

**La regla:**

- **«Aprobar» guarda.** El documento queda guardado tal como se ve (lo de
  BelIA o lo corregido), con quién lo aprobó y cuándo, para toda la empresa:
  lo ve cualquiera con «Facturar eventos», en cualquier computador. Cerrar la
  ventana ya no se lleva nada.
- **La fila lo dice.** En «Por facturar», el estado es «Aprobada» (verde) con
  «Camila · 10 nov.» debajo; si el evento va en una factura por OC y faltan,
  «1 de 3 · …». Lo demás de la fila no cambia.
- **Se entra por donde siempre.** Se marca el evento y «Facturar
  seleccionados»: lo guardado abre ya aprobado («esta, aprobada por Camila
  Soto el 10 nov.») y el botón de abajo dice «Facturar la aprobada · $X». La
  ventana parte en la primera que falta por aprobar, o en la primera si todas
  vienen aprobadas.
- **Se revisa de nuevo al abrir y al emitir.** Al abrirse, el motor revisa lo
  guardado con lo de hoy (lo ya facturado, la OC, la fecha): si ya no está
  listo, vuelve a quedar sin aprobar y dice qué le falta. Al emitir, la
  emisión de siempre lo revisa otra vez.
- **La fecha de la factura** es la del día en que se emite, salvo que al
  corregir se haya elegido una (§9.32); esa se respeta mientras siga dentro
  del rango.
- **Deja de estar guardado** al emitirse (también si quedó «por confirmar»:
  no se emite de nuevo sin mirar), al apretar «Corregir» (hasta aprobarlo otra
  vez) y si se borra el evento. Una aprobada cuyo evento cambió de OC (pasó a
  ir en una factura por OC, o al revés) no cuenta: se revisa de nuevo.
- Nada va al SII al aprobar. No es un documento tributario.

**Dónde vive:**

- **La base (migración 203):** `facturas_aprobadas`, una por evento o por OC
  del evento (`quotation_id`, `oc_id`, `pedida`, quién y cuándo), con
  company_id; solo el motor.
- **El motor (`api-rest/src/facturacion/aprobadas/`):** `PUT` y `DELETE
  /quotations/:id/facturas/aprobada` (`facturacion_eventos`).
  `FacturasAprobadasService.aprobar` pasa por `FacturasService.revisar` y no
  guarda lo que no está listo; `FacturasController.emitir` llama a `alEmitir`;
  `GET /facturacion/por-facturar` agrega `aprobadas`.
- **La pantalla:** `RevisionDeLaFacturacion` (prop `aprobadas`; guarda al
  aprobar, quita al corregir y espera lo que va en camino antes de emitir),
  `PorFacturar` (`EstadoDeLaFila`) y `revisables.ts`, con las claves que
  comparten las dos.
- **Las pruebas:** `facturas-aprobadas.spec.ts`, los cuatro casos «(§9.48)»
  de `RevisionDeLaFacturacion.test.tsx` y el de `PorFacturar.test.tsx`.

En el laboratorio desde el 11-11-2026 y **en producción desde el 11-11-2026**
(PR #360; migración 203 en las dos bases, aplicada antes del motor).

### 9.49 Las pulseras de recepción (16-11)

Felipe, 16-11: *"donde dice lo vendido en caja, me gustaría reformarlo, en
realidad lo que quería hacer era llevar un control de las pulseras en donde
paso 100 u otra cantidad de pulseras a recepción y llevar un control de
stock para saber que lo que se ha vendido es lo que se ha cobrado"*. De las
boletas emitidas, no: *"puedo rechazar una boleta y aún así constituye
venta"*. Y *"¿no será mejor que cada ítem del tarifario le pueda cliquear
un "usa ticket" y de ahí se vinculen?"*. Aprobado: *"probemos así"*. Con la
venta directa, después: *"si que se descuente"*.

**La regla:**
- **«Usa pulsera»**, un interruptor por ítem del tarifario (Tarifario, solo
  el administrador). Cada unidad vendida de un ítem prendido es una
  pulsera, sin multiplicadores. El sistema mira el interruptor, nunca el
  nombre (la migración lo prende la primera vez en los que dicen «ticket»).
- **«Entregar pulseras»** (operaciones y el administrador): cuántas se le
  pasan a recepción; quién y cuándo salen de la sesión. Sin devoluciones ni
  ajustes por ahora.
- **Vendidas:** cada solicitud de recepción, en cualquier estado (la
  rechazada también, aunque fuera duplicada: igual que la plata en la
  caja), y lo emitido directo en «Nuevo DTE» por operaciones o el
  administrador. Sin contar doble: la solicitud aprobada cuenta por la
  solicitud, no por su documento; el documento directo, solo si no nació de
  una solicitud. No cuentan los traídos de facturacion.cl ni los anulados
  por nota de crédito (como en «Lo vendido»). Lo decide una sola función,
  `descuentaDeRecepcion`.
- **El control parte con la primera entrega:** lo vendido y los cierres de
  antes no cuentan.
- **El conteo:** al cerrar la caja, recepción escribe cuántas le quedan,
  sin ver cuántas debería tener (el cierre sigue ciego, en la pantalla y en
  la respuesta del motor). Se pide solo si la empresa tiene ítems con
  «Usa pulsera» y ya entregó alguna; si no, el cierre es el de siempre.
- **La cuenta de cada cierre:** deberían quedar = lo contado en el cierre
  anterior + lo entregado desde entonces − lo vendido desde entonces; la
  diferencia es contadas − deberían. Lo directo, que no tiene turno, entra
  al turno que cierra después de su emisión. Un cierre sin conteo (los de
  antes del cambio) es nulo, no cero: lo suyo pasa al siguiente.
- **La pestaña «Pulseras»** (antes «Lo vendido», el mismo permiso
  `facturacion_vendido`): arriba Entregadas, Vendidas, Deberían quedar
  (entregadas − vendidas) y Contadas (el último conteo) con «Faltan N» en
  rojo, «Sobran N» en ámbar o «Calza» en verde (la diferencia de ese
  conteo contra todo lo anterior, que es la suma de las de cada cierre);
  antes del primer conteo, una raya sin chip. Abajo el movimiento: las
  entregas, las ventas directas y cada turno con lo vendido y lo contado.
  Lo vendido por ítem va en su propia pestaña, «Lo vendido», al lado de
  «Pulseras» y con el mismo permiso (Felipe, 16-11: *"lo total vendido
  sácalo a otra pestaña"*; primero quedó plegado abajo). Sin ítems con pulsera, un
  estado vacío corto.
- **El correo del cierre** y el panel del cierre en «Cierres de caja»
  agregan la línea de las pulseras, en rojo si faltan.

**Dónde vive:**
- **La base (migración 207):** `tarifario_de_boletas.usa_pulsera`,
  `entregas_de_pulseras` (cantidad, quién, cuándo; solo el motor, sin
  editar ni borrar) y `turnos_de_caja.pulseras_contadas` (nulo en los
  cierres de antes).
- **El motor (`api-rest/src/facturacion/pulseras/`):** `cuenta.ts` (puro:
  `contarPulseras`, `pulserasDe`, `descuentaDeRecepcion`), el servicio, el
  repositorio y `GET /facturacion/pulseras` y `POST
  /facturacion/pulseras/entregas` (`@Permiso('facturacion_vendido')`,
  operaciones y el administrador). `CajaService` pregunta
  `pideAlCerrar` (el estado de la caja trae solo `cuenta_pulseras`), exige
  `pulseras` en `CerrarCajaDto` si se cuentan y pone `pulseras` en el correo
  y en el detalle del cierre (`delCierre`). Si la consulta de las pulseras
  falla, la caja cierra como siempre. El tarifario acepta `usa_pulsera` en
  su `PATCH`.
- **La pantalla:** `Pulseras` (con `EntregarPulseras` en un `Modal` y
  `NumberInput`), `ChipDePulseras`, el campo «Pulseras que te quedan» de
  `CajaDeRecepcion`, la línea en `CierresDeCaja` y el `Interruptor` de
  `TarifarioDeBoletas`.
- **Las pruebas:** `pulseras.spec.ts` (la cuenta, los tres casos de
  solicitud rechazada, aprobada y directa, el cierre ciego y el correo),
  `Pulseras.test.tsx`, `TarifarioDeBoletas.test.tsx` y los casos «§9.49» de
  `CajaDeRecepcion.test.tsx` y `FacturacionPage.test.tsx`.

En la rama `feature/pulseras` desde el 16-11-2026 (migración 207, sin
aplicar; va antes del motor: el tarifario ya pide la columna nueva).

### 9.51 Los movimientos del turno: ingresos y retiros (16-11)

Felipe, 16-11, mirando «Retiros del turno» de la caja de recepción: *"esto
debería ser retiros y abonos, en caso que mande dinero, o sencillo"*. Y
aclaró que los ingresos son *"solo lo que yo o camila mandamos"*: plata que
el dueño o la administradora mandan a la caja, no abonos de clientes.

**Lo aprobado:**
1. La tarjeta se llama **«Movimientos del turno»**: una lista por hora,
   cada fila con su chip en una palabra («Ingreso» verde o «Retiro» rojo),
   el motivo, la hora y el monto con signo (+ verde, − rojo). Vacía:
   «Sin movimientos.»
2. Dos acciones, siempre en el mismo lugar: **«+ Anotar ingreso»** (verde)
   y **«− Anotar retiro»** (rojo), cada una con monto y motivo. Quién mandó
   la plata va en el motivo. El mismo permiso «Caja de recepción».
3. **El efectivo esperado** = sencillo inicial + vendido en efectivo +
   ingresos − retiros.
4. La revisión («Cierres de caja») y el correo del cierre: los ingresos y
   los retiros en líneas separadas.
5. **Un ingreso no es venta:** no entra a «Lo vendido» ni a lo vendido del
   turno, no toca pulseras ni documentos. Solo efectivo.
6. El cierre sigue **ciego**: recepción ve sus movimientos, nunca lo
   esperado.
7. Cada movimiento guarda quién lo anotó (el perfil de la sesión), la hora
   y el motivo. La revisión muestra el nombre en una línea chica junto a la
   hora; los anotados antes del cambio no tienen nombre y no muestran nada.

**Dónde vive:**
- **La base (migración 208):** `retiros_de_caja.tipo` (`retiro` o
  `ingreso`, de fábrica `retiro`: lo ya anotado queda como retiro) y
  `retiros_de_caja.creado_por_nombre` (nulo en lo de antes). La tabla no se
  renombra: guarda los dos tipos.
- **El motor:** `cuadrar` (`caja/cuadre.ts`) recibe los movimientos con su
  tipo (sin tipo, retiro) y devuelve `ingresos` y `retiros` aparte;
  `CajaRepository.movimientos` y `agregarMovimiento`; `POST
  /facturacion/caja/ingresos` (`IngresoDeCajaDto`) junto a `POST
  /facturacion/caja/retiros`, que no cambia. El estado de la caja y el
  detalle del cierre traen `movimientos` (los dos tipos, por hora) y siguen
  trayendo `retiros` (solo los retiros), para que la pantalla de antes
  funcione mientras el motor nuevo ya está arriba. El correo dice
  «Vendido · Ingresos · Retiros».
- **La pantalla:** `MovimientosDelTurno` (la tarjeta, sacada de
  `CajaDeRecepcion`), `MovimientosDelCierre` (en `CierresDeCaja`, aparte
  de «Lo vendido en el turno»: ahí iban los retiros y un ingreso no es
  venta) y `tipoDeMovimiento.ts` (colores, signos y `movimientosDe`, que
  usa `retiros` si el motor es el de antes).
- **Las pruebas:** `caja-movimientos.spec.ts` y los casos «§9.51» de
  `CajaDeRecepcion.test.tsx` y `CierresDeCaja.test.tsx`.

**Ojo al volver atrás:** el motor de antes de la 208 lee todas las filas de
`retiros_de_caja` como retiros. Con la migración primero y el motor nuevo
enseguida no pasa nada (solo el motor nuevo crea ingresos), pero si se
vuelve al motor anterior después de anotar un ingreso, ese ingreso se
restaría del efectivo esperado.

En la rama `feature/caja-movimientos` desde el 16-11-2026 (migración 208,
sin aplicar; va antes del motor).

### 9.52 El saldo de la OC, línea por línea (16-11)

Felipe, 16-11, con la OC N° 16.617 de Ecofor (cotización N° 616): *"por
que lo pendiente de la factura de ecofort lo armo en una sola linea y no
en 3 como la primera?"*. Y con el arreglo: *"si arreglalo y probamos con
la misma factura"*.

La OC trae tres líneas netas: 379 × $40.000, 194 × $7.500 y 6 × $8.000
(neto $16.663.000, total $19.828.970; la cotización suma $19.054.055). La
factura 391 fue por 190 de 379, 97 de 194 y 3 de 6 (neto $8.351.500,
total $9.938.285). Para lo que quedaba, el borrador partía las cantidades
de la OC **entera** por su fracción (§9.37): $9.890.685 / $19.828.970 =
0,4988, y 379 × 0,4988 = 189,04 no es exacto, así que proponía una sola
línea por el monto.

**Lo que hace:**
- Cuando se factura todo lo que queda de una OC que ya tiene facturas,
  cada línea es lo que pide la OC menos lo ya facturado en esa línea, con
  la descripción larga «Se facturan 189 de 379» (lo que queda de lo que
  pide la OC). En Ecofor: 189 × $47.600, 97 × $8.925 y 3 × $9.520 con IVA;
  neto $8.311.500, IVA $1.579.185, total $9.890.685, justo lo que le queda
  a la OC.
- Lo ya facturado sale del detalle de las facturas vigentes contra esa OC
  en el ambiente donde se emite (`lineasFacturadasDeLasOC`, en
  `facturas/lineas-de-la-oc.ts`, desde `DocumentosTributariosRepository.facturado`),
  con la misma cadena que cuenta lo facturado: lo rechazado no cuenta; la
  factura anulada por su NC no cuenta, y vuelve a contar si una ND anula
  esa NC. La factura rebajada por una NC de monto no dice a qué línea
  rebaja: ese saldo va por el monto, como antes.
- El calce (`lineasDelSaldo`): cada factura anterior, por posición (su
  línea 1 con la línea 1 de la OC) y con la misma descripción (la glosa de
  80, o el comienzo de la de la OC) y el mismo precio neto ($1 de
  tolerancia). Si algo no calza, si una línea lleva descuento, si una
  línea queda en cero o menos, o si las líneas no suman lo que le queda a
  la OC (con los pesos de redondeo que cuadra la revisión, §9.37), el
  saldo va en una línea por el monto, como antes.
- Solo para todo lo que queda: una parte (el 30 %) después de una primera
  factura sigue partiendo la OC por su fracción (§9.37).
- E1 no cambia: la factura va por la OC y la revisión avisa lo que suma
  la cotización. Sin migración (el detalle ya se guarda) ni cambios de
  pantalla: la línea trae su descripción larga y `LineasDelDte` la muestra.

**Lo que cubren las pruebas:** `lineas-de-la-oc.spec.ts`, «El saldo de la
OC, línea por línea (§9.52)»: el caso de Ecofor con sus montos y el aviso
de E1, lo que no calza (otra descripción, otro precio, un descuento, otro
orden), la línea que queda en cero, la suma que no da, la parte del 30 %,
sin facturas antes (igual que hoy) y la cadena (la NC que anula, la ND que
anula la NC, la rebaja y lo rechazado).

En la rama `fix/saldo-oc-por-lineas` desde el 16-11-2026, sin migración.

### 9.53 La apertura de la caja contra el cierre anterior (16-11)

Felipe, 16-11: *"cuando veo el cierre de caja, debe verse con cuanto se
abrio, por que de un dia a otro a menos que se haya hecho un retiro, debe
concidier el saldo de cierre del ultimo cierre con la apertura siguiente,
si no en el inter, se pierde el dinero"*.

**Lo aprobado:**
1. «Cierres de la caja de recepción» tiene la columna **«Abrió con»** (el
   sencillo inicial).
2. En esa lista y en el detalle del cierre, un chip en una palabra:
   **«Calza»** verde si el sencillo inicial es igual al efectivo que declaró
   el cierre anterior; **«Faltan»** o **«Sobran»** rojo, con el monto en una
   línea chica debajo («$26.850 menos que el cierre anterior»). El primer
   turno de la historia no lleva chip. En el detalle, además, la cifra del
   cierre anterior al lado de «Abrió con».
3. El correo del cierre: una línea con la apertura y si calzó.
4. **Recepción sigue a ciegas:** al abrir escribe lo que cuenta y no ve el
   cierre anterior ni el chip. La pantalla de abrir no cambia. La
   comparación la ve solo quien revisa (permiso «Revisar cierres de caja»).
5. Sin migración: se calcula al leer.

**Cómo quedó:**
- **El anterior:** el turno cerrado de la misma empresa y la misma caja
  abierto inmediatamente antes, por `abierta_en`. La diferencia es el
  sencillo inicial menos su `declarado_efectivo`: negativa falta, positiva
  sobra (`caja/apertura.ts`, puro: `turnoAnteriorEn` y `compararApertura`).
- **La lista** (`CajaService.cierres`) muestra los 60 turnos más nuevos y lee
  **61 en la misma consulta**: el que sobra no se muestra y sirve solo de
  anterior del más viejo a la vista. Cero consultas por fila, y el último de
  la página no queda sin comparar. Si hay 60 o menos, el más viejo es el
  primero de la historia y va sin chip.
- **El detalle** (`CajaService.cierre`) y **el correo**
  (`avisarElCierre`) piden el anterior con una sola consulta
  (`CajaRepository.turnoAnterior`). Si esa consulta falla al cerrar, el
  correo sale igual, sin la comparación.
- Las respuestas traen `apertura`: `{ cierre_anterior, diferencia }`, o nula
  sin anterior. El estado de la caja de recepción (`GET /facturacion/caja`)
  no la trae.
- **La pantalla:** `ChipDeApertura` en la columna «Abrió con» y en el
  detalle de `CierresDeCaja`. El correo (`cierreDeCaja.ts`): «Abrió con
  $X · Calza con el cierre anterior», o «Faltan/Sobran $X (el cierre
  anterior declaró $Y)» en rojo.
- **Las pruebas:** `caja-apertura.spec.ts` (el caso medido en producción: el
  16-11 abrió con 26.850 y declaró $0; la apertura siguiente con 26.850
  sobra) y los casos «§9.53» de `CierresDeCaja.test.tsx`.

En la rama `feature/caja-apertura-calza` desde el 16-11-2026 (sin
migración; motor y pantalla).

### 9.54 La lista de cierres como cadena del efectivo (16-11)

Felipe, 16-11, mirando la lista con el §9.53 en producción: *"para que el
abrió con tenga sentido necesitamos otra que diga cerró con o no? … mira
cómo debo leer esto?"*. «Declarado» sumaba todos los medios y la apertura se
comparaba solo con el efectivo: no se podía leer. Pidió una propuesta
«mejorando Fudo y lo que ya tenemos» y aprobó la maqueta. Reemplaza en la
lista lo del §9.53 (el chip dentro de «Abrió con»); el detalle no cambia.

**Lo aprobado:**
1. **Tres cifras arriba** (tarjetas blancas, número grande, etiqueta
   chica), sobre los turnos abiertos en los últimos 7 días corridos:
   - «Efectivo que falta, 7 días»: la suma de las diferencias de efectivo de
     los turnos cerrados (cerró con − debía tener). Rojo si es negativa,
     verde si es cero; si sobra, con «+» (en ámbar).
   - «Perdido entre turnos»: la suma de las aperturas con menos que el
     cierre anterior.
   - «Turnos por revisar»: cuántos de esos 7 días.
2. **Columnas:** «Turno» (día y horas, «lun 16-11 · 11:22 a 19:11»; el
   abierto, solo la de apertura; quién, en línea chica debajo; abre el
   detalle) · «Abrió con» · «Debía tener» (sencillo + vendido en efectivo +
   ingresos − retiros) · «Cerró con» (el efectivo declarado), las tres solo
   en efectivo · «Efectivo» («Cuadra» verde, «Faltan $X» o «Sobran $X»
   rojo) · «Tarjetas y transf.» (la diferencia sumada de débito, crédito y
   transferencia, con el mismo chip) · «Estado» en una palabra («Abierta»,
   «Por revisar», «Revisado»; el resultado de la revisión, en el title). El
   turno abierto muestra «—» en «Debía tener», «Cerró con» y los dos chips.
3. **La franja entre turnos:** entre una fila y la de abajo (la anterior en
   el tiempo), una fila angosta con sangría y borde izquierdo: el chip
   «Entre turnos» y (si pasó completo, la franja no se muestra: Felipe, 16-11), «Faltan $X entre el
   cierre y la apertura» (rojo) o «Aparecieron $X que el cierre anterior no
   declaró» (ámbar). El más viejo de la lista no lleva franja debajo.
4. Recepción sigue a ciegas: nada de esto llega al estado de la caja ni a
   la pantalla de abrir o cerrar.

**Cómo quedó:**
- **El motor** (`caja/cadena.ts`, puro): `cadenaDelTurno` (de las líneas de
  `cuadrar`: `debia_tener`, `cerro_con`, `diferencia_efectivo` y
  `diferencia_otros`, nulos con la caja abierta) y `resumenDeLaCadena` (las
  tres cifras de los turnos abiertos desde ahora − 7 × 24 h).
  `CajaService.laCadena` arma las dos cosas: lee los 61 más nuevos en una
  consulta (60 a la vista y el anterior del más viejo, §9.53). Si esos 61
  no alcanzan a cubrir los 7 días (más de 60 turnos en una semana), trae
  además los de la ventana (`CajaRepository.turnosDesde`) y el anterior del
  más viejo de ella (`turnoAnterior`). Lo vendido y los movimientos de
  todos, en una consulta cada uno: nada por fila.
- `GET /facturacion/caja/cierres` suma esos cuatro campos a cada fila (los
  de antes siguen). Las tres cifras, en su propia puerta, `GET
  /facturacion/caja/cierres/resumen` (el mismo permiso «Revisar cierres de
  caja»), para no cambiar la forma de la lista: la pantalla de antes sigue
  funcionando con el motor nuevo.
- **La pantalla:** `CadenaDelEfectivo` (la tabla, con la franja y
  `CifrasDeLaCadena`), usada por `CierresDeCaja`. Cabe en un notebook
  (mínimo 52rem); en angosto, la tabla se corre de lado dentro de su caja.
  `ChipDeApertura` queda solo en el detalle.
- **Las pruebas:** `caja-cadena.spec.ts` (el caso real del 16-11: el turno
  A debía tener 26.850 y cerró con 0, «Faltan $26.850»; el B abrió con
  26.850 después de un cierre en 0; los 7 días con más de 60 turnos) y los
  casos «§9.54» de `CierresDeCaja.test.tsx`.

En la rama `feature/caja-cadena-del-efectivo` desde el 16-11-2026 (sin
migración; motor y pantalla).

### 9.55 La caja abierta es una fila y se opera en su panel (16-11)

Felipe, 16-11 (dictado): *"el hover de selección cuando paso por arriba de
la fila de la caja no me selecciona … la fila de entre turnos. Creo que
además la caja de arriba del cierre de caja debería abrirse en la fila
cuando la pincho, cuando se abre el modal al lado derecho. Y lo mismo de
ingresar movimiento, debería ser un botón que … solo el administrador o
operaciones, cuando ve la caja, pudiese ingresar movimiento o retiro"*. Y
después: *"recepción igual debe pinchar la caja abierta para cerrarla,
finalmente es mover la misma sección pero dentro del modal"*. Confirmó que
recepción deja de anotar retiros.

**Lo aprobado:**
1. **El turno y su franja son una unidad:** se resaltan juntos al pasar el
   mouse y pinchar la franja «Entre turnos» abre el mismo detalle.
2. **La caja abierta es una fila:** sale el bloque grande de arriba (el
   estado «Abierta…», «Movimientos del turno» y «Cerrar caja: ¿cuánto
   tienes?»). La caja abierta es la primera fila («Abierta») y al pincharla
   se abre el panel de la derecha con, en este orden: quién, cuándo y con
   cuánto abrió; los movimientos del turno; y el cierre por medio de pago
   (con las pulseras y el comentario). Sin caja abierta, arriba de la lista
   queda solo «Abrir caja» con su sencillo.
3. **Quién ve qué** (el cierre sigue ciego para recepción):
   - Sin «Revisar cierres de caja» (recepción): solo la fila de la caja
     abierta (Turno, Abrió con y Estado), sin las tres cifras ni los
     cierres anteriores; en el panel, los movimientos y el cierre, sin nada
     de lo que dice el sistema.
   - Con «Revisar cierres de caja»: la cadena del efectivo entera (§9.54) y,
     en el panel, «Según sistema» al lado de cada casilla del cierre.
4. **«Anotar movimiento»:** un solo botón en el panel (se elige ingreso o
   retiro, el monto y el motivo), con su propio interruptor en Permisos por
   cargo, **«Anotar movimientos de caja»** (`caja_movimientos`): de fábrica
   operaciones y el administrador; recepción y el vendedor, no. Quien no lo
   tiene ve los movimientos, pero no el botón.

**Cómo quedó:**
- **El motor:** el permiso nuevo en `auth/permisos.ts` (doc 22 §3.1). `POST
  /facturacion/caja/ingresos` y `/retiros` piden `caja_movimientos`
  (`@Roles` operaciones y el administrador). `GET /facturacion/caja` (el
  estado, ciego) lo abren `caja_recepcion` o `caja_movimientos` (recepción,
  operaciones y el administrador), para que quien anota vea la caja
  abierta. Lo que debería haber va por su propia puerta, `GET
  /facturacion/caja/esperado` (`CajaService.esperado`: por medio de pago lo
  vendido y lo esperado; el efectivo, sencillo + vendido en efectivo +
  ingresos − retiros), con `caja_revision` (el administrador de fábrica):
  el estado que lee recepción sigue sin traerlo. Abrir y cerrar no cambian.
- **La pantalla:** `CajaDeRecepcion` es ahora la pestaña entera (recibe los
  tres permisos desde `FacturacionPage`): «Abrir caja» compacto o el check
  de `CajaCerrada`; la cadena (`CierresDeCaja`, que con `onAbrirLaCaja`
  manda la fila «Abierta» al panel) o, sin el permiso de revisar, la fila
  sola (`CadenaDelEfectivo` con `ciego`); y `PanelDeLaCajaAbierta` (`Modal`
  a la derecha) con `MovimientosDelTurno` (`puedeAnotar`) y `CerrarLaCaja`
  (el formulario de cierre, movido tal cual; `esperado` solo para quien
  revisa). La pestaña Caja la ve quien tenga cualquiera de los tres
  permisos. En `CadenaDelEfectivo`, cada turno es un `<tbody>` con
  `group-hover`.
- **Sin migración:** el permiso nuevo llega a todas las empresas con su
  valor de fábrica (doc 22 §4.1).
- **El despliegue:** sin orden obligado. La pantalla vieja con el motor
  nuevo sigue andando (las formas de `GET /facturacion/caja` y de `cierres`
  no cambian), salvo que recepción ya no puede anotar retiros (su botón
  viejo recibe «sin permiso»), que es lo pedido.
- **Las pruebas:** `caja-panel.spec.ts` (lo esperado por medio de pago; que
  el estado de recepción no lo trae; quién pasa por cada puerta de fábrica:
  lo esperado solo el administrador, recepción tampoco con «Anotar
  movimientos» prendido; anotar, operaciones y el administrador) y en la
  vitrina `CajaDeRecepcion.test.tsx` (reescrita para el panel) y los casos
  «§9.55» de `CierresDeCaja.test.tsx`.

**«Cerrar caja», más legible** (Felipe, 16-11: *"creo que mejoraría el
cerrar caja… a nivel de front puede quedar mejor"*; aprobó la maqueta).
Solo pantalla (`CerrarLaCaja`): el título y «Cierra <nombre>» en línea
chica; una tabla con una fila por medio (Efectivo, Débito, Crédito,
Transferencias y, si se cuentan, Pulseras) y su línea chica; quien revisa
ve además «Según sistema» y la diferencia de cada fila al escribir
(«Cuadra» verde, «Faltan»/«Sobran» rojo, «—» mientras está vacía: vacío no
es cero), el «Total en plata» y una banda con la diferencia, que aparece
recién con las cuatro casillas escritas. El aviso de las casillas vacías
sale solo si se aprieta «Cerrar caja» (el botón ya no va deshabilitado).
Recepción ve la misma tabla solo con el medio y «Contaste», y nunca se
pide lo esperado. Las pulseras muestran su «según sistema» (las que
deberían quedar: entregadas − vendidas) y la diferencia en unidades desde el
17-11 (Felipe: *"sí, me parece bien"*): el panel lo pide a
`GET /facturacion/pulseras` solo si quien mira tiene además «Lo vendido»
(la pestaña Pulseras); sin ese permiso sigue «—» y el dato ni se pide.
Recepción, ciega igual.
Pruebas: `CerrarLaCaja.test.tsx`.

En la rama `feature/caja-cadena-del-efectivo` desde el 16-11-2026, con el
§9.54 (sin migración; motor y pantalla).

### 9.56 Los gastos de la caja y las casillas vacías del cierre (17-11)

Felipe, 17-11: *"nadie debería dejar una casilla en blanco antes de
cerrar... si no se vendió nada, todo en cero"* y *"en movimientos de turno,
anotar movimiento debería poder ingresarse algún gasto (podría ser una lista
desplegable de tipo de movimiento: ingreso, retiro, gasto) que incluya a la
recepción con la caja... ejemplo pago taxi... los ingresos y retiros son
solo de operaciones y administración y los gastos de recepción (igual todo
esto podría estar en los switch de permisos)"*.

**Lo acordado:**
1. **Las casillas del cierre** (`CerrarLaCaja`): la vacía se ve vacía (sale
   el «$0» gris de muestra, que parecía escrito) y, al apretar «Cerrar caja»
   con vacías, cada una que falta va con borde rojo, además del aviso. Si
   no se vendió nada, se escribe 0. Igual en las pulseras y a ciegas.
2. **El gasto**, un tipo nuevo de movimiento: plata que sale de la caja para
   pagar algo (un taxi). Resta del efectivo esperado igual que un retiro,
   pero se guarda y se muestra aparte (en el turno, en el detalle del
   cierre, en el correo) para saber cuánto se gastó y en qué. «En qué se
   gastó» es obligatorio.
3. **«Anotar movimiento»** ofrece solo los tipos que el cargo puede anotar.
   Con uno solo (recepción: el gasto), el botón se llama igual, «Anotar
   movimiento» (Felipe, 17-11: *"es el mismo botón"*), y no se pregunta el
   tipo; con varios, se elige entre Ingreso, Retiro y Gasto con
   los mismos botones de antes (en vez de una lista desplegable: con tres
   opciones se ven todas de una vez y es un clic menos).
4. **El permiso nuevo**, «Anotar gastos de caja» (`caja_gastos`, doc 22
   §3.1): de fábrica recepción, operaciones y el administrador.
   «Anotar movimientos de caja» queda para ingresos y retiros. El motor
   exige el permiso de cada tipo: cada uno tiene su puerta. Recepción sigue
   ciega: anotar un gasto no le muestra nada de lo esperado.

**Cómo quedó:**
- **La base (migración 209):** `retiros_de_caja.tipo` admite `gasto`. El
  motor de antes lee como retiro todo lo que no es ingreso, así que un gasto
  le resta igual.
- **El motor:** `cuadrar` devuelve `gastos` aparte (`esGasto`) y el efectivo
  esperado es sencillo + vendido en efectivo + ingresos − retiros − gastos.
  `POST /facturacion/caja/gastos` (`GastoDeCajaDto`, `CajaService.gasto`)
  con `@Permiso('caja_gastos')`. El estado (`GET /facturacion/caja`) lo
  abre también `caja_gastos`. `retiros` (para la pantalla de antes) sigue
  con solo los retiros; los gastos van en `movimientos`. Lo esperado y el
  correo del cierre traen `gastos`.
- **La pantalla:** `MovimientosDelTurno` recibe los `tipos` que puede anotar
  quien mira (los arma `PanelDeLaCajaAbierta`); el gasto, en ámbar con −.
  `MovimientosDelCierre` (hoy `ListaDelCierre`, §9.90) suma la cifra «Gastos». La pestaña Caja la ve
  también quien solo tiene «Anotar gastos».
- **Las pruebas:** `caja-gastos.spec.ts` (el cuadre, anotar un gasto, el
  estado ciego, el correo y quién pasa por cada puerta) y, en la vitrina,
  los casos «§9.56» de `CajaDeRecepcion.test.tsx`, `CierresDeCaja.test.tsx`
  y `CerrarLaCaja.test.tsx`.

En la rama `feature/caja-gastos` desde el 17-11-2026 (migración 209, sin
aplicar; va antes del motor).

### 9.57 «Gastos de 7 días», la cuarta cifra de la cadena (19-11)

Felipe, 19-11, mirando la maqueta de una cuarta tarjeta junto a las tres
cifras de la lista de cierres (§9.54): *"sí me tinca, hagámoslo"*.

**Lo aprobado:**
1. **Una cuarta tarjeta, «Gastos de 7 días»**, en la misma fila y con el
   mismo aspecto que las otras tres (tarjeta blanca, número grande,
   etiqueta chica): la suma de los gastos de caja (§9.56) de la misma
   ventana de 7 días. Ámbar con «−$X» si hubo gastos; verde con «$0» si no.
   Las cuatro caben en una fila en escritorio y bajan de a dos (o de a una
   en el teléfono).
2. **Al tocarla, en qué se gastó:** el panel de la derecha (`Modal`
   `lado="derecha"`) con la lista del más nuevo al más viejo: en qué se
   gastó, el día y la hora, quién lo anotó y el monto en ámbar. Sin gastos,
   la tarjeta no abre nada.
3. **Quién la ve:** lo mismo que las otras tres cifras, quien tiene
   «Revisar cierres de caja» (`caja_revision`, de fábrica el
   administrador). Recepción sigue a ciegas: no la ve ni se le pide. Sin
   permisos nuevos.
4. **La ventana es la misma de las otras cifras:** los turnos abiertos en
   los últimos 7 días corridos (desde ahora − 7 × 24 h, por la hora de
   apertura del turno), **con el turno que sigue abierto**, como «Perdido
   entre turnos» y la cadena. Un gasto cuenta por su turno: el de un turno
   abierto hace más de 7 días no entra aunque se haya anotado después. Ni
   los retiros ni los ingresos cuentan.

**Cómo quedó (sin migración):**
- **El motor:** `gastosDelResumen` (`caja/cadena.ts`, puro): de los turnos
  y sus movimientos, los de `tipo` = `gasto` de los turnos de la ventana,
  ordenados del más nuevo al más viejo, y su suma. `CajaService.laCadena`
  lo arma con los movimientos que ya leía para la cadena (ninguna consulta
  más; con más de 60 turnos en la semana, también los de la ventana
  entera). `GET /facturacion/caja/cierres/resumen` suma `gastos` y
  `lista_de_gastos` (id, turno, monto, motivo, quién y cuándo) a las tres
  cifras de siempre: la misma puerta y el mismo permiso.
- **La pantalla:** `CifrasDeLaCadena` (`CadenaDelEfectivo.tsx`) con la
  cuarta tarjeta (un botón si hay gastos) y `GastosDeLaSemana`, el panel
  con la lista. Si el motor es el de antes (sin `gastos`), quedan las tres
  de siempre. No cambian cómo se anotan los gastos, el cuadre, el correo
  del cierre ni los botones de «Anotar movimiento».
- **Las pruebas:** `caja-gastos-7-dias.spec.ts` (la suma solo de los gastos
  de la ventana, con el turno abierto; sin retiros ni ingresos; el borde de
  la ventana; un turno que no se conoce no cuenta; la semana entera con más
  de 60 turnos; el estado de recepción sin la cifra; la puerta con
  `caja_revision`, recepción no) y, en la vitrina, los casos «§9.57» de
  `CierresDeCaja.test.tsx` y `CajaDeRecepcion.test.tsx` (recepción no la ve).

En la rama `feature/caja-gastos-7-dias` desde el 19-11-2026 (sin migración;
motor y pantalla).

### 9.58 «Efectivo que falta» no resta sobras ni lo que apareció después (19-11)

Felipe, 19-11, mirando la tarjeta en producción: *"¿Cómo funciona eso de
efectivo que falta? No me cuadra el número."* Decía −$11.850 y salía de
sumar todo: sobraron $15.000 el sábado 14-11 y el lunes 16-11 un turno
declaró $0 debiendo tener $26.850. Pero el turno siguiente abrió con esos
mismos $26.850 («Aparecieron $26.850 que el cierre anterior no declaró»):
no faltó plata, se declaró mal. Aprobó cambiarlo: *"Ok… veamos"*.

1. **«Efectivo que falta, 7 días» suma solo las faltas** de los turnos
   cerrados de la ventana. Una sobra de otro turno no la baja.
2. **Lo que apareció en la apertura siguiente no falta.** Si el turno
   siguiente de la misma caja abrió con más de lo que este declaró, esa
   diferencia se le descuenta a su falta (hasta dejarla en cero, nunca la
   convierte en sobra). `aparecio_despues` de la fila, que arma
   `CajaService.laCadena` con `compararApertura`.
3. **Las sobras van aparte:** `efectivo_que_sobra` del resumen, y en la
   tarjeta una línea chica ámbar bajo la cifra, «Sobró $15.000». Sin sobras
   no se muestra.
4. **No cambia** la fila de cada turno (sigue diciendo «Faltan $26.850» en
   el cierre que declaró $0, que es la verdad de ese cierre), ni «Perdido
   entre turnos», ni el cuadre, ni el correo.

Sin migración. Pruebas: `caja-cadena.spec.ts` (los casos §9.58).

### 9.59 Una OC con varias facturas: una por línea de la OC (25-11)

Felipe, 25-11, con la OC 4505522493 de Transportes CCU (cotización N° 407,
July Díaz): *"cada factura lleva dos referencias, lleva la nota de pedido y
lleva la orden de compra"*. Y al ver que Eventia guardaba una sola factura
aprobada por OC: *"un evento, una orden de compra puede tener varias
facturas. Déjalo programado para que esto ya sea automático"*. Las emite
él: *"déjalas armadas, pero yo las emito"*.

La OC trae 4 líneas («arriendo recinto y alimentacion FFNN 202»: $4.068.213,
$224.716, $130.796 y $93.920 netos; total $5.375.997). Al día siguiente CCU
manda un correo «Recepción del pedido» por cada línea, con su nota de
pedido (el «Documento Material», 50…): 5025614263, 5025614330, 5025614336 y
5025614383. Cada factura va por una línea, con la 801 (la OC) y la 802 (su
nota de pedido).

**La regla:**
- **Cuándo va por línea.** La OC tiene más de una línea y su RUT pide la
  nota de pedido (802 en «Referencias que pide» de su razón social):
  `pideUnaFacturaPorLinea`. Las OC de varias líneas de quien no la pide
  (Santo Tomás, Ecofor) siguen en una factura por OC, y la OC de una línea
  (#408) también.
- **Qué líneas faltan.** Cada factura vigente contra la OC tiene que ser de
  una línea y calza con la primera línea libre de la misma cantidad y el
  mismo precio neto ($1 de tolerancia): `lineasPorFacturarDeLaOC`. Si una
  factura trae varias líneas o no calza, o la OC está rebajada por una NC
  de monto, se sabe qué falta solo por el monto: la OC vuelve a una factura
  por el saldo (§9.52).
- **«Por facturar»** trae en cada OC `lineas_por_facturar` (los índices
  desde 0, nulo si va en una por OC), con lo que pide cada RUT
  (`RazonesSocialesService.exigidasDeLosRut`).
- **La revisión** («Facturar seleccionados») abre un documento por cada
  línea que falta: «1 de 4 · OC 4505522493 · línea 10». El borrador de cada
  una es su línea sola y entera (`lineaSolaDeLaOC`, por `lineasDesdeLaOC`),
  con la 801 y la 802 por llenar; la 802 cambia en cada factura, así que se
  escribe en cada una (el motor no la inventa).
- **Cada una se aprueba y guarda aparte** (§9.48): `facturas_aprobadas`
  suma `linea_de_la_oc` (migración 215) y el índice único pasa a ser por
  evento, por OC o por línea de la OC. El pedido lleva `linea_de_la_oc`
  (`DtePedido`); «Corregir» y emitir quitan solo la de esa línea.
- Sin la línea, todo sigue igual que antes.

**Para que una OC vaya por línea** basta que la razón social de su RUT
pida la 802. La primera factura a un RUT nuevo lo deja guardado si se marca
«Pedírmela siempre» en la 802 (E2).

**Lo que cubren las pruebas:** en el motor, `una-factura-por-linea.spec.ts`
(cuándo va por línea, qué líneas faltan, lo que no calza, el borrador de la
línea 2 con la 801 y la 802, la factura de la línea 1 por $4.841.173 y la
boleta o la factura sin OC sin línea), el caso de «Por facturar» en
`por-facturar.spec.ts` y los de guardar, corregir y emitir por línea en
`facturas-aprobadas.spec.ts`; en la pantalla, «la OC que va en una factura
por línea» en `RevisionDeLaFacturacion.test.tsx`.

En la rama `feature/varias-facturas-por-oc` desde el 25-11-2026, con la
migración 215. **En producción desde el 25-11-2026** (PR #404; la 215 en
las dos bases).

### 9.60 La factura armada, aparte de la aprobada, y la OC como lista (25-11)

Felipe, 25-11, al abrir las 4 facturas de la #407 que se le dejaron listas:
*"por que dice que yo la aprobe?"*. La única forma de guardar una factura
de «Facturar seleccionados» era «Aprobar» (§9.48), así que quien la dejaba
lista la aprobaba a nombre de la sesión. Y de las dos barras de «Lo del
evento» (la del evento decía «Facturado $534.824» sin nada emitido: sumaba
las otras aprobadas, §9.40): *"si pidele opciones de graficos porfaovr para
ver como lo podemos ver"*. De tres maquetas eligió la lista: *"me tinca la
C"*; y *"con eso el subtitulo podria ser mas pequeño la OC y la linea
estaría de más"*. Con las dos: *"si haz las dos"*.

**Armada y aprobada, dos pasos** (y sin botón para armar: *"el dejar
armada es un proceso interno en función de las OC que están cargadas (…) y
la lectura de la cotización si no hay OC (…) nosotros corregimos,
aprobamos, facturamos"*):
- Armada: la deja el sistema (BelIA, desde la OC o la cotización), guardada
  y lista para revisar, en ámbar («esta, armada por BelIA el 25 nov.»). No
  cuenta como aprobada ni se factura. En la ventana no hay «Dejar armada»:
  la persona corrige, aprueba y factura.
- «Aprobar»: revisada y conforme, en verde, como antes, a nombre de quien
  aprueba. Solo las aprobadas van en «Facturar las N aprobadas».
- Las dos tienen que estar listas (lo que falta no se guarda). «Corregir»
  saca la guardada, sea armada o aprobada. Aprobar una armada la deja
  aprobada.
- La base: `facturas_aprobadas.estado`, 'armada' o 'aprobada' (migración
  216; las que había quedan aprobadas). `aprobada_por_nombre` dice quién la
  guardó en su estado. El motor: `estado` en `PUT
  /quotations/:id/facturas/aprobada`.
- «Por facturar»: «Aprobada» en verde si alguna está aprobada; si solo hay
  armadas, «Armada» en ámbar, con cuántas de cuántas.
- La ventana parte en la primera que falta por aprobar: las armadas cuentan
  como por aprobar.

**La OC como lista** (`FacturasDeLaOc`): cuando la factura va contra una
OC, «Lo del evento» muestra la OC con cada factura en una fila (línea,
nota de pedido, monto y estado): «Ya emitido» en verde, la que se revisa en
azul («Revisando»), las aprobadas en verde claro, las armadas en ámbar, las
por revisar en gris y lo que queda sin factura en gris. El evento va en una
línea debajo («Evento #407 · $19.262.800 · esta OC es el 28 %», y lo ya
emitido), con el aviso si con lo de esta revisión se pasa. Sin OC, la misma
lista con el evento arriba (Felipe, 26-11: *"en caso que no tenga OC me
gustaria dejar un diseño similar en vez del grafico"*; de la maqueta,
*"Opción 1, lista"*): lo ya emitido del evento, la factura o boleta que se
revisa y lo que queda sin factura. El subtítulo queda en «1 de 4» (*"el
aprobada arriba es redundante"*): el estado de la que se revisa y quién la
dejó así («Felipe Vargas · 25 nov.») van en su fila azul, que ya no dice
«Revisando».

**Lo que cubren las pruebas:** `facturas-aprobadas.spec.ts` (la armada se
guarda armada, también tiene que estar lista) y, en la pantalla,
`RevisionDeLaFacturacion.test.tsx` (la armada por el sistema no se factura
hasta aprobarla y no hay botón para armar, una guardada armada se abre
armada a nombre de quien la armó, la OC como lista y el subtítulo corto).

En la rama `feature/factura-armada` desde el 25-11-2026, con la migración
216.

### 9.61 «Corregir» no borra lo guardado (27-11)

Con la línea 40 de la #407 (OC 4505522493 de Transportes CCU): Felipe abrió
«Corregir» sobre la factura armada y no la volvió a aprobar. «Corregir»
quitaba lo guardado al abrirse, así que la armada se perdió y la revisión
volvió al borrador del motor, sin la nota de pedido (802). Se rearmó a mano
con su respaldo.

Desde hoy (solo pantalla, sin migración):

- «Corregir» ya no llama a `DELETE /facturas-aprobadas`: lo guardado sigue
  como estaba mientras se corrige.
- «Cancelar» vuelve sin tocar nada.
- «Listo», si la factura ya estaba guardada, guarda lo corregido como
  armada (deja de estar aprobada hasta aprobarla de nuevo); si no estaba
  guardada, queda solo en la ventana, como antes.
- «Aprobar» guarda lo corregido aprobado (el motor reemplaza lo anterior).

### 9.45 Recepción solicita, y otro aprueba y emite (09-11)

Felipe, 09-11, con la caja de recepción ya en producción: recepción deja de
emitir al SII, para que no pueda duplicar algo ya boleteado. Lo aprobó así:

1. **Recepción manda una solicitud.** Arma la boleta de «Nuevo DTE» o la
   factura al contado como siempre (el tarifario, el medio de pago y el
   correo) y, en la vista previa, el botón dice
   **«Enviar solicitud»**. Se guarda todo lo necesario para emitirla
   después: las líneas con su `tarifario_id` y el precio con que se cobró,
   el medio de pago, el correo, quién la mandó y con qué cargo. No va nada a
   facturacion.cl. La factura a crédito no pasa por la caja: se emite como
   siempre (cambió el 10-11, §9.46: toda factura de recepción va como
   solicitud, con su medio de pago, y cuenta en la caja).
2. **La pestaña «Solicitudes»** de Facturación lista lo que espera. Quien
   tiene el interruptor **«Aprobar y emitir solicitudes»** revisa cada una
   para que nada se boletee dos veces (dos del mismo día con el mismo tipo,
   total y medio de pago se avisan en ámbar) y aprieta **«Emitir»** (aprobar
   y emitir), que corre la emisión de siempre. O **«Rechazar»**, con un
   motivo si quiere: la rechazada nunca va al SII.
3. **El interruptor nuevo** (`facturacion_solicitudes`, doc 22 §3.1): de
   fábrica, operaciones y el administrador. Regla de Felipe: lo
   configurable es un interruptor de Permisos por cargo, nunca una marca
   escondida.
4. **La caja:** la venta es del turno en que se cobró. Lo esperado por
   medio de pago, la revisión de Camila, el correo del cierre y «Lo vendido»
   cuentan las solicitudes del turno más lo emitido. La rechazada sigue
   contando (la plata entró; solo no va al SII), y la aprobada no cuenta
   dos veces.

**Cómo quedó** (migración 200):
- `solicitudes_de_documento`: el tipo (39 o 33), el estado (pendiente,
  emitiendo, aprobada o rechazada), el pedido tal como se emitirá (la
  boleta: sus líneas, el correo y la cabaña; la factura: el pedido ya con
  las líneas del tarifario), las líneas para la caja (`detalle`, como las de
  `documentos_tributarios`), el total, el medio de pago, el correo, si se
  imprime, a quién va (la razón social o la cabaña), el turno de la caja
  (obligatorio), quién la mandó y con qué cargo, quién la resolvió y cuándo,
  el motivo del rechazo, el último error y el documento emitido. No se
  borra: ni `service_role` puede (`revoke delete`).
  `correcciones_de_caja.solicitud_id`: la revisión corrige también el medio
  de una solicitud.
- **El motor** (`facturacion/solicitudes/`): `POST
  /facturacion/solicitudes/boleta` y `/factura` (permiso «Boletas y
  facturas del tarifario»; el servicio deja solo al cargo recepción y con la
  caja abierta, y arma o revisa igual que al emitir, así no se guarda una
  que después no se pueda emitir), `GET /facturacion/solicitudes/del-turno`
  (recepción ve cómo van las suyas), y `GET /facturacion/solicitudes`,
  `POST /:id/aprobar` y `POST /:id/rechazar` (permiso «Aprobar y emitir
  solicitudes»).
- **Las puertas de emitir** le dicen a recepción que solicite (403, «Recepción
  no emite: envía la solicitud…», `recepcionSolicita` de `caja/regla.ts`):
  `POST /boletas/sueltas` y, al contado, `POST /facturacion/facturas/emitir`.
  La vista previa sigue igual (con la caja abierta).
- **Aprobar** toma la solicitud de «pendiente» a «emitiendo» en un solo paso
  (dos personas no la emiten dos veces; la segunda recibe «ya se está
  emitiendo» o «ya se aprobó»), y emite con lo guardado, el medio que quedó
  y el turno de la solicitud (`BoletasService.emitirSolicitada`,
  `FacturasService.emitirPedida`), a nombre de quien aprueba. Emitida o por
  confirmar, queda aprobada con su documento. Si no salió (no se pudo armar
  o facturacion.cl la rechazó), vuelve a esperar con el porqué. Si no se
  sabe si salió, se queda «emitiendo» con el error, para revisarla en
  «Documentos»: nunca vuelve sola a pendiente.
- **El cuadre** (`conLasSolicitudes` de `caja/cuadre.ts`, puro): cada
  solicitud del turno entra como una fila más, salvo la aprobada cuyo
  documento salió (ese documento ya está en el turno con el mismo
  `turno_de_caja_id`). Si el documento de una aprobada quedó por confirmar o
  rechazado, cuenta la solicitud y el documento sale de la lista. «Lo
  vendido» suma las solicitudes del período por el día en Chile en que se
  pidieron, con la misma regla.
- **La pantalla:** `BoletaNueva` y `FacturaNueva` reciben `solicita`
  (recepción): la vista previa dice «Enviar solicitud» y abajo aparece «Tus
  solicitudes de este turno» (`SolicitudesDelTurno`), con el estado en una
  palabra y, emitida, su N° y su PDF. La pestaña «Solicitudes»
  (`SolicitudesPorAprobar`): «Por aprobar (N)» y «Resueltas (últimos 7
  días)», contados por el día en que se resolvieron, la última arriba
  (08-12-2026). En
  «Cierres de la caja», las solicitudes del turno van con los documentos
  («solicitud pendiente», «solicitud rechazada (no va al SII)») y su medio se
  corrige ahí.
- **Lo que cubren las pruebas:** `facturacion/tests/solicitudes.spec.ts`,
  «Las solicitudes de recepción en la caja» de `caja.spec.ts`, y los casos
  de recepción de `boletas-sueltas.spec.ts` y `facturas.spec.ts`; en la
  vitrina, `BoletaNueva.test.tsx`, `SolicitudesPorAprobar.test.tsx` y
  `FacturacionPage.test.tsx`.

**El correo de la boleta, obligatorio** (Felipe, 09-11, al verlo en el
laboratorio: *"creo que el check de sin correo la imprimo no deberia estar,
el correo debe ser obligatorio"*): salió «Sin correo: la imprimo» de la
boleta de «Nuevo DTE», para todos los cargos y también en la solicitud. La
pantalla no deja «Crear documento» sin un correo válido («Falta el correo
para enviarle la boleta») y el motor lo exige en `BoletaSueltaDto` (`POST
/boletas/sueltas`, su revisión y `POST /facturacion/solicitudes/boleta`).
La columna `imprimir` de la 200 queda siempre en falso. El correo del
reparto de un cobro («Por boletear») y el de la boleta de un evento no
cambian.

**«Solicitudes» como tabla** (Felipe, 09-11, mirando la lista: *"acá en
solicitudes mejoremos estas tablas de datos?"*; con la maqueta, *"sí, me
parece bien ambos, ármalo así"*): las mismas seis columnas en «Por aprobar»
y en «Resueltas» (Pedida, Documento, Pago y correo, Total, Estado y Acción).
Cada solicitud en dos líneas y nada se parte: la hora en 24 h («22:04», con
el día si no es de hoy o ya se resolvió) y quién la pidió; el documento y a
quién va, y debajo lo vendido en una línea con su cantidad («2 × Tinaja · 1
× Ticket diario», sin repetir la cabaña; con el mouse, cada línea con su
monto); el medio de pago y el correo; un solo monto, el total; el estado en
una palabra con el N°, el motivo o «Igual a la de 21:50» debajo; y en
«Acción», «Rechazar» y «Emitir» (aprobar y emitir; el interruptor sigue
llamándose «Aprobar y emitir solicitudes») o, resuelta, «Ver» y quién la
resolvió. Solo pantalla (`SolicitudesPorAprobar`, `ChipDeSolicitud`).

**La caja no recibía sus piezas** (Felipe, 09-11, al probar en el
laboratorio: dejó una solicitud de $25.000 en efectivo, cerró la caja y el
cierre decía «Sin documentos», con solo el sencillo en «Según Eventia»).
Tres piezas opcionales se traían con `import type`, y así Nest no sabe qué
inyectar y la deja vacía sin avisar: `CajaService` no recibía las
solicitudes (la caja no las contaba), y `BoletasService` y `FacturasService`
no recibían la caja desde el §9.43 (lo que emitía recepción no entraba a su
turno ni se frenaba con la caja cerrada; en producción nadie había abierto
la caja ni boleteado desde recepción, medido ese día). Arreglado con el
import de verdad, y `tests/piezas-inyectadas.spec.ts` recorre todas las
piezas del módulo y falla si a alguna le queda un parámetro sin su clase.

**La pregunta que quedó abierta** (la factura a crédito de recepción seguía
emitiéndose directo) la respondió Felipe el 10-11: también va como
solicitud, y su venta cuenta en la caja igual (§9.46).

En el laboratorio y en producción desde el 09-11-2026 (PR #349; migración
200 en las dos bases, antes del motor; Felipe: *"a producción"*). El motor y
la pantalla van juntos: la pantalla vieja no puede boletear sin correo
contra el motor nuevo.

### 9.44 «Documentos» por número (09-11)

Felipe, 09-11, mirando la lista: *"¿acá por qué quedó la 388 arriba de la
389?"* (la 388 salió con fecha de emisión 30-11, §9.32); con la propuesta,
*"sí, ordénalo por número, yo creo, es más intuitivo"*. La lista
«Documentos» ya no va por la fecha de emisión:
- Cada tipo va del N° más alto al más bajo (las facturas 390, 389, 388…;
  las boletas, igual) y, entre una factura y una boleta, primero la que
  salió después.
- Un número nunca salta a otro, aunque su fecha sea otra o se haya traído
  después de facturacion.cl (la 374, traída el 08-11, queda bajo la 381):
  la marca de cada documento es el más viejo de su tipo con un N° igual o
  mayor (`porNumero`, en `filaDeLaLista.ts`). Así lo traído después baja
  con su número y no sube a los demás de su tipo sobre las boletas (la
  primera versión usaba «el más nuevo con N° igual o menor», y una factura
  antigua traída al final subía todas las facturas de N° más alto sobre las
  boletas; lo vio la revisión del 09-11 y Felipe: *"corrige los dos"*).
- La marca sale de todo lo que trajo el motor, no de lo filtrado: filtrar
  por tipo, estado o texto no cambia el orden entre los que quedan.
- Lo que espera «Comprobar» (sin N° o sin fecha) sigue primero, y las
  notas siguen debajo de su documento, de la más vieja a la más nueva.
- El reporte (CSV) va en el mismo orden que la lista, cada documento con
  sus notas debajo, y al final las notas cuya factura quedó fuera de las
  fechas (Felipe, 09-11: *"sí, el reporte también por número"*; en producción desde el 09-11-2026, PR #347).

Solo pantalla, en el laboratorio y en producción desde el 09-11-2026 (PR #345).

### 9.43 La caja de recepción y el cierre ciego (09-11)

Felipe, 09-11, con las boletas recién habilitadas: *"para hacer un control
de cierre de caja como el de Fudo, porque la recepcionista que boletee
tendrá que rendir lo que vendió (también debo poder ver cuántos tickets,
cuántas tinajas, etc. se han vendido)"*; de la boleta, *"hay que pedir un
correo para enviar la boleta (para no imprimir)"*; del cierre, *"también
sumamos el débito / crédito / transferencias como medio de pago y las
máquinas entregan el resumen de lo vendido"*; y *"la idea es que sea un
cierre de caja ciego, donde ella anote cuánto tienen en efectivo, débito,
crédito y transferencia, y luego Camila valide viendo qué se vendió y
cuánto debería tener"*. Se revisó cómo lo hacen Fudo (arqueo con monto
inicial, «según sistema» y «según usuario» por medio de pago, modo ciego,
no se reabre, resumen por correo) y otros (Shopify, RMH, Qamarero, Odoo),
se mostró la maqueta y la aprobó: *"ok hazlo así"*.

**Las reglas:**
- Una caja, la «Caja de recepción». Se abre con el sencillo inicial, a
  nombre del perfil de la sesión (Felipe, 09-11: *"el quién abre debe ser
  asociado al perfil que está abriendo la caja, que no sea escrito a
  mano"*); quién cierra, igual. Sin caja abierta, recepción no emite
  boletas (desde el §9.45, no manda la solicitud).
- Cada boleta de recepción y cada factura al contado entra a la caja con
  su medio de pago: efectivo, débito, crédito o transferencia. Los retiros
  se anotan con su motivo.
- **Cierre ciego:** la recepcionista declara los cuatro montos (el
  efectivo contado con el sencillo, el débito y el crédito del resumen de
  la máquina, las transferencias de los comprobantes; con dos máquinas,
  los suma) sin ver lo esperado ni la diferencia. Cerrada, no se reabre, y
  el resumen le llega por correo a Camila.
- **La revisión** (el administrador): por medio de pago, lo declarado, lo
  de Eventia y la diferencia, con las boletas de cada medio, lo vendido y
  los retiros. Una venta cargada con el medio equivocado (lo más común
  cuando débito y crédito se compensan) se corrige ahí, con quién y
  cuándo, y el cierre queda «Revisado» con una nota.
- **Lo vendido:** cuántos tickets, tinajas, noches de cabaña, etc., por
  fechas y por persona.
- Interruptores en Permisos por cargo: abrir y cerrar la caja, de fábrica
  recepción y el administrador; revisar los cierres, el administrador; y
  «Lo vendido», su propia pestaña, operaciones y el administrador (Felipe,
  09-11: *"lo vendido debería ser otra pestaña que solo lo vea operaciones
  y administración"*).

| Sprint | Qué | Estado |
|---|---|---|
| 1 | El medio de pago en la boleta y en la factura al contado, y el correo para enviar la boleta | En producción desde el 09-11 (PR #339) |
| 2 | La caja: abrirla, los retiros, el cierre ciego y la revisión | En producción desde el 09-11 (PR #339) |
| 3 | Lo vendido, y el resumen del cierre por correo | En producción desde el 09-11 (PR #339) |

**Sprint 1, hecho el 09-11** (migración 198):
- `documentos_tributarios.medio_de_pago` (efectivo, debito, credito o
  transferencia). Es de Eventia: no va en el archivo del SII. Nulo a
  crédito, en lo de antes y en las boletas de un evento (esas se cobran
  con su plan de pagos).
- La boleta de «Nuevo DTE» (`BoletaNueva`): «Huésped» queda con la cabaña
  y «Pago y envío» pide el medio de pago y el correo para enviarle la
  boleta (lo normal, para no imprimir) o «Sin correo: la imprimo». Sin eso,
  «Crear documento» no se prende y dice lo que falta. Si iba a imprimirse,
  al emitir se abre su PDF. En el motor, `medio_de_pago` es obligatorio en
  `POST /boletas/sueltas` y en su revisión.
- La factura (`SeccionDocumento`, la misma de «Nuevo DTE» y de
  «Corregir»): al contado, «Medio de pago» en su lista; a crédito no va y
  se borra. La revisión lo pide en lo que falta (`faltaEnElDte`).
- Cada línea del tarifario guarda su ítem (`tarifario_id` en el `detalle`
  de la boleta y de la factura de recepción), para «Lo vendido». Tampoco
  va en el archivo.
- La lista «Documentos»: bajo el estado, «Contado · Débito» y, en la
  boleta, «Efectivo» (`condicionDePago` de `filaDeLaLista`).
- La condición y el medio de pago salieron de `borrador.ts`, que pasaba las
  800 líneas del portero, a `facturas/pago-de-la-factura.ts`.

**En el laboratorio y en producción desde el 09-11-2026** (PR #339;
migración 198 en las dos bases; motor y pantalla). La migración va antes
del motor: el motor la pide en cada lista.

**Sprint 2, hecho el 09-11** (migración 199):
- `turnos_de_caja` (quién abre y el sencillo; quién cierra, lo declarado
  en los cuatro medios y su comentario; la revisión con quién, cuándo y su
  nota), `retiros_de_caja` y `correcciones_de_caja`; una sola caja abierta
  por empresa (índice único). Lo esperado no se guarda: sale de los
  documentos del turno (`documentos_tributarios.turno_de_caja_id`), así una
  corrección se ve al momento.
- **Lo que emite recepción entra a su caja** (`caja/regla.ts`): la boleta
  de «Nuevo DTE» y la factura al contado del cargo recepción quedan en el
  turno abierto; sin caja abierta no se emiten (409, «La caja de recepción
  está cerrada: ábrela en «Caja» para emitir»), tampoco la vista previa.
  Los otros cargos emiten sin turno: su plata no pasa por esa caja.
- Los dos interruptores (doc 22): «Caja de recepción» (`caja_recepcion`,
  recepción y el administrador) y «Revisar cierres de caja»
  (`caja_revision`, el administrador).
- La pestaña «Caja» de Facturación: `CajaDeRecepcion` (abrir, los retiros
  y el cierre ciego con «¿Cerrar la caja? Después no se puede reabrir.»;
  nunca muestra lo esperado ni la diferencia) y `CierresDeCaja` (la lista
  con «Por revisar», «Revisado · cuadra» o «Revisado · faltan $X», y cada
  cierre en el panel de la derecha: por medio de pago lo declarado, según
  Eventia y la diferencia, el aviso cuando débito y crédito se compensan,
  los documentos con su medio de pago, que se corrige ahí y queda anotado,
  lo vendido por ítem del tarifario, los retiros y «Marcar revisado» con la
  nota). `BoletaNueva` dice a qué caja entra o avisa en rojo que está
  cerrada.
- El cuadre (`caja/cuadre.ts`, puro): el efectivo esperado es el sencillo
  más lo vendido en efectivo menos los retiros; débito, crédito y
  transferencia, lo vendido con cada uno. Lo por confirmar no cuenta y se
  avisa.

**El sprint 2, en el laboratorio y en producción desde el 09-11-2026**
(PR #339; migración 199 en las dos bases; motor y pantalla).

**Sprint 3, hecho el 09-11** (sin migración):
- **Lo vendido** (`LoVendido`, su propia pestaña de Facturación con el
  permiso «Lo vendido», `facturacion_vendido`, de fábrica operaciones y el
  administrador; `GET /facturacion/caja/vendido`): lo vendido en «Nuevo
  DTE», es decir, las boletas y facturas emitidas del período sin evento
  (sin las traídas de facturacion.cl ni lo que anuló una nota de crédito):
  cada ítem del tarifario con su cantidad y su unidad («142 personas», «9
  noches») y su monto con IVA, y las líneas a mano agrupadas por lo que
  dicen («A mano · …»; Felipe, 09-11, al boletear una prueba a mano que no
  aparecía: *"sí, hazlo"*), con el total. Este mes si no se dice otra
  cosa, hasta un año de una vez. Por persona: quien abrió la caja o, fuera
  de la caja, quien emitió. Lo de antes del sprint 1 no trae su ítem del
  tarifario: sale como línea a mano.
- **El resumen del cierre por correo** (como el de Fudo): apenas se cierra
  la caja, a las personas de los cargos con «Revisar cierres de caja»
  (de fábrica, los administradores): quién cerró, de cuándo a cuándo, por
  medio de pago lo declarado, según Eventia y la diferencia, lo vendido,
  los retiros y el comentario, con «Revisar el cierre». Plantilla
  `email/templates/cierreDeCaja.ts` (`CIERRE_DE_CAJA`). Si el correo
  falla, la caja queda cerrada igual y se anota en el registro. En el
  laboratorio los correos están silenciados (`EMAILS_SILENCED`).

**El sprint 3, en el laboratorio y en producción desde el 09-11-2026**
(PR #339; motor y pantalla, sin migración; Felipe: *"todo a producción"*). Lo a mano en «Lo vendido» y las líneas de la boleta en las
mismas columnas (Felipe: *"esto se ve raro"*), en producción desde el
09-11-2026 (PR #340).

**Quién abrió y quién cerró** (Felipe, 09-11: *"sí, que diga las dos"*): el
panel de un cierre dice «Abrió Ana a las 09:02 · Cerró Pedro a las 18:05»,
los dos del perfil de la sesión, con el día si cerró otro día, o «Sigue
abierta»; el título queda «Caja del lun., 09-11». Solo pantalla
(`CierresDeCaja`); en el laboratorio y en producción desde el 09-11-2026
(PR #342).

### 9.42 Toda la operación en un bloque, y la rebajada con lo que le queda (09-11)

Felipe, 09-11, mirando en el laboratorio la factura de prueba del paso 0
que anuló una NC, cuando después una ND anuló esa NC (la ND quedaba fuera
del gris y se leía como un segundo cobro): *"toda la operación debería
estar marcada (la línea del lado debería ser continua)"*; con una
rebajada: *"el borde rojo y fondo gris para ambas, […] tachado el número
original y abajo el número restado sin tachar? eliminar el −1000 del chip
rebajada"*; y *"haz eso en lab"*.
- Un documento con notas va con todas ellas en un solo bloque gris, con la
  barra roja seguida de arriba abajo (`ListaDeDocumentos`: en las notas la
  franja sube un píxel y tapa la raya entre filas). Vale para la anulada,
  la rebajada, la corregida y la que volvió a quedar vigente; sin notas, va
  como siempre. Antes el gris salía de la factura de arriba: si ella seguía
  vigente, la ND que anulaba su NC quedaba fuera.
- Tachado, lo que no cuenta: lo anulado y la ND que anula una NC. En la
  cadena factura → NC → ND se leían dos $119.000 en pie, y el cliente
  debe uno (Felipe, 09-11: *"acá pareciera que hay dos montos
  pendientes"*). Él propuso tachar la factura y la NC y dejar la ND; el
  asistente propuso lo contrario, dejar en pie la factura y tachar la NC y
  la ND, que se cancelan entre ellas: la ND no cobra nada nuevo, deshace la
  NC, y la factura vuelve a valer entera (§9.5, `Cadena`: *"una nota
  anulada no cuenta"*; así la cuentan también las barras de lo facturado).
  Es la que lleva la OC y la que paga el cliente; tachada, alguien podría
  creer que la OC quedó sin factura y emitir otra. Felipe: *"ok vamos con
  la segunda"*. La ND va en gris con sus montos tachados
  (`cancelaOtraNota`, en `filaDeLaLista`) y su chip sigue diciendo
  «Vigente», porque ante el SII vale; la NC que anula una factura no se
  tacha (lo que anula no es una nota).
- La rebajada: en el neto, el IVA y el total, lo emitido tachado y abajo lo
  que le queda, sin tachar (`queda` de la lista, `quedaDe` en
  `NotasService`: lo emitido menos sus rebajas vigentes; el motor trae el
  neto y el IVA en `cadenaDeLaEmpresa`). Bajo «Rebajada» ya no va
  «−$1.000»: va la condición de pago, como en cualquier factura.

**En el laboratorio y en producción desde el 09-11-2026** (PR #334;
motor y pantalla, sin migración; Felipe: *"todo a producción"*).

### 9.41 Lo anulado en la lista, en gris, y la nota con su factura (08-11)

Felipe, 08-11, mirando «Documentos»: *"las notas de crédito deberían
siempre quedar bajo su factura"*, y del achurado: *"puede ser diferente,
aún se entiende poco visualmente"*. Con la maqueta de tres opciones a la
vista eligió la B: *"la B hazlo y a producción"*.
- Lo anulado (`ListaDeDocumentos`) va en gris parejo, con su N°, su
  cliente y sus montos en gris y los montos tachados; su grupo (la
  factura anulada y las notas de debajo) queda unido por una barra roja a
  la izquierda (una sombra por dentro de la primera celda, que no corre el
  texto). Sale el achurado de rayas del 07-11.
- La nota va siempre bajo su factura: si las fechas dejan fuera la
  factura (la 377 es de octubre y se mira noviembre), la nota tampoco se
  muestra (*"si el filtro de la fecha oculta la factura, que también
  oculte la nota de crédito asociada"*); con los otros filtros (tipo,
  estado, búsqueda) sí aparece sola, para encontrarla. Cuenta igual en el
  resumen de arriba y en el reporte CSV, que son del período: para el
  libro de ventas, la nota va en el mes en que se emitió.

### 9.40 La revisión: lo aprobado en la barra y «Documento» sin repetir (08-11)

Felipe, 08-11, con Santo Tomás en la revisión (3 de 3, la primera sin
aprobar): *"en facturado (la barra de abajo) solo debería sumar las que
están aprobadas + ya facturadas; la primera no la facturaré y al mirar esto
pareciera que tengo un 75 % ya facturado"*. Y del documento: *"solo debería
aparecer la información del documento [...] en documento solo deja tipo,
fecha emisión, condición de pago"*.
- La barra del evento en «Lo del evento» cuenta lo ya emitido más las
  OTRAS facturas aprobadas de ese evento en la revisión, antes o después
  de la que se mira; las que no se aprueban no cuentan
  (`RevisionDeLaFacturacion`, `enEstaRevision`).
- «Documento» (`DocumentoDelDte`) muestra solo el tipo, la fecha de
  emisión y la condición de pago: la cotización, el evento y «Factura
  parcial…» ya están arriba. Siguen en las observaciones del PDF y en la
  vista previa de «Emitir». Solo pantalla.
### 9.39 El nombre de la factura en Documentos del evento (08-11)

Felipe, 08-11, mirando Documentos → Facturas de la #481 (cinco filas con
solo la fecha): *"cuando guardes las facturas en el evento le puedes poner
algún nombre. Mira cómo quedan si no les ponen nombre. Es muy difícil
después encontrarla. Puede ser quizás el número de la factura y el monto
facturado"*. Post-Venta muestra el nombre de un documento solo si no
termina en «.pdf» (uno así es el nombre del archivo, no un comentario), y
el de §9.35 lo terminaba. Desde ahora el documento del evento se llama
«Factura N° 386 · $2.805.800», «Boleta N° 9 · $55.000» o «Nota de crédito
N° 116 · $2.805.780 · anula la 377» (`nombreEnElEvento`, en
`nombre-del-pdf.ts`; en prueba o simulado, con «(prueba)» o «(simulada)»).
El archivo descargado sigue con su nombre de §9.35. Solo motor.

### 9.37 La factura con las líneas de su OC (08-11)

Felipe, 08-11, facturando la #481 de Santo Tomás: *"la orden de compra
tenía dos líneas, un menú adulto, un menú niño, ese menú adulto tenía un
valor y el menú niño tenía otro valor y una cantidad. Eso no lo está
trayendo. La idea es que esto lea exactamente lo que dice la orden de
compra. No le puedo fusionar y hacer cuadrar el monto nomás"*. La OC N°
33000132942 del CFT dice MENU ADULTO 78 × $46.218 y MENU NIÑOS 32 × $34.706,
netos (total $5.611.559); Eventia guardaba solo su descripción y su total,
y la factura salía en una línea por el monto (la 386 la corrigió él a mano).

Del precio, después de ver cómo se hace (entre empresas, en neto; al
público, con IVA): *"tejemos siempre el precio con IVA redondo y
cuadrémonos con IVA [...] no hacer tantas bifurcaciones y tantas variantes
sobre un sistema de facturación"*. Y del rechazo de la 374 y la 375: fue
porque Santo Tomás nos tenía como proveedor inactivo, no por el monto.

**Lo que hace:**
- BelIA lee cada línea de la OC (`leer-orden-de-compra.ts`): la
  descripción como la imprime, la cantidad y el precio unitario (neto,
  salvo que la orden diga que trae el IVA). Se guardan solo si cuadran con
  el neto de la OC (con $1 por línea de redondeo); si no, se avisa y la
  factura va por el monto, como antes. Columna `ordenes_de_compra.lineas`
  (migración 196). Las OC guardadas antes se releen solas una vez, solo
  para sus líneas, la primera vez que se factura su evento
  (`OrdenesDeCompraService.deDocumentos`).
- La factura copia esas líneas (`facturas/lineas-de-la-oc.ts`): su
  descripción, su cantidad y el precio CON IVA redondo, el que da justo el
  neto de la OC (`precioConIvaDe`: de los que dan ese neto al peso, el más
  redondo; $46.218 → $55.000 y $34.706 → $41.300). Un solo modo, como pidió
  Felipe: el precio con IVA.
- Una parte de la OC («Qué parte», §9.26) parte las cantidades (el 50 %:
  78 → 39 y 32 → 16) si se parten exactas; si no, va en una línea por el
  monto. Lo que queda después de una parte, igual. **Desde el 16-11
  (§9.52), lo que queda de una OC que ya tiene facturas va línea por
  línea: lo que pide cada línea menos lo ya facturado en ella.**
- El cuadre: con precios con IVA, una factura puede quedar unos pesos
  sobre o bajo su parte (la 386: $20 sobre la mitad exacta; Felipe:
  *"difícilmente alguien por $20 lo rechace"*). La que cierra la OC se
  cuadra sola con lo que le queda (`cuadrarConLoQueQueda`): si sus líneas
  suman eso con una diferencia de redondeo (a lo más $1 por unidad), el
  neto de su última línea se ajusta con los decimales que admite el SII,
  y la revisión lo dice («Cuadra con lo que le queda a la OC…»). Así la OC
  termina exacta.

**Lo que cubren las pruebas:** `lineas-de-la-oc.spec.ts` (el precio con
IVA redondo, las líneas de toda la OC, del 50 % y de lo que queda, lo que
no se parte, el cuadre, el borrador y la revisión, y la lectura de BelIA),
`ordenes-de-compra.spec.ts` (la relectura una vez) y
`leer-orden-de-compra.spec.ts`.

### 9.11 Fuentes nuevas (04-11)

- Formato de los Documentos Tributarios Electrónicos del SII, versión 2.2
  de 10-07-2019: https://www.sii.cl/factura_electronica/factura_mercado/formato_dte.pdf
  (la sección «Información de referencia»: los códigos 801 a 820, el N° de
  18 caracteres, la razón de 90, hasta 40 referencias, los códigos 1, 2 y 3,
  y `IndNoRebaja`).
- SII, preguntas frecuentes, «¿Qué documentos y en qué plazos se deben
  emitir, para rebajar o anular documentos tributarios electrónicos?»:
  https://www.sii.cl/preguntas_frecuentes/factura_electronica/001_003_7335.htm
- SII, guía «¿Cómo anular nota de crédito electrónica?»:
  https://www.sii.cl/factura_electronica/factura_sii/guias_ayuda/nota_debito_anula_fe.htm
- SII, Res. Ex. 53 de 2022, que eliminó el resumen de ventas diarias de
  boletas: https://www.sii.cl/normativa_legislacion/resoluciones/2022/reso53.pdf
- La API de Bsale para Chile: https://docs.bsale.dev/documentos
  (`references` con `codeSii`, `salesId`, `sendEmail`, `informedSii`).
- El manual REST de facturacion.cl, releído el 04-11: sigue en la versión
  1.0 de julio de 2026.
- 05-11 (paso 5a): la definición del servicio en vivo
  (https://wss.facturacion.cl/WSDS/wsplano.asmx?wsdl) y su respuesta a
  `Online`, `Version` y a una acción que no existe; y del manual,
  «Integración mediante WebService» (`integracionservicioweb.php`: Base64,
  `logininfo`, `Procesar`, `ObtenerPdf`, `ConsultarCAF`), «Credenciales de
  acceso» (`credencialesacceso.php`), la ficha técnica
  (`fichatecnicaserviciointegracion.php`) y el formato XML de la factura
  (`archivofacturaelectronica.php`: ISO-8859-1).
- 07-11 (§9.25): el «Manual WebService de Compras» de facturacion.cl
  (`archivomanualwscompras.php`: `ObtenerCompra`, `ConsultaPanelDte`,
  `ObtenerPanelDte` y `Acuse`), y la nómina de personas jurídicas del SII
  (https://www.sii.cl/sobre_el_sii/nominapersonasjuridicas.html:
  `PUB_NOMBRES_PJ`, `PUB_NOM_ACTECOS` y `PUB_NOM_DIRECCIONES`, de agosto
  de 2026).
- 08-11 (§9.32), la fecha de emisión: el Formato DTE v2.2 del SII
  (https://www.sii.cl/factura_electronica/factura_mercado/formato_dte.pdf:
  `FchEmis` y la fecha y hora de la firma), la guía del Portal MIPYME
  (https://www1.sii.cl/TMP/InfoP001/GuiaPortalMIPYME_V3.pdf), la pregunta
  del SII sobre facturas con guías de despacho
  (https://www.sii.cl/preguntas_frecuentes/factura_electronica/001_003_4136.htm),
  los plazos del F29
  (https://www.sii.cl/preguntas_frecuentes/impuestos_mensuales/001_130_1060.htm),
  el rechazo CAF-3-517 (GoSocket) y la nota de Círculo Verde de 2019 sobre
  facturas con fechas distintas a la real.

### 9.62 La nota de otro mes también se ve en la lista (30-11)

Felipe, 30-11: *"¿por qué no logro ver las notas de crédito que hemos
emitido?"*. Medido en producción: noviembre decía «6 notas» y mostraba 4,
también con el filtro «Notas de crédito». Faltaban la NC 116 y la NC 117
(emitidas el 08-11), que anulan las facturas 377 y 378, del 30-10. La
§9.41 las ocultaba porque su factura quedaba fuera de las fechas; el código
las ocultaba incluso con el filtro de tipo, aunque la §9.41 decía que así
debían aparecer. Felipe eligió mostrarlas siempre («Sí, en el lab»).
- `ListaDeDocumentos`: la nota cuya factura (o nota que modifica) quedó
  fuera de las fechas va en la lista sola, en su lugar por número entre las
  notas, con su línea de abajo («08-11-2026 · anula la 377»). Cambia la
  §9.41 solo en esto: la nota que sí tiene su factura en las fechas sigue
  debajo de ella.
- El reporte CSV va en el mismo orden que la lista (ya no las deja al
  final). El resumen no cambia: ya las contaba.
- Solo pantalla; el motor no cambia.

### 9.63 La factura pro forma (02-12)

**En el laboratorio desde el 02-12-2026** (rama `feature/factura-proforma`;
no en producción). Felipe, 02-12: poder mandarle al cliente cómo va a
quedar la factura **antes de emitirla y firmarla**, porque muchos clientes
la piden para aprobarla o para sacar la orden de compra. No existía nada de
pro forma.

**Lo que es.** Un PDF de una página con el aspecto de una factura: el
emisor con los datos de «Mi empresa» (`oportunidades_oferente`: razón
social, RUT, giro, domicilio) y el logo y los contactos de Configuración de
empresa; la fecha de emisión prevista, la condición de pago y la
cotización; el destinatario; los ítems con su precio y total con IVA (la
regla de la casa, como en la pantalla); las referencias (la OC); las
observaciones; y el neto, el IVA y el total. Dice, bien visible arriba y
abajo, **«PRO FORMA · documento sin validez tributaria · no es una
factura»**, lleva una marca de agua ámbar y un recuadro «PRO FORMA · sin
folio · sin timbre del SII» donde la factura lleva el recuadro del SII.

**De dónde sale (la decisión).** De los MISMOS datos de la vista previa, sin
un segundo cálculo: recibe lo mismo que «revisar» (lo corregido en pantalla
incluido) y pasa por la misma `revisarDte` (`FacturasService.revisadaSinFolio`).
La única diferencia es que no pide folio, así que **no le pregunta nada a
facturacion.cl** (en producción, la vista previa sí le pide el folio que
sigue), y **no guarda nada en `documentos_tributarios`**. La fecha, el
neto, el IVA y el total son los de la revisión; el total de cada línea, el
mismo `valorDeLaLinea` del archivo. Para eso, `conLaFecha`,
`revisadaConLaFecha` y `paraLaPantalla` salieron de `facturas.service.ts` a
`facturas/revision-para-la-pantalla.ts` (el servicio estaba a 4 líneas del
tope de 800 del portero); la vista previa y la emisión las siguen usando
igual.

**El motor** (`api-rest/src/facturacion/pro-forma/`):
- `POST /quotations/:id/facturas/pro-forma` (`DtePedidoDto`) devuelve el PDF
  (`application/pdf`, «Pro forma 423 OC ….pdf»).
- Con el mismo candado que «revisar»: el módulo propio
  `facturacion` (`@Derecho`), `OPERATIONS_AND_UP` y el permiso por cargo
  «Facturar eventos» (`facturacion_eventos`, doc 22); la empresa sale de la
  sesión y un evento de otra empresa no existe. Solo de un evento aceptado
  o realizado, como la factura. Sin montos (una línea que no sirve) no se
  arma.
- La hoja se arma en el motor (`hojaDeLaProForma`, todo escapado) y la
  imprime el mismo navegador invisible de las cotizaciones y del convenio
  (`ImpresoraDeProFormas`: `puppeteer-core` + `@sparticuz/chromium`, sin
  JavaScript, un PDF a la vez). El logo va adentro (`data:`).

**No se guarda (Felipe, 02-12, al verla en el laboratorio: *"no es
necesario que se guarde, solamente es para verla"*).** La primera versión
traía «A Documentos», que la dejaba en Documentos → «Otros» del evento; se
sacó el mismo día, con su ruta. La pro forma se arma cada vez que se pide y
no queda en ninguna parte.

**La pantalla.** En la ventana de revisión de «Por facturar», a la
**izquierda** del pie, «Pro forma»: abre el PDF en su visor sobre la
revisión (`VisorDeLaProForma`, el visor del navegador como «Ver»), con
«Descargar» arriba por si se la quieren mandar al cliente. Escape cierra
solo la pro forma. «Corregir», «Aprobar» y «Facturar» quedan exactamente
donde estaban (PR #458 y #461): siguen solos en su grupo a la derecha.
Mientras se corrige, sale con lo corregido; no aprueba ni emite.

**Lo que cubren las pruebas:** en el motor, `pro-forma.spec.ts` (dice «PRO
FORMA» y sus montos son los de `revisar`; con lo corregido, otro total; no
pide folio ni llama a facturacion.cl ni toca `documentos_tributarios`;
sin montos no se arma; un evento no aceptado, no; y la puerta con el
permiso de «revisar»); en la vitrina, `ProFormaEnLaRevision.test.tsx` (abre
lo que se revisa en su visor con «Descargar», sin botón para guardarla, y
Escape cierra solo la pro forma; sale con lo corregido; y no está en el
grupo de «Corregir», «Aprobar» y «Facturar»). Sin migración.
### 9.64 Toda factura de un evento queda en el evento (02-12)

Felipe, 02-12, al no encontrar las facturas de la #407 (CCU, July Díaz):
*"todas las facturas que se emiten a partir de un evento deben quedar
guardadas en el evento en sí como un documento, como factura finalmente"*.

**Lo medido en producción ese día:** de 43 documentos emitidos desde
eventos, 11 no estaban en los Documentos de su evento.

| Por qué | Documentos |
|---|---|
| facturacion.cl no entregó el PDF en los 9 minutos de reintentos (§9.33) y nadie apretó «Ver» después: la copia en el evento solo se hace cuando llega el PDF | facturas 398 a 401 (#407) · NC 119 (#478) · NC 120 (#564) |
| Traídas de facturacion.cl (§9.36): el PDF se guardaba en la carpeta del evento, pero no se anotaba en sus Documentos | facturas 377 y 378 · NC 113 y 114 (#481) |
| El archivo se había borrado del balde al quitarla de Documentos | factura 394 (#478); y la 391 (#616) estaba anotada, pero sin archivo |

**Completado ese mismo día en producción, con el OK de Felipe** («sí,
hazlo»): los PDF que faltaban se trajeron con «Ver» de la lista de
Facturación; las traídas se anotaron; a la 394 y la 391 se les trajo de
nuevo el PDF. Quedaron 43 de 43 en su evento y ninguno sin archivo.
Respaldo en `02_RESPALDOS/cambios_de_datos/respaldo_facturas_al_evento_2026-12-02.json`.

**Lo que cambia en el motor** (Felipe, 02-12, al ver la primera versión,
un repaso de cada hora sobre 60 días: *"me parece demasiado trabajo para
algo que es mucho más chico (…) que siga un paso lógico, que cuando el
sistema recibe la factura de facturación se gatille algo y que ese algo
la lleve al evento"*):
- **La factura insiste sola por su PDF.** Al emitir, como siempre, queda
  marcada con su evento y pide su PDF. Si facturacion.cl todavía no lo
  tiene, lo vuelve a pedir a los 5, 10, 20 y 40 segundos, a los 100
  segundos y a los 3,7 minutos (lo de antes), y desde ahora también a los
  5, 15 y 30 minutos, a la hora y a las 12, 24 y 36 horas de emitida
  (`REINTENTOS_DEL_PDF_MS`; Felipe: *"pide los 5, 15, 30, cada una hora,
  cada 12 horas, cada 24 horas, 36 horas"*). Antes se rendía a los 9
  minutos. Cuando llega, queda en Documentos → Facturas de su evento
  (`guardarCopiaDelPdf`, sin cambios). facturacion.cl no avisa cuando lo
  tiene: hay que preguntarle.
- **Al encender el motor se retoma.** Los intentos viven en la memoria del
  motor y se perdían en cada reinicio (cada mejora que se sube). Al
  encender, una sola consulta busca lo emitido en las últimas 36 horas que
  sigue sin PDF (`CopiasEnElEventoRepository.esperandoPdf`) y le retoma los
  intentos desde donde iban: uno al tiro y los que faltan a su hora
  (`RetomarPdfsAlEncender`, `intentosQueQuedan`). No hay reloj que revise
  todo cada hora: el repaso de la primera versión salió.
- **Las traídas quedan en el evento** (`FacturasTraidasService.traer`): si
  el PDF no estaba ya subido a sus Documentos, se anota con el mismo nombre
  que la emitida («Factura N° 374 · $2.619.929», «Nota de crédito N° 113 ·
  $… · anula la 374»).
- Pasadas las 36 horas, «Ver» de la lista de Facturación lo sigue trayendo
  en un clic (§9.33). Una factura quitada a mano de Documentos no vuelve
  sola.

**Lo que cubren las pruebas:** `retomar-pdfs-al-encender.spec.ts` (los
intentos a los 5, 15 y 30 minutos, a la hora y a las 12, 24 y 36 horas;
al encender, uno al tiro y los que faltan; pasadas las 36 horas, nada;
solo lo de las últimas 36 horas sin PDF; cuando llega, queda en su evento;
si no está, vuelve a pedirlo a las 12 horas; sin conexión del ambiente,
nada), `copia-del-pdf.spec.ts` (los reintentos al emitir, con la lista
nueva) y `facturas-traidas.spec.ts` (la traída queda en el evento; la que
ya estaba subida no se repite). Sin migración.
### 9.65 «Ya está facturado», solo para el súper administrador (02-12)

Felipe, 02-12, después de encontrar la #711 y la #712 de Joker ($8.000.000
cada una) fuera de «Por facturar» sin haberlas facturado (las marcó «Ya está
facturado» la sesión de Felipe el 08-11 a las 14:05, y ese mismo día se
devolvieron con «Devolver», con respaldo en
`02_RESPALDOS/cambios_de_datos/respaldo_joker_711_712_facturado_fuera_2026-12-02.json`):
*"el botón que ya está facturado, ¿puedes dejarlo como un botón que le
aparezca solo al superadministrador?"*.

- **Un permiso nuevo, reservado** (doc 22 §10): «Marcar «Ya está
  facturado»» (`facturacion_ya_facturado`), en el área Facturación; de
  fábrica, el administrador. Con súper administrador en la empresa
  (Valle del Sol: Felipe), solo él lo tiene. Sin súper administrador, es
  del administrador, como cualquier permiso por cargo.
- **La puerta** `POST /facturacion/por-facturar/:id/facturado-fuera` pide
  ese permiso y `ADMIN_ONLY` (antes, «Facturar eventos» y operaciones).
- **La pantalla**: sin el permiso, la fila de «Por facturar» no muestra el
  botón; la columna queda en su lugar (la tabla es de ancho fijo, §9.31).
- **«Devolver»** sigue con «Facturar eventos»: devolver a la lista no
  esconde nada.
- **Lo que cubren las pruebas:** `permisos.service.spec.ts` (con súper
  administrador, solo él lo tiene; la administradora sigue facturando) y
  `permisos-de-fabrica.spec.ts` (la puerta da exactamente su `@Roles`); en
  la vitrina, `PorFacturar.test.tsx` (sin el permiso, el botón no aparece).
  Sin migración.
- **El orden al publicar: motor primero y después la vitrina**, como el
  Catálogo (doc 22 §10.4): una vitrina nueva con un motor viejo no vería el
  permiso en el perfil y escondería el botón también al súper
  administrador.

### 9.66 La nota de crédito de una boleta (03-12, L21 resuelta)

**Lo que manda el SII.** Su guía «Anular una boleta electrónica» dice que
una boleta no se modifica: si el monto estaba mal, se anula con una nota de
crédito y se emite otra con el correcto. Por eso de una boleta Eventia
ofrece solo **«Anular…»** (código 1, la boleta entera); rebajar y corregir
se rechazan en el motor (`SOLO_SE_ANULA_LA_BOLETA`). En el portal del SII
esa nota sale a nombre de la propia empresa; el formato de la boleta (v4.2)
deja el RUT 66.666.666-6 solo para la boleta.

**Cómo se arma** (`notas/nota-de-boleta.ts`):
- el receptor: el cliente de la boleta si trae un RUT válido distinto de
  66.666.666-6 y su razón social; si no, la empresa que vende (RUT y nombre
  de «Mi empresa»). Sin correo, para que no le llegue nada al huésped. Sin
  el RUT de la empresa, se rechaza con aviso;
- las líneas van con IVA como en la boleta: `->Totales<-` con `MntBruto` = 1
  en la décima posición, y el neto y el IVA desglosados del total
  (`montosBrutos` en `armarFactura`, solo para notas);
- una sola referencia, tipo 39, con el N° y la fecha de la boleta;
- la nota sale en el ambiente de la boleta: la de otro ambiente se rechaza.

**La misma cadena que una factura.** La boleta queda tachada «Anulada · Por
NC N°», deja de sumar en lo facturado del mes, la NC resta y se puede anular
con una ND. Al quedar emitida la NC se desamarra la boleta de su cobro
(`desamarrarDeLaBoleta`; si falla, solo se anota). La lista y la cadena
traen las boletas (`cadenaDeLaEmpresa` con el tipo 39), y la nota dice
«anula la Boleta N°» con «Boleta» en cliente. El permiso es el de las notas
(`facturacion_notas`). La vista previa titula «Precio» y «Total» (con IVA),
no «Precio neto».

**La prueba (03-12, laboratorio, ambiente de prueba de facturacion.cl).**
Boleta N° 9.300.014.175, $25.000, emitida con su PDF. Su NC N° 9.999.975.055,
código 1, a nombre de Valle del Sol Quillón SpA (77.701.305-K), neto $21.008
+ IVA $3.992 = $25.000: **aceptada**, con su PDF. En la lista, la boleta
«Anulada · Por NC 9999975055», el mes en $0 y la NC −$25.000 «Vigente»;
anularla otra vez o rebajarla responde «ya está anulada».

**Lo que no se probó:** la NC a nombre de un cliente con RUT (el armador lo
cubre con pruebas) y la de una boleta amarrada a un evento. **Lo que queda
fuera:** lo boleteado de Aloha (doc 26) sigue contando la boleta anulada,
así que la reserva no vuelve sola a «Cabañas». Sin migración.

### 9.67 La casilla «requiere factura», retirada (07-12-2026)

Felipe, 06-12, conciliando Clay contra Eventia: la C-470 (Linde,
$5.855.500, pagada entera) decía `requires_invoice = false` y no tenía
factura. *"Debe ser un vestigio de la versión antigua; quizá hay que
eliminarla."* El 07-12, entre retirarla o cambiarla por un indicador
calculado (el plan del §5.1), eligió **retirarla**.

**Medido en producción el 06-12** (solo lectura):

| Dato | Número |
|---|---|
| Eventos con factura emitida que decían «no requiere» | 22 |
| Eventos con factura emitida que decían «sí requiere» | 0 |
| Marcados «Ya está facturado» (§9.24) que decían «no» | 18 |
| Aceptadas o realizadas de Valle del Sol desde julio con la casilla | 0 de 59 |
| Pantallas que la mostraban o editaban | 0 (solo «Duplicar» la copiaba) |

Marcadas había 75 en producción (47 de Valle del Sol, casi todas de 2025;
28 de la empresa 52, todas del 23-07, el día de su carga inicial) y 73 en
el laboratorio. Ninguna vista, función, trigger ni política la nombraba.

**Por qué no el indicador.** «¿Está facturado?» ya sale de las facturas
reales: «Por facturar» (§9.23, §9.31) cuenta lo emitido con la cadena desde
`documentos_tributarios` y «Ya está facturado» (§9.24, §9.65) marca lo que
se facturó fuera. Un indicador aparte sería una copia de esa lista. El
aviso del §5.1 («si está marcada y faltan los datos de facturación, la
ficha lo avisa») nunca se construyó y queda descartado.

**Lo que se hizo** (rama `feature/retiro-requiere-factura`):
- **Motor:** sale de la entidad, del alta de la cotización, de la lista
  (`COLUMNAS_LISTA`) y de los dos `select` de pagos
  (`findAllPaymentsWithTransactions`, `findEventosSinPlan`). El DTO la
  **acepta y la bota** (`@Transform(() => undefined)`): la vitrina vieja la
  manda al duplicar mientras el motor nuevo ya está arriba, y sacarla del
  DTO habría dado 400 en ese rato. Vale también para el PATCH y el
  formulario público. Se puede borrar del DTO cuando ninguna vitrina la
  mande.
- **Vitrina:** «Duplicar» ya no la copia; sale de los tipos.
- **Base:** la migración 238 borra la columna (con su reversa, que la
  devuelve en false; las marcadas vuelven desde el respaldo JSON).
- **Pruebas:** `sin-requiere-factura.spec.ts` (crear, editar y formulario
  público: no da error y no llega a la base).

**El orden al publicar: motor, vitrina y AL FINAL la 238.** El motor viejo
pide la columna en los `select` de pagos y en la lista de cotizaciones: si
la columna se va antes, Post-Venta y Cotizaciones se caen. Antes de correr
la 238, el respaldo de las marcadas (id, empresa y N°) a
`02_RESPALDOS/cambios_de_datos`.

`has_contract` («tiene contrato») está igual: ninguna pantalla lo edita.
No se tocó.

### 9.68 El tipo de a varios, guardado, y la historia de cada documento (09-12-2026)

Felipe, revisando la facturación de Santo Tomás (cotización 481): veía 4
facturas y 2 notas de crédito sin unir, y con el filtro de un solo tipo no
podía rearmar la historia de cada factura. Medido en producción: en la base
cada nota ya sabe qué anula (`modifica_id`), pero la lista solo traía las
fechas elegidas. La 377 y la 378 son del 30-10 y sus NC 116 y 117, del
08-11: en noviembre las NC salían solas, y en octubre las facturas salían
anuladas sin la nota que las anula. Con la maqueta a la vista
(`side-session-notes/.../visor-dte-historial-maqueta.html`): *"Sí, que
programe"*.

- **Tipo de a varios** (`MultiSelect` compacto, con el color y la cantidad
  de cada tipo): Facturas, Boletas, Notas de crédito y Notas de débito.
  De fábrica, facturas con sus notas, sin boletas (`TIPOS_DE_FABRICA`).
  Nada marcado es «Todos los tipos». Lo marcado **se recuerda por usuario**
  en el navegador (`eventia_facturacion_tipos:<usuario>`, como el filtro
  del Calendario; `filtrosDeLaLista.ts`). Lo guarda la página
  (`FacturacionPage`), y «Limpiar» vuelve a lo de fábrica. En otro
  computador se parte de lo de fábrica: no se guarda en la base, y no hay
  migración.
- **La historia de cada documento, aunque sea de otro mes.** El motor
  (`NotasService.lista`, `idsDeLaHistoria` en
  `notas/historia-de-la-lista.ts`) recorre la cadena de cada documento del
  período, hacia arriba (lo que modifica) y hacia abajo (sus notas), y lo
  que quedó fuera de las fechas lo manda aparte en `parientes`, con las
  mismas columnas (`deLaListaPorIds`). Una vitrina vieja no lo lee y sigue
  igual. La pantalla (`deOtroMesEnLaLista` en `historiaDeLaLista.ts`) pone
  cada uno en su grupo, con un chip violeta de su mes («octubre», o
  «diciembre 2025» si es de otro año; si las fechas cortan su mes, su día,
  «04-11», visto en el lab). Solo va lo que está en la cadena de
  algo que se ve, de los tipos marcados.
- **Los números no cambian:** lo de otro mes no suma en el resumen ni entra
  al reporte CSV, que siguen siendo del período (el libro de ventas). Cambia
  la §9.62 solo en esto: la nota de otro mes ya no va sola, va bajo su
  factura.

Motor y pantalla, sin migración. Rama `feature/visor-dte-historial`; en el
laboratorio y **en producción desde el 09-12-2026** (PR #488).

### §9.69 El rango de fechas con atajos y el subtotal por mes (09-12-2026)

Sprint (a) del diseño por origen que aprobó Felipe el 09-12 (*"si,
pasaselo"*, punto 5). En la lista «Documentos»:

- **Atajos de fechas** al lado de las casillas «desde – hasta»: Este mes,
  Mes pasado, Últimos 3 meses, Temporada (del 01-09 al último día de
  febrero; entre marzo y agosto, la última que terminó), Este año y Elegir
  fechas. Escribir una fecha pasa a «Elegir fechas» (`FechasDeLaLista`,
  `rangoDeFechas.ts`). El motor ya aceptaba hasta 366 días.
- **El rango se recuerda por usuario**, como el tipo (§9.68): el atajo se
  guarda como atajo, así «Este mes» sigue al calendario; las fechas
  elegidas, como fechas (`eventia_facturacion_rango:<usuario>` en este
  navegador). «Limpiar» vuelve a Este mes.
- **Las tarjetas suman todo el rango** (ya era así).
- **Si el rango toma más de un mes**, la lista va agrupada por el mes de
  emisión de cada documento raíz, del más nuevo al más viejo, con una línea
  azul por mes y su subtotal (`SeparadorDeMes`, `porMes`): lo emitido ese
  mes por su propia fecha (una NC de diciembre bajo una factura de
  noviembre suma en diciembre); lo por confirmar no suma. Lo de fuera del
  rango que se ve por su historia (§9.68, chip violeta) tampoco suma.

Solo pantalla, sin migración. Rama `feature/visor-dte-historial`; en el
laboratorio y **en producción desde el 09-12-2026** (PR #488).

**Ajuste del mismo 09-12 (Felipe, después de probarlo en el lab):**
salen los atajos (*"se agrandó mucho… dejar solamente el selector de las
fechas"*): quedan las dos casillas «desde – hasta», guardadas por usuario,
y la barra de filtros vuelve a caber en una línea. La línea de cada mes
queda con su nombre y su subtotal, sin el conteo «N emitidos» (*"me
gustaría sacarlo"*). Lo guardado por usuario sigue siendo «el mes en
curso» (mientras no se escriban fechas) o las fechas escritas.

**Segundo ajuste del 09-12 (Felipe):** sale entera la línea de cada mes
con su subtotal (`SeparadorDeMes` y `porMes` se borraron): *"si quisiera
ver el mes y el subtotal, pongo filtro por el mes y arriba me va a sumar el
total"*. La lista vuelve a ir corrida, en el orden de siempre (§9.44); las
tarjetas suman el rango elegido y el chip violeta de lo de fuera del rango
(§9.68) se mantiene. De la §9.69 queda solo el rango «desde – hasta»
recordado por usuario.

### §9.70 «Documentos» por origen: Eventos, Cabañas, Recepción y Todo (09-12-2026)

Sprint (b) del diseño por origen (Felipe: *"ok, vamos con el 2"*). La
misma lista (`ListaDeDocumentos`) en cuatro pestañas dentro de «Documentos
→ Emitidos» (`PestanasDeOrigen`, con cuántos documentos del período tiene
cada una); el buscador, el tipo, el estado, las fechas, las tarjetas y la
historia (§9.68) son los mismos en las cuatro.

**El origen lo marca el motor** (`facturacion/origen-del-documento.ts`,
una sola regla para la lista y las solicitudes; sin migración):

- Eventos: tiene cotización (`quotation_id`).
- Cabañas y Recepción, por **producto** (Felipe: las cabañas vendidas en
  recepción van a Cabañas): un ítem «Cabaña…», lavado o tinaja, a Cabañas;
  lo demás de la caja (entradas, fullday, vinos), a Recepción. Lo
  boleteado desde Aloha (`aloha_reserva_id`), a Cabañas. Lo que mezcla va
  donde su primer ítem (`mezcla`).
- Sin origen: ninguna de las anteriores. Se ve solo en «Todo», con el chip
  ámbar «Sin origen» (asignarlos es el sprint c).
- La nota sigue a lo que modifica (la NC de una boleta de recepción va en
  Recepción).

`GET /facturacion/documentos` trae `origen` y `mezcla` en cada documento y
en los `parientes`; la lista lee además `turno_de_caja_id` y
`aloha_reserva_id`. `GET /facturacion/solicitudes` trae `origen` y
`mezcla` en cada solicitud.

**Los tipos, por pestaña** (§9.68): Eventos, Cabañas y Recepción parten con
todos los tipos (Felipe: *"que Evento muestre todo de entrada"*); «Todo»,
con las facturas y sus notas, como antes, y con la llave guardada de antes.
Lo que se desmarca queda guardado por usuario en cada pestaña. «Limpiar»
vuelve a lo de fábrica de la pestaña. Se abre en Eventos.

**«Por emitir»** (`PorEmitir`): arriba de cada pestaña, las solicitudes de
recepción pendientes de su origen (en Todo, todas), con «Emitir», que corre
la emisión de siempre (`aprobarSolicitud`); el documento pasa a la lista.
La que mezcla lleva el chip «También Recepción» o «También Cabañas».
Rechazar sigue en «Solicitudes». Solo con el permiso «Aprobar y emitir
solicitudes»; sin solicitudes de esa pestaña, el bloque no se ve (Eventos
casi nunca tiene).

Las pestañas de arriba «Cabañas» (lo de Aloha por boletear) y
«Solicitudes» siguen igual. Motor y pantalla, sin migración. Rama
`feature/visor-dte-historial`; en el laboratorio y **en producción desde el 09-12-2026** (PR #488).

**Los atajos, borrados (09-12, Felipe: *"bórralo"*):** `rangoDeFechas.ts`
queda solo con las fechas guardadas por usuario; sin nada guardado, el mes
en curso, y volver a las fechas del mes en curso («Limpiar») olvida lo
guardado para que el mes siga al calendario. `Filtros` ya no tiene `atajo`.

### §9.71 Facturación en un solo nivel de pestañas, por origen (09-12-2026)

Felipe vio el lab del §9.70: *"no me convence como está quedando, muchas
pestañas"*. Aprobó la maqueta de un solo nivel (*"sí, pásasela"*):

- **Arriba, solo los orígenes:** Eventos · Cabañas · Recepción · Todo
  (`PestanasDeFacturacion`), y a la derecha «Más…» (la lista de la casa,
  `SelectWithSearch` en aspecto texto) con Caja, Pulseras, Lo vendido,
  Tarifario y Recibidos.
- **Salen como pestañas** «Documentos», «Cabañas» (lo de Aloha), «Solicitudes»
  y «Por facturar», y el selector Emitidos / Recibidos. Cada una pasa a ser
  lo pendiente de su origen.
- **Cada pestaña: lo pendiente arriba, lo emitido abajo.**
  - Eventos: «Por facturar», movido tal cual (`PorFacturar`).
  - Cabañas: «Por boletear», con lo de Aloha (`CabanasPorBoletear`) y sus
    solicitudes (`SolicitudesPorAprobar origen="cabanas"`, solo si hay).
  - Recepción: sus solicitudes, con Emitir y Rechazar
    (`SolicitudesPorAprobar origen="recepcion"`).
  - Abajo, «Emitidos»: la lista del §9.70 con el origen fijo (buscador,
    tipos guardados por pestaña, fechas e historia).
- **El número ámbar de cada pestaña cuenta lo pendiente, no lo emitido:**
  eventos por facturar; reservas por boletear más solicitudes de cabañas;
  solicitudes de recepción. La solicitud que mezcla va donde su primer ítem,
  con el chip «También …».
- **Todo:** el mes completo para el contador, con arriba una tarjeta ámbar
  por origen con lo que espera, que lleva a su pestaña
  (`ResumenDePendientes`).
- **Los permisos por cargo no cambian:** cada bloque se ve con su
  interruptor de antes («Facturar eventos», «Documentos», «Boletas y
  facturas del tarifario», «Aprobar y emitir solicitudes», los de la caja,
  «Lo vendido» y «Tarifario y conexión»). Una pestaña aparece si alguno de
  sus bloques se ve. Recepción, de fábrica: Cabañas (lo de Aloha) y, en
  «Más…», la Caja. *Abierto para Felipe:* la Caja y las Pulseras quedan a un
  clic más; si recepción las usa todo el día, pueden volver a ser pestañas.
- **Restaurante** espera la columna `origen` (migración 239, propuesta y sin
  aprobar): sin ella no hay documentos de restaurante.
- «Nuevo DTE» se ve en todas las pestañas («Facturar seleccionados» vive en
  el bloque «Por facturar»). Lo emitido desde «Nuevo DTE» se queda en su
  pestaña de origen; desde «Más…», vuelve a Todo.

Salen `PestanasDeOrigen` y `PorEmitir` del §9.70. Solo pantalla, sin
migración. En el laboratorio y **en producción desde el 09-12-2026** (PR #488).

### §9.72 Caja y Pulseras como pestañas; el Tarifario a Mi empresa (09-12-2026)

Ajuste final de Felipe sobre el §9.71. Le gustó Eventos · Cabañas ·
Recepción · Todo, pero no dejar lo demás tan apartado. Sale «Más…»:

- **Pestañas, un solo nivel:** Eventos · Cabañas · Recepción · Todo | Caja ·
  Pulseras, con una línea entre los orígenes y las dos de la caja (*"sé que
  caja pulseras es importante"*). Cada una con su interruptor de antes.
- **El Tarifario se muda a Mi empresa** (pestaña «Tarifario», con el
  interruptor «Tarifario y conexión»), sin atajo desde Facturación (*"eso
  lo edito yo y nada más… no dejaría ningún atajo"*). Editarlo ya era solo
  del administrador: el motor lo cierra con `@Roles(ADMIN_ONLY)` además del
  interruptor, que de fábrica es solo del administrador y en producción no
  tiene cambios. «Probar la conexión» y la nómina del SII siguen en la
  lista, con el mismo interruptor.
- **Recibidos, oculto por ahora** (*"o eliminarlo por mientras"*):
  `RecibidosDelMes` y su motor se quedan, sin entrada en la pantalla.
- **Lo vendido, un botón «Ver lo vendido» en Todo** (con «Lo vendido»,
  `facturacion_vendido`), que cambia la lista por la tabla y vuelve con
  «← Volver a los documentos». A evaluar si se queda (*"habría que evaluar
  si dejarlo o no"*). Medido en el registro del motor de producción (http,
  `GET /facturacion/caja/vendido`, del 09-11 al 09-12): seis veces en un
  mes, todas desde los Mac de la oficina (los administradores; recepción no
  lo tiene), la última el 01-12. Lo que da y las tarjetas no: la cantidad
  por ítem (tickets, tinajas, noches) y el filtro por persona; las tarjetas
  dan solo neto, IVA, total y cuántos documentos.

Solo pantalla, sin migración. En el laboratorio y **en producción desde el 09-12-2026** (PR #488).

**Lo vendido, fuera (09-12, Felipe: *"sacarlo"*, después de ver la
medición):** sale el botón «Ver lo vendido» de Todo. `LoVendido` y
`GET /facturacion/caja/vendido` se quedan en el código, sin entrada en la
pantalla, como Recibidos.

### §9.73 Los «sin origen», ordenados (09-12-2026, migración 239)

Felipe revisó la tabla de los 16 documentos sin origen (todos traídos de
facturacion.cl o emitidos sin evento) y decidió: *"son todos eventos menos
la boleta de lavado, menos la boleta de late harvest. Y la facturación de
Eventia, una prueba"*. No hace falta Restaurante.

- **Migración 239:** `documentos_tributarios.origen` (opcional; eventos,
  cabanas o recepcion). Puesto, manda sobre la cotización, Aloha y la caja
  (`origen-del-documento.ts`); vacío, sigue la regla del §9.70. La nota
  sigue a lo que modifica, como siempre.
- **Los datos** (`239_origen_del_documento.datos_produccion.sql`, solo
  producción, con control que deshace si no calza):
  - 5 se ligan a su evento: F 365 → #423 y F 367 → #426 (Joker), F 372 →
    #494 (Bomberos), F 373 → #483 (ADRA), F 379 → #523 (Profesoras de
    Coelemu). Esos eventos pasan a «Facturado» en «Por facturar».
  - 7 quedan en Eventos sin cotización: F 366, 369, 370, 371, 376 (Cerro
    Verde), 380 y 396 (Canotaje de Huasco).
  - B 45006 (lavado) a Cabañas; B 45013 (late harvest) a Recepción.
  - F 381 y su NC 115 (la prueba de conexión del 08-11) quedan sin origen:
    solo en Todo.
- **Respaldo del antes:** `02_RESPALDOS/cambios_de_datos/respaldo_origen_sin_origen_2026-12-09.json`.
- **Orden para producción:** primero la 239, después el script de datos,
  y recién ahí el motor (pide la columna en la lista; sin ella, se cae).
- En el laboratorio y **en producción desde el 09-12-2026** (PR #488; la 239 y su script de datos, aplicados en producción ese día). En el lab, probado con la
  boleta de prueba 34 puesta en Cabañas, que se ve allí con su NC).

### §9.74 Lo pendiente, plegado en una franja (09-12-2026, sin migración)

Felipe: *"lo pendiente de facturación debería estar como abajo tal vez.
Porque si no, si la lista es muy larga, los pendientes por facturar, ¿cómo
se va a leer el landing de esa página?"*. Vio la maqueta de la franja y
dijo: *"sio mandalo asi"*.

- En Eventos, Cabañas y Recepción, lo pendiente va en una **franja de una
  línea** arriba de «Emitidos» (`FranjaDePendientes`): «Por facturar: N»
  (o «Por boletear», «Por aprobar»), el monto, un chip rojo «X con más de
  7 días» si hay alguno, y «Ver» / «Ocultar» a la derecha. Ámbar.
- **Siempre cerrada al entrar**: no se guarda; al cambiar de pestaña
  vuelve a cerrarse. Sin pendientes, la franja no se dibuja y la página
  parte en los documentos.
- Al abrir: los **3 más antiguos** (evento por su fecha, reserva por su
  llegada, solicitud por cuándo se pidió), con sus columnas y sus
  acciones de siempre más un chip de días («12d», «Hoy», «Viene»), y
  «Ver los N» despliega el resto. Los facturados plegados de Eventos y
  las «Resueltas» de las solicitudes van con «Ver los N».
- En Cabañas, los 3 se cuentan entre las reservas por boletear y las
  solicitudes por aprobar, en ese orden.
- **El 7 es de ejemplo**: Felipe todavía no lo fija. Vive solo en
  `DIAS_DE_ALERTA` (`pages/facturacion/antiguedad.ts`).
- No cambia qué cuenta como pendiente ni ninguna acción: es solo cómo se
  presenta. «Documentos emitidos» y sus filtros, igual.
- En el laboratorio y **en producción desde el 09-12-2026** (PR #488).

### §9.75 La pestaña Recepción, para que recepción solicite (09-12-2026, sin migración)

Felipe, mirando qué ve cada cargo: *"Recepción debería verlo, ¿no? Así
como no aprobar, sino que solicitar documentos"*; *"si programalo"*. Lo
que ve recepción en Facturación queda así: **Cabañas** (solicita la boleta
o la factura de lo de Aloha), **Recepción** (nueva para ella) y **Caja**;
no ve Eventos, Todo ni Pulseras.

- **La pestaña Recepción** aparece también para quien tiene «Boletas» sin
  «Aprobar y emitir solicitudes» ni «Documentos» (`soloSolicita` de
  `FacturacionPage`). Para esa persona muestra `MisSolicitudes`: «Solicitar
  boleta» y «Solicitar factura» (abren `BoletaNueva` y `FacturaNueva` en
  modo solicitud, como «Nuevo DTE») y la lista de sus solicitudes del turno
  de origen Recepción (`SolicitudesDelTurno` con `origen` y `vacio`):
  pendiente, emitida con su N° y su PDF, o rechazada. Sin «Emitir» ni
  «Rechazar». El número ámbar cuenta sus pendientes de Recepción.
- Quien aprueba sigue viendo «Por aprobar» como antes. El motor no cambia:
  `GET /facturacion/solicitudes/del-turno` ya era de recepción (permiso
  «Boletas») y trae el origen de cada solicitud.
- Pruebas: «las solicitudes van con «Aprobar y emitir solicitudes»» y la de
  recepción de `FacturacionPage.test.tsx`.
- En el laboratorio y **en producción desde el 09-12-2026** (PR #489).

### §9.76 Ajustes a la franja de pendientes (09-12-2026, sin migración, solo en el laboratorio)

Felipe, revisando la franja del §9.74 (*"El resto está ok"*):

- **El aviso de BelIA no mueve la página.** «BelIA está leyendo N OC…»
  va como un chip en la misma línea del buscador de «Por facturar», no
  como una línea propia que empujaba las filas al abrir la franja.
- **Pinchar la fila la marca.** En «Por facturar», pinchar en cualquier
  parte de la fila la marca o desmarca (y la fila queda azul); el enlace
  del evento, los botones y la casilla siguen haciendo lo suyo.
- **La misma caja en las tres** (`CajaDePendientes`, con `CLASE_TABLA`):
  «Por facturar», «Por boletear» y «Por aprobar» tienen arriba el
  buscador (con la acción de la lista a su derecha) y debajo la tabla en
  un solo marco con la cabecera gris. Cabañas busca por reserva, cabaña,
  huésped o correo; Por aprobar, por cliente, RUT, correo, quién la pidió
  o lo vendido. Sin resultados, la caja lo dice.
- Respondido sin construir: una cabaña boleteada por otro lado sale de la
  lista con «Ya está boleteada» (doc 26 §4.2), que ven todos menos
  recepción; el candado de doble boleta solo mira lo emitido con
  `aloha_reserva_id`. Y la Recepción de Felipe sí muestra lo pendiente en
  producción (1 solicitud, $15.000); el laboratorio no tiene ninguna
  pendiente, por eso no aparece la franja.

### §9.77 Varias boletas de Cabañas a la vez (09-12-2026, sin migración, solo en el laboratorio)

Felipe: *"en Cabaña no puedo, al igual que en eventos, seleccionar varios y
emitir las boletas más masivas en vez de hacerlo uno por uno"*; con la
propuesta: *"Ok, construirlo en el laboratorio"*.

- **Marcar.** Cada cabaña que se puede boletear ahora (ni «Revisar» ni «En
  camino») tiene su casilla, y pinchar la fila la marca, como en «Por
  facturar». «Emitir seleccionadas (N)» en la línea del buscador; para
  recepción, «Solicitar seleccionadas (N)», que deja una solicitud por
  cabaña.
- **La ventana** (`EmisionEnTanda`): «¿Emitir N boletas por $X?» con
  cabaña, huésped, monto, medio de pago («Medio de pago para todas», que
  desde §9.94 solo llena las que faltan, y cambio por fila) y correo editable (el de Aloha). La fila sin correo
  válido o sin medio queda en ámbar con lo que le falta y no entra en la
  cuenta ni sale hasta completarla.
- **La emisión** (`tanda.ts`): de a una con el mismo `POST
  /aloha/reservas/:id/boleta` de siempre, así que el motor relee Aloha y
  revisa el candado en cada una. Se detiene en la primera que falla o
  queda por confirmar: lo emitido queda emitido y lo que sigue no se manda.
  Al terminar, cada fila dice su N°, «Solicitada», «Por confirmar» o por
  qué no salió.
- **Solo boletas.** La factura y «Ya está boleteada» siguen de a una. El
  motor no cambia.
- Pruebas: `tanda.test.ts` (en orden, la fila que falla, el corte a la
  mitad, recepción), `EmisionEnTanda.test.tsx` (las filas sin correo en
  ámbar, «aplicar a todas», resultados) y dos en
  `CabanasPorBoletear.test.tsx`. Sin emisión real contra facturacion.cl.

### §9.78 Cabañas con el flujo de Eventos; fuera «Probar la conexión» (09-12-2026, sin migración, solo en el laboratorio)

Felipe, con la tanda ya probada: *"en cabañas a lo mejor no debería decir
emitir DTE al lado, sino que arriba, y así sigue el mismo flujo lógico que
en la pestaña de eventos"*, con «Ya está facturado» en las dos; y *"el
botón probar conexión también creo que está de más"*.

- **La fila de Cabañas** lleva solo «Ya está facturado» (antes «Emitir
  DTE» y, dentro del panel, «Ya está boleteada»). Mismo texto y mismo
  aspecto que en «Por facturar»; pide confirmar al lado («¿Sacarlo?», como en Eventos) y saca la reserva
  sin emitir (`marcarYaBoleteada`, igual que antes). Recepción no lo ve.
- **Arriba, en la línea del buscador:** «Emitir factura» (recepción:
  «Solicitar factura»), activo solo con UNA cabaña marcada, que abre bajo
  esa fila el mismo panel de antes (RUT, medio, correo, con la opción de
  boleta); y «Emitir seleccionadas (N)» (§9.77), que también sirve para
  una sola boleta: se marca una y sale la ventana con una fila.
- **«Probar la conexión»** sale de la lista de Facturación.
  `ProbarLaConexion` y `GET /facturacion/conexion` se quedan en el código,
  sin entrada en la pantalla. La nómina del SII sigue donde estaba.
- Pruebas: cuatro nuevas en `CabanasPorBoletear.test.tsx` (la fila sin
  «Emitir DTE», «Ya está facturado» que saca la reserva, la factura de a
  una desde arriba, recepción) y la de la lista sin el botón.

### §9.79 Finanzas; la nómina del SII sola; fuera los recuadros del pie (09-12-2026, sin migración, solo en el laboratorio)

Felipe, con la captura del pie de la lista: la nómina *"debería ser una
tarea cada 6 meses, cada 3 meses que se actualice"* (*"no quiero eliminar
la parte conceptual o la parte del motor"*); las facturas anteriores *"ya
no queda como ese recuadro… ensucia nomás"* y *"me interesa solamente
tener las últimas del último año… no quiero tener toda la historia"*; y
*"una cosa es probar conexión, otra cosa es pedir folios… puede ir en mi
empresa… finanzas, y el módulo ya no puede ser facturación, debe ser
finanzas también"*.

- **Fuera del pie de la lista:** la nómina del SII (`NominaDelSii` queda en
  el código) y, en el laboratorio, «Tus facturas anteriores» (§9.29). Esa
  carga y su migración 194 no van a producción y no se carga la historia
  (N° 1 a 364): lo del último año ya está en Eventia (F 365 a 415, §9.73).
- **La nómina se pone al día sola** (`NominaSiiCronService`): el día 1 de
  enero, abril, julio y octubre a las 05:00 de Chile. Mira la fecha de los
  tres ZIP en sii.cl (`Last-Modified`) y carga solo si alguno es posterior a
  la última carga lista (`hayNominaNueva`). **Apagada** salvo que el motor
  tenga `NOMINA_SII_AUTOMATICA=si`: prenderla en producción es decisión de
  Felipe, con el disco revisado (ver el incidente del 29-10).
- **La carga escribe solo lo que cambió:** de a tramo de RUT lee lo
  guardado con su firma (`lasDelTramo`, `firmaDe`), no reescribe la empresa
  que no cambió, escribe la nueva o cambiada con un respiro de 200 ms por
  tanda de mil, y borra lo que ya no viene recién al final, con la nómina
  completa y sobre el mínimo (`borrar`; sale `borrarLasDeOtrasCargas`).
  Antes, cada carga reescribía las 2 millones de filas (unos 640 MB más su
  WAL).
- **Mi empresa → «Finanzas»** (antes «Tarifario»; el `?tab=tarifario` y el
  interruptor «Tarifario y conexión» siguen): «Conexión con facturacion.cl»
  y «Folios» como dos bloques aparte (`ProbarLaConexion que=…`), y el
  tarifario. Pedir folios nuevos no existe en Eventia (facturacion.cl solo
  da `ConsultarCAF`): se piden en facturacion.cl.
- **El módulo se llama «Finanzas»** en el menú, el título de la página y
  Permisos por cargo. La ruta `/facturacion`, la sección, los permisos y
  los nombres internos no cambian. Ningún correo ni aviso a clientes dice
  «Facturación»; las instrucciones internas de BelIA («la sección
  Facturación») quedan como están.
- Pruebas: `nomina-sii.spec.ts` (lo que no cambió no se escribe, lo que ya
  no viene se borra al final, «¿hay nómina nueva?», la tarea apagada) y
  `LetreroDelAmbiente.test.tsx` (conexión y folios por separado).

### §9.80 Emitir seleccionadas: un solo flujo en Eventos, Cabañas y Recepción (09-12-2026, solo pantalla, solo en el laboratorio)

Felipe: *"en eventos no debería mostrar qué BelIA está pensando… debería
ser un proceso interno"*; *"yo dejaría solamente el emitir seleccionadas
como en eventos y así quedan las dos páginas iguales"*; *"es lo mismo pero
en 3 fuentes distintas… las mismas piezas gráficas, los mismos
comportamientos y la misma navegabilidad"*.

- **Un solo botón en las tres pestañas:** «Emitir seleccionadas (N)»
  («Solicitar seleccionadas» para recepción en Cabañas), sobre lo marcado
  con la casilla o pinchando la fila. Sale «Emitir factura» de Cabañas y su
  panel en la fila; sale el «Emitir» de cada solicitud en Recepción
  («Rechazar» sigue por fila). «Ya está facturado» sigue por fila.
- **Eventos sin BelIA a la vista:** la lectura de las OC sigue sola por
  dentro; ya no hay aviso «BelIA está leyendo…». Mientras lee, el botón
  espera con su ruedita («Preparando las órdenes de compra…»). En la
  revisión, «Armando el documento…» en vez de «BelIA está armando…».
- **Una sola ventana para Cabañas y Recepción** (`EmisionDeSeleccionadas`,
  con la tanda común `tanda.ts`): qué es, a quién, el documento (boleta o
  factura, se cambia ahí mismo), el monto, el medio de pago (el que
  trae cada una, §9.94) y el correo; la factura abre debajo de su fila el RUT que
  llena el resto (`CamposDelReceptor`). La fila incompleta va en ámbar; se
  emite de a una con la emisión de siempre de su fuente y se detiene en la
  primera que falla. De fábrica, la cabaña sale boleta.
- **Lo que quedó distinto, y por qué:**
  - En Recepción la fila sale **tal como la pidió la recepcionista**: el
    motor aprueba la solicitud sin datos (`POST /solicitudes/:id/aprobar`),
    así que cambiar boleta ↔ factura o el medio ahí pediría tocar el motor.
    Por ahora se rechaza y se pide de nuevo.
  - Eventos abre su revisión de siempre (`RevisionDeLaFacturacion`: el
    documento por OC, «Corregir» y «Aprobar» uno por uno, lo aprobado
    guardado). Meterla en la misma ventana es otro sprint.
- Pruebas: `tanda.test.ts`, `EmisionDeSeleccionadas.test.tsx` (la factura
  ahí mismo, la fila fija), `CabanasPorBoletear.test.tsx`,
  `SolicitudesPorAprobar.test.tsx` y `PorFacturar.test.tsx`.

### §9.81 Las tres pestañas en la misma ventana: Eventos adentro y Recepción que se cambia al aprobar (09/10-12-2026, motor y pantalla, sin migración, solo en el laboratorio)

Felipe aprobó el sprint (*"Ok, sigue con el sprint, avísame cuando esté
todo listo"*) para cerrar lo que el §9.80 dejó distinto.

- **Eventos en la ventana común.** «Emitir seleccionadas» de «Por
  facturar» abre `EmisionDeSeleccionadas`, la misma de Cabañas y
  Recepción. Cada documento (uno por OC, o por línea de la OC) es una fila:
  qué (`#481 · OC 4500123`), a quién (la razón social), el documento, el
  monto, el medio (o «Crédito a 30 días») y el correo, de solo lectura. Lo
  que antes era la pantalla aparte («Lo del evento», el documento,
  «Corregir», «Aprobar» y la pro forma) se abre bajo la fila con
  «Revisar»; el estado de la fila dice «Armando…», «Revisar», «Aprobada»
  o «No se pudo armar». Al abrir parte en la primera sin aprobar y
  «Aprobar» pasa a la siguiente. Solo salen las aprobadas, con «Sí,
  emitir…» de la ventana, de a una, y se detiene en la primera que falla.
  Salen las flechas «2 de 5» y «Facturar las N aprobadas». Lo aprobado
  sigue guardado (§9.48) y lo armado por el sistema sigue sin aprobar
  (§9.60). En Eventos el documento, el medio y el receptor se corrigen con
  «Corregir» y no en la fila: la factura lleva la OC y sus referencias.
- **Recepción se cambia al aprobar** (motor, `solicitudes/al-aprobar.ts`):
  `POST /facturacion/solicitudes/:id/aprobar` acepta `tipo` (39 o 33),
  `medio_de_pago`, `correo` y `receptor`, todo opcional; sin nada sale como
  se pidió. Las líneas y el total son siempre los que pidió recepción (en
  Eventia todo precio va con IVA, así que pasan tal cual). La factura que
  pasa a boleta no puede llevar descuentos ni referencias. La factura
  nueva pide RUT y razón social, que el RUT llena en la fila. **Registro:**
  la solicitud sigue diciendo qué pidió la recepcionista (su `tipo` y su
  pedido) y su documento (`documento_id`, ahora con su `tipo`) dice qué
  salió. El medio cambiado pasa a la solicitud, para que la caja cuente el
  turno con el medio real, y queda anotado en `correcciones_de_caja` con
  quién y el medio de antes, igual que una corrección de la revisión del
  cierre. Los permisos no cambian: recepción solicita, no emite. El
  candado sigue siendo `tomar` (de pendiente a emitiendo).
- **De pasada:** lo emitido desde una solicitud ya no lleva la marca de la
  reserva de Aloha (la lleva la solicitud). Antes, la factura de una
  cabaña aprobada desde una solicitud la llevaba y lo boleteado de esa
  reserva se contaba dos veces.
- **El teléfono del huésped** (`GET /facturacion/aloha/reservas/:id/contacto`):
  para la fila de una cabaña sin correo, el motor lee la reserva en Aloha
  en el momento, sin guardarla (no hay columna y no vale una migración), y
  la fila muestra «Tel. …: pídele el correo». Lee `guest.phone` o
  `contact_phone`; si Aloha no lo trae o no responde, no se muestra. Solo
  se lee una reserva de la empresa de la sesión.
- Pruebas: `solicitudes.spec.ts` (otro documento y medio, sin RUT, factura
  a boleta, el DTO), `boletas-de-aloha.spec.ts` (el contacto),
  `EmisionDeSeleccionadas.test.tsx` (el teléfono y la fila con revisión),
  `SolicitudesPorAprobar.test.tsx` (boleta a factura por transferencia),
  `RevisionDeLaFacturacion.test.tsx` y `ProFormaEnLaRevision.test.tsx`.

### §9.82 Las tres pestañas con las mismas columnas, «No emitir» y menos etiquetas (10-12-2026, motor y pantalla, sin migración, solo en el laboratorio)

Felipe, mirando Recepción en producción (*"ok mándalo al lab"*): *"Borra esa
etiqueta, no suma nada el de cuando está esperando"*; *"pueden haber muchas
boletas de 15.000 pesos (…) son entradas por el día, entonces los montos van
a coincidir, no es una alerta en sí"*; *"ponemos todo en acción, en
recepción, cabañas y eventos, el nombre rechazar, o le ponemos a todo ya está
facturado"*; *"falta el título [Acción] en eventos"*; *"«pago y correo», no
sé por qué dice pago en el título"*; *"veamos si podemos unificar las
columnas de las tres pestañas para que tengan relación"*.

- **Las mismas seis columnas, en el mismo orden y ancho**
  (`TablaDePendientes.tsx`: `CabeceraDePendientes`, `CLASE_TABLA_DE_PENDIENTES`,
  `CeldaDeTotal`), en «Por facturar», «Por boletear», «Por aprobar» y
  «Resueltas»:

  | Columna | Eventos | Cabañas | Recepción |
  |---|---|---|---|
  | Fecha | del evento | la estadía (noches debajo) | cuándo se pidió |
  | Qué | #N con el tipo de evento | la reserva con la cabaña | el documento con lo vendido |
  | Cliente | el cliente («Con OC» o el contacto debajo) | el huésped con su correo, o «Tel. …» de Aloha | quién la pidió con el correo |
  | Estado | Pendiente/Parcial/Aprobada | Check-in/Sin check-in/Revisar/En camino | Pendiente (o Emitida/Rechazada abajo) |
  | Total | lo que queda · «emitido $X» | lo por boletear · «pagado $X · boleteado $Y» | el total · el medio de pago |
  | Acción | No emitir | No emitir | No emitir (abajo, el PDF) |

  Sale el título «Pago y correo». En Eventos, «Total» ya no muestra el
  total del evento: lo que queda, con lo emitido debajo. En Cabañas, los
  chips «Revisar» y «En camino» pasan de la última columna a «Estado»
  («Revisar» manda sobre el check-in). La fila de Cabañas sin correo lee el
  teléfono de Aloha también en la lista (el mismo `GET …/contacto` del
  §9.81, solo de las filas sin correo, sin guardarlo). Nada se parte: la
  tabla es de ancho fijo y lo que no cabe termina en «…».
- **Un solo botón de fila: «No emitir»** (`BotonNoEmitir` y
  `PreguntaDeNoEmitir`): abre debajo de la fila «¿Por qué?» con la lista
  corta (`motivosDeNoEmitir.ts`: «Ya está facturado», «Está repetida»,
  «Tiene un error») y «¿No emitir? Sí, no emitir · No» (desde el 18-12-2026: con un solo motivo, una sola pregunta, «¿Sacar de la lista porque ya está facturado? Sí, sacar · No»; con varios, que es rechazar una solicitud de recepción, «¿Por qué no se emite?» y una confirmación que dice qué pasa: «Ya está facturado» → «¿Sacar de la lista? Queda como nota de venta. Sí, sacar»; «Está repetida» → «¿Rechazar? Recepción verá que estaba repetida. Sí, rechazar»; «Tiene un error» → «¿Devolver a recepción para que la corrija? Sí, devolver»; la reserva rechazada vuelve a la lista sin solicitud y recepción la puede pedir de nuevo). Los permisos no
  cambian: en Eventos solo con `facturacion_ya_facturado`, en Cabañas
  nunca recepción.
  - **Recepción:** cualquier motivo rechaza la solicitud y queda como su
    `motivo_rechazo` (sale la caja de texto libre «Motivo (opcional)»).
  - **Eventos y Cabañas:** solo «Ya está facturado», que hace lo de
    siempre (`eventos_facturados_fuera`, migración 191; `boleteado_fuera`
    de la reserva, doc 26 §4.2). «Está repetida» y «Tiene un error» **no
    tienen dónde guardarse** en esas dos tablas (ninguna guarda un motivo),
    así que no se ofrecen ahí todavía. Propuesta para que Felipe decida: una
    migración con una columna `motivo` (texto corto) en
    `eventos_facturados_fuera` y `motivo_fuera` en `reservas_de_aloha`; sin
    ella, que un evento «esté repetido» no tiene hoy un significado claro (no
    hay dos filas del mismo evento) y en Cabañas una reserva con error se
    arregla en Aloha.
- **El chip de antigüedad sale de las filas** («9d», «Hoy», «Viene»; sale
  `ChipDeDias`). El resumen de la franja («N con más de 7 días») se queda.
- **«Igual a otra» solo para lo que de verdad parece repetido** (motor,
  `sonRepetidas` en `solicitudes.service.ts`): avisa solo si dos
  solicitudes tienen las mismas líneas (descripción, cantidad y precio), el
  mismo total, tipo y medio, y se pidieron con
  `MINUTOS_DE_SOLICITUD_REPETIDA` (10, provisional) o menos de diferencia.
  Antes avisaba cualquier par del mismo día con el mismo monto y medio, que
  en las entradas del día es lo normal.
- **Medido, sin construir: el cruce de tickets diarios con pulseras.** La
  pestaña Pulseras (§9.49, migración 207) ya es ese cruce, **por turno de
  caja**, no por día: `entregas_de_pulseras` (cuántas se le pasan a
  recepción, con quién y cuándo), `turnos_de_caja.pulseras_contadas` (lo
  contado al cerrar, a ciegas) y las vendidas, que son una por cada unidad
  de un ítem del tarifario con `usa_pulsera` en cada solicitud de recepción
  (en cualquier estado) y en lo emitido directo (`contarPulseras`). Deberían
  quedar = contado antes + entregado − vendido. No guarda las pulseras
  entregadas a cada huésped ni nada por día. Comparar por día se puede sin
  migración, sumando las vendidas por `created_at` (día de Chile) en vez de
  por turno; contra lo emitido (documentos) también, pero la regla de hoy
  cuenta la solicitud para no contar dos veces. Lo decide Felipe. En el
  laboratorio: 2 entregas (150 pulseras), 3 de 9 cierres con conteo, un solo
  ítem con pulsera.
- Pruebas: `solicitudes.spec.ts` (las idénticas en 10 minutos; a los 11, con
  otras líneas o con otro medio, no), `PorFacturar.test.tsx` (las seis
  columnas, «emitido» bajo el total, sin chip de días, «No emitir» con solo
  «Ya está facturado»), `CabanasPorBoletear.test.tsx` (pagado y boleteado
  bajo el total, el teléfono en la lista, «Revisar» en «Estado», «No
  emitir») y `SolicitudesPorAprobar.test.tsx` (sin «Pago y correo», «No
  emitir» con los tres porqués).

### §9.83 La ventana de «Emitir seleccionadas» cabe a lo ancho (11-12-2026, solo pantalla, solo en el laboratorio)

Felipe, al facturar la #481 (Santo Tomás, dos OC) en producción: la tabla
de la ventana era más ancha que la ventana, salía una barra para
desplazarse a lo ancho, el correo se cortaba a la mitad, la columna del
resultado quedaba fuera de la vista y la barra tapaba la última fila. *"No
creo que ese modal se pueda ampliar más, tiene un ancho suficiente; hay que
definir los límites y que sea del ancho que tiene el modal."*

- **La ventana no se ensancha** (`max-w-5xl`, como antes). La tabla de
  `EmisionDeSeleccionadas` pasa a ancho fijo: cada columna tiene su ancho y
  «A quién» se queda con lo que sobra. Ya no hay desplazamiento a lo ancho,
  en el paso previo ni en el resultado, y por eso tampoco se tapa la última
  fila.
- **El correo va bajo «A quién»** (la columna se llama «A quién · Correo»):
  con siete columnas no cabía el número de la OC ni la razón social sin
  recortarlos. En Eventos es una línea chica gris; en Cabañas y Recepción
  es el campo para escribirlo, y bajo él sigue el teléfono del huésped
  cuando falta. No se quitó ningún dato.
- **Lo largo se recorta con «…» y se lee entero al pasar el mouse**: qué
  (y su línea chica), a quién, el correo, el medio en palabras y el
  teléfono. Montos, chips y el selector boleta/factura no se parten. El
  error largo del resultado ocupa hasta tres líneas (el aviso bajo el N°,
  dos) y el texto completo queda al pasar el mouse.
- **Dos repartos de ancho, las mismas columnas**: con selectores (Cabañas,
  Recepción) las columnas del documento y el medio son más anchas; sin
  ellos (Eventos) el ancho va al número de la OC y al resultado, que
  siempre queda a la vista («Revisar», «No se pudo armar», el N°).
- Medido en una pantalla de notebook (1280 px) con datos simulados: la
  tabla mide 982 px, lo mismo que el cuerpo de la ventana, con 1, 2 y 8
  filas y con un error largo.
- Prueba: `EmisionDeSeleccionadas.test.tsx` (la #481 con razón social y
  correo largos: tabla de ancho fijo y sin desplazamiento, seis columnas,
  el correo en la celda de «A quién», el monto sin partir y el N° en la
  última columna, antes y después de emitir).

### §9.84 Lo que no se emite es una nota de venta en «Emitidos» (11-12-2026, motor y pantalla, sin migración, solo en el laboratorio)

Felipe, sobre la maqueta 1: *"yo pondría igual como si fuese una factura, con
el mismo detalle, mismo todo, pero sin la formalidad (…) sin neto"*; *"debería
existir otro botón o algún botón chiquitito, quizás donde está el XML (…) un
símbolo para emitir"*; *"el mismo protocolo para cabañas, el mismo protocolo
para eventos y el mismo protocolo para recepción"*. Sobre la maqueta 2:
*"Maqueta 2 aprobada"*, con dos dudas resueltas: solo «Ya está facturado» pasa
a nota de venta, y «Resueltas» queda solo para las rechazadas por repetida o
con error.

- **«Por facturar» solo con lo pendiente.** Salen los plegados «Facturados en
  Eventia (N)» y «Facturados fuera de Eventia (N)», con su «Devolver». El
  motor sigue mandando `facturados` y `facturados_fuera`; la pantalla ya no
  los usa.
- **La nota de venta en «Emitidos».** Lo marcado «No emitir» va como una fila
  más de la lista, en la pestaña de su origen: Eventos (`eventos_facturados_fuera`),
  Cabañas (`reservas_de_aloha.boleteado_fuera`, y también la solicitud de una
  cabaña) y Recepción (la solicitud `rechazada` con motivo «Ya está facturado»;
  «Está repetida» y «Tiene un error» no). Título «Nota de venta · #N»,
  «· Cabaña X» o «· Recepción».
  - **Fecha:** la del evento, la llegada o el día en que se pidió.
  - **Monto:** con IVA. En un evento es lo que queda sin emitir; si no queda
    nada, no sale.
  - **Columnas:** «—» en Neto e IVA. Debajo, quién la marcó y cuándo.
  - **No suma** en el resumen ni en los documentos.
  - **Filtro:** el tipo «Notas de venta» (punto índigo), prendido de fábrica.
- **Las acciones.** «Ver» abre el visor de la casa y «Descargar» baja el PDF.
  El botón de la NC va achurado, y no hay chip «Fuera del SII».
  - En el lugar del XML va **«✓ Emitir»**, chico y azul. Pregunta al lado
    «¿Pasarla a emitir? Sí · No» (`ConfirmInline`).
  - Con el «Sí», la nota sale de la lista y vuelve a su pendiente. Llega
    marcada y con la franja abierta, lista para «Emitir seleccionadas».
  - El evento usa el `DELETE …/facturado-fuera` de siempre. La reserva y la
    solicitud tienen su propio `DELETE` (mapa 04).
- **El PDF** (`hoja-de-la-nota-de-venta.ts`) es la factura que saldría: el
  mismo detalle de `armarBorrador`, el cliente y la OC como referencia.
  El recuadro dice solo «NOTA DE VENTA», sin neto ni IVA, solo «Total (IVA
  incluido)». No crea ni guarda nada. Desde el 11-12-2026 va **sin alarma
  tributaria** (Felipe: *"sácale tanta alarma tributaria, la gente sabe que
  es una nota de venta no más"*): salieron las franjas «documento sin
  validez tributaria» de arriba y abajo, el pie «Generada por Eventia…» y
  «Sin folio · sin timbre del SII». La pro forma (§9.63) las conserva.
- **«Resueltas» de Recepción:** solo las rechazadas por repetida o con
  error. Las aprobadas ya se ven en «Emitidos» con su documento.
- **«✓ Emitir» solo cuando de verdad vuelve** (revisión antes de subir,
  11-12-2026). «Por facturar» mira los eventos de los últimos 90 días y
  «Por boletear» las reservas que salieron hace menos de 60. La nota de venta
  pregunta lo mismo con las mismas funciones (`desdeDePorFacturar` en
  `por-facturar.service.ts`, `desdeDePorBoletear` en `aloha/por-boletear.ts`,
  que esas listas también usan). Si no volvería, el botón va achurado y al
  pasar el mouse dice por qué (`noVuelve`). El motor tampoco devuelve una
  reserva así (409 con el motivo). «Por aprobar» muestra todas las
  pendientes, así que la solicitud siempre vuelve.
- **Lo anulado no es nota de venta.** Una cotización marcada «No emitir» y
  después anulada o rechazada no se lista, y su PDF no se arma. El filtro es
  el mismo `SE_FACTURA` (aceptada o realizada) de «Por facturar». Emitidos
  muestra lo anulado porque existe en el SII; una nota de venta no existe en
  ninguna parte.
- **Los filtros guardados reciben «nv» una vez.** Quien guardó sus tipos
  antes de las notas de venta (por ejemplo `["33","61","56"]`) no las vería.
  Al leerlos se suma «nv» una sola vez, en cada pestaña, y queda una marca
  (`…:v`). Si después la desmarca a propósito, se respeta. «Todos» (vacío)
  no se toca.
- **El día de Chile en Recepción:** la fecha de la solicitud, en la lista y
  en el PDF, y el rango que se pide, van por el día de Chile, no por el de
  UTC. Una pedida el 30-11 a las 22:30 es del 30-11.
- **El título del evento abre Post-Venta** (`/post-venta/:id`), como en las
  listas plegadas de antes.
- **Permisos:** la lista y el PDF piden `facturacion_documentos` (el de
  «Emitidos»). Antes, ver o devolver lo marcado pedía `facturacion_eventos`.
  Con los permisos de fábrica no cambia nada. «✓ Emitir» sigue pidiendo el
  permiso de quien emite en cada origen.

### 9.85 El PDF de la factura, una sola vez en el evento (14-12-2026)

**El caso (factura N° 421, cotización 429).** Se emitió una sola vez, pero su
PDF quedó anotado dos veces en los Documentos del evento: el reintento de
después de emitir (§9.33) y «Ver» en la lista lo pidieron casi a la vez.
Seis minutos después se quitó una de las dos líneas, y con ella se borró el
archivo del balde, que era el mismo para ambas. Las facturas 395, 403 y 411
tenían la misma línea repetida. Felipe: *"arreglemos que quede una sola vez
en los documentos"*.

- **Se trae una vez.** `guardarCopiaDelPdf` recuerda los PDF que están en
  camino: el segundo que lo pide espera al primero.
- **Se anota una vez.** `agregarAlEvento` no repite una línea con el mismo
  archivo en el mismo evento.
- **Quitar una línea no borra un archivo que otro usa.** `StorageService.remove`
  conserva el archivo si hay otra línea de Documentos con él o si es el
  `pdf_path` de un documento tributario (lo abre también la lista de
  Facturación). La línea igual se quita. Si la consulta falla, no se borra.

Solo motor, sin migración. Pruebas: `copia-del-pdf.spec.ts` y
`storage.service.spec.ts`.

### 9.86 Movimientos de caja después del cierre (16-12-2026; migración 250)

Felipe, 15-12: *"en caja debería poder meter un editar, por ejemplo hoy pagué
un evento con la caja de recepción y la chica no sabía, entonces podría yo
editarlo e ingresar los montos… para meter los ingresos, gastos o retiros al
final del día que recepción no sabe que pasaron"*.

El caso medido: recepción declaró $501.300 en débito y Eventia esperaba
$22.500. De la diferencia, $348.800 son el monto del pago con tarjeta del
evento 798, registrado ese día.

1. En el cierre, «Movimientos del turno» trae **«Anotar movimiento»** y
   **«Traer pago de un evento»**, y cada movimiento se **corrige** o se
   **quita**. Solo con la caja cerrada y solo quien revisa
   (`caja_revision`). Con la caja abierta se anota en la caja, como siempre.
2. **Lo que declaró recepción no se toca.** Cambia lo esperado, y con él la
   diferencia. Desde el §9.89, un cierre ya aprobado vuelve a «Por revisar».
3. **Un ingreso puede ser con efectivo, débito, crédito o transferencia** y
   suma a lo esperado de ese medio (`cuadrar`). No es venta. Un retiro o un
   gasto sale siempre del efectivo.
4. **El pago de un evento se elige, no se escribe:** los registrados en
   Eventia con fecha de los días del turno (hora de Chile), uno por
   `pago_grupo`. Entra una sola vez a una caja (índice único). «Tarjeta» no
   dice si fue débito o crédito: se pregunta. De él se corrige solo el medio.
5. **Todo queda escrito:** la corrección guarda lo que decía antes, quién y
   cuándo (`cambios`); lo quitado deja de contar y se ve tachado con quién lo
   quitó.

**Ojo:** si recepción ya boleteó o facturó ese mismo pago en el turno, la
plata ya cuenta por el documento; traerlo además la contaría dos veces.

**Dónde vive:** `MovimientosDelCierreService`, `CajaRepository`
(`movimientos` deja fuera lo quitado), `ListaDelCierre` (§9.90),
`FormularioDelMovimiento`, `TraerPagoDeEvento` y `BotonesDelMedio`. Pruebas:
`caja-despues-del-cierre.spec.ts` y los casos «§9.86» de
`CierresDeCaja.test.tsx`. La 250 va ANTES del motor.

### 9.87 «Movimientos de tu turno»: todo lo registrado, uno por uno (16-12-2026)

Felipe: *"en alguna parte debería mostrar el detalle de los movimientos que
ella ha ido registrando de venta de vinos, de cabañas… para que no se generen
duplicidades"*. En el laboratorio, sin migración.

- En «Caja», bajo la caja abierta y dentro de su panel, una lista por hora con
  los **pagos de cabañas**, las **ventas** (solicitudes y documentos) y los
  **gastos, ingresos y retiros**: qué, con qué se pagó, cuánto y cómo va su
  documento («Sin solicitar», «Solicitada», «Emitida N°», «Rechazada»).
- **Cada peso sale una vez**, como en el cuadre: la boleta de una cabaña no
  va, porque ya está su pago.
- **Sin sumas ni lo esperado:** el cierre sigue ciego. Cambia que recepción ve
  sus ventas una por una; antes solo veía lo anotado a mano.
- El pago de una cabaña dice qué se cobró: «Tinaja…», «2 × Vino…» (doc 26
  §7.3); sin extras, el código de la reserva.
- Si la lista no se puede leer, la caja igual abre y cierra, y lo avisa.

**Dónde vive:** `caja/entradas.ts` (puro) y `EntradasDelTurnoService`, en
`entradas` de `GET /facturacion/caja`; `ListaDelTurno`. Pruebas:
`entradas-del-turno.spec.ts` y el caso «§9.87» de `CajaDeRecepcion.test.tsx`.

### 9.88 Las pulseras, nunca en negativo (22-12-2026)

Felipe, 22-12: *"cuando esté en negativo, se perdieron por gente que entró
sin pulsera. Entonces, si hoy día entregué 100, el chequeo debería partir de
las 100 que entregué ahora"*. Corrige la cuenta del §9.49, sin migración.

- **La entrega parte de cero si el saldo estaba en contra.** Con −33 y una
  entrega de 100, deberían quedar 100 (antes, 67). Vale para «Deberían
  quedar» y para lo que se espera en cada cierre.
- **Ningún saldo se muestra bajo cero.** Lo vendido sin haber pulsera se
  anota aparte, «N sin pulsera»: el total bajo «Vendidas», en la entrega que
  lo cerró («Antes, N sin pulsera») y en el cierre donde pasó. Entregadas +
  sin pulsera − vendidas = deberían quedar.
- **Si quedaban pulseras, la entrega se suma, igual que antes:** Felipe no
  pidió cambiarlo.
- El orden lo da la hora: lo vendido antes de anotar la entrega no se le
  descuenta. El total de arriba no mira los conteos (§9.49), así que puede
  ser distinto de la suma de lo de cada cierre.
- Dónde: `Saldo` en `pulseras/cuenta.ts` y `SinPulsera` en `Pulseras.tsx`.

### 9.89 Camila valida antes de aprobar (27-12-2026; migración 285)

Felipe, 27-12: Camila *"está antes de aprobar el cierre de caja, está haciendo
sus ajustes, pero no se están viendo reflejados para que las cajas cierren
finalmente cuadradas"*. En producción desde el 27-12-2026, junto con el §9.90.

El caso medido (cierre del 26-12): recepción informó $365.950 y Eventia
esperaba $891.950. Una cabaña de $252.000 se pasó de débito a crédito en su
boleta, pero la caja cuenta el pago (doc 26 §6) y el cuadre no se movió. Y una
transferencia de $546.000 que no se informó no tenía dónde anotarse: como
movimiento, contaba dos veces.

1. **Lo informado queda fijo.** Al lado va **«Validado»**: quien revisa
   corrige débito, crédito o transferencia, con su motivo. La diferencia es
   validado menos Eventia. Se puede volver a lo informado.
2. **El efectivo contado no se valida:** se explica con movimientos (§9.86).
   La apertura del día siguiente sigue mirando el efectivo declarado (§9.53).
3. **El medio de una cabaña se corrige en su pago**, y el pago se
   puede **dividir en dos medios**: las partes suman siempre el pago. La
   boleta de esa reserva sigue a la parte más grande (con dos pagos de la
   misma reserva en el turno, no se toca). Su boleta ya no ofrece cambiar el
   medio: el motor responde 409 y dice dónde.
4. **Tres salidas:** «Aprobar» solo si cada medio cuadra (no basta el total:
   débito y crédito se compensan); «Aprobar con diferencia» y «Dejar
   observada», con motivo. La observada sigue contando como por revisar.
5. **Ajustar un cierre aprobado lo devuelve a «Por revisar».** Aprobó otros
   números.
6. **Todo queda escrito** con quién y cuándo: `validaciones` y `revisiones` en
   `turnos_de_caja`; `partes` y `cambios` en `pagos_de_aloha`.

Los cierres revisados antes siguen «Revisado», sin resultado.

**Dónde vive:** `caja/validacion.ts` (puro), `ValidacionDelCierreService`,
`CorreccionesDeMedioService`, `volverARevisar` y `cuadrar`; en la pantalla,
`ListaDelCierre` (§9.90), `ComoSePago` y `AprobarElCierre`. Pruebas:
`caja-validar.spec.ts` y `ValidarElCierre.test.tsx`. La 285
va ANTES del motor.

### 9.90 El cierre en una sola lista (27-12-2026; migración 285)

Felipe, 27-12, al revisar el §9.89 en pantalla: *"No sé cuál es la diferencia
entre los vendidos del turno y los documentos del turno"* y *"que entreguemos
un reporte que sea simple de manejar por cualquier persona que no entienda
cómo está hecho el sistema"*. Aprobó la maqueta con «Sí, constrúyelo». En
producción desde el 27-12-2026, con su OK.

Tenía razón: «Documentos» y «Lo vendido» eran las mismas ventas, por papel y
por producto, y la boleta de una cabaña repetía su pago.

1. **Una lista, cuatro medios.** Cada uno dice lo que se informó, lo que
   registró Eventia y «Cuadra», «Faltan» o «Sobran». Se abre solo el primero
   que no cuadra.
2. **Cada peso sale una vez.** Dentro del medio va una línea por venta, pago o
   movimiento, y suman lo que dice Eventia. La boleta y los productos son el
   detalle de la línea. En efectivo, la primera es el sencillo.
3. **Se corrige tocando la línea:** «¿Cómo se pagó?», con un medio o con dos.
   **Cualquier venta se divide**, no solo las cabañas.
4. **Lo demás, en «¿Qué pasó?»**, solo si el medio no cuadra: «Recepción informó mal» (el total correcto y
   dónde se vio; en efectivo no, §9.89) o «Falta anotar algo» (el pago de un
   evento, otro ingreso y, en efectivo, un retiro o un gasto).
5. **Lo que no tiene medio** va en una fila aparte, para elegirlo.
6. **Lo corregido**, con quién y cuándo, en «Ver los cambios», plegado. Las
   pulseras salen solo si no calzan. Con la caja abierta nada se toca.
7. **Los pagos de Aloha que cambian con la caja cerrada** (28-12-2026, doc 26
   §7.5, migración 288) van arriba, en «Falta decidir». Sin decidirlos no se
   aprueba.

**La venta dividida** se guarda en `turnos_de_caja.ventas_divididas`, no en la
boleta, que dice un solo medio: el de la parte más grande. Manda la última de
cada venta. Si se dividió como solicitud, la sigue al emitirse; si el total
cambió y las partes ya no lo suman, cuenta entera.

**Dónde vive:** `caja/venta-dividida.ts` y `caja/documento-del-cierre.ts`
(puros), `cuadrar` y `CorreccionesDeMedioService`; en la pantalla,
`lineasDelCierre.ts` (puro), `ListaDelCierre`, `QuePaso`, `ComoSePago` y
`CambiosDelCierre`. Pruebas: `caja-validar.spec.ts`,
`CierresDeCaja.test.tsx` y `ValidarElCierre.test.tsx`.

### 9.91 La caja, en su propia pantalla (28-12-2026; sin migración)

Caja y Pulseras salen de Facturación a «Caja de recepción» (`/caja`,
`CajaPage`), dentro del grupo Finanzas del menú (doc 29 §7). `/facturacion`
queda con Eventos, Cabañas, Recepción y Todo, y se titula «Facturación». Las
piezas, el motor y los permisos son los mismos.

### 9.92 «No emitir» de todo lo marcado (1-1-2027; solo pantalla, sin migración)

Felipe: *"si selecciono 4 y pongo las 4 no emitir, ¿no se puede?"*. Las
casillas solo servían para emitir.

1. En Eventos, Cabañas y Recepción, con algo marcado aparece «No emitir (4)»
   al lado de «Emitir seleccionadas (4)».
2. Pregunta una sola vez, bajo el buscador, con los motivos de la fila
   (§9.82). Si entre las cabañas hay una sin solicitud, solo «Ya está
   facturado».
3. Guarda de a una, con la misma acción de su fila. Si una falla, las demás
   salen igual; la que falló queda marcada y el aviso dice cuál.
4. Los permisos no cambian: en Eventos lo ve quien tiene
   `facturacion_ya_facturado`; en Cabañas, recepción no lo ve.
5. La cabaña en otra moneda no entra, porque pide sus pesos: va por su fila.

**Dónde vive:** `NoEmitirVarias.tsx`, `NoEmitirLasCabanas`
(`EmisionDeCabanas.tsx`) y `PreguntaDeNoEmitir` con `cuantas`.

### 9.93 «No emitir» con un clic menos (1-1-2027; solo pantalla, sin migración)

Felipe: *"sacar de la lista siempre, eso no hay que preguntarlo… no sé si
tantos clics"*. En una solicitud de recepción eran tres: «No emitir», el
motivo y «Sí, sacar». Ahora son dos: «No emitir» y el motivo, que ya lo hace.
Vale para una fila y para todo lo marcado (§9.92). «Cancelar» cierra sin
hacer nada, y cada motivo dice qué pasa al pasar el mouse.

Eventos y las cabañas sin solicitud tienen un solo motivo y ya eran dos clics
(«No emitir» y «Sí, sacar»): siguen igual. Si se marcó por error «Ya está
facturado», vuelve con «✓ Emitir» desde «Emitidos» (§9.84).

### 9.94 Cada venta se emite con su medio de pago (1-1-2027; solo pantalla, sin migración)

El 01-01 se emitieron 60 boletas juntas y cinco ventas que recepción había
anotado en crédito salieron en débito: «Medio de pago para todas» pisaba lo
anotado sin avisar, y la caja dejó de cuadrar por medio. Felipe: *"algunas
eran débito, otras eran crédito… ¿cómo lo hago para que cada una tenga el
medio de pago que corresponde?"*.

1. Cada fila abre y sale con el medio que trae (recepción o Aloha).
2. «Medio para las que faltan (N)» reemplaza a «Medio de pago para todas».
   Solo llena las que no traen medio ni se eligieron a mano; si todas lo
   traen, no aparece.
3. Arriba se ve cuánto sale por cada medio, para compararlo con el cierre
   antes de emitir.
4. El medio anotado se cambia solo en su fila, que queda diciendo «Venía en
   Crédito».

**Dónde vive:** `EmisionDeSeleccionadas.tsx` (Cabañas y Recepción).

### 9.95 Los eventos, en los mismos tres bloques que las cabañas (1-1-2027, sin migración)

Felipe: *"en eventos por facturar debería salirme solo lo que ya está
realizado… me sale hasta el evento de Joker"* y *"parecido como la de las
cabañas, la misma lógica"*. Ese día la lista tenía 15 eventos terminados y 25
por venir, 15 de ellos de Joker, hasta junio.

| Bloque | Qué trae |
|---|---|
| **Eventos de hoy** (verde) | Los que ocurren hoy, también las estadías en curso |
| **Por facturar** (ámbar) | Los que ya terminaron, y los que vienen si tienen OC o ya se les aprobó o emitió una parte |
| **Próximos eventos** (azul) | Los demás. Se marcan y se emiten igual, si el cliente pide la factura antes |

1. Se dibujan solo los bloques con eventos, plegados como antes (§9.74).
2. El número de la pestaña «Eventos» y el de «Todo» suman los de hoy y lo por
   facturar. Los próximos no cuentan.
3. Una estadía termina su último día (`event_end_date`, que el motor manda
   como `fin`); los días de atraso también se cuentan desde ahí.
4. La excepción de la OC sale de los datos: hasta ese día, 6 eventos tuvieron
   factura antes de su fecha, 3 de ellos con OC.

**Dónde vive:** `bloquesDeEventos.ts` (puro, con la regla), `PorFacturar` con
`bloque`, `FranjaDePendientes` con `tono` y `eventosDesde` en el motor.

### 9.96 La OC que trae solo el neto (2-1-2027, sin migración)

Felipe: *"¿por qué no me deja facturar Eventia? Me dice que la factura máxima
es de 12 millones"*. Era la OC 3800039856 de FEPASA (#411): imprime «Valor
total Sin Iva 12.713.866» y nada más. Bela la guardó con ese monto como
**total**, y el total de la OC es su tope al facturar (E1, con IVA). Las
líneas sí se leyeron como netas, así que la factura salía por $15.129.501 y
el motor la frenaba.

1. Si la OC trae el neto, sin IVA, y sin total o con el mismo neto como total,
   se le suma el IVA (`montosDesdeElNeto`, la misma cuenta de la factura) y se
   guardan los tres montos.
2. No se aplica si la OC dice que sus precios ya incluyen el IVA. La compra
   exenta se lee con su monto en el total.
3. A Bela se le dice que el total es siempre lo que se paga, con IVA.
4. La que ya estaba guardada así se corrige sola al abrir su factura, sin
   quitar el PDF (Felipe, el mismo día: *"¿por qué voy a quitar el PDF?"*):
   si no trae neto ni IVA y sus líneas sin IVA suman justo el total, ese
   total es el neto. Ese día, de 23 OC cargadas, la única así era esa.

**Dónde vive:** `conSuIva` y `montosDeLaQueGuardoElNeto` en
`ordenes-de-compra/leer-orden-de-compra.ts`.
