import type { Celda, Columna, Hoja } from "./tablaDeLaComparacion";

// UNA TABLA Y YA (decisión 166 del doc 17, 15-12). Felipe: "hay mucho cuadro
// dentro de los cuadros... intentar resumir y condensar esto". Cómo salió, en
// una frase, y la tabla: cada criterio con cómo se gana, cada oferta con sus
// puntos y, donde los pierde, el motivo en pocas palabras. La ganadora, en
// verde. Debajo, una sola nota de resumen. Sin tarjetas adentro. Lo que
// había pronosticado la IA, en violeta: arriba si acertó, y en la columna del
// acta su número solo donde la comisión puso otro.

const enNumero = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("es-CL");

const TONO: Record<Hoja["tono"], string> = {
  bien: "text-green-700",
  mal: "text-red-700",
  neutro: "text-gray-900",
};

const AVISO: Record<Columna["aviso"], string> = {
  "": "",
  "En duda": "text-amber-700",
  "Fuera de bases": "text-red-700",
};

export default function HojaDeLaComparacion({ hoja }: { readonly hoja: Hoja }) {
  const { columnas, criterios } = hoja;
  const conFuentes =
    columnas.some((c) => c.fuente === "acta") &&
    columnas.some((c) => c.fuente === "pronostico");
  const hayPrecio = criterios.some((c) => c.esPrecio);
  const suma = criterios.every((c) => c.maximo !== null)
    ? Math.round(criterios.reduce((t, c) => t + (c.maximo ?? 0), 0))
    : null;
  const fondo = (c: Columna) => (c.gana ? "bg-green-50" : "");
  return (
    <article
      aria-label={hoja.nombre || "Comparación de ofertas"}
      className="space-y-3"
    >
      <div>
        {hoja.nombre && (
          <p className="text-xs font-semibold text-gray-500">{hoja.nombre}</p>
        )}
        <h3 className={`text-lg font-semibold ${TONO[hoja.tono]}`}>
          {hoja.titulo}
        </h3>
        {hoja.pronostico && (
          <p className="text-sm text-violet-700">
            {hoja.pronostico.texto}
            {hoja.pronostico.acerto !== null && (
              <span
                className={`ml-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                  hoja.pronostico.acerto
                    ? "bg-green-100 text-green-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {hoja.pronostico.acerto ? "Acertó" : "No acertó"}
              </span>
            )}
          </p>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 align-bottom">
              <th className="py-2 pr-3 text-left text-xs font-semibold text-gray-500">
                Criterio · puntos
              </th>
              {columnas.map((c) => (
                <th
                  key={c.clave}
                  title={c.clave}
                  className={`min-w-28 px-3 py-2 text-right font-semibold rounded-t-lg ${fondo(c)} ${
                    c.es_tuya ? "text-blue-700" : "text-gray-900"
                  }`}
                >
                  {c.es_tuya ? "Tú" : c.nombre}
                  {conFuentes && (
                    <span className="block text-xs font-normal text-gray-500 whitespace-nowrap">
                      {c.fuente === "acta" ? "según el acta" : "pronóstico"}
                    </span>
                  )}
                  {!hayPrecio && c.precio && (
                    <Chica>{soloElMonto(c.precio)}</Chica>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {criterios.map((k, i) => (
              <tr key={k.nombre} className="align-top">
                <th
                  scope="row"
                  className="py-2.5 pr-3 text-left font-medium text-gray-900"
                >
                  {k.nombre}
                  {k.maximo !== null && (
                    <span className="font-normal text-gray-500">
                      {" "}
                      · {enNumero(k.maximo)}
                    </span>
                  )}
                  {k.como && (
                    <span className="block text-xs font-normal text-gray-500">
                      {k.como}
                    </span>
                  )}
                </th>
                {columnas.map((c) => (
                  <CeldaDeLaHoja
                    key={c.clave}
                    celda={c.celdas[i]}
                    fondo={fondo(c)}
                    precio={k.esPrecio ? soloElMonto(c.precio) : ""}
                  />
                ))}
              </tr>
            ))}
            <tr className="align-top">
              <th
                scope="row"
                className="py-3 pr-3 text-left font-semibold text-gray-900"
              >
                Total{suma !== null && ` · ${suma}`}
              </th>
              {columnas.map((c) => (
                <td
                  key={c.clave}
                  title={c.porQueFuera || undefined}
                  className={`px-3 py-3 text-right rounded-b-lg ${fondo(c)}`}
                >
                  <span
                    className={`text-2xl font-semibold ${c.gana ? "text-green-700" : "text-gray-900"}`}
                  >
                    {enNumero(c.total)}
                  </span>
                  {c.ia && (
                    <DeLaIA>
                      {`${enNumero(c.ia.total)}${c.ia.fuera && c.aviso !== "Fuera de bases" ? ", fuera de bases" : ""}`}
                    </DeLaIA>
                  )}
                  {c.aviso && (
                    <span
                      className={`block text-xs font-semibold ${AVISO[c.aviso]}`}
                    >
                      {c.aviso}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {hoja.nota && <p className="text-sm text-gray-700">{hoja.nota}</p>}
    </article>
  );
}

/** «$15.850.000 IVA incluido» → «$15.850.000». */
const soloElMonto = (precio: string) => /\$\s?[\d.]+\d/.exec(precio)?.[0] ?? "";

const Chica = ({ children }: { readonly children: string }) => (
  <span className="block text-xs font-normal text-gray-500 whitespace-nowrap">
    {children}
  </span>
);

/** Lo que había puesto la IA, en violeta, bajo lo que puso la comisión. */
const DeLaIA = ({ children }: { readonly children: string }) => (
  <span className="ml-auto block max-w-40 text-xs font-normal text-violet-700">
    IA: {children}
  </span>
);

function CeldaDeLaHoja({
  celda: c,
  fondo,
  precio,
}: {
  readonly celda: Celda;
  readonly fondo: string;
  readonly precio: string;
}) {
  // En el precio, perder unas décimas es lo normal: no se pinta.
  const enRojo = c.pierde && !precio;
  return (
    <td
      title={c.detalle || undefined}
      className={`px-3 py-2.5 text-right ${fondo}`}
    >
      <span
        className={`text-base ${enRojo ? "font-semibold text-red-700" : "text-gray-900"}`}
      >
        {enNumero(c.puntos)}
      </span>
      {c.ia !== null && <DeLaIA>{enNumero(c.ia)}</DeLaIA>}
      {precio && <Chica>{precio}</Chica>}
      {c.motivo && (
        <span
          className={`ml-auto block max-w-40 text-xs ${enRojo ? "text-red-700" : "text-gray-500"}`}
        >
          {c.motivo}
        </span>
      )}
    </td>
  );
}
