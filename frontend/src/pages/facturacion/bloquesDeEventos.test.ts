import { describe, expect, it } from "vitest";
import type {
  EventoPorFacturar,
  FacturaAprobada,
} from "../../services/facturas.service";
import { enBloques } from "./bloquesDeEventos";

// Doc 19 §9.95: los de hoy, lo por facturar y los próximos.
const HOY = "2027-01-01";
const evento = (e: Partial<EventoPorFacturar>) =>
  ({ fecha: null, fin: null, queda: 100, ...e }) as EventoPorFacturar;
const donde = (
  e: Partial<EventoPorFacturar>,
  aprobadas: { quotation_id: string }[] = [],
) => {
  const r = enBloques([evento(e)], aprobadas as FacturaAprobada[], HOY);
  return (["hoy", "pendientes", "proximos"] as const).filter(
    (b) => r[b].length > 0,
  );
};

describe("los bloques de eventos", () => {
  it("por la fecha: terminado, de hoy y próximo", () => {
    expect(donde({ fecha: "2026-12-31" })).toEqual(["pendientes"]);
    expect(donde({ fecha: HOY })).toEqual(["hoy"]);
    expect(donde({ fecha: "2027-01-02" })).toEqual(["proximos"]);
    expect(donde({ fecha: null })).toEqual(["pendientes"]);
  });
  it("una estadía termina su último día", () => {
    const en = (fecha: string, fin: string) => donde({ fecha, fin });
    expect(en("2026-12-30", "2026-12-31")).toEqual(["pendientes"]);
    expect(en("2026-12-30", HOY)).toEqual(["hoy"]);
    expect(en("2026-12-30", "2027-01-03")).toEqual(["hoy"]);
    expect(en("2027-03-04", "2027-03-10")).toEqual(["proximos"]);
  });
  it("el que viene se adelanta con OC, o con una parte aprobada o emitida", () => {
    const fecha = "2027-02-01";
    const oc = [{}] as EventoPorFacturar["ordenes"];
    expect(donde({ fecha, ordenes: oc })).toEqual(["pendientes"]);
    expect(donde({ fecha, ocs_sin_leer: 1 })).toEqual(["pendientes"]);
    expect(donde({ fecha, facturacion: "parcial" })).toEqual(["pendientes"]);
    expect(donde({ id: "a", fecha }, [{ quotation_id: "a" }])).toEqual([
      "pendientes",
    ]);
    expect(donde({ id: "a", fecha }, [{ quotation_id: "b" }])).toEqual([
      "proximos",
    ]);
    expect(donde({ fecha, facturacion: "pendiente", ordenes: [] })).toEqual([
      "proximos",
    ]);
  });
});
