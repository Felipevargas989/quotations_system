import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  getPorPagar,
  LLAVE_DEL_BANCO,
  type MovimientoPendiente,
  type NuevoCruce,
} from "../../services/banco.service";
import {
  buscarFacturas,
  conSigno,
  diaYMes,
  pesos,
  textoDelCruce,
} from "./textos";

// UN MOVIMIENTO Y CON QUÉ SE CRUZA (doc 29 §8.3). Primero la propuesta, si
// hay una sola posible; después, las otras salidas.

const SALIDAS = [
  {
    clase: "sin_factura",
    titulo: "Gasto sin factura",
    pide: "¿Qué se compró?",
  },
  {
    clase: "persona",
    titulo: "Pago a una persona",
    pide: "¿A quién, y por qué?",
  },
  { clase: "retiro", titulo: "Retiro", pide: "Comentario, si hace falta" },
];
const ENTRADAS = [
  {
    clase: "cliente",
    titulo: "Abono de un cliente",
    pide: "¿De qué cotización o reserva?",
  },
];
const AMBAS = [
  {
    clase: "traspaso",
    titulo: "Traspaso entre nuestros bancos",
    pide: "¿De cuál a cuál?",
  },
];
const DIFERENCIA = {
  clase: "diferencia",
  titulo: "Diferencia de pago",
  pide: "Comentario, si hace falta",
};

const OPCION =
  "block w-full rounded-lg border border-gray-200 px-3 py-2 text-left text-sm font-medium text-gray-900 hover:border-blue-300 hover:bg-blue-50";

export default function CruzarMovimiento({
  movimiento: m,
  ocupado,
  onCruzar,
  onEsperar,
}: {
  readonly movimiento: MovimientoPendiente;
  readonly ocupado: boolean;
  readonly onCruzar: (cruce: NuevoCruce, con: string) => void;
  readonly onEsperar: (enEspera: boolean) => void;
}) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const sale = m.monto < 0;
  const porPagar = useQuery({
    queryKey: [...LLAVE_DEL_BANCO, "por-pagar"],
    queryFn: getPorPagar,
    enabled: abierta === "factura",
  });
  const abrir = (que: string) => {
    setAbierta((a) => (a === que ? null : que));
    setTexto("");
  };
  const opciones = [
    // Un saldo chico de algo ya cruzado suele ser un redondeo.
    ...(m.cruces.length ? [DIFERENCIA] : []),
    ...(sale ? SALIDAS : ENTRADAS),
    ...AMBAS,
  ];
  const halladas = buscarFacturas(porPagar.data ?? [], texto, m.falta);

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-base font-semibold text-gray-900">
            {m.glosa}
          </h2>
          <span
            className={`whitespace-nowrap text-base font-bold ${sale ? "text-gray-900" : "text-blue-700"}`}
          >
            {conSigno(m.monto)}
          </span>
        </div>
        <p className="text-sm text-gray-600">
          {diaYMes(m.fecha)} · {m.banco}
        </p>
      </div>

      {m.cruces.length > 0 && (
        <div className="rounded-lg border border-gray-200 p-3 text-sm">
          {m.cruces.map((c, i) => (
            <div
              key={`${c.grupo}-${i}`}
              className="flex justify-between gap-3 text-gray-700"
            >
              <span>{textoDelCruce(c)}</span>
              <span className="whitespace-nowrap">{pesos(c.monto)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-3 font-semibold text-amber-800">
            <span>Faltan</span>
            <span>{pesos(m.falta)}</span>
          </div>
        </div>
      )}

      {m.propuesta && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm">
          {m.propuesta.facturas.map((f) => (
            <div
              key={f.id}
              className="flex justify-between gap-3 font-semibold text-gray-900"
            >
              <span>
                {f.proveedor}
                <span className="block font-normal text-gray-600">
                  Factura {f.folio} · {diaYMes(f.fecha)}
                </span>
              </span>
              <span className="whitespace-nowrap">{pesos(f.saldo)}</span>
            </div>
          ))}
          <p className="my-2 text-gray-700">{m.propuesta.por}</p>
          <button
            type="button"
            disabled={ocupado}
            onClick={() =>
              onCruzar(
                {
                  movimiento: m.id,
                  clase: "factura",
                  facturas: m.propuesta!.facturas.map((f) => f.id),
                },
                m.propuesta!.facturas.length > 1
                  ? `${m.propuesta!.facturas.length} facturas`
                  : `la factura ${m.propuesta!.facturas[0].folio}`,
              )
            }
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {m.propuesta.facturas.length > 1 ? "Sí, son estas" : "Sí, es esta"}
          </button>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-semibold text-gray-900">
          {m.propuesta ? "¿No es eso?" : "¿Qué es?"}
        </p>
        {sale && (
          <div>
            <button
              type="button"
              aria-expanded={abierta === "factura"}
              onClick={() => abrir("factura")}
              className={OPCION}
            >
              Buscar la factura
            </button>
            {abierta === "factura" && (
              <div className="mt-2 rounded-lg bg-gray-50 p-3">
                <input
                  autoFocus
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  aria-label="Buscar la factura"
                  placeholder="Proveedor, número o monto"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                {porPagar.isPending ? (
                  <p className="pt-2 text-sm text-gray-600">Cargando…</p>
                ) : porPagar.isError ? (
                  <p className="pt-2 text-sm text-red-600">
                    No se pudieron leer las facturas. Vuelve a abrir la
                    búsqueda.
                  </p>
                ) : halladas.length === 0 ? (
                  <p className="pt-2 text-sm text-gray-600">
                    Ninguna factura por pagar calza. Si todavía no llega, déjala
                    en espera.
                  </p>
                ) : (
                  <ul className="divide-y divide-gray-200">
                    {halladas.map((f) => (
                      <li
                        key={f.id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-gray-900">
                            {f.proveedor}
                          </span>
                          <span className="text-gray-600">
                            {f.folio} · {diaYMes(f.fecha)} · {pesos(f.saldo)}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() =>
                            onCruzar(
                              {
                                movimiento: m.id,
                                clase: "factura",
                                facturas: [f.id],
                              },
                              `la factura ${f.folio}`,
                            )
                          }
                          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-800 hover:bg-gray-100 disabled:opacity-50"
                        >
                          Cruzar
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        {opciones.map((o) => (
          <div key={o.clase}>
            <button
              type="button"
              aria-expanded={abierta === o.clase}
              onClick={() => abrir(o.clase)}
              className={OPCION}
            >
              {o.titulo}
            </button>
            {abierta === o.clase && (
              <form
                className="mt-2 flex gap-2 rounded-lg bg-gray-50 p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  onCruzar(
                    { movimiento: m.id, clase: o.clase, detalle: texto },
                    o.titulo.toLowerCase(),
                  );
                }}
              >
                <input
                  autoFocus
                  value={texto}
                  maxLength={200}
                  onChange={(e) => setTexto(e.target.value)}
                  aria-label={o.pide}
                  placeholder={o.pide}
                  className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={ocupado}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Guardar
                </button>
              </form>
            )}
          </div>
        ))}
        {sale && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onEsperar(!m.en_espera)}
            className={OPCION}
          >
            {m.en_espera
              ? "Ya no espera factura"
              : "Falta que llegue la factura"}
          </button>
        )}
      </div>
    </div>
  );
}
