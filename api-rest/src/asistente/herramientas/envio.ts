import { SALES_AND_UP } from 'src/auth/roles.decorator';
import { textoDeNoLoTrabaja } from 'src/clients/alcance-de-recepcion';
import { RequestType } from 'src/quotations/constants/constants';
import { TOPE_DE_ENVIOS } from '../propuestas/envio-desde-el-chat';
import { laVeElCargo } from './buscar-cotizaciones';
import { entero, ErrorDeHerramienta, texto, type Herramienta } from './comun';
import { mostrar } from './proponer';
import { loTrabaja, tiposPara } from './recepcion';

// «ENVÍA LAS SOLICITADAS» (doc 20 §19; Felipe, 27-11-2026). La única
// herramienta que termina en un correo al cliente, y aun así no envía: deja
// cada correo listo en contacto@ y una tarjeta con el texto completo. Sale
// recién con el «Sí, enviar» de la persona.

export const proponerEnvioDeCotizaciones: Herramienta = {
  nombre: 'proponer_envio_de_cotizaciones',
  descripcion:
    'Prepara el envío por correo de las cotizaciones en Solicitada (no los requerimientos): por ' +
    'cada una, la IA de Eventia lee el hilo del cliente en contacto@, escribe el correo con la ' +
    'estructura de la casa y la tabla de valores, y lo deja listo en ese hilo con la firma de ' +
    `contacto@. Sin \`numeros\`, todas las que la persona ve (hasta ${TOPE_DE_ENVIOS} por pedido, por ` +
    'fecha del evento). Tarda cerca de un minuto por cada cinco. NO envía nada: la persona ve una ' +
    'tarjeta por cotización con lo que le dirá a cada cliente y aprueba con «Sí, enviar» (o ' +
    '«Enviar todas»). Úsala cuando la persona pida enviar las solicitadas o enviar cotizaciones ' +
    'por correo.',
  esquema: {
    type: 'object',
    properties: {
      numeros: {
        type: 'array',
        items: { type: 'integer' },
        description:
          'Solo estas (los N°). Sin esto, todas las solicitadas que la persona ve.',
      },
    },
  },
  cargos: SALES_AND_UP,
  dentroDe: ['cotizaciones'],
  derecho: 'seguimiento_con_ia',
  async ejecutar(entrada, ctx) {
    if (!ctx.envios) {
      throw new ErrorDeHerramienta(
        'El envío con BelIA no está disponible en este motor.',
      );
    }
    const numeros = Array.isArray(entrada.numeros)
      ? entrada.numeros
          .map((x) => entero(x, 1, 100_000_000))
          .filter((x): x is number => x !== undefined)
          .slice(0, 50)
      : undefined;
    const tipos = await tiposPara(ctx);
    const r = await ctx.envios.proponer(
      ctx.usuario,
      (q) =>
        laVeElCargo(tipos, {
          request_type: RequestType.COTIZACION,
          clients: q.clients,
        }),
      numeros,
    );
    r.tarjetas.forEach((t) => mostrar(ctx, t));
    // La revisión antes del envío (doc 13): las frenadas tienen tarjeta
    // (roja, con «Revisado, sale igual»), pero no correo.
    const listas = r.tarjetas.filter((t) => !t.frenada);
    const frenadas = r.tarjetas.filter((t) => t.frenada);
    return {
      listas: listas.map((t) => ({
        numero: t.numero,
        cliente: t.cliente,
        para: t.envio?.para,
        lo_que_le_dice: t.resumen,
        avisos_de_la_revision: t.avisos.filter((a) =>
          a.startsWith('Revisión:'),
        ),
      })),
      frenadas_por_la_revision: frenadas.map((t) => ({
        numero: t.numero,
        cliente: t.cliente,
        lo_grave: t.frenada?.graves,
      })),
      no_preparadas: r.saltadas.map((s) => ({
        numero: s.numero,
        cliente: s.cliente,
        por_que: s.motivo,
      })),
      fallaron: r.fallas,
      quedan_sin_preparar: r.quedan,
      importante:
        'NADA se ha enviado todavía. La persona ve una tarjeta por cotización con el correo completo y aprueba con «Sí, enviar» o con «Enviar todas». Dile cuántas quedaron listas, cuáles no y por qué (en una línea cada una), y que revise y apruebe en las tarjetas. Las frenadas por la revisión tienen tarjeta roja con lo grave: se corrigen en el cotizador y se piden de nuevo, o la persona marca «Revisado, sale igual» con el motivo; «Enviar todas» no las incluye. Si quedan sin preparar, que te lo pida de nuevo después de enviar estas.',
    };
  },
};

/** «Envía los seguimientos» (doc 20 §20; Felipe, 28-11-2026: «Sí,
 *  prepáralo» y «siempre desde contacto@»). Igual que la de arriba, con el
 *  correo de seguimiento de «✉ Generar seguimiento»: prepara, muestra y
 *  sale recién con el «Sí, enviar». */
export const proponerEnvioDeSeguimientos: Herramienta = {
  nombre: 'proponer_envio_de_seguimientos',
  descripcion:
    'Prepara el envío por correo de los seguimientos de cotizaciones enviadas o en negociación: ' +
    'por cada una, la IA de Eventia busca el hilo del cliente en los buzones de la casa, escribe el ' +
    'seguimiento con las reglas de la casa y lo deja listo en ese buzón, con su firma (sin hilo, ' +
    'correo nuevo desde contacto@). Si el hilo está en un buzón personal (felipe@, camila@), con el ' +
    '«Sí» NO se envía: queda como borrador ahí para su dueño. Sin `numeros`, todas las que «Requieren ' +
    `seguimiento» y la persona ve (hasta ${TOPE_DE_ENVIOS} por pedido, las más urgentes primero); las ` +
    'que tienen el próximo contacto por llamada o WhatsApp no se preparan y vuelven con su porqué. ' +
    'Con `numeros`, esas, aunque su próximo contacto no haya vencido. Tarda cerca de un minuto por ' +
    'cada cinco. NO envía nada: la persona ve una tarjeta por cotización con el correo completo y ' +
    'aprueba con «Sí, enviar» (o «Enviar todas»). Úsala cuando la persona pida ENVIAR los ' +
    'seguimientos; si solo quiere el borrador en Outlook para revisarlo allá, es proponer_seguimiento.',
  esquema: {
    type: 'object',
    properties: {
      numeros: {
        type: 'array',
        items: { type: 'integer' },
        description:
          'Solo estas (los N°). Sin esto, todas las que requieren seguimiento y la persona ve.',
      },
    },
  },
  cargos: SALES_AND_UP,
  dentroDe: ['cotizaciones'],
  derecho: 'seguimiento_con_ia',
  async ejecutar(entrada, ctx) {
    if (!ctx.envios) {
      throw new ErrorDeHerramienta(
        'El envío con BelIA no está disponible en este motor.',
      );
    }
    const numeros = Array.isArray(entrada.numeros)
      ? entrada.numeros
          .map((x) => entero(x, 1, 100_000_000))
          .filter((x): x is number => x !== undefined)
          .slice(0, 50)
      : undefined;
    const tipos = await tiposPara(ctx);
    const r = await ctx.envios.proponer(
      ctx.usuario,
      (q) =>
        laVeElCargo(tipos, {
          request_type: RequestType.COTIZACION,
          clients: q.clients,
        }),
      numeros,
      'seguimiento',
    );
    r.tarjetas.forEach((t) => mostrar(ctx, t));
    return {
      listos: r.tarjetas.map((t) => ({
        numero: t.numero,
        cliente: t.cliente,
        para: t.envio?.para,
        lo_que_le_dice: t.resumen,
      })),
      no_preparados: r.saltadas.map((s) => ({
        numero: s.numero,
        cliente: s.cliente,
        por_que: s.motivo,
      })),
      fallaron: r.fallas,
      quedan_sin_preparar: r.quedan,
      importante:
        'NADA se ha enviado todavía. La persona ve una tarjeta por cotización con el seguimiento completo y aprueba con «Sí, enviar» o con «Enviar todas». Dile cuántos quedaron listos, cuáles no y por qué (en una línea cada uno: las de llamada o WhatsApp, que las haga por ese medio), y que revise y apruebe en las tarjetas. Si quedan sin preparar, que te lo pida de nuevo después de enviar estos.',
    };
  },
};

/** «Mándale las facturas a Santo Tomás», «escríbele que… y envíalo» (doc 20
 *  §22; Felipe, 01-12-2026: «que BelIA sea capaz de enviar ese correo, una
 *  vez que yo le confirme y ponga enviar, o enviar todos»). Un correo a
 *  pedido, de cualquier estado, con las facturas vigentes adjuntas si se
 *  piden: prepara, muestra y sale recién con el «Sí, enviar». */
export const proponerEnvioDeRespuesta: Herramienta = {
  nombre: 'proponer_envio_de_respuesta',
  descripcion:
    'Prepara el ENVÍO de un correo al cliente de una cotización o evento, en cualquier estado, ' +
    'con lo que la persona quiere decirle (`instruccion`): la IA de Eventia lo escribe con las ' +
    'reglas de la casa, en el hilo de la cotización del buzón de la casa donde esté, con su firma (sin ' +
    'hilo, correo nuevo desde contacto@). Si el hilo está en un buzón personal (felipe@, camila@), con ' +
    'el «Sí» NO se envía: queda como borrador ahí para su dueño. Con `adjuntar_facturas`, nombra las facturas vigentes del evento por su N° y ' +
    'monto y lleva sus PDF adjuntos (solo si el cargo de la persona ve la facturación; mira antes ' +
    'facturas_del_evento). Una cotización por llamada: para varias, llámala una vez por cada una ' +
    'en la misma vuelta. Tarda cerca de medio minuto. NO envía nada: la persona ve una tarjeta con ' +
    'el correo completo y aprueba con «Sí, enviar» (o «Enviar todas»). Úsala cuando la persona ' +
    'pida ENVIAR o mandar un correo o las facturas; si solo quiere el borrador para revisarlo en ' +
    'Outlook, es proponer_seguimiento. Sin `numero`, la cotización abierta.',
  esquema: {
    type: 'object',
    properties: {
      numero: { type: 'integer', description: 'El N° de la cotización.' },
      instruccion: {
        type: 'string',
        description:
          'Lo que la persona quiere decirle al cliente, en sus palabras.',
      },
      adjuntar_facturas: {
        type: 'boolean',
        description:
          'El correo lleva adjunto el PDF de las facturas vigentes del evento.',
      },
      en_el_hilo: {
        type: 'boolean',
        description:
          'SOLO si la persona dijo expresamente que vaya «en el hilo» (de correos, de la conversación con el cliente). ' +
          'Si no hay hilo de la cotización, va en el último hilo con ese cliente, de cualquier asunto, y la tarjeta lo muestra. ' +
          'Si no lo dijo, no lo pongas.',
      },
    },
    required: ['instruccion'],
  },
  cargos: SALES_AND_UP,
  dentroDe: ['cotizaciones'],
  derecho: 'seguimiento_con_ia',
  async ejecutar(entrada, ctx) {
    if (!ctx.envios) {
      throw new ErrorDeHerramienta(
        'El envío con BelIA no está disponible en este motor.',
      );
    }
    const instruccion = texto(entrada.instruccion, 1500);
    if (!instruccion) {
      throw new ErrorDeHerramienta(
        'Falta `instruccion`: lo que la persona quiere decirle al cliente.',
      );
    }
    const numero = entero(entrada.numero, 1, 100_000_000);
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
    // Solo a clientes de los tipos que su cargo trabaja (doc 22 §9).
    if (loTrabaja(await tiposPara(ctx), q.clients?.client_type) === false) {
      throw new ErrorDeHerramienta(textoDeNoLoTrabaja(q.clients?.client_type));
    }
    const r = await ctx.envios.proponerRespuesta(
      ctx.usuario,
      { id: q.id },
      instruccion,
      entrada.adjuntar_facturas === true,
      entrada.en_el_hilo === true,
    );
    if ('motivo' in r) {
      return { no_preparado: { numero: r.numero, por_que: r.motivo } };
    }
    mostrar(ctx, r);
    return {
      listo: {
        numero: r.numero,
        cliente: r.cliente,
        para: r.envio?.para,
        lo_que_le_dice: r.resumen,
        adjuntos: r.envio?.adjuntos,
        desde: r.envio?.desde,
        asunto: r.envio?.asunto,
        en_hilo: r.envio?.en_hilo,
        avisos: r.avisos,
      },
      importante:
        'NADA se ha enviado todavía. La persona ve una tarjeta con el correo completo y lo que lleva adjunto, y aprueba con «Sí, enviar» (o «Enviar todas» si hay varias). Dile en una o dos líneas qué quedó listo y que lo revise y apruebe en la tarjeta.',
    };
  },
};
