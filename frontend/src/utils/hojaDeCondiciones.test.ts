import { describe, expect, it } from "vitest";
import { condicionesEscritas } from "./hojaDeCondiciones";
import { buildQuotationPrintDoc } from "./quotationPrintDoc";

/** La hoja «Condiciones de la reserva» (Felipe, 16-12-2026; migración 252). */
const cotizacion = {
  quotation_number: 892,
  people_count: 40,
  created_at: "2026-12-16",
  event_date: "2026-12-22",
  total_amount: 1772000,
  subtotal_amount: 1772000,
  items: { fixed_services: [], variable_services: [] },
};
const condiciones_reserva = {
  puntos: [
    { titulo: "Reserva de la fecha", texto: "Con el 30% <b>del total</b>." },
    { titulo: "", texto: "  " },
    { titulo: "Pago del saldo", texto: "1 semana antes." },
  ],
  cierre: { titulo: "Los acuerdos valen por escrito", texto: "Por correo." },
};
const hoja = (empresa: object, extra: object = {}) =>
  buildQuotationPrintDoc(
    { ...cotizacion, ...extra },
    { name: "Empresa de prueba", ...empresa },
    null,
  ).body;

describe("la hoja de condiciones", () => {
  it("sale al final, con el número y los puntos numerados, sin los vacíos", () => {
    const body = hoja({ condiciones_reserva });
    expect(body.indexOf("Condiciones de la reserva")).toBeGreaterThan(
      body.indexOf("qv-pie"),
    );
    expect(body).toContain("forman parte de la cotización N° 892");
    expect(body.match(/class="qv-cond-punto"/g)).toHaveLength(2);
    expect(body).toContain("Los acuerdos valen por escrito");
    expect(body).toContain("&lt;b&gt;del total&lt;/b&gt;");
  });

  it("sin texto en la empresa, la cotización queda como siempre", () => {
    expect(hoja({})).not.toContain("qv-cond");
    expect(
      hoja({ condiciones_reserva: { puntos: [], cierre: null } }),
    ).not.toContain("qv-cond");
  });

  it("lo aceptado antes de que existieran no las lleva", () => {
    expect(
      hoja({ condiciones_reserva }, { sin_condiciones: true }),
    ).not.toContain("qv-cond");
  });

  it("guarda solo lo escrito", () => {
    expect(condicionesEscritas(condiciones_reserva)?.puntos).toHaveLength(2);
    expect(
      condicionesEscritas({
        puntos: [{ titulo: " ", texto: "" }],
        cierre: null,
      }),
    ).toBeNull();
  });
});
