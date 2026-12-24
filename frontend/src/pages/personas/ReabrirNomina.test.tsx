// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as servicio from "../../services/people.service";
import GenerarNomina from "./GenerarNomina";
import { BotonReabrirNomina, FilaReabierta } from "./ReabrirNomina";

// LA NÓMINA QUE NO SE CARGÓ AL BANCO (doc 10 §29, 23-12-2026).

vi.mock("../../services/people.service", () => ({ reabrirNomina: vi.fn() }));
const s = vi.mocked(servicio);
const clic = (nombre: string) =>
  fireEvent.click(screen.getByRole("button", { name: nombre }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("GenerarNomina", () => {
  const pintar = () => {
    const onGenerar = vi.fn();
    render(
      <GenerarNomina
        resumen="Nómina 23-12-2026 · 50 personas · $5.791.625"
        generando={false}
        deshabilitado={false}
        onGenerar={onGenerar}
      />,
    );
    return onGenerar;
  };

  it("un solo clic no genera: pregunta con fecha, personas y monto", () => {
    const onGenerar = pintar();
    clic("Generar nómina");
    expect(onGenerar).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Nómina 23-12-2026 · 50 personas · $5.791.625. ¿Ya la cargaste al banco?",
      ),
    ).toBeInTheDocument();
    clic("Sí, ya la cargué");
    expect(onGenerar).toHaveBeenCalledTimes(1);
  });

  it("«No» vuelve al botón sin generar", () => {
    const onGenerar = pintar();
    clic("Generar nómina");
    clic("No");
    expect(onGenerar).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Generar nómina" }),
    ).toBeInTheDocument();
  });
});

describe("BotonReabrirNomina", () => {
  it("avisa del doble pago y reabre solo al confirmar", async () => {
    s.reabrirNomina.mockResolvedValue({ personas: 50, total: 5791625 });
    const onReabierta = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BotonReabrirNomina
          id={23}
          personas={50}
          total={5791625}
          onReabierta={onReabierta}
        />
      </QueryClientProvider>,
    );
    clic("Reabrir");
    expect(s.reabrirNomina).not.toHaveBeenCalled();
    expect(screen.getByText(/se pagaría dos veces/)).toHaveTextContent(
      "50 personas · $5.791.625",
    );
    clic("No la cargué, reabrir");
    await waitFor(() => expect(onReabierta).toHaveBeenCalled());
    expect(s.reabrirNomina).toHaveBeenCalledWith(23);
  });
});

describe("FilaReabierta", () => {
  it("dice quién la reabrió y qué llevaba", () => {
    render(
      <FilaReabierta
        n={{
          id: 23,
          label: "Nómina 23-12-2026",
          created_at: "2026-12-24T02:52:21Z",
          estado: "reabierta",
          reabierta_at: "2026-12-24T03:10:00Z",
          reabierta_por: "Felipe",
          reabierta_personas: 50,
          reabierta_total: 5791625,
        }}
      />,
    );
    expect(screen.getByText(/La reabrió Felipe/)).toHaveTextContent(
      "50 personas",
    );
    expect(screen.getByText("$5.791.625")).toBeInTheDocument();
  });
});
