import { nombreDelMedio } from "../../constants/facturacion";
import type { CajaAbierta, EntradaDelTurno } from "../../services/caja.service";
import DebitoOCredito from "./DebitoOCredito";
import { clp, horaDe } from "./solicitudes";
import { movimientosDe, TIPO } from "./tipoDeMovimiento";

// LO QUE SE REGISTRÓ EN EL TURNO, UNO POR UNO (doc 19 §9.87; Felipe,
// 16-12-2026: *"debería mostrar el detalle de los movimientos que ella ha ido
// registrando de venta de vinos, de cabañas… para que no se generen
// duplicidades"*). Por hora: los pagos de cabañas, las ventas y los gastos,
// ingresos y retiros. Nunca una suma ni lo que debería haber: el cierre es
// ciego.

const CLASE = {
  cabana: { chip: "Cabaña", clase: "bg-violet-100 text-violet-800" },
  venta: { chip: "Venta", clase: "bg-blue-100 text-blue-800" },
} as const;

const DOCUMENTO: Record<
  EntradaDelTurno["documento"],
  { texto: string; clase: string }
> = {
  sin_pedir: { texto: "Sin solicitar", clase: "bg-amber-100 text-amber-800" },
  solicitada: { texto: "Solicitada", clase: "bg-blue-100 text-blue-800" },
  emitida: { texto: "Emitida", clase: "bg-emerald-100 text-emerald-800" },
  rechazada: { texto: "Rechazada", clase: "bg-red-100 text-red-800" },
  por_confirmar: {
    texto: "Por confirmar",
    clase: "bg-amber-100 text-amber-800",
  },
  // Un abono: la boleta sale cuando llegue (doc 26 §7.5).
  al_check_in: {
    texto: "Al check-in",
    clase: "bg-emerald-50 text-emerald-800",
  },
};

const diaDe = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("es-CL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })
    .slice(0, 5);

const pastilla = (clase: string, texto: string) => (
  <span
    className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${clase}`}
  >
    {texto}
  </span>
);

export default function ListaDelTurno({
  abierta,
}: {
  readonly abierta: CajaAbierta;
}) {
  const filas = [
    ...(abierta.entradas ?? []).map((e) => ({
      id: e.id,
      en: e.creado_en,
      chip: pastilla(CLASE[e.clase].clase, CLASE[e.clase].chip),
      titulo: e.titulo,
      detalle: [e.detalle, e.tarjeta_de ? null : nombreDelMedio(e.medio)]
        .filter(Boolean)
        .join(" · "),
      tarjeta: e.tarjeta_de && (
        <DebitoOCredito pagoId={e.tarjeta_de} medio={e.medio} />
      ),
      monto: clp(e.monto),
      claseMonto: "text-gray-900",
      documento: pastilla(
        DOCUMENTO[e.documento].clase,
        DOCUMENTO[e.documento].texto,
      ),
      folio: e.folio,
    })),
    ...movimientosDe(abierta).map((m) => ({
      id: `${m.tipo}-${m.id}`,
      en: m.creado_en,
      chip: pastilla(TIPO[m.tipo].claseChip, TIPO[m.tipo].chip),
      titulo: m.motivo,
      detalle: nombreDelMedio(m.medio ?? "efectivo") ?? "",
      tarjeta: null,
      monto: `${TIPO[m.tipo].signo}${clp(m.monto)}`,
      claseMonto: TIPO[m.tipo].claseMonto,
      documento: null,
      folio: null,
    })),
  ].sort((a, b) => a.en.localeCompare(b.en));

  // Un turno de más de un día lleva la fecha sobre la hora.
  const conDia = new Set(filas.map((f) => diaDe(f.en))).size > 1;

  return (
    <>
      {abierta.entradas === null && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No se pudieron leer las cabañas y las ventas del turno. Recarga la
          página.
        </p>
      )}
      {filas.length === 0 ? (
        <p className="text-xs text-gray-400">Sin movimientos.</p>
      ) : (
        <div className="overflow-x-auto">
          <table
            aria-label="Movimientos del turno"
            className="w-full min-w-[34rem] table-fixed text-sm"
          >
            <colgroup>
              <col className="w-14" />
              <col className="w-20" />
              <col />
              <col className="w-24" />
              <col className="w-36" />
            </colgroup>
            <thead className="sr-only">
              <tr>
                <th>Hora</th>
                <th>Tipo</th>
                <th>Qué</th>
                <th>Monto</th>
                <th>Documento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filas.map((f) => (
                <tr key={f.id}>
                  <td className="whitespace-nowrap py-1.5 text-xs text-gray-500">
                    {conDia && (
                      <span className="block font-medium text-gray-700">
                        {diaDe(f.en)}
                      </span>
                    )}
                    {horaDe(f.en)}
                  </td>
                  <td className="py-1.5">{f.chip}</td>
                  <td className="py-1.5 pr-2">
                    <span className="block truncate" title={f.titulo}>
                      {f.titulo}
                    </span>
                    {f.detalle && (
                      <span className="block truncate text-xs text-gray-500">
                        {f.detalle}
                      </span>
                    )}
                    {f.tarjeta && (
                      <span className="mt-1 block">{f.tarjeta}</span>
                    )}
                  </td>
                  <td
                    className={`whitespace-nowrap py-1.5 text-right font-medium ${f.claseMonto}`}
                  >
                    {f.monto}
                  </td>
                  <td className="py-1.5 text-right">
                    {f.documento}
                    {f.folio && (
                      <span className="block text-xs text-gray-500">
                        N° {f.folio}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
