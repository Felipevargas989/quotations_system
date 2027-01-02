import { tieneDerecho } from 'src/auth/derechos';
import { pasa, permisosDelCargo, type Permiso } from 'src/auth/permisos';
import { OPERATIONS_AND_UP } from 'src/auth/roles.decorator';
import { textoDeNoLoTrabaja } from 'src/clients/alcance-de-recepcion';
import {
  facturasVigentes,
  type LoFacturadoDelEvento,
} from 'src/facturacion/facturas/facturas-del-evento.service';
import type { User } from 'src/users/entities/user.entity';
import {
  ErrorDeHerramienta,
  conDia,
  diaDelEvento,
  enlaceDe,
  entero,
  estadoDe,
  pesos,
  type Herramienta,
} from './comun';
import { loTrabaja, tiposPara } from './recepcion';

// «¿Qué facturas tiene el evento 481?» (doc 20 §21; Felipe, 01-12-2026:
// pidió un correo para Santo Tomás con sus facturas y BelIA no las veía).
// Lo mismo que muestran «Facturar eventos» y la lista de Documentos de la
// sección Facturación: de operaciones para arriba, con uno de esos dos
// interruptores (doc 22 §7) y el derecho `facturacion` del plan. Solo
// lectura: emitir, anular o rebajar nunca es de BelIA.

const PERMISOS: readonly Permiso[] = [
  'facturacion_eventos',
  'facturacion_documentos',
];

/** La misma puerta, para quien pide adjuntarlas a un correo: se revisa al
 *  proponer y de nuevo en el «Sí» (`seguimiento-desde-el-chat.ts`). */
export const puedeVerFacturas = (usuario: User): boolean =>
  pasa(usuario.role, usuario.permisos ?? permisosDelCargo(usuario.role), {
    roles: OPERATIONS_AND_UP,
    permiso: PERMISOS,
  }) && tieneDerecho(usuario.derechos, 'facturacion');

const DE_PRUEBA: Partial<Record<LoFacturadoDelEvento['ambiente'], string>> = {
  simulado:
    'Documentos de ENSAYO (este motor no emite de verdad): no valen ante el SII.',
  prueba:
    'Documentos de ENSAYO (simulados o del ambiente de prueba de facturacion.cl): no valen ante el SII.',
};

/** Lo facturado como lo lee la persona. Exportada para probarla. */
export const resumenDeFacturas = (lo: LoFacturadoDelEvento, total: number) => {
  const vigentes = facturasVigentes(lo.documentos);
  return {
    aviso: DE_PRUEBA[lo.ambiente],
    total_del_evento: pesos(total),
    facturado: pesos(lo.facturado),
    por_facturar: pesos(Math.max(0, total - lo.facturado)),
    sin_documentos: lo.documentos.length === 0 ? true : undefined,
    documentos: lo.documentos.map((d) => ({
      documento: `${d.nombre} N° ${d.folio ?? 's/n'}`,
      fecha: conDia(d.fecha),
      total: pesos(d.total),
      estado: d.por_confirmar ? `${d.estado}, por confirmar` : d.estado,
      detalle: d.detalle ?? undefined,
      que_hace: d.que_hace ?? undefined,
      oc: d.oc ?? undefined,
      tiene_pdf: d.pdf_path ? true : undefined,
    })),
    facturas_vigentes: vigentes.map((d) => d.folio),
  };
};

export const facturasDelEvento: Herramienta = {
  nombre: 'facturas_del_evento',
  descripcion:
    'Los documentos tributarios de un evento, como los muestra la sección Facturación: cada ' +
    'factura, boleta y nota de crédito o de débito con su N° (folio), fecha, total, la orden de ' +
    'compra si tiene, y su estado (vigente, rebajada, o anulada y por cuál nota de crédito), más ' +
    'lo facturado y lo que queda por facturar. Para «¿qué facturas tiene el evento N?» y antes de ' +
    'escribirle a un cliente sobre sus facturas. Sin `numero`, la cotización que la persona tiene ' +
    'abierta. Solo lee: no emite ni anula.',
  esquema: {
    type: 'object',
    properties: {
      numero: { type: 'integer', description: 'El N° de la cotización.' },
    },
  },
  cargos: OPERATIONS_AND_UP,
  permiso: PERMISOS,
  derecho: 'facturacion',
  async ejecutar(entrada, ctx) {
    if (!ctx.facturas || !puedeVerFacturas(ctx.usuario)) {
      throw new ErrorDeHerramienta(
        ctx.facturas
          ? 'Su cargo no tiene permiso para ver la facturación.'
          : 'La facturación no está disponible en este motor.',
      );
    }
    const numero = entero(entrada.numero, 1, 10_000_000);
    const empresa = ctx.usuario.company_id;
    const q = numero
      ? await ctx.repositorio.cotizacionPorNumero(empresa, numero)
      : ctx.cotizacionAbierta
        ? await ctx.repositorio.cotizacionVista(empresa, ctx.cotizacionAbierta)
        : null;
    if (!q) {
      throw new ErrorDeHerramienta(
        numero
          ? `No hay ninguna cotización N° ${numero} en esta empresa.`
          : 'Falta el N°: la persona no tiene ninguna cotización abierta.',
      );
    }
    // Con un tipo de cliente apagado (doc 22 §9), lo de sus eventos no se ve.
    const trabaja = loTrabaja(await tiposPara(ctx), q.clients?.client_type, q);
    if (trabaja === false) {
      throw new ErrorDeHerramienta(textoDeNoLoTrabaja(q.clients?.client_type));
    }
    const lo = await ctx.facturas.delEvento(empresa, q.id);
    return {
      ...(trabaja ? { trabaja: true as const } : {}),
      numero: q.quotation_number,
      enlace: enlaceDe(q, ctx.usuario.role),
      cliente: q.clients?.name ?? null,
      estado_del_evento: estadoDe(q.quotation_status),
      evento: conDia(diaDelEvento(q.event_date)),
      ...resumenDeFacturas(lo, Number(q.total_amount) || 0),
    };
  },
};
