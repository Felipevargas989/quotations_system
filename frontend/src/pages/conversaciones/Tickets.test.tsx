// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Mensaje } from "../../services/conversaciones.service";
import Tickets from "./Tickets";

const m = (o: Partial<Mensaje> = {}): Mensaje => ({
  id: 1,
  sentido: "sale",
  autor: "persona",
  autor_nombre: "Ana",
  texto: "Hola",
  adjuntos: [],
  estado: "enviado",
  error: null,
  enviado_en: "2026-12-25T20:00:00Z",
  ...o,
});
const hora = "2026-12-25T20:05:00Z";

afterEach(cleanup);

it("dice enviado, entregado o leído", () => {
  const { rerender } = render(<Tickets m={m()} />);
  expect(screen.getByRole("img", { name: "Enviado" })).toBeTruthy();
  rerender(<Tickets m={m({ entregado_en: hora })} />);
  expect(screen.getByRole("img", { name: /^Entregado a las/ })).toBeTruthy();
  rerender(<Tickets m={m({ entregado_en: hora, leido_en: hora })} />);
  expect(screen.getByRole("img", { name: /^Leído a las/ })).toBeTruthy();
});

it("no sale en lo del cliente ni en lo que no salió", () => {
  render(
    <>
      <Tickets m={m({ sentido: "entra", estado: "recibido" })} />
      <Tickets m={m({ estado: "fallo" })} />
      <Tickets m={m({ estado: "enviando" })} />
    </>,
  );
  expect(screen.queryByRole("img")).toBeNull();
});
