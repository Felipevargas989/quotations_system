import { describe, expect, it } from "vitest";
import {
  aPantalla,
  cabe,
  envolver,
  leerPantalla,
  partirLinea,
  partirTarea,
  posEnPantalla,
  SANGRIA,
  tareasLimpias,
  TOPE_TAREA,
  aNotas,
  conNota,
  sinNota,
} from "./tareasEnLineas";

describe("tareasEnLineas (doc 10 §21, 05-12-2026)", () => {
  it("el tope de las casillas AM y PM es 22", () => {
    expect(TOPE_TAREA).toBe(22);
  });
  it("cada tarea lleva su punto en pantalla y se guarda sin él", () => {
    expect(aPantalla(["Montar", "Lavar"])).toBe("• Montar\n• Lavar");
    expect(leerPantalla("• Montar\n• Lavar").tareas).toEqual([
      "Montar",
      "Lavar",
    ]);
  });
  it("2 líneas de 22 por tarea: la 2.ª con sangría y sin punto, cortada por palabras", () => {
    const treinta = "Montar mesas y sillas del hall";
    expect(treinta).toHaveLength(30);
    expect(envolver(treinta).map((s) => s.texto)).toEqual([
      "Montar mesas y sillas",
      "del hall",
    ]);
    expect(aPantalla([treinta])).toBe(
      `• Montar mesas y sillas\n${SANGRIA}del hall`,
    );
    expect(cabe(treinta)).toBe(true);
    // 44 llenan las 2 líneas; una letra más ya no cabe.
    const llena = "Revisar baños y duchas antes de las 15 horas";
    expect(llena).toHaveLength(44);
    expect(envolver(llena).map((s) => s.texto.length)).toEqual([22, 21]);
    expect(cabe(llena)).toBe(true);
    expect(cabe(`${llena}s`)).toBe(false);
    // 44 que por palabras pedirían 3 líneas tampoco caben.
    expect(cabe("Poner manteles y servilletas rojas en el bar")).toBe(false);
  });
  it("leer la casilla de vuelta: la 2.ª línea es la misma tarea, y el cursor se ubica", () => {
    const tareas = ["Montar mesas y sillas del hall", "Lavar"];
    const texto = aPantalla(tareas);
    const leido = leerPantalla(texto, texto.indexOf("hall"));
    expect(leido.tareas).toEqual(tareas);
    expect(leido).toMatchObject({ i: 0, off: tareas[0].indexOf("hall") });
    expect(posEnPantalla(tareas, 0, tareas[0].indexOf("hall"))).toBe(
      texto.indexOf("hall"),
    );
    // Una palabra más larga que la línea se parte sin agregar espacios.
    const larga = "x".repeat(30);
    expect(leerPantalla(aPantalla([larga])).tareas).toEqual([larga]);
  });
  it("lo pegado que no cabe se parte en tareas que caben, por palabras", () => {
    const partes = partirTarea(
      "Montar el salón grande con mesas redondas y manteles blancos para la cena",
    );
    expect(partes.length).toBeGreaterThan(1);
    for (const p of partes) expect(cabe(p)).toBe(true);
    expect(partes.join(" ")).toBe(
      "Montar el salón grande con mesas redondas y manteles blancos para la cena",
    );
  });
  it("parte por palabras; a la mitad solo una palabra más larga que el tope", () => {
    expect(partirLinea("uno dos tres cuatro", 8)).toEqual([
      "uno dos",
      "tres",
      "cuatro",
    ]);
    expect(partirLinea("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });
  it("lo que se guarda: sin líneas vacías ni espacios de más; vacío es null", () => {
    expect(tareasLimpias(" Montar \n\n  Lavar ")).toBe("Montar\nLavar");
    expect(tareasLimpias(" \n ")).toBeNull();
  });
  it("Notas del día: cada línea es una nota; agregar al final, quitar por posición", () => {
    expect(aNotas(" Sacar \n\n Bus")).toEqual([
      { id: 0, texto: "Sacar" },
      { id: 1, texto: "Bus" },
    ]);
    expect(conNota("Sacar", " Bus ")).toBe("Sacar\nBus");
    expect(sinNota("Sacar", 0)).toBeNull();
  });
});
