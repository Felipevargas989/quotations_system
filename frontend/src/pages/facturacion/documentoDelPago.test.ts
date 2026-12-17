import { describe, expect, it } from "vitest";
import type { CobroDeCabana } from "../../services/cobros.service";
import { montoDelDocumento } from "./documentoDelPago";

// Doc 26 §7.3: la 992 debía una tinaja en Aloha y compra otra en recepción.
const cabana = (x: Partial<CobroDeCabana>, documento: object) =>
  ({
    total: 174738,
    moneda: "CLP",
    pagado_antes: 144738,
    registrado: 0,
    aparte: 0,
    ...x,
    documento: {
      por_pedir: 144738,
      boleteado: 0,
      pagado: 144738,
      ...documento,
    },
  }) as CobroDeCabana;

describe("de cuánto sale el documento", () => {
  it("lo de Aloha y lo comprado aquí: $204.738", () => {
    expect(montoDelDocumento(cabana({}, {}), 30000, 30000)).toBe(204738);
  });

  it("solo la compra, con todo lo demás ya boleteado", () => {
    const c = cabana(
      { registrado: 60000, aparte: 30000 },
      { por_pedir: 0, boleteado: 204738, pagado: 204738 },
    );
    expect(montoDelDocumento(c, 0, 11000)).toBe(11000);
  });
});
