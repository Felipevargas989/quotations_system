// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as servicio from "../../services/turnos.service";
import type { EstadoDelTurno, MisTurnos } from "../../services/turnos.service";
import MisTurnosPage from "./MisTurnosPage";

// LO CONFIRMADO ES FIRME (doc 10 §27.3, 02-01-2027): sin «Cambiar» en lo
// confirmado; en el «no puedo» sigue.

vi.mock("../../services/turnos.service", () => ({
  verMisTurnos: vi.fn(),
  responderTurnos: vi.fn(),
  verMisPagos: vi.fn(),
}));
const s = vi.mocked(servicio);

const con = (...estados: EstadoDelTurno[]): MisTurnos => ({
  empresa: { nombre: "Ejemplo", logo: null, color: "#23443a", whatsapp: null },
  nombre: "José",
  hoy: "2027-01-02",
  tiene_rut: true,
  trabajados: [],
  turnos: estados.map((estado, i) => ({
    turno: i + 1,
    firma: `f${String(i)}`,
    dia: `2027-01-0${String(i + 3)}`,
    entrada: "09:00",
    salida: "19:00",
    monto: 40000,
    cargo: "Garzón",
    estado,
  })),
});

const abrir = (datos: MisTurnos) => {
  s.verMisTurnos.mockResolvedValue(datos);
  render(
    <MemoryRouter initialEntries={["/t/abcdefghjk"]}>
      <Routes>
        <Route path="/t/:codigo" element={<MisTurnosPage />} />
      </Routes>
    </MemoryRouter>,
  );
};

const PROBLEMA = /Habla con quien te citó/;
const AVISO = /ya no se puede cambiar/;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Mis turnos: lo confirmado es firme", () => {
  it("lo confirmado no trae «Cambiar» y dice con quién hablar", async () => {
    abrir(con("si", "pendiente"));
    expect(await screen.findByText(PROBLEMA)).toBeInTheDocument();
    expect(screen.queryByText("Cambiar")).not.toBeInTheDocument();
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });

  it("el «no puedo» se puede cambiar mientras falte alguno", async () => {
    abrir(con("no", "pendiente"));
    s.responderTurnos.mockResolvedValue(con("pendiente", "pendiente"));
    fireEvent.click(await screen.findByText("Cambiar"));
    await waitFor(() =>
      expect(s.responderTurnos).toHaveBeenCalledWith("abcdefghjk", [
        { turno: 1, firma: "f0", respuesta: "pendiente" },
      ]),
    );
    expect(screen.queryByText(PROBLEMA)).not.toBeInTheDocument();
  });

  it("al confirmar, el botón desaparece de inmediato", async () => {
    abrir(con("pendiente"));
    s.responderTurnos.mockResolvedValue(con("si"));
    fireEvent.click(await screen.findByText("Confirmo"));
    expect(await screen.findByText(PROBLEMA)).toBeInTheDocument();
    expect(screen.queryByText("No puedo ir")).not.toBeInTheDocument();
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument();
  });
});
