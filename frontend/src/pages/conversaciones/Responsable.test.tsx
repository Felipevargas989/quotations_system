// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Conversacion } from "../../services/conversaciones.service";
import { ChipDelResponsable, LoPendiente } from "./Responsable";

afterEach(cleanup);

const ver = (o: Partial<Conversacion>) => {
  const c = {
    asignada_nombre: "Recepción",
    espera_equipo_en: "2026-12-29T01:40:00Z",
    pendiente: "Averiguar si quedan peces en la laguna",
    ...o,
  } as Conversacion;
  render(
    <>
      <ChipDelResponsable c={c} />
      <LoPendiente c={c} />
    </>,
  );
};

it("de día es de Recepción, con lo que tiene que resolver", () => {
  ver({ atiende_belia: false });
  expect(screen.getByText("Recepción")).toBeTruthy();
  expect(
    screen.getByText("Pendiente: Averiguar si quedan peces en la laguna"),
  ).toBeTruthy();
});

it("de noche es de Bela, y dice a quién pasa en la mañana", () => {
  ver({ atiende_belia: true });
  expect(screen.getByText("Bela")).toBeTruthy();
  expect(
    screen.getByText(
      "A las 9:00 pasa a Recepción: Averiguar si quedan peces en la laguna",
    ),
  ).toBeTruthy();
});

it("sin motivo anotado, de día no agrega nada", () => {
  ver({ atiende_belia: false, pendiente: null });
  expect(screen.queryByText(/Pendiente/)).toBeNull();
});

it("si es de Bela y no contestó, lo dice: nunca «Sin asignar»", () => {
  ver({
    atiende_belia: true,
    espera_equipo_en: null,
    asignada_nombre: null,
    pendiente: null,
  });
  expect(screen.getByText("Bela no contestó")).toBeTruthy();
  expect(screen.queryByText("Sin asignar")).toBeNull();
});

it("sin nadie a cargo y donde Bela no atiende, «Sin asignar»", () => {
  ver({
    atiende_belia: false,
    espera_equipo_en: null,
    asignada_nombre: null,
    pendiente: null,
  });
  expect(screen.getByText("Sin asignar")).toBeTruthy();
});
