import { useAuth } from "../../contexts/AuthContext";

// El encabezado del Plan del día SOLO en la hoja impresa (formato A, doc 10
// §28, 14-12-2026): el mismo de la Ficha de Cocina, con el logo, la raya de
// la marca y los datos del día. Los estilos `hj-*` viven en
// utils/estiloDeLaHoja; en la pantalla no se ve.

export interface DatoDelDia {
  readonly rotulo: string;
  readonly valor: string;
  /** Lo que falta por resolver, en ámbar. */
  readonly falta?: boolean;
}

export default function EncabezadoDeLaHoja({
  fecha,
  mes,
  datos,
}: {
  /** «Martes 15». */
  readonly fecha: string;
  /** «de diciembre de 2026». */
  readonly mes: string;
  readonly datos: readonly DatoDelDia[];
}) {
  const { company } = useAuth();
  const nombre = company?.name ?? "Eventia";
  const iniciales = nombre
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div data-solo-hoja className="hidden">
      <div className="hj-head">
        <div className="hj-marca">
          <div className={`hj-logo${company?.logo_url ? " con-logo" : ""}`}>
            {company?.logo_url ? (
              <img src={company.logo_url} alt="logo" />
            ) : (
              iniciales
            )}
          </div>
          <div>
            <div className="hj-empresa">{nombre}</div>
            <div className="hj-chico">Documento operativo, uso interno</div>
          </div>
        </div>
        <div className="hj-folio">
          <div className="hj-tipo">Plan del día</div>
          <div className="hj-fecha">{fecha}</div>
          <div className="hj-chico">{mes}</div>
        </div>
      </div>
      <div className="hj-datos">
        {datos.map((d) => (
          <div key={d.rotulo}>
            <div className="hj-chico">{d.rotulo}</div>
            <div className={`hj-valor${d.falta ? " falta" : ""}`}>
              {d.valor}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
