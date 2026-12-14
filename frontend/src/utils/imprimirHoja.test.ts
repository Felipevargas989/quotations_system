// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { cuerpoDeLaHoja, imprimirHoja } from "./imprimirHoja";

/** EL DETALLE DEL DÍA, IMPRIMIBLE (Felipe, 23-11-2026). */
describe("cuerpoDeLaHoja", () => {
  const armar = () => {
    const nodo = document.createElement("div");
    nodo.innerHTML = `
      <h2>lun 23 de nov</h2>
      <div data-no-imprimir><button>Imprimir</button><button>X</button></div>
      <span>Almuerzo</span><input value="">
      <table><tr><td><button class="link">Ana Pérez</button></td><td>9 h</td><td data-dinero>$28.000</td></tr></table>
      <div data-dinero>Total del día $28.000</div>`;
    (nodo.querySelector("input") as HTMLInputElement).value = "13:30";
    return nodo;
  };

  it("la hora tecleada sale escrita, no como campo vacío", () => {
    const html = cuerpoDeLaHoja(armar());
    expect(html).toContain("13:30");
    expect(html).not.toContain("<input");
  });
  it("los botones Imprimir y la ✕ no van en la hoja", () => {
    const html = cuerpoDeLaHoja(armar());
    expect(html).not.toContain("Imprimir");
    expect(html).not.toContain("data-no-imprimir");
  });
  it("sin dinero: ni el pago ni el total del día", () => {
    const html = cuerpoDeLaHoja(armar());
    expect(html).not.toContain("$");
    expect(html).not.toContain("Total del día");
  });
  it("lo demás va igual, y sin botones", () => {
    const html = cuerpoDeLaHoja(armar());
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("9 h");
    expect(html).not.toContain("<button");
  });
  it("lo solo de la hoja aparece en ella y la pantalla no cambia (28-11-2026)", () => {
    const nodo = document.createElement("div");
    nodo.innerHTML = `<table><tr><td>Garzón</td><td class="hidden" data-solo-hoja>Montar mesas</td><td data-no-imprimir>freelance</td></tr></table>`;
    const html = cuerpoDeLaHoja(nodo);
    expect(html).toContain("Montar mesas");
    expect(html).not.toContain("hidden");
    expect(html).not.toContain("freelance");
    expect(
      nodo.querySelector("[data-solo-hoja]")?.classList.contains("hidden"),
    ).toBe(true);
  });
  it("no toca la pantalla", () => {
    const nodo = armar();
    cuerpoDeLaHoja(nodo);
    expect(nodo.querySelector("input")).not.toBeNull();
    expect(nodo.querySelectorAll("button").length).toBe(3);
  });
});

/** COMO EL PDF DE LA COTIZACIÓN: el diálogo sale solo, sin otro botón
 *  (Felipe, 23-11-2026). */
describe("imprimirHoja", () => {
  it("abre la hoja con el nombre del archivo y lanza imprimir sola", () => {
    let html = "";
    const abrir = vi.spyOn(window, "open").mockReturnValue({
      document: {
        write: (h: string) => {
          html += h;
        },
        close: () => undefined,
      },
    } as unknown as Window);
    const nodo = document.createElement("div");
    nodo.textContent = "lun 23 de nov";
    imprimirHoja(nodo, "Personal - lunes 23 de noviembre");
    abrir.mockRestore();
    expect(html).toContain("<title>Personal - lunes 23 de noviembre</title>");
    expect(html).toContain("window.print()");
    expect(html).not.toContain("<button");
  });
  it("sale todo aunque sean varias hojas: la tabla se parte, la fila no (28-11-2026)", () => {
    let html = "";
    const abrir = vi.spyOn(window, "open").mockReturnValue({
      document: {
        write: (h: string) => {
          html += h;
        },
        close: () => undefined,
      },
    } as unknown as Window);
    imprimirHoja(
      document.createElement("div"),
      "Personal - sábado 28 de noviembre",
    );
    abrir.mockRestore();
    // Antes: "table, tr { page-break-inside:avoid }" mandaba la tabla de
    // planta entera a otra hoja y dejaba su título solo al pie.
    expect(html).not.toMatch(/table\s*,\s*tr\s*\{\s*page-break-inside/);
    expect(html).toContain("tr { break-inside:avoid");
    expect(html).toContain("[data-titulo-hoja] { break-after:avoid");
    expect(html).toContain('<main class="hoja">');
  });
  it("los bloques saltan enteros a la hoja siguiente (05-12-2026)", () => {
    let html = "";
    const abrir = vi.spyOn(window, "open").mockReturnValue({
      document: {
        write: (h: string) => {
          html += h;
        },
        close: () => undefined,
      },
    } as unknown as Window);
    imprimirHoja(document.createElement("div"), "Plan del día");
    abrir.mockRestore();
    expect(html).toContain("[data-bloque-hoja] { break-inside:avoid");
  });
  it("por cargo: la columna del evento en vez de la del cargo, y las tareas de 48 mm (10-12-2026)", () => {
    let html = "";
    const abrir = vi.spyOn(window, "open").mockReturnValue({
      document: {
        write: (h: string) => {
          html += h;
        },
        close: () => undefined,
      },
    } as unknown as Window);
    imprimirHoja(document.createElement("div"), "Plan del día");
    abrir.mockRestore();
    expect(html).toContain('th[data-hoja-col="evento"] { width:13mm; }');
    expect(html).not.toContain('data-hoja-col="cargo"');
    expect(html).toContain('th[data-hoja-col="tarea"] { width:48mm; }');
    // 13 + 23 + 15 + 48 + 48 + 11 = 158 mm de 192: la persona, ~34 mm.
    const anchos = [
      ...html.matchAll(/th\[data-hoja-col="(\w+)"\] \{ width:(\d+)mm/g),
    ];
    const suma = anchos.reduce(
      (t, [, col, mm]) => t + Number(mm) * (col === "tarea" ? 2 : 1),
      0,
    );
    expect(suma).toBe(158);
    expect(html).toContain(
      'td[data-hoja-col="horario"] { white-space:nowrap; }',
    );
  });

  it("una celda de ancho completo cruza solo las columnas que quedan en la hoja (10-12-2026)", () => {
    const nodo = document.createElement("div");
    nodo.innerHTML = `<table data-tabla-gente><thead><tr>
      <th>Persona</th><th data-no-imprimir>Tipo</th><th data-dinero>Pago</th>
      <th data-solo-hoja class="hidden">Llegó</th></tr></thead>
      <tbody><tr><td colspan="3" data-ancho-completo>Garzón</td></tr></tbody></table>`;
    const hoja = document.createElement("div");
    hoja.innerHTML = cuerpoDeLaHoja(nodo);
    expect(hoja.querySelectorAll("th")).toHaveLength(2);
    expect(hoja.querySelector("td")?.getAttribute("colspan")).toBe("2");
  });

  it("con los colores de la empresa, y unos de la casa si no tiene o vienen malos (14-12-2026)", () => {
    const hojaCon = (marca?: Parameters<typeof imprimirHoja>[2]) => {
      let html = "";
      const abrir = vi.spyOn(window, "open").mockReturnValue({
        document: {
          write: (h: string) => {
            html += h;
          },
          close: () => undefined,
        },
      } as unknown as Window);
      imprimirHoja(document.createElement("div"), "Plan del día", marca);
      abrir.mockRestore();
      return html;
    };
    const propia = hojaCon({ primary: "#213A33", secondary: "#E9E2D3" });
    expect(propia).toContain("border-bottom:3px solid #213A33");
    expect(propia).toContain("[data-franja-cargo] { background:#E9E2D3");
    expect(hojaCon()).toContain("border-bottom:3px solid #1e3a8a");
    expect(hojaCon({ primary: "red;}</style>" })).not.toContain("red;}");
  });
});
