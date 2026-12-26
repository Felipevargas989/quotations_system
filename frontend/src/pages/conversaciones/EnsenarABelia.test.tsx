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
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import EnsenarABelia from "./EnsenarABelia";
import Sugerencia from "./Sugerencia";

const f = vi.hoisted(() => ({
  ensenar: vi.fn(),
  responderConDato: vi.fn(),
  quien: { permisos: ["belia_ensenar"] },
  caso: { no_supo_visto_en: null as string | null },
  TODO: {
    reglas: [
      {
        id: "r1",
        texto: "Todas tienen frigobar.",
        pregunta: null,
        quien: "Felipe",
        cuando: "2026-12-24T12:00:00Z",
      },
    ],
    preguntas: [
      {
        id: 9,
        no_supo: "Si hay sauna",
        created_at: "2026-12-24T12:00:00Z",
        contacto: "Ale",
      },
    ],
  },
}));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => f.quien }));
vi.mock("../../services/storage.service", () => ({
  resolveStorageUrl: vi.fn(),
}));
vi.mock("../../services/conversaciones.service", () => ({
  getLoEnsenado: () => Promise.resolve(f.TODO),
  ensenar: (r: unknown) => f.ensenar(r) as unknown,
  olvidarRegla: vi.fn(),
  descartarPregunta: vi.fn(),
  getSugerencia: () =>
    Promise.resolve({
      estado: "lista",
      sugerencia: {
        id: 50,
        accion: "pasar",
        texto: "Lo consultamos",
        nota: null,
        no_supo: "Si hay sauna",
        avisos: [],
        ...f.caso,
      },
    }),
  descartarSugerencia: vi.fn(),
  responderConDato: (...a: unknown[]) => f.responderConDato(...a) as unknown,
}));

beforeEach(() => {
  f.quien.permisos = ["belia_ensenar"];
  f.caso.no_supo_visto_en = null;
  f.ensenar.mockReset().mockResolvedValue({ ...f.TODO, preguntas: [] });
  f.responderConDato.mockReset().mockResolvedValue({ estado: "nada" });
});
afterEach(cleanup);

const con = (hijo: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      {hijo}
    </QueryClientProvider>,
  );
const sugerencia = (
  <Sugerencia
    chat={7}
    ultimoMensaje={1}
    reserva=""
    onEnviar={vi.fn()}
    onCorregir={vi.fn()}
  />
);

it("enseña desde una pregunta que no supo, y la pregunta sale", async () => {
  con(<EnsenarABelia onCerrar={vi.fn()} />);
  await screen.findByText("Si hay sauna");
  fireEvent.click(screen.getAllByRole("button", { name: "Enseñar" })[1]);
  fireEvent.change(screen.getByLabelText("No supo: Si hay sauna"), {
    target: { value: "No tenemos sauna." },
  });
  fireEvent.click(screen.getAllByRole("button", { name: "Enseñar" })[0]);
  await waitFor(() => {
    expect(f.ensenar).toHaveBeenCalledWith({
      texto: "No tenemos sauna.",
      id: undefined,
      pregunta: 9,
    });
  });
  await waitFor(() => {
    expect(screen.queryByText("Si hay sauna")).not.toBeInTheDocument();
  });
});

it("en el chat: solo esta vez no lo guarda", async () => {
  con(sugerencia);
  fireEvent.click(await screen.findByRole("button", { name: "Enseñarle" }));
  fireEvent.change(screen.getByLabelText("La respuesta que no sabía"), {
    target: { value: "No tenemos sauna." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Solo esta vez" }));
  await waitFor(() => {
    expect(f.responderConDato).toHaveBeenCalledWith(7, 50, {
      texto: "No tenemos sauna.",
      guardar: false,
    });
  });
});

it("a otra persona no le aparece la caja para enseñar", async () => {
  f.quien.permisos = [];
  con(sugerencia);
  await screen.findByText("Lo consultamos");
  expect(
    screen.queryByRole("button", { name: "Enseñarle" }),
  ).not.toBeInTheDocument();
});

it("lo que es solo de este cliente no se guarda como regla", async () => {
  f.caso.no_supo_visto_en = "2026-12-26T12:00:00Z";
  con(sugerencia);
  fireEvent.click(await screen.findByText("Darle el dato"));
  fireEvent.change(screen.getByLabelText("La respuesta que no sabía"), {
    target: { value: "Hay poca gente" },
  });
  expect(screen.queryByRole("button", { name: "Enseñar" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Solo esta vez" }));
  await waitFor(() =>
    expect(f.responderConDato.mock.calls[0][2]).toMatchObject({
      guardar: false,
    }),
  );
});
