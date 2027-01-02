import { Injectable, NotFoundException } from '@nestjs/common';
import { laEscondeLaEstrella } from 'src/auth/estrella';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import type { User } from 'src/users/entities/user.entity';
import { ConexionConFacturacionCl } from '../facturas/conexion';
import { DocumentosTributariosRepository } from '../facturas/documentos-tributarios.repository';
import { armarCuenta } from './cuenta';
import { CuentaDelClienteRepository } from './cuenta-del-cliente.repository';

/** La cuenta del cliente (doc 19 §9.97): lo que debe, con y sin factura, y
 *  sus facturas. Solo lee. */
@Injectable()
export class CuentaDelClienteService {
  constructor(
    private readonly repo: CuentaDelClienteRepository,
    private readonly documentos: DocumentosTributariosRepository,
    private readonly conexion: ConexionConFacturacionCl,
    private readonly alcance: AlcanceDeRecepcion,
  ) {}

  /** Nulo si el cargo no ve los montos de este tipo de cliente, como en el
   *  resumen de la ficha. */
  async de(clientId: string, user: User) {
    const companyId = user.company_id;
    const cliente = await this.repo.cliente(clientId, companyId);
    if (!cliente) throw new NotFoundException('Ese cliente no existe');
    if (!(await this.alcance.veLosMontos(user, cliente.client_type)))
      return { cuenta: null };

    const [todas, tipos] = await Promise.all([
      this.repo.cotizaciones(clientId, companyId),
      this.alcance.tiposDelCargo(user),
    ]);
    const suyas = todas.filter((q) => !laEscondeLaEstrella(tipos, q));
    const ids = suyas.map((q) => q.id);
    const conexion = this.conexion.de(companyId);
    const [documentos, fuera] = await Promise.all([
      this.repo.documentos(
        companyId,
        conexion.ambiente,
        ids,
        (cliente.razones_sociales ?? []).map((r) => r.rut),
      ),
      this.documentos.facturadosFuera(companyId, ids),
    ]);
    const cuenta = armarCuenta(
      suyas.map((q) => ({
        id: q.id,
        numero: q.quotation_number,
        tipo: q.event_type,
        fecha: q.event_date,
        cuotas: q.payments.map((p) => ({
          monto: Number(p.amount),
          estado: p.status,
          vence: p.due_date,
          abonos: (p.payment_transactions ?? []).map((t) => Number(t.amount)),
        })),
      })),
      documentos,
      new Set(fuera.keys()),
    );
    return {
      cuenta: {
        ...cuenta,
        // Sin facturación electrónica no se habla de «sin factura».
        con_facturacion: !conexion.sinConexion,
      },
    };
  }
}
