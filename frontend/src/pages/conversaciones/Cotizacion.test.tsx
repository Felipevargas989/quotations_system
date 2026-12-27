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
import type { CotizacionDelChat } from "../../services/conversaciones.service";
import Cotizacion from "./Cotizacion";

const crear = vi.fn();
const enviar = vi.fn();
const quitar = vi.fn();
vi.mock("../../services/conversaciones.service", () => ({
  crearCotizacionDelChat: (...a: unknown[]) => crear(...a) as unknown,
  enviarCotizacionDelChat: (...a: unknown[]) => enviar(...a) as unknown,
  descartarCotizacionDelChat: (...a: unknown[]) => quitar(...a) as unknown,
}));

const EVENTO: CotizacionDelChat = {
  id: 4,
  estado: "preparada",
  tipo_evento: "Almuerzo o Cena",
  fecha: "2027-01-18",
  fecha_termino: null,
  adultos: 20,
  ninos: 5,
  alojan: false,
  pedido: "Almuerzo y once",
  tipo_cliente: "Particulares",
  grupo: null,
  nombre: "Ana Prueba",
  telefono: "+56911112222",
  correo: null,
  cotizacion_id: null,
  por_revisar: [],
  cotizacion: null,
  se_puede: true,
};
const pintar = (c: Partial<CotizacionDelChat> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Cotizacion
        chat={7}
        cotizacion={{ ...EVENTO, ...c }}
        onCambio={vi.fn()}
      />
    </QueryClientProvider>,
  );
const LISTA: Partial<CotizacionDelChat> = {
  estado: "lista",
  cotizacion_id: "q1",
  cotizacion: { numero: 900, estado: "solicitada", total: 500000 },
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("crea la cotización con lo que juntó Bela", async () => {
  crear.mockResolvedValue(EVENTO);
  pintar();
  expect(screen.getByText(/25 personas/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Crear cotización"));
  await waitFor(() => expect(crear).toHaveBeenCalledWith(7, 4));
});

it("no manda el PDF hasta que se confirma", async () => {
  enviar.mockResolvedValue(EVENTO);
  pintar({ ...LISTA, por_revisar: ["Ese día ya hay un evento aceptado."] });
  expect(screen.getByText("$500.000")).toBeInTheDocument();
  expect(screen.getByText(/ya hay un evento/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Enviar por el chat"));
  expect(enviar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, enviar"));
  await waitFor(() => expect(enviar).toHaveBeenCalledWith(7, 4));
});

it("quien no trabaja ese cliente no la crea ni la manda", () => {
  pintar({ se_puede: false });
  expect(screen.getByText("Crear cotización")).toBeDisabled();
});

it("la que ya salió por correo se queda, y la X la quita", async () => {
  quitar.mockResolvedValue(undefined);
  pintar({
    ...LISTA,
    cotizacion: { numero: 903, estado: "enviada", total: 772800 },
  });
  expect(screen.getByText(/Cotización ya enviada/)).toBeInTheDocument();
  expect(screen.getByText("Enviar por el chat")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Quitar del chat"));
  await waitFor(() => expect(quitar).toHaveBeenCalledWith(7, 4));
});

it("la que no se ha enviado pregunta antes de quitarla", async () => {
  quitar.mockResolvedValue(undefined);
  pintar(LISTA);
  fireEvent.click(screen.getByLabelText("Quitar del chat"));
  expect(quitar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, quitar"));
  await waitFor(() => expect(quitar).toHaveBeenCalledWith(7, 4));
});
