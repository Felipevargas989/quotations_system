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
import type {
  RespuestaGuardada,
  SugerenciaDeBelia,
} from "../../services/conversaciones.service";
import CajaDeRespuesta from "./CajaDeRespuesta";
import Respuestas from "./Respuestas";

const { subirAlChat, responder, guardar, getSugerencia, quien, ADULTOS } =
  vi.hoisted(() => ({
    subirAlChat: vi.fn(),
    responder: vi.fn(),
    guardar: vi.fn(),
    getSugerencia: vi.fn(),
    quien: {
      permisos: ["belia_ensenar"],
      user: { id: "u1" },
      userName: "Ana",
    },
    ADULTOS: {
      id: 4,
      atajo: "adultos mayores",
      texto: "El día completo vale $34.300.",
      pdf: { nombre: "Full day.pdf", ruta: "c1/respuestas-guardadas/a.pdf" },
      belia: true,
      cuando: "Un club pregunta",
    } as RespuestaGuardada,
  }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => quien }));
vi.mock("../../services/storage.service", () => ({
  uploadPdfDeRespuesta: vi.fn(),
  uploadArchivoDelChat: (...a: unknown[]) => subirAlChat(...a) as unknown,
  resolveStorageUrl: vi.fn(),
}));
vi.mock("../../services/conversaciones.service", () => ({
  responder: (...a: unknown[]) => responder(...a) as unknown,
  guardarRespuesta: (...a: unknown[]) => guardar(...a) as unknown,
  getSugerencia: () => getSugerencia() as unknown,
  getRespuestas: () => Promise.resolve([ADULTOS]),
  avisarQueEscribo: () => Promise.resolve(),
  borrarRespuesta: vi.fn(),
  descartarSugerencia: vi.fn(),
}));

beforeEach(() => {
  sessionStorage.clear();
  quien.permisos = ["belia_ensenar"];
  responder.mockReset().mockResolvedValue({ enviado: true, motivo: null });
  guardar.mockReset().mockResolvedValue([ADULTOS]);
  getSugerencia.mockReset().mockResolvedValue({ estado: "nada" });
});
afterEach(cleanup);

const con = (hijo: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      {hijo}
    </QueryClientProvider>,
  );
const caja = (espera: number | null = null) =>
  con(
    <CajaDeRespuesta
      chat={7}
      activo
      esperaRespuesta={espera}
      onEnviado={vi.fn()}
    />,
  );
const elegir = async () => {
  fireEvent.change(screen.getByLabelText("Respuesta"), {
    target: { value: "/adul" },
  });
  fireEvent.mouseDown(await screen.findByRole("option"));
};

it("la respuesta elegida con «/» sale con su PDF", async () => {
  caja();
  await elegir();
  expect(screen.getByText("Full day.pdf")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Enviar/ }));
  await waitFor(() =>
    expect(responder).toHaveBeenCalledWith(7, ADULTOS.texto, undefined, 4),
  );
  expect(screen.queryByText("Full day.pdf")).toBeNull();
});

it("una foto se adjunta con el clip y puede salir sin texto (§87)", async () => {
  subirAlChat.mockResolvedValue({
    success: true,
    url: "c1/conversaciones/7/x.jpg",
  });
  caja();
  const foto = new File(["x"], "salon.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Foto o PDF"), {
    target: { files: [foto] },
  });
  expect(await screen.findByText("salon.jpg")).toBeInTheDocument();
  expect(subirAlChat).toHaveBeenCalledWith(foto, 7);
  // Escribir y borrar no se lleva lo que subió la persona.
  const donde = screen.getByLabelText("Respuesta");
  fireEvent.change(donde, { target: { value: "a" } });
  fireEvent.change(donde, { target: { value: "" } });
  expect(screen.getByText("salon.jpg")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Enviar/ }));
  await waitFor(() =>
    expect(responder).toHaveBeenCalledWith(7, "", undefined, {
      nombre: "salon.jpg",
      ruta: "c1/conversaciones/7/x.jpg",
    }),
  );
  expect(screen.queryByText("salon.jpg")).toBeNull();
});

it("un emoticón entra donde está el cursor", () => {
  caja();
  const donde = screen.getByLabelText<HTMLTextAreaElement>("Respuesta");
  fireEvent.change(donde, { target: { value: "Hola, Ana" } });
  donde.setSelectionRange(4, 4);
  fireEvent.click(screen.getByRole("button", { name: "Emoticones" }));
  fireEvent.click(screen.getByRole("button", { name: "👋" }));
  expect(donde.value).toBe("Hola👋, Ana");
  fireEvent.change(donde, { target: { value: "" } });
});

it("el PDF se puede quitar, y vuelve si el mensaje no salió", async () => {
  caja();
  await elegir();
  fireEvent.click(screen.getByLabelText("Quitar el PDF"));
  fireEvent.click(screen.getByRole("button", { name: /Enviar/ }));
  await waitFor(() =>
    expect(responder).toHaveBeenCalledWith(
      7,
      ADULTOS.texto,
      undefined,
      undefined,
    ),
  );
  responder.mockResolvedValue({ enviado: false, motivo: "no" });
  await elegir();
  fireEvent.click(screen.getByRole("button", { name: /Enviar/ }));
  expect(await screen.findByText("Full day.pdf")).toBeInTheDocument();
});

it("«Enviar así» manda el PDF que eligió Bela", async () => {
  getSugerencia.mockResolvedValue({
    estado: "lista",
    sugerencia: {
      id: 9,
      accion: "responder",
      texto: "Hola",
      nota: null,
      no_supo: null,
      se_apoya_en: null,
      avisos: [],
      respuesta_id: 4,
      respuesta: { pdf: ADULTOS.pdf },
    } satisfies SugerenciaDeBelia,
  });
  caja(50);
  expect(await screen.findByText("Full day.pdf")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Enviar así" }));
  await waitFor(() => expect(responder).toHaveBeenCalledWith(7, "Hola", 9, 4));
});

it("para Bela hay que decir cuándo la usa", async () => {
  con(<Respuestas respuestas={[ADULTOS]} onCerrar={vi.fn()} />);
  fireEvent.click(screen.getByText("Editar"));
  const cuando = screen.getByLabelText("Cuándo la usa");
  fireEvent.change(cuando, { target: { value: " " } });
  expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
  fireEvent.change(cuando, { target: { value: "Un club" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() =>
    expect(guardar).toHaveBeenCalledWith(
      expect.objectContaining({ id: 4, belia: true, cuando: "Un club" }),
    ),
  );
});

it("quien no administra no cambia lo que usa Bela", () => {
  quien.permisos = [];
  con(<Respuestas respuestas={[ADULTOS]} onCerrar={vi.fn()} />);
  expect(screen.queryByText("Editar")).toBeNull();
  expect(screen.queryByRole("switch")).toBeNull();
});

it("se busca por el nombre o por una parte del texto", () => {
  const camas = {
    ...ADULTOS,
    id: 5,
    atajo: "cabaña camas",
    texto: "Todas tienen una cama de 2 plazas",
  };
  con(<Respuestas respuestas={[ADULTOS, camas]} onCerrar={vi.fn()} />);
  const buscar = (value: string) =>
    fireEvent.change(screen.getByLabelText("Buscar respuesta"), {
      target: { value },
    });
  buscar("plazas");
  expect(screen.getByText("cabaña camas")).toBeInTheDocument();
  expect(screen.queryByText(ADULTOS.atajo)).toBeNull();
  buscar("adultos");
  expect(screen.getByText(ADULTOS.atajo)).toBeInTheDocument();
  buscar("tinaja de vino");
  expect(screen.getByText(/Ninguna calza/)).toBeInTheDocument();
});
