# 25 · Compras con IA (el costeo automático)

> **Estado (23-11-2026; 24-11: la pestaña pasa a «Costos» con los insumos vigilados y el stock en pausa, D18):** acordado con Felipe y construido en la rama `feature/provision-con-ia` (carpeta `wt-provision`), con la migración 214. La bodega simple se construyó y **salió el mismo día** (D16). **EN PRODUCCIÓN desde el 24-11-2026** (PR #401; migración 214 en las dos bases; en el laboratorio quedó además la tabla `insumo_movimientos`, sin uso). El mapa es `mapa/06_LOGISTICA_COMPRAS_E_INVENTARIO.md`.

## 1. Lo que pidió Felipe

Sus palabras, resumidas, del 23-11-2026:

1. **Sacar el modal** «Confirmar la compra» (24-08), donde se escribían a mano lo comprado y lo gastado de cada insumo. *"Es demasiado trabajo manual todas las semanas."* (Medido ese día: desde el 18-09 nadie lo usaba; 0 provisiones en 60 días.)
2. **Subir las últimas compras** (facturas, boletas, guías de despacho o pantallazos de pedidos) y que la IA proponga la actualización de los costos, con el «así queda»: insumo, costo de antes, costo nuevo y de qué compra salió. *"Alguien lo revisa, le da check y avanza."*
3. **El costo, no el precio:** *"la idea es que el costo se vaya actualizando a medida de que se van ingresando las compras. Entonces el catálogo de costos, importante, no precios, se utilicen desde ahí… para tener los márgenes bien."*
4. **Cortes y marcas equivalentes:** *"si es aceite Pedrito, aceite Juanito, o es carne de lomo vetado, lomo liso, que esas sí se venden por separado, pero la carne a la olla no, porque la carne a la olla hay varios cortes que son equivalentes."*
5. ~~**Stock superficial y manual**~~ (se construyó y salió el mismo día, D16), en una pestaña nueva «Stock» de Proveedores: *"con el tengo ya se soluciona gran parte"*; las compras suben el stock y los eventos lo bajan; la lista de compras descuenta lo que hay.
6. **Etapa B, no ahora** (§6).

La maqueta se mostró antes de programar (la pestaña Stock con «Subir compras» arriba y «Insumos · costo y bodega» abajo) y Felipe dijo *"Sí, constrúyelo"*.

## 2. Las decisiones

| # | Decisión | Por qué |
|---|---|---|
| D1 | Sale el modal. «Provisionar» es un clic y congela el costo del catálogo de ese momento (`buildRows`, como siempre). Compras ya no escribe en `supplies`. | El costo real llega por las compras subidas (D2); escribirlo dos veces era el trabajo manual que Felipe quería sacar. |
| D2 | La pestaña **Stock** de Proveedores: arrastrar PDF o foto (≤ 10 MB). **Sonnet** lee el documento con una estructura fija y asocia cada línea a un insumo del catálogo de la empresa. | Sonnet: tiene que entender cortes, marcas y conversiones de formatos («2 x 5 L» = 10 L) contra unos 375 insumos; Haiku se equivoca más en esto (la misma vara que la 132 de Oportunidades). Unos centavos de dólar por documento; el costo de cada lectura queda en `compras_subidas.costo_ia_usd`. |
| D3 | Nada cambia sin el check. Cada línea muestra lo que dice la compra, el insumo, la cantidad, el total, el costo de antes y el nuevo con su %. Parte marcada si tiene insumo y no cambia más de **20 %**; si sube o baja más, sale en ámbar y sin marcar (una baja grande también suele ser un error de lectura). | Felipe: revisar, dar check y avanzar. La IA puede leer mal (L19). |
| D4 | Lo que se corrige en la revisión: el insumo (lista con buscador de la casa), la cantidad y «No es insumo» (fletes, despacho). | Lo justo para dejar una línea bien sin volver a un formulario. |
| D5 | Al **aplicar** una línea: el costo por unidad base (total ÷ cantidad) va a `supplies.price` (y `package_price` = costo × formato, si el insumo tiene formato) y el texto de la línea queda **aprendido** para ese proveedor: la próxima compra igual se asocia sola, aunque la IA dude. | «El catálogo aprende de la compra» ya era regla (24-08); ahora aprende de la compra subida. |
| D6 | **Neto o con IVA:** la IA dice si los montos de las líneas son netos (factura) o con IVA (boleta, pedido de supermercado). La factura deja el costo neto; la boleta, el total pagado. La tarjeta lo dice con un chip «neto» / «con IVA». | El IVA de una factura se recupera; el de una boleta no. |
| D7 | **Equivalentes = nombres de UN insumo** (`insumo_equivalentes`): `corte` (carne a la olla = punta paleta, sobrecostilla, guachalomo, carnicero), `marca` (aceite maravilla = Pedrito, Juanito) y `texto` (lo aprendido, por proveedor). La receta sigue usando el insumo; la compra de cualquier corte o marca actualiza su costo, y la línea dice qué corte llegó. Lo que se vende por separado (lomo vetado, lomo liso) son insumos distintos. | Felipe: los cortes de la carne a la olla cuestan más o menos lo mismo. Un insumo genérico con sus nombres no toca las recetas ni la cuenta de Compras. |
| D8 | **El costo del genérico es el de la última compra aplicada**, sin promedios. | Simple y trazable: se sabe de qué compra salió. |
| ~~D9~~ | **SACADA por la D16.** ~~La bodega~~ (`insumo_movimientos`): «Tengo» fija el conteo; «Saqué» resta; la compra aplicada suma; los **eventos realizados** cuyo último día es posterior al día del conteo restan lo que pide su receta (la misma cuenta de Compras, `@consolidacion`). Lo de los eventos **no se guarda**: se calcula, así desmarcar un evento realizado corrige la bodega sola. Sin ningún «Tengo», la bodega no se conoce. | Felipe: *"con el tengo ya se soluciona gran parte"*. Calcular en vez de guardar evita enganchar los cambios de estado de las cotizaciones (varias puertas los cambian). |
| ~~D10~~ | **SACADA por la D16.** ~~Compras descuenta la bodega~~ columnas Necesito, Bodega y Comprar (= necesito − bodega, nunca < 0). El formato, el PDF y el CSV usan lo que falta comprar. | Lo pidió así. El costo de la fila sigue siendo el de lo que pide el evento (es su costo, no lo que se compra). |
| ~~D11~~ | **SACADA por la D16.** La bodega contaba los eventos de **todos** los tipos de cliente. | Es la bodega física; con un tipo apagado la cifra sería falsa. Lo que se oculta por cargo son los eventos, no el total. |
| D12 | En Insumos, «Precio» pasa a decir **«Costo»**. | Es el costo del catálogo de insumos; el precio es el de venta. |

### 2.1 Ajustes del 23-11-2026, en la noche (Felipe, mirando el laboratorio)

| # | Decisión |
|---|---|
| D13 | En Stock, los insumos van **agrupados por proveedor**, como en la pestaña Insumos: una banda por proveedor, plegable, con su número de insumos; los sin proveedor al final. |
| D14 | **Los equivalentes se definen solo al cargar la factura** (Felipe: *"manejemoslo en la interna a la hora de hacer las compras o cargar facturas, que ahí pregunte bien de qué insumo estamos hablando"*). Sale el editor de cortes y marcas de la bodega: se ven solo al pasar el mouse por el chip «2 cortes» del insumo. Cuando la IA duda, la línea pregunta **«¿Cuál es?»** con hasta 3 insumos posibles (`posibles`); al asociar una línea que trae un corte o una marca, pregunta **«¿Es un corte o una marca de …?»** y lo guarda (desde el 30-11, solo «¿Lo recuerdo? Sí · No», D21). |

| D15 | **La factura, ordenada** (Felipe: *"esto está muy desordenado"*): una fila por línea, todas del mismo alto; debajo del insumo, una sola línea chica con la pregunta que falta («¿Cuál es? A · B · C», «Carnicero → ¿corte o marca? Corte · Marca · No») o lo ya definido («Juanito · marca»); la × de «no es insumo» siempre al final de la fila; el costo nuevo con el de antes debajo, o lo que falta en una palabra en ámbar («elige insumo», «falta cantidad», «sin monto»). |

### 2.2 La bodega sale y la lista sugiere (23-11-2026, en la noche)

| # | Decisión |
|---|---|
| D16 | **Sale la bodega** («Tengo», «Saqué», movimientos, columnas Bodega y Comprar de Compras, tabla `insumo_movimientos` de la 214). Felipe: *"son muchos insumos, difícilmente voy a mantener actualizados los stocks porque se mueven a diario… dejemos solamente lo que estamos desarrollando para meter el costeo que sea automático"*. Stock queda en dos partes: subir compras y los costos de los insumos por proveedor. Compras vuelve a su tabla de siempre, sin el modal. |
| D17 | **La IA siempre sugiere uno** (Felipe: *"primero debería sugerirme uno, segundo debería mostrarme otro del proveedor… la punta paleta vacuno va a ser una carne, no la voy a reemplazar por ketchup"*). Cuando duda, el más probable queda puesto, **sin check**, con «Sugerido · Sí, es este · o Palanca · Plateada» debajo. La lista para asociar parte por **Sugeridos**, sigue con **De este proveedor** (el de la factura o, si no se reconoció, el del insumo sugerido) y termina con **Todos los insumos**. Una línea se aplica solo con costo. |

### 2.3 El stock queda en pausa; la pestaña es «Costos» (24-11-2026)

| # | Decisión |
|---|---|
| D18 | **Stock en pausa y la pestaña pasa a llamarse «Costos»**. Felipe: *"no tiene sentido… esto no se compra semana a semana… dejemos esto en standby y dejemos la parte de stock como un módulo de costos que vamos a ir monitoreando ciertos costos"*. Arriba van los **insumos vigilados** (estrella en la tabla de costos, tabla `insumos_vigilados` de la 214): costo de hoy, cuánto se movió en la última compra (▲ rojo, ▼ verde), el costo de antes, la línea de las últimas compras y de dónde salió. La historia sale de las líneas ya aplicadas (`costo_base` y `costo_antes`), sin tabla nueva. Valle del Sol parte con los 10 que más pesan en el gasto y se guardan entre compras (análisis del 24-11 sobre 12 meses: sobrecostilla, lomo liso, pechuga, trutro, chuleta centro, carne molida, pulpa de cerdo, longaniza, leche entera y las bebidas CCU, ≈ 42 % del gasto en insumos). Si algún día vuelve el stock, se parte por esa lista. |
| D19 | **No todo se empareja** (Felipe, 24-11: *"si un día compro silbatos de PVC… algo que pidió un cliente, se le dio y ya"*). La lista de insumos de cada línea parte con **«Ninguno (compra puntual, no va al catálogo)»**, lo mismo que la × del final de la fila (`no_es_insumo`). A la IA se le dice que lo que no se parece a nada del catálogo quede sin insumo ni posibles. Una compra con todo aplicado o en «Ninguno» se cierra sola. En la misma tanda: lo aplicado se va de la factura, la ayuda de cada línea va en su propia fila (la fila queda pareja), la pregunta de corte o marca dice para qué sirve («¿Lo recuerdo como … para las próximas facturas?») y la pestaña va al lado de Compras. |
| D20 | **Confirmar antes de provisionar** (Felipe, 24-11: *"cuando pincho provisionar, sería bueno que abriera un modal con el detalle… como una confirmación"*). «Provisionar marcados» y «Provisionar todo» abren `ConfirmarProvision`: de **solo lectura**, una fila por insumo agrupada por proveedor, con su cantidad, su costo del catálogo, los eventos y el total; «Sí, provisionar» actúa. No es el modal del 24-08 (ahí se escribía lo comprado; salió con la D1). |
| D21 | **Solo «Sí» o «No» al recordar un nombre** (Felipe, 30-11-2026: *"deja sí, no nada más"*). «Es un corte» y «es una marca» hacían lo mismo y la palabra suelta («Importada», «Lucchetti») confundía. La pregunta ahora es «“{la línea completa de la factura}” es {insumo}. ¿Lo recuerdo para las próximas facturas? **Sí** · **No**». «Sí» guarda el equivalente igual que antes, siempre con `tipo` 'marca' (el motor no distingue; la columna queda). Después dice «Recordado: “{la línea}” es {insumo}», y en la tabla de costos va un solo chip «N nombres más». En pantalla ya no se nombra ni corte ni marca. Solo pantalla, sin migración. |

## 3. Cómo funciona

### 3.1 Subir y leer (`POST /logistics/stock/compras`)
1. `ComprasService.subir` valida el archivo, arma las instrucciones (`leer-compra.ts`: el catálogo `id | nombre | unidad | equivale: …` sin lo aprendido) y llama a Sonnet con `ESQUEMA_DE_LA_COMPRA`.
2. `propuestaDeLaCompra` descarta un insumo que no es de la empresa, aplica lo aprendido del mismo proveedor (manda sobre la IA), calcula el costo por unidad base y guarda el de antes.
3. El proveedor se busca entre los de la empresa por nombre (`proveedorDe`). Si el mismo N° del mismo proveedor ya se subió, avisa.
4. El archivo va al balde privado en `c<empresa>/compras/` (se ve con `FileViewLink`), y la compra queda «por revisar» con sus líneas.

### 3.2 Revisar y aplicar
`PATCH …/compras/lineas/:id` cambia el insumo, la cantidad, el total o «no es insumo» y recalcula. `POST …/compras/:id/aplicar` aplica solo las líneas marcadas (D5); la compra queda «aplicada» cuando no le quedan líneas por aplicar con insumo. «Descartar» la saca sin tocar nada.

### 3.3 ~~La bodega~~
Salió el 23-11-2026 (D16), antes de llegar a producción.

## 4. Pantallas
- **Proveedores → Costos** (`components/stock/StockTab.tsx`; se llamó «Stock» hasta el 24-11): «Insumos vigilados» (`InsumosVigilados`, D18), después «Subir compras» (`SubirCompras`: zona de arrastre con `useArrastreDeArchivos`, una tarjeta por compra por revisar con una fila por línea, «Últimas compras aplicadas» plegado) y «Costos de los insumos» (`TablaDeCostos`: agrupados por proveedor, con su última compra y sus cortes o marcas al pasar el mouse; buscador por insumo, corte o marca).
- **Proveedores → Compras**: sin modal; la tabla de siempre (Cantidad, Formato, Costo).
- **Proveedores → Insumos**: «Costo» en vez de «Precio».

## 5. Lo que queda fuera de esta etapa
- «Crear insumo» desde una línea de compra: por ahora se crea en Insumos y se asocia.
- El aviso cuando un evento ya provisionado cambia su costo de catálogo: la foto de provisión sigue mandando (regla de siempre).

## 6. Etapa B (anotada, NO se construye ahora)
- Que **todas** las boletas y facturas de compra pasen por aquí (también las de Recibidos de facturacion.cl, doc 19 §9.28).
- Que la **guía de despacho** se lea como entrada de bodega aunque no traiga precios.
- **Fudo:** unir el stock de Fudo (restaurante) y el de Eventia, y sus salidas. Lo primero que hay que decidir es si es **una sola bodega** o dos. Hoy el conector de Fudo es solo de lectura.
  - **Lo que se midió el 23-11-2026 (nota, Felipe: *"dejemos esto como nota"*):** la API de Fudo trae la **carta** (123 productos: platos, tragos, cervezas y vinos), con categoría, precio y, en pocos, costo. El **stock** existe solo en lo embotellado (latas, cervezas, vinos, helados; ej. Lata Bebida 418, Royal 50). Los **insumos crudos** (aceite, azúcar, carne) **no están en Fudo**. Unir se puede para el bar (bebidas y vinos, una sola bodega); la cocina no tiene con qué unirse. Al revés tiene más sentido en el costo: que el de Eventia llene el de Fudo. Falta verificar si la API deja escribir.
- **Control de inventario por evento**: lo que salió de verdad contra lo que pedía la receta.
- Que Eventia **actualice Fudo**.

## 7. Migración
`docs/migrations/214_compras_con_ia.sql`: `insumo_equivalentes`, `compras_subidas`, `compras_subidas_lineas` (con `posibles`) e `insumos_vigilados` (D18, con los 10 de Valle del Sol), cerradas al navegador y con los permisos del motor. No toca tablas existentes. Se aplica a mano en cada base **antes** de publicar el motor. (En el laboratorio quedó además la tabla `insumo_movimientos` de la bodega, sin uso: el borrado no se aplicó.)
