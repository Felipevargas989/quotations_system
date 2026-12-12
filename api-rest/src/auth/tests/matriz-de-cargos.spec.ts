import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import 'reflect-metadata';
import { AsistenteController } from 'src/asistente/asistente.controller';
import { ClientContactsController } from 'src/clients/client-contacts.controller';
import { ClientsController } from 'src/clients/clients.controller';
import { ConsultasController } from 'src/consultas/consultas.controller';
import { EventTypesController } from 'src/consultas/event-types.controller';
import { CustomerSatisfactionSurveyController } from 'src/customer_satisfaction_survey/controller';
import { MovilController } from 'src/movil/movil.controller';
import { OportunidadesController } from 'src/oportunidades/oportunidades.controller';
import { PaymentsController } from 'src/payments/payments.controller';
import { PeopleController } from 'src/people/people.controller';
import { TurnosController } from 'src/people/turnos/turnos.controller';
import { PortalReceiptsController } from 'src/quotations/portal-receipts.controller';
import { QuotationsController } from 'src/quotations/quotations.controller';
import { ServiceGroupCollectionsController } from 'src/service-group-collections/service-group-collections.controller';
import { ServiceGroupsController } from 'src/service-groups/service-groups.controller';
import { ServicesController } from 'src/services/services.controller';
import { StorageController } from 'src/storage/storage.controller';
import { UsersController } from 'src/users/users.controller';
import { DENTRO_DE_KEY, EXIGE_KEY, PERMISO_KEY } from '../permiso.decorator';
import { cargosDeFabrica, type Permiso } from '../permisos';
import { IS_PUBLIC_KEY } from '../public.decorator';
import {
  ADMIN_ONLY,
  OPERATIONS_AND_UP,
  RECEPTION_AND_UP,
  ROLES_KEY,
  SALES_AND_UP,
} from '../roles.decorator';

/**
 * LA MATRIZ DE CARGOS DEL MOTOR (14-09-2026, paso 2 del roadmap de venta).
 *
 * Antes, 113 rutas del motor solo pedían estar logueado y confiaban en que
 * la pantalla escondiera lo que no correspondía. Esta prueba lee los
 * decoradores reales de cada controlador y verifica dos cosas: que las
 * rutas decididas con Felipe tengan exactamente el cargo acordado, y que
 * en estos controladores no quede NINGUNA ruta sin cargo, salvo las que se
 * dejan a propósito solo con sesión (ver `soloSesion`).
 *
 * Desde los permisos por cargo (doc 22, 05-11-2026), el cargo de una ruta
 * con `@Permiso` o `@DentroDe` es el que da su cuenta con todo de fábrica.
 * Los valores acordados no cambiaron: lo de fábrica es lo de hoy.
 */
type Clase = abstract new (...args: never[]) => unknown;
const verbo = (m: number) => RequestMethod[m];
const rutasDe = (cls: Clase) => {
  const proto = cls.prototype as Record<string, unknown>;
  const rutas: { clave: string; roles?: string[]; publica: boolean }[] = [];
  for (const nombre of Object.getOwnPropertyNames(proto)) {
    const h = proto[nombre];
    if (typeof h !== 'function' || nombre === 'constructor') continue;
    const path = Reflect.getMetadata(PATH_METADATA, h) as string | undefined;
    if (path === undefined) continue;
    const metodo = Reflect.getMetadata(METHOD_METADATA, h) as number;
    const lee = <T>(k: string) =>
      (Reflect.getMetadata(k, h) as T | undefined) ??
      (Reflect.getMetadata(k, cls) as T | undefined);
    const deRoles = lee<string[]>(ROLES_KEY);
    const permiso = lee<Permiso[]>(PERMISO_KEY);
    const dentroDe = lee<Permiso[]>(DENTRO_DE_KEY);
    const exige = lee<Permiso[]>(EXIGE_KEY);
    const roles =
      permiso?.length || dentroDe?.length
        ? cargosDeFabrica({ roles: deRoles, permiso, dentroDe, exige })
        : deRoles;
    const publica = Boolean(
      Reflect.getMetadata(IS_PUBLIC_KEY, h) ??
        Reflect.getMetadata(IS_PUBLIC_KEY, cls),
    );
    const p = path === '/' ? '' : path;
    rutas.push({ clave: `${verbo(metodo)} ${p}`, roles, publica });
  }
  return rutas;
};
const R = RECEPTION_AND_UP,
  S = SALES_AND_UP,
  O = OPERATIONS_AND_UP,
  A = ADMIN_ONLY;

const esperado: [Clase, Record<string, string[]>][] = [
  [
    QuotationsController,
    {
      'POST ': R,
      'GET ': R,
      'GET check-conflicts': R,
      // Desde el doc 21 (04-11-2026), recepción también cotiza a los
      // particulares: enviar, «✨ Crear con IA», el seguimiento, el aviso de
      // cierre y «Sí, puede seguir» le abren, y la ruta revisa que la
      // cotización sea de un particular (`AlcanceDeRecepcion`).
      'POST :id/enviar-correo': R,
      'POST :id/generar': R,
      // «✉ Generar seguimiento» (doc 18, 17-10-2026).
      'GET seguimiento/pendientes': R,
      'POST :id/seguimiento': R,
      // Y la revisión de si el borrador ya salió (doc 18 §9).
      'POST seguimiento/revisar': R,
      // El aviso de cierre al rechazar (04-11-2026).
      'GET :id/aviso-de-cierre': R,
      'POST :id/aviso-de-cierre': R,
      // Choques de fecha (mapa 02 §5.6): la lista la ve el tablero.
      'GET choques/pendientes': R,
      'POST :id/choques/:aceptadaId': R,
      // La cosecha la corrige quien tiene el Dashboard (doc 22 §4.3,
      // 06-11-2026; antes, vendedor y arriba sin pantalla que la usara).
      'POST :id/cosecha': A,
      'PATCH :id': R,
      'DELETE :id': R,
    },
  ],
  [
    ConsultasController,
    {
      'GET ': R,
      'GET config': R,
      'PUT config/:eventType': A,
      'POST :id/convertir': R,
      'POST :id/descartar': R,
    },
  ],
  [
    EventTypesController,
    { 'GET ': R, 'POST ': A, 'PATCH :id': A, 'DELETE :id': A },
  ],
  [
    ClientsController,
    {
      'GET types': R,
      'POST types': S,
      'DELETE types/:id': S,
      'PATCH types/reorder': S,
      // El aviso de cliente parecido mientras se escribe (16-10-2026):
      // el mismo cargo que crear un cliente.
      'POST coincidencias': R,
      'POST ': R,
      'GET ': R,
      // La ficha 360 la lee solo la pantalla de Clientes (doc 22 §4.3,
      // 06-11-2026; recepción no la ve desde el 03-10).
      'GET :id/summary': S,
      'PATCH :id': S,
      'DELETE :id': S,
    },
  ],
  [
    ClientContactsController,
    {
      'GET ': R,
      'POST ': R,
      'PATCH :id': S,
      'DELETE :id': S,
      'POST :id/primary': S,
    },
  ],
  [PaymentsController, { 'GET ': R, 'GET transactions': O }],
  [PortalReceiptsController, { 'GET ': O }],
  // Leer el catálogo, también recepción (doc 21, 04-11-2026): cotiza a los
  // particulares desde el cotizador. Cambiarlo, no.
  [
    ServicesController,
    { 'GET ': R, 'GET used-codes': A, 'GET fixed-sections': R },
  ],
  [
    ServiceGroupsController,
    { 'GET ': R, 'GET grupos': R, 'POST ': S, 'DELETE :id': S },
  ],
  [
    ServiceGroupCollectionsController,
    { 'GET ': R, 'GET grupos': R, 'POST ': S },
  ],
  [
    // El link para confirmar turnos (doc 10 §27).
    TurnosController,
    {
      'GET ': A,
      'POST enlaces': A,
      'POST enlaces/:persona/enviado': A,
    },
  ],
  [
    PeopleController,
    {
      'GET staff': O,
      'POST staff': O,
      'PATCH staff/:id': O,
      'DELETE staff/:id': O,
      'GET sheets': O,
      'GET ': A,
      'GET payrolls': A,
      'GET costo-personal': A,
    },
  ],
  [
    StorageController,
    { 'POST upload': R, 'GET signed-url': R, 'POST delete': O },
  ],
  // El personaje y el color (migración 167): cualquier cargo ve los de su
  // empresa y cambia solo los suyos.
  [UsersController, { 'GET ': A, 'GET apariencias': R, 'PATCH apariencia': R }],
  [CustomerSatisfactionSurveyController, { 'GET answers': A }],
  [
    MovilController,
    { 'GET push/clave-publica': O, 'POST cocina/:quotationId/marcas': O },
  ],
  [
    OportunidadesController,
    {
      'GET ': A,
      'GET config': A,
      'PATCH config': A,
      'POST radar': A,
      'GET radar/corridas': A,
      'GET mias': A,
      'GET calendario': A,
      'GET competidores': A,
      'GET competidores/:rut': A,
      'GET oferente': A,
      'PATCH oferente': A,
      'POST oferente/firma': A,
      'DELETE oferente/firma': A,
      'POST oferente/documentos': A,
      'PATCH oferente/documentos/:documentoId/no-usar': A,
      'DELETE oferente/documentos/:documentoId': A,
      // «Lo que Eventia sabe de tu empresa» (decisión 119, parte 3).
      'GET oferente/lo-que-sabemos': A,
      'PATCH oferente/lo-que-sabemos/:respuestaId': A,
      'DELETE oferente/lo-que-sabemos/:respuestaId': A,
      'GET :id': A,
      'PATCH :id': A,
      'GET :id/adjuntos': A,
      'POST :id/adjuntos': A,
      'DELETE :id/adjuntos/:adjuntoId': A,
      'GET :id/analisis': A,
      'POST :id/analisis': A,
      'GET :id/validacion': A,
      'POST :id/validacion': A,
      'GET :id/generaciones': A,
      'POST :id/generaciones/anexos': A,
      'POST :id/generaciones/firma': A,
      'POST :id/generaciones/propuesta': A,
    },
  ],
  // BelIA (doc 20, 03-11-2026): "lo usa administración y vendedores" y,
  // desde el 04-11 (§13), también recepción: "para que también pueda la
  // recepcionista trabajar con Belia". Lo que ve cada cargo lo deciden sus
  // herramientas (a recepción, sin plata).
  [
    AsistenteController,
    {
      'POST mensajes': R,
      // La misma pregunta, con la respuesta en vivo (doc 20 §9).
      'POST mensajes/en-vivo': R,
      'GET estado': R,
      // La conversación de quien escribe (§13, migración 182): siempre la
      // de la sesión.
      'GET conversacion': R,
      'PUT conversacion': R,
      'DELETE conversacion': R,
      // Fase 2: el «Sí, aplicar», el «No» y el «Deshacer» de la tarjeta.
      // Las aceptadas, solo administración y operaciones, y recepción solo
      // sus requerimientos nuevos: lo revisa PropuestasService.
      'POST propuestas/:id/aplicar': R,
      'POST propuestas/:id/descartar': R,
      'POST propuestas/:id/deshacer': R,
    },
  ],
];

// Solo sesión a propósito: el propio perfil, la propia clave y la propia
// empresa (verificadas contra la sesión dentro del controller).
const soloSesion = new Set(['GET :id', 'PATCH password']);

describe('La matriz de cargos del motor', () => {
  for (const [cls, mapa] of esperado) {
    describe(cls.name, () => {
      const rutas = rutasDe(cls);
      for (const [clave, roles] of Object.entries(mapa)) {
        it(`${clave} → ${roles.join('/')}`, () => {
          const r = rutas.find((x) => x.clave === clave);
          expect(r).toBeDefined();
          expect(r?.roles).toEqual(roles);
        });
      }
      it('ninguna ruta queda solo con sesión', () => {
        const sueltas = rutas
          .filter((r) => !r.publica && !r.roles)
          .map((r) => r.clave)
          .filter((c) => !(cls === UsersController && soloSesion.has(c)));
        expect(sueltas).toEqual([]);
      });
    });
  }
});
