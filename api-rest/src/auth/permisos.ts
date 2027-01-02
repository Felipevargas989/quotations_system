import { ForbiddenException } from '@nestjs/common';
import { UserRole } from 'src/users/entities/user.entity';
import type { Derecho } from './derechos';
import {
  laEscondeLaEstrella,
  type EstrellaApagada,
  type ParaLaEstrella,
} from './estrella';

// LOS PERMISOS POR CARGO (doc 22, 05-11-2026).
//
// Felipe: «deberíamos transformar hoy todos los permisos existentes en
// pestañas que se puedan deslizar como botones (lo típico en estos casos) y
// así prendo y/o apago los permisos existentes». Aprobó la maqueta y, el
// mismo día, el catálogo de abajo («ok al catalogo vamos»), con el
// Calendario del vendedor prendido.
//
// Tres reglas:
//  - Lo de fábrica es lo de hoy: el día que se instala, nadie gana ni pierde
//    nada. Lo prueba `tests/permisos-de-fabrica.spec.ts`, puerta por puerta.
//  - La base guarda solo lo que cada empresa aparta de fábrica
//    (`permisos_por_cargo`, migración 188). Un permiso nuevo que se agregue
//    acá llega a todas las empresas con su valor de fábrica.
//  - Mi empresa y Usuarios son fijos: el administrador nunca queda afuera.
//
// El cargo, el permiso y el derecho del plan son tres preguntas, y las tres
// tienen que decir que sí: RolesGuard hace las dos primeras y DerechosGuard
// la tercera, que no cambia.

export type Permiso =
  | 'requerimientos'
  | 'cotizaciones'
  // Las de alto valor, con el monto de Mi empresa (doc 22 §16, 02-01-2027).
  | 'cotizaciones_estrella'
  | 'consultas'
  // La bandeja de Messenger e Instagram (doc 28, 21-12-2026).
  | 'conversaciones'
  // Enseñarle a BelIA (doc 28 §43, 24-12-2026).
  | 'conversaciones_reservar'
  | 'conversaciones_canales'
  | 'belia_ensenar'
  | 'clientes'
  | 'belia'
  | 'calendario'
  | 'postventa'
  // La varita «Ordenar pagos» de Post-Venta (doc 14, 10-12-2026).
  | 'pagos_ordenar'
  | 'proveedores'
  // Facturación (doc 19 y doc 22 §7): sus cinco, con el módulo propio
  // `facturacion`. «Facturar eventos», desde el 07-11 (doc 19 §9.23).
  | 'boletas'
  | 'facturacion_eventos'
  // «Ya está facturado» en «Por facturar» (doc 19 §9.65, 02-12-2026).
  | 'facturacion_ya_facturado'
  | 'facturacion_documentos'
  | 'facturacion_notas'
  | 'facturacion_ajustes'
  // La caja de recepción (doc 19 §9.43, 09-11-2026).
  | 'caja_recepcion'
  | 'caja_revision'
  // Anotar ingresos y retiros en la caja (doc 19 §9.55, 16-11).
  | 'caja_movimientos'
  // Anotar gastos de la caja (doc 19 §9.56, 17-11).
  | 'caja_gastos'
  // «Lo vendido», su propia pestaña (Felipe, 09-11).
  | 'facturacion_vendido'
  // Las solicitudes de recepción (doc 19 §9.45, 09-11).
  | 'facturacion_solicitudes'
  | 'dashboard'
  // El Dashboard operativo, su propia pestaña (30-11-2026, mapa 13 §9).
  | 'dashboard_operativo'
  // Contabilidad y caja (doc 29, 28-12-2026).
  | 'contabilidad'
  | 'catalogo'
  // Productos, nombres y precios del Catálogo (doc 22 §10, 01-12-2026).
  | 'catalogo_productos'
  | 'personal'
  | 'marketing'
  | 'oportunidades'
  | 'encuestas'
  | 'mi_empresa'
  | 'usuarios';

/** Las secciones de la pantalla, en su orden (doc 22 §15). */
export const AREAS = [
  'ventas',
  'conversaciones',
  'eventos',
  'facturacion',
  'caja',
  'compras',
  'administracion',
] as const;
export type Area = (typeof AREAS)[number];

export type DefinicionDePermiso = {
  clave: Permiso;
  area: Area;
  /** Como lo lee Felipe en la pantalla. */
  nombre: string;
  /** Qué deja hacer: sale al pasar el cursor por el nombre. Sin jerga. */
  detalle: string;
  /** Los cargos que lo traen prendido de fábrica: los de hoy. */
  fabrica: readonly UserRole[];
  /** El derecho del plan o del módulo que lo trae; sin él, va con candado. */
  derecho: Derecho | null;
  /** No se mueve: el motor ignora sus filas y la puerta de guardar lo
   *  rechaza. */
  fijo?: true;
  /** Reservado al súper administrador (doc 22 §10): si la empresa tiene
   *  uno, solo esa persona lo tiene, aunque su cargo lo traiga prendido.
   *  Sin súper administrador, es un permiso por cargo como los demás. */
  reservado?: true;
};

const {
  RECEPCION: R,
  VENDEDOR: V,
  OPERACIONES: O,
  ADMINISTRADOR: A,
} = UserRole;

/** El orden de la pantalla: por sección y, en cada una, primero lo
 *  reservado al súper administrador (Felipe, 25-12-2026). */
export const enElOrdenDeLaPantalla = (
  catalogo: readonly DefinicionDePermiso[],
): DefinicionDePermiso[] =>
  AREAS.flatMap((area) => {
    const suyos = catalogo.filter((p) => p.area === area);
    return [
      ...suyos.filter((p) => p.reservado),
      ...suyos.filter((p) => !p.reservado),
    ];
  });

/** Los cargos en el orden de las columnas (y de los grupos de `@Roles`). */
export const CARGOS: readonly UserRole[] = [R, V, O, A];

// EL CATÁLOGO DE LA TANDA 1: las secciones del menú (doc 22 §3.1). Lo que
// cierra cada uno en el motor lo dicen los `@Permiso` y `@DentroDe` de las
// puertas; el doc 22 §3.2 lo resume.
export const CATALOGO_DE_PERMISOS: readonly DefinicionDePermiso[] = [
  {
    clave: 'requerimientos',
    area: 'ventas',
    nombre: 'Requerimientos',
    detalle:
      'Entrar a Requerimientos: anotar lo que pide un cliente, editarlo y armarlo con «Crear con IA».',
    fabrica: CARGOS,
    derecho: null,
  },
  {
    clave: 'cotizaciones',
    area: 'ventas',
    nombre: 'Cotizaciones',
    detalle:
      'Entrar a Cotizaciones: el tablero, la ficha y el cotizador; enviarlas por correo, hacerles seguimiento y usar menús y paquetes guardados.',
    fabrica: CARGOS,
    derecho: null,
  },
  // Felipe, 02-01-2027: «si yo le prendo que recepción puede ver estrella, lo
  // va a poder cancelar. Si yo la apago, no la va a poder cancelar».
  {
    clave: 'cotizaciones_estrella',
    area: 'ventas',
    nombre: 'Cotizaciones con estrella',
    detalle:
      'Ver, trabajar y cancelar las cotizaciones de alto valor: las que llegan al monto puesto en Mi empresa. Apagado, no le aparecen y no las puede cambiar.',
    fabrica: CARGOS,
    derecho: null,
  },
  {
    clave: 'consultas',
    area: 'ventas',
    nombre: 'Consultas',
    detalle:
      'Ver las consultas que llegan por la web, convertirlas en requerimiento o descartarlas.',
    fabrica: CARGOS,
    derecho: 'consultas',
  },
  {
    clave: 'conversaciones',
    area: 'conversaciones',
    nombre: 'Comunicaciones',
    detalle:
      'Entrar a Comunicaciones: leer los chats de los canales que tenga prendidos, contestar, tomar, asignar, anotar y cerrar.',
    fabrica: [R, V, A],
    derecho: 'conversaciones',
  },
  // Mandar al cliente el link de pago y bloquear o soltar su cabaña en
  // Aloha (doc 22 §14). Exige además «Comunicaciones».
  {
    clave: 'conversaciones_reservar',
    area: 'conversaciones',
    nombre: 'Reservar y cobrar desde el chat',
    detalle:
      'Desde un chat: reservar la cabaña en Aloha, mandar el link de pago y liberarla. Necesita «Comunicaciones».',
    fabrica: [R, V, A],
    derecho: 'conversaciones',
  },
  // Cómo atiende BelIA en cada canal, conectarlos, quién los ve y los
  // avisos al equipo (doc 22 §14).
  {
    clave: 'conversaciones_canales',
    area: 'conversaciones',
    nombre: 'Configurar canales y avisos',
    detalle:
      'Conectar y desconectar WhatsApp, Messenger e Instagram, elegir cómo atiende Bela en cada uno y los avisos al equipo.',
    fabrica: [A],
    derecho: 'conversaciones',
    reservado: true,
  },
  // Felipe, 24-12-2026: «el entrenar a Belia debe ser un rol exclusivo mío».
  // Las reglas, las respuestas guardadas que ella manda sola y aprobar lo
  // que propone aprender.
  {
    clave: 'belia_ensenar',
    area: 'conversaciones',
    nombre: 'Enseñar a Bela',
    detalle:
      'Escribir las reglas de Bela y sus respuestas guardadas, aprobar lo que propone aprender y ensayar con ella.',
    fabrica: [A],
    derecho: 'conversaciones',
    reservado: true,
  },
  {
    clave: 'clientes',
    area: 'ventas',
    nombre: 'Clientes',
    detalle:
      'Entrar a Clientes: la ficha con su historial, editar y borrar clientes, sus contactos, tipos, documentos y convenio.',
    fabrica: [V, O, A],
    derecho: null,
  },
  {
    clave: 'belia',
    area: 'administracion',
    nombre: 'Bela',
    detalle:
      'Usar la ventanita de chat de Bela dentro de Eventia. No tiene que ver con los chats de los clientes.',
    fabrica: CARGOS,
    derecho: 'asistente',
  },
  // El vendedor entraba sin tenerlo en el menú, por «Ver en calendario» del
  // cotizador; Felipe lo dejó prendido (05-11-2026) y ahora le aparece.
  {
    clave: 'calendario',
    area: 'eventos',
    nombre: 'Calendario',
    detalle: 'Ver el Calendario con los eventos.',
    fabrica: CARGOS,
    derecho: 'calendario',
  },
  {
    clave: 'postventa',
    area: 'eventos',
    nombre: 'Post-Venta',
    detalle:
      'Entrar a Post-Venta: plan de pagos, registrar pagos y reembolsos, comprobantes, documentos, ficha de cocina y marcar el evento realizado.',
    fabrica: [O, A],
    derecho: 'post_venta',
  },
  // La varita «Ordenar pagos» (doc 14 §Ordenar pagos, Felipe 10-12-2026):
  // reordena el plan de un evento con pagos. De fábrica, los mismos que
  // Post-Venta; se apaga aparte.
  {
    clave: 'pagos_ordenar',
    area: 'eventos',
    nombre: 'Ordenar pagos (varita)',
    detalle:
      'Usar la varita que reordena las cuotas de un evento que ya tiene pagos. Necesita «Post-Venta».',
    fabrica: [O, A],
    derecho: 'post_venta',
  },
  {
    clave: 'proveedores',
    area: 'compras',
    nombre: 'Proveedores e inventario',
    detalle:
      'Entrar a Proveedores y a Inventario: proveedores, insumos, mobiliario, recursos, compras y costos.',
    fabrica: [O, A],
    derecho: 'logistica',
  },
  // Facturación (doc 22 §7): las pestañas que hasta el 05-11 decidía el
  // cargo. Desde el 07-11 todo se factura en la sección Facturación (doc 19
  // §9.23; Felipe: *"el recepcionista solamente puede emitir boletas y
  // facturas de cabañas según el tarifario, y los de operación y
  // administrador pueden facturar los eventos que falten facturar"*): las
  // boletas y facturas del tarifario, de recepción hacia arriba sin el
  // vendedor, y «Facturar eventos», de operaciones y el administrador.
  {
    clave: 'boletas',
    area: 'facturacion',
    nombre: 'Boletas y facturas del tarifario',
    detalle:
      'Hacer boletas y facturas con los precios del tarifario, y ver las cabañas por boletear y registrar sus pagos. Lo de recepción pasa por aprobación.',
    fabrica: [R, O, A],
    derecho: 'facturacion',
  },
  {
    clave: 'facturacion_eventos',
    area: 'facturacion',
    nombre: 'Facturar eventos',
    detalle:
      'Ver «Por facturar», cargar las órdenes de compra y emitir las facturas de los eventos.',
    fabrica: [O, A],
    derecho: 'facturacion',
  },
  // Felipe, 02-12-2026 (doc 19 §9.65), después de encontrar la #711 y la
  // #712 de Joker fuera de «Por facturar» sin haberlas facturado: «Ya está
  // facturado» saca un evento de la lista sin emitir nada, así que va
  // reservado al súper administrador (doc 22 §10). «Devolver» sigue con
  // «Facturar eventos».
  {
    clave: 'facturacion_ya_facturado',
    area: 'facturacion',
    nombre: 'Marcar «Ya está facturado»',
    detalle:
      'Sacar un evento de «Por facturar» sin emitir nada, porque se facturó fuera de Eventia.',
    fabrica: [A],
    derecho: 'facturacion',
    reservado: true,
  },
  {
    clave: 'facturacion_documentos',
    area: 'facturacion',
    nombre: 'Documentos y reporte',
    detalle:
      'Ver los documentos emitidos y su reporte, bajar el PDF y el XML, las notas de venta y las facturas recibidas de proveedores.',
    fabrica: [O, A],
    derecho: 'facturacion',
  },
  {
    clave: 'facturacion_notas',
    area: 'facturacion',
    nombre: 'Anular o rebajar',
    detalle:
      'Emitir notas de crédito y de débito para anular o corregir un documento.',
    fabrica: [A],
    derecho: 'facturacion',
  },
  {
    clave: 'facturacion_ajustes',
    area: 'facturacion',
    nombre: 'Tarifario y conexión',
    detalle:
      'Cambiar los precios del tarifario y revisar la conexión con facturacion.cl.',
    fabrica: [A],
    derecho: 'facturacion',
  },
  // La caja de recepción (doc 19 §9.43; Felipe, 09-11: «de fábrica, abrir y
  // cerrar la caja para recepción y el administrador, y los cierres de
  // todos y lo vendido, solo para el administrador»).
  {
    clave: 'caja_recepcion',
    area: 'caja',
    nombre: 'Caja de recepción',
    detalle:
      'Abrir la caja del turno y cerrarla contando la plata, sin ver lo esperado.',
    fabrica: [R, A],
    derecho: 'facturacion',
  },
  {
    clave: 'caja_revision',
    area: 'caja',
    nombre: 'Revisar cierres de caja',
    detalle:
      'Ver cada cierre con lo contado, lo esperado y la diferencia, corregirlo y marcarlo revisado.',
    fabrica: [A],
    derecho: 'facturacion',
  },
  // Felipe, 16-11 (doc 19 §9.55): *"solo el administrador o operaciones,
  // cuando ve la caja, pudiese ingresar movimiento o retiro"*. Recepción
  // deja de anotar retiros. Con este interruptor también se ve la caja
  // abierta (sin lo esperado: eso es de «Revisar cierres de caja»).
  {
    clave: 'caja_movimientos',
    area: 'caja',
    nombre: 'Anotar movimientos de caja',
    detalle: 'Ver la caja abierta y anotar ingresos y retiros de plata.',
    fabrica: [O, A],
    derecho: 'facturacion',
  },
  // Felipe, 17-11 (doc 19 §9.56): *"los ingresos y retiros son solo de
  // operaciones y administración y los gastos de recepción (igual todo esto
  // podría estar en los switch de permisos)"*. Un gasto es plata que sale
  // para pagar algo (un taxi). Con este interruptor también se ve la caja
  // abierta, sin lo esperado.
  {
    clave: 'caja_gastos',
    area: 'caja',
    nombre: 'Anotar gastos de caja',
    detalle:
      'Ver la caja abierta y anotar lo que se paga con esa plata, como un taxi.',
    fabrica: [R, O, A],
    derecho: 'facturacion',
  },
  // Felipe, 09-11: *"lo vendido debería ser otra pestaña que solo lo vea
  // operaciones y administración"*. Desde el 16-11 (doc 19 §9.49) la
  // pestaña es «Pulseras», y la misma clave vale para ver y entregar.
  {
    clave: 'facturacion_vendido',
    area: 'facturacion',
    nombre: 'Pulseras',
    detalle:
      'Entregar pulseras a recepción, ver cuántas quedan y ver lo vendido por producto.',
    fabrica: [O, A],
    derecho: 'facturacion',
  },
  // Felipe, 09-11 (doc 19 §9.45): recepción ya no emite, manda una
  // solicitud; quien tiene este interruptor revisa que nada se boletee dos
  // veces y la emite o la rechaza. De fábrica, operaciones y el
  // administrador.
  {
    clave: 'facturacion_solicitudes',
    area: 'facturacion',
    nombre: 'Aprobar y emitir solicitudes',
    detalle:
      'Revisar las boletas y facturas que pide recepción, y emitirlas o rechazarlas.',
    fabrica: [O, A],
    derecho: 'facturacion',
  },
  {
    clave: 'dashboard',
    area: 'administracion',
    nombre: 'Dashboard',
    detalle:
      'Ver el Dashboard con las ventas, los ingresos y los resultados de la empresa.',
    fabrica: [A],
    derecho: null,
  },
  // Felipe, 30-11-2026: «cuánta gente tengo que conseguir, cuántos
  // proveedores tengo que coordinar». La pestaña de al lado del Dashboard
  // financiero; de fábrica, solo el administrador (como todo el Dashboard).
  // Prendido a otro cargo, el menú le muestra el Dashboard con solo esta
  // pestaña.
  {
    clave: 'dashboard_operativo',
    area: 'administracion',
    nombre: 'Dashboard operativo',
    detalle:
      'Ver lo que falta para los próximos eventos: gente por conseguir, proveedores por coordinar y otros pendientes.',
    fabrica: [A],
    derecho: null,
  },
  {
    clave: 'contabilidad',
    area: 'administracion',
    nombre: 'Contabilidad',
    detalle:
      'Ver el resultado, la caja y el balance de la empresa, mes a mes, con lo que viene, y cargar los libros.',
    fabrica: [A],
    derecho: 'contabilidad',
    // Trae los sueldos por nombre. Felipe, 28-12-2026: «Solo yo».
    reservado: true,
  },
  // Felipe, 01-12-2026 (doc 22 §10): «la idea es que precios y nombres los
  // pueda cambiar solo yo... Camila las recetas» y «mi cuenta debería ser
  // súper admin y esos cambios solo para la cuenta súper admin». El Catálogo
  // se parte en dos: entrar y trabajar las recetas y los costos (`catalogo`,
  // como siempre del administrador), y crear, renombrar, poner precio,
  // ordenar y borrar (`catalogo_productos`, reservado al súper
  // administrador de la empresa cuando lo hay).
  {
    clave: 'catalogo',
    area: 'compras',
    nombre: 'Catálogo: recetas y costos',
    detalle:
      'Entrar al Catálogo y trabajar las recetas y los costos. No cambia nombres ni precios.',
    fabrica: [A],
    derecho: null,
  },
  {
    clave: 'catalogo_productos',
    area: 'compras',
    nombre: 'Catálogo: productos y precios',
    detalle:
      'Crear, renombrar, poner precio, ordenar y borrar productos y servicios del Catálogo.',
    fabrica: [A],
    derecho: null,
    reservado: true,
  },
  {
    clave: 'personal',
    area: 'administracion',
    nombre: 'Personal',
    detalle:
      'Entrar a Personal: fichas, turnos y planificación, propinas, liquidaciones y nómina de pagos.',
    fabrica: [A],
    derecho: 'personal',
  },
  {
    clave: 'marketing',
    area: 'ventas',
    nombre: 'Marketing',
    detalle:
      'Entrar a Marketing: crear campañas de correo, armar las listas y enviarlas.',
    fabrica: [A],
    derecho: 'marketing',
  },
  {
    clave: 'oportunidades',
    area: 'ventas',
    nombre: 'Oportunidades',
    detalle:
      'Entrar a Oportunidades: ver licitaciones y compras ágiles, analizar las bases y armar la postulación.',
    fabrica: [A],
    derecho: 'oportunidades',
  },
  {
    clave: 'encuestas',
    area: 'eventos',
    nombre: 'Encuestas de satisfacción',
    detalle:
      'Ver las respuestas de las encuestas de satisfacción y cambiar sus preguntas.',
    fabrica: [A],
    derecho: 'encuestas',
  },
  // Usuarios vive adentro de Mi empresa, y ahí está también el plan que se
  // paga: los dos van con candado. Si otro cargo tiene que administrar
  // usuarios, se le cambia el cargo a administrador.
  {
    clave: 'mi_empresa',
    area: 'administracion',
    nombre: 'Mi empresa',
    detalle:
      'Cambiar la marca, los correos, el formulario web, la guía de la casa y el plan.',
    fabrica: [A],
    derecho: null,
    fijo: true,
  },
  {
    clave: 'usuarios',
    area: 'administracion',
    nombre: 'Gestión de usuarios y permisos',
    detalle:
      'Crear usuarios, cambiarles el cargo y mover los interruptores de esta tabla.',
    fabrica: [A],
    derecho: null,
    fijo: true,
  },
];

export const definicionDe = (clave: string): DefinicionDePermiso | undefined =>
  CATALOGO_DE_PERMISOS.find((p) => p.clave === clave);

/** Lo que una empresa apartó de fábrica: una fila de `permisos_por_cargo`. */
export type FilaDePermiso = {
  cargo: string;
  permiso: string;
  prendido: boolean;
};

const esDeFabrica = (p: DefinicionDePermiso, cargo: string): boolean =>
  (p.fabrica as readonly string[]).includes(cargo);

/**
 * Los permisos prendidos de un cargo: los de fábrica, con lo que su empresa
 * cambió. Las filas de un permiso fijo o que ya no existe no cuentan. Sin
 * cargo, ninguno.
 */
export function permisosDelCargo(
  cargo: string | null | undefined,
  filas: readonly FilaDePermiso[] = [],
): Permiso[] {
  if (!cargo) return [];
  return CATALOGO_DE_PERMISOS.filter((p) => {
    if (p.fijo) return esDeFabrica(p, cargo);
    const fila = filas.find((f) => f.cargo === cargo && f.permiso === p.clave);
    return fila ? fila.prendido : esDeFabrica(p, cargo);
  }).map((p) => p.clave);
}

/**
 * EL SÚPER ADMINISTRADOR (doc 22 §10, 01-12-2026). Una persona por empresa
 * (`companies.dueno_user_id`, migración 227). Por dentro se llama «dueño»:
 * «super-admin» ya es la Torre de Control (`SUPER_ADMIN_EMAILS`), que es
 * otra cosa. Lo reservado lo tiene solo él; a los demás se les quita de la
 * lista de su cargo. Sin dueño en la empresa no se quita nada: lo de
 * fábrica es lo de siempre.
 */
export function sinLoReservado(
  permisos: readonly Permiso[],
  duenoId: string | null | undefined,
  usuarioId: string | null | undefined,
): Permiso[] {
  if (!duenoId || duenoId === usuarioId) return [...permisos];
  return permisos.filter((clave) => !definicionDe(clave)?.reservado);
}

/** Si esta persona le enseña a BelIA. Sin la lista de la sesión, lo de
 *  fábrica. */
export const ensenaABelia = (u: {
  role: string;
  permisos?: readonly Permiso[];
}): boolean =>
  (u.permisos ?? permisosDelCargo(u.role)).includes('belia_ensenar');

// LOS TIPOS DE CLIENTE QUE TRABAJA CADA CARGO (doc 22 §9; Felipe,
// 05-11-2026: "podría ser un botón que prende y se apaga, porque no puede
// ser una marca sobre otra"). Un interruptor por tipo y por cargo, en la
// misma tabla que los permisos, con la clave `tipo_cliente:<id>` (el id no
// cambia aunque el tipo cambie de nombre). De fábrica, lo de hoy: recepción
// trabaja los tipos particulares (doc 21) y los demás cargos, todos.

export const PREFIJO_DE_TIPO = 'tipo_cliente:';

export const claveDeTipo = (id: number): string => `${PREFIJO_DE_TIPO}${id}`;

/** Un tipo de cliente de la empresa, con su marca de particular (doc 21). */
export type TipoDeCliente = {
  id: number;
  name: string;
  es_particular?: boolean | null;
};

/** ¿El cargo trabaja este tipo de fábrica? */
export const tipoDeFabrica = (
  cargo: string,
  tipo: Pick<TipoDeCliente, 'es_particular'>,
): boolean =>
  cargo === (UserRole.RECEPCION as string) ? !!tipo.es_particular : true;

/** ¿El cargo trabaja este tipo en su empresa? Lo de fábrica, con lo que la
 *  empresa cambió. */
export const tipoPrendido = (
  cargo: string,
  tipo: TipoDeCliente,
  filas: readonly FilaDePermiso[] = [],
): boolean => {
  const fila = filas.find(
    (f) => f.cargo === cargo && f.permiso === claveDeTipo(tipo.id),
  );
  return fila ? fila.prendido : tipoDeFabrica(cargo, tipo);
};

/** ¿La empresa le cambió a este cargo algún tipo? Sin filas de tipos, el
 *  cargo trabaja lo de fábrica. */
export const cambiaronSusTipos = (
  cargo: string,
  filas: readonly FilaDePermiso[] = [],
): boolean =>
  filas.some((f) => f.cargo === cargo && f.permiso.startsWith(PREFIJO_DE_TIPO));

const normalDelTipo = (t: string | null | undefined): string =>
  (t ?? '').trim().toLowerCase();

/** Los tipos que trabaja un cargo (sus nombres, en minúsculas), o `null` si
 *  los trabaja todos: entonces no se filtra nada, como siempre a vendedor,
 *  operaciones y administrador. */
export type TiposQueTrabaja = {
  prendidos: ReadonlySet<string>;
  /** Todos los de la empresa: un cliente con un tipo que no está acá, o sin
   *  tipo, va por `sinTipo`. */
  conocidos: ReadonlySet<string>;
  /** Los clientes sin tipo: como hoy, todos los cargos menos recepción. No
   *  llevan interruptor: en producción hay uno solo (medido el 05-11-2026). */
  sinTipo: boolean;
  /** Con «Cotizaciones con estrella» apagado (doc 22 §16): desde qué monto
   *  no las ve. Sin esto, las ve todas. */
  estrella?: EstrellaApagada;
} | null;

/** ¿Trabaja un cliente de este tipo? Sin mayúsculas ni espacios de
 *  diferencia. */
export const trabajaElTipo = (
  tipos: TiposQueTrabaja,
  tipo: string | null | undefined,
  // La cotización, para mirar también su estrella.
  q?: ParaLaEstrella,
): boolean => {
  if (!tipos) return true;
  if (q && laEscondeLaEstrella(tipos, q)) return false;
  const t = normalDelTipo(tipo);
  if (tipos.prendidos.has(t)) return true;
  return !tipos.conocidos.has(t) && tipos.sinTipo;
};

/** La cuenta de los tipos de un cargo, sin base: los tipos de la empresa y
 *  lo que la empresa apartó de fábrica. Sin cargo, como vendedor para
 *  arriba: no se filtra (lo de siempre). */
export const tiposQueTrabaja = (
  cargo: string | null | undefined,
  tipos: readonly TipoDeCliente[],
  filas: readonly FilaDePermiso[] = [],
): TiposQueTrabaja => {
  const sinTipo = cargo !== UserRole.RECEPCION;
  const prendidos = cargo
    ? tipos.filter((t) => tipoPrendido(cargo, t, filas))
    : tipos;
  if (sinTipo && prendidos.length === tipos.length) return null;
  return {
    prendidos: new Set(prendidos.map((t) => normalDelTipo(t.name))),
    conocidos: new Set(tipos.map((t) => normalDelTipo(t.name))),
    sinTipo,
  };
};

// ---- Quién ve cada canal de Conversaciones (doc 28 §14) ----

export const claveDeCanal = (id: number): string => `canal:${id}`;

/** Un canal conectado. `solo_para`: quien lo conectó, mientras no lo abran. */
export type CanalConPersonas = {
  id: number;
  solo_para?: string[] | null;
  /** El buzón de una persona (doc 28 §78): lo ve ella y nadie más, tampoco
   *  el súper administrador, y no se abre. */
  personal?: boolean;
};

/** ¿El cargo ve este canal? De fábrica, todos lo ven. */
export const canalPrendido = (
  cargo: string,
  canalId: number,
  filas: readonly FilaDePermiso[] = [],
): boolean =>
  filas.find((f) => f.cargo === cargo && f.permiso === claveDeCanal(canalId))
    ?.prendido ?? true;

/** ¿Lo ve esta persona? Sin abrir: solo quien lo conectó. Si no, lo que diga
 *  su cargo. */
export const veElCanal = (
  quien: { id: string; role: string },
  canal: CanalConPersonas,
  filas: readonly FilaDePermiso[] = [],
): boolean =>
  canal.solo_para
    ? canal.solo_para.includes(quien.id)
    : canalPrendido(quien.role, canal.id, filas);

/** Lo que marca una puerta: su `@Roles` de siempre y sus permisos. */
export type MarcasDeLaPuerta = {
  roles?: readonly string[];
  /** `@Permiso`: la puerta es de esas secciones. */
  permiso?: readonly Permiso[];
  /** `@DentroDe`: una acción fina dentro de esas secciones. */
  dentroDe?: readonly Permiso[];
  /** `@Exige`: además, todas esas secciones prendidas. */
  exige?: readonly Permiso[];
};

/**
 * LA CUENTA DEL GUARDIÁN (doc 22 §4.2):
 *
 *   permitido = prendidos(@Permiso) ∪ (@Roles ∩ prendidos(@DentroDe))
 *
 * - `@Permiso`: se abre a todo cargo que tenga prendida alguna de esas
 *   secciones, aunque su `@Roles` no lo nombre (así prender Post-Venta a un
 *   vendedor le abre los pagos como a operaciones).
 * - `@DentroDe`: exige su `@Roles` de hoy Y alguna sección prendida (así
 *   apagar Post-Venta cierra «Volver a pendiente», pero prenderla no se la
 *   abre a quien hoy no la tiene: las acciones finas son de la tanda 2).
 * - Una puerta sin ninguno de los dos queda como hoy, solo con su `@Roles`.
 * - `@Exige` va encima de todo lo anterior: si falta prendida una sola de
 *   esas secciones, la puerta no se abre (la varita exige Post-Venta).
 */
export function pasa(
  cargo: string | null | undefined,
  prendidos: readonly Permiso[],
  marcas: MarcasDeLaPuerta,
): boolean {
  if (!cargo) return false;
  const { roles, permiso, dentroDe, exige } = marcas;
  if (exige?.some((p) => !prendidos.includes(p))) return false;
  const porCargo = !roles?.length || roles.includes(cargo);
  const alguna = (lista?: readonly Permiso[]) =>
    !!lista?.some((p) => prendidos.includes(p));
  if (!permiso?.length && !dentroDe?.length) return porCargo;
  return alguna(permiso) || (porCargo && alguna(dentroDe));
}

/** Los cargos que pasan una puerta con todo de fábrica, en el orden de
 *  `CARGOS`. Es lo que la matriz de cargos compara con lo acordado. */
export const cargosDeFabrica = (marcas: MarcasDeLaPuerta): UserRole[] =>
  CARGOS.filter((c) => pasa(c, permisosDelCargo(c), marcas));

export const MENSAJE_SIN_PERMISO =
  'Tu cargo no tiene permiso para esta función.';

/**
 * El 403 de un permiso apagado. Cuerpo fijo, como `SIN_DERECHO`: la app lo
 * reconoce por `codigo` y vuelve a pedir el perfil para que el menú se
 * ponga al día. Lleva también `message`, que es lo que leen los avisos de
 * error de siempre.
 */
export const sinPermiso = (mensaje = MENSAJE_SIN_PERMISO): ForbiddenException =>
  new ForbiddenException({
    statusCode: 403,
    codigo: 'SIN_PERMISO',
    message: mensaje,
    mensaje,
  });
