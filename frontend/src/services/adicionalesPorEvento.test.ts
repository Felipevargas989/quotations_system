import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("./api", () => ({ apiRequest: (...a: unknown[]) => apiRequest(...a) }));

import { getAdicionalesPorEvento } from "./paymentTransactions.service";

// ERRORES QUE NO SE TRAGAN (revisión del 11-12-2026, mejora 4): sin el
// adicional, Post-Venta mostraría saldos falsos. El error sube.
describe("getAdicionalesPorEvento", () => {
  beforeEach(() => apiRequest.mockReset());

  it("devuelve el mapa del motor", async () => {
    apiRequest.mockResolvedValueOnce({ q1: 50000 });
    await expect(getAdicionalesPorEvento()).resolves.toEqual({ q1: 50000 });
  });

  it("si el motor falla, no devuelve {} en silencio", async () => {
    apiRequest.mockRejectedValueOnce(new Error("503"));
    await expect(getAdicionalesPorEvento()).rejects.toThrow("503");
  });
});
