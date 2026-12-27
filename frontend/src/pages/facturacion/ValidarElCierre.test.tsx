// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as caja from "../../services/caja.service";
import CierresDeCaja from "./CierresDeCaja";

// CAMILA VALIDA ANTES DE APROBAR (doc 19 §9.89): lo informado queda fijo, lo
// validado al lado, el pago de una cabaña se divide y la caja se aprueba.

vi.mock("../../services/caja.service", () => ({
  getCierres: vi.fn(),
  getResumenDeCierres: vi.fn(),
  getCierre: vi.fn(),
  corregirMedio: vi.fn(),
  corregirMedioDeSolicitud: vi.fn(),
  revisarCierre: vi.fn(),
  validarMedio: vi.fn(),
  corregirPagoDeCabana: vi.fn(),
}));
const c = vi.mocked(caja);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const linea = (
  medio: caja.LineaDelCuadre["medio"],
  esperado: number,
  declarado: number,
) => ({
  medio,
  vendido: esperado,
  esperado,
  declarado,
  diferencia: declarado - esperado,
  documentos: 1,
});

// §9.89: el caso real del 26-12-2026.
const DEL_26: caja.CierreDeCaja = {
  id: 7,
  abierta_por_nombre: "Ana",
  abierta_en: "2026-12-26T12:00:00Z",
  sencillo_inicial: 83950,
  cerrada_por_nombre: "Ana",
  cerrada_en: "2026-12-26T23:06:00Z",
  revisado_por_nombre: null,
  revisado_en: null,
  estado: "por_revisar",
  comentario: null,
  nota_revision: null,
  retiros: [],
  correcciones: [],
  validaciones: [],
  revisiones: [],
  cuadre: {
    vendido: 808000,
    retiros: 0,
    esperado: 891950,
    declarado: 345950,
    diferencia: -546000,
    porConfirmar: 0,
    vendidoPorItem: [],
    lineas: [
      { ...linea("efectivo", 83950, 83950), validado: 83950 },
      { ...linea("debito", 262000, 40000), validado: 40000 },
      { ...linea("credito", 0, 222000), validado: 222000 },
      { ...linea("transferencia", 546000, 0), validado: 0 },
    ],
  },
  documentos: [
    {
      tipo: 39,
      folio: null,
      total: 252000,
      emitido_en: null,
      id: 54,
      estado: "solicitud_pendiente",
      medio_de_pago: "debito",
      solicitud_id: 54,
      de_aloha: true,
    },
  ],
  pagos_de_aloha: [
    {
      id: 3,
      codigo: "VDSQ-1",
      huesped: "Huésped",
      cabana: "Cabaña 14",
      monto: 252000,
      medio: "debito",
      registrado_en: "2026-12-26T15:00:00Z",
      partes: null,
      cambios: [],
    },
  ],
};
const CUADRADO: caja.CierreDeCaja = {
  ...DEL_26,
  cuadre: {
    ...DEL_26.cuadre,
    lineas: DEL_26.cuadre.lineas.map((l) => ({
      ...l,
      validado: l.esperado,
      diferencia: 0,
    })),
  },
};
const enLaLista = (
  estado: caja.EstadoDelCierre,
  resultado: caja.ResultadoDeLaRevision | null,
): caja.CierreEnLaLista => ({
  ...DEL_26,
  estado,
  resultado,
  vendido: 808000,
  declarado: 345950,
  diferencia: -546000,
  diferencias: [],
});
const abrir = (lista = [enLaLista("por_revisar", null)]) => {
  c.getCierres.mockResolvedValue(lista);
  c.getResumenDeCierres.mockResolvedValue({
    desde: "2026-12-20T23:30:00.000Z",
    efectivo_que_falta: 0,
    perdido_entre_turnos: 0,
    por_revisar: 1,
  });
  c.getCierre.mockResolvedValue(DEL_26);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CierresDeCaja />
    </QueryClientProvider>,
  );
};
const abrirElDel26 = async () => {
  abrir();
  fireEvent.click((await screen.findByText("Por revisar")).closest("tr")!);
  await screen.findByText("Pagos de cabañas");
};

describe("validar y aprobar la caja (§9.89)", () => {
  it("valida la transferencia que recepción no informó, con su motivo", async () => {
    c.validarMedio.mockResolvedValue({
      ...CUADRADO,
      validaciones: [
        {
          medio: "transferencia",
          monto: 546000,
          motivo: "Banco",
          por: "Camila Carvajal",
          en: "2026-12-27T20:00:00Z",
        },
      ],
    });
    await abrirElDel26();
    // El efectivo contado no se valida.
    expect(
      screen.queryByRole("button", { name: "Validar Efectivo" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Validar Transferencia" }),
    );
    const guardar = screen.getByRole("button", { name: "Guardar" });
    fireEvent.change(screen.getByLabelText("Transferencia validado"), {
      target: { value: "546000" },
    });
    expect(guardar).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Motivo"), {
      target: { value: "Banco" },
    });
    fireEvent.click(guardar);
    expect(
      await screen.findByText(/Transferencia: validado en \$546\.000/),
    ).toHaveTextContent("Camila Carvajal");
    expect(c.validarMedio).toHaveBeenCalledWith(7, {
      medio: "transferencia",
      monto: 546000,
      motivo: "Banco",
    });
    // Con todo en cero aparece «Aprobar».
    c.revisarCierre.mockResolvedValue({
      ...CUADRADO,
      estado: "revisada",
      resultado: "aprobada",
    });
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    await waitFor(() =>
      expect(c.revisarCierre).toHaveBeenCalledWith(7, "aprobada", null),
    );
    expect(
      await screen.findByRole("button", { name: "Cambiar la decisión" }),
    ).toBeVisible();
  });

  it("divide el pago de una cabaña; la segunda parte es lo que queda", async () => {
    c.corregirPagoDeCabana.mockResolvedValue(CUADRADO);
    await abrirElDel26();
    // La boleta de la cabaña ya no ofrece un cambio que no hacía nada.
    expect(
      screen.getByText("cabaña: se corrige en «Pagos de cabañas»"),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Corregir el medio de Cabaña 14" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Crédito" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Dividir en dos medios" }),
    );
    fireEvent.change(screen.getByLabelText("Primera parte"), {
      target: { value: "222000" },
    });
    const segunda = within(
      screen.getByRole("group", { name: "Segunda parte" }),
    );
    expect(segunda.getByText("$30.000")).toBeVisible();
    fireEvent.click(segunda.getByRole("button", { name: "Crédito" }));
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    fireEvent.click(segunda.getByRole("button", { name: "Débito" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(c.corregirPagoDeCabana).toHaveBeenCalledWith(7, 3, [
        { medio: "credito", monto: 222000 },
        { medio: "debito", monto: 30000 },
      ]),
    );
  });

  it("la lista dice cómo terminó cada una", async () => {
    abrir([
      enLaLista("observada", "observada"),
      { ...enLaLista("revisada", "con_diferencia"), id: 6 },
      { ...enLaLista("revisada", null), id: 5 },
    ]);
    expect(await screen.findByText("Observada")).toBeVisible();
    expect(screen.getByText("Aprobada")).toHaveAttribute(
      "title",
      "Aprobada con diferencia · Revisado · faltan $546.000",
    );
    expect(screen.getByText("Revisado")).toBeVisible();
  });
});
