import { expect, it } from "vitest";
import { achicarFoto, medidas } from "./achicarFoto";

it("una foto grande queda en 2048 por su lado largo, sin deformarse", () => {
  expect(medidas(4032, 3024)).toEqual({ ancho: 2048, alto: 1536 });
  expect(medidas(800, 600)).toEqual({ ancho: 800, alto: 600 });
});

it("un PDF y una foto liviana quedan como están", async () => {
  const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });
  const foto = new File(["x"], "a.jpg", { type: "image/jpeg" });
  expect(await achicarFoto(pdf)).toBe(pdf);
  expect(await achicarFoto(foto)).toBe(foto);
});
