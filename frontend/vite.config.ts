import { defineConfig, type Rollup } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// LA VISTA PREVIA DEL LINK DE TURNOS (doc 10 §27, 12-12-2026). WhatsApp lee
// el HTML sin ejecutar la app: para /t/… se publica una copia de la portada
// con su propio título. Genérica a propósito: sin nombres ni montos.
const vistaPreviaDeTurnos = () => ({
  name: "vista-previa-de-turnos",
  apply: "build" as const,
  enforce: "post" as const,
  generateBundle(this: Rollup.PluginContext, _: unknown, paquete: Rollup.OutputBundle) {
    const portada = paquete["index.html"];
    if (portada?.type !== "asset") return;
    const html = String(portada.source)
      .replace("<title>Eventia</title>", "<title>Tus turnos</title>")
      .replace(
        "</head>",
        `  <meta property="og:title" content="Tus turnos" />
    <meta property="og:description" content="Revísalos y confirma si puedes venir." />
    <meta property="og:image" content="https://www.eventi-app.com/apple-touch-icon.png" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="referrer" content="no-referrer" />
  </head>`,
      );
    this.emitFile({ type: "asset", fileName: "turnos.html", source: html });
  },
});

// FASE 1.2 (27-07-2026): la fórmula del dinero vive en el backend
// (api-rest/src/quotations/utils/money.ts) y el frontend la importa TAL
// CUAL con el alias @dinero. UNA cuenta para cotizador, Post-Venta y
// backend; si cambia, cambia para los tres a la vez.
export default defineConfig({
  plugins: [react(), vistaPreviaDeTurnos()],
  resolve: {
    alias: {
      "@dinero": path.resolve(
        __dirname,
        "../api-rest/src/quotations/utils/money.ts",
      ),
      // 03-11-2026: lo que lleva cada evento (insumos, mobiliario, costo),
      // la misma cuenta para las pantallas y para BelIA.
      "@consolidacion": path.resolve(
        __dirname,
        "../api-rest/src/logistics/utils/consolidacion.ts",
      ),
      // 08-11-2026 (decisión 119, parte 3b): quién hace cada papel que
      // piden las bases, la misma regla para «Armar postulación» y para
      // «Lo que tienes que presentar».
      // 11-12-2026 (doc 14 «Pagaron de más», punto 9): el saldo del evento,
      // la misma cuenta para Post-Venta y para el portal del cliente.
      "@saldo": path.resolve(
        __dirname,
        "../api-rest/src/payments/saldo-del-evento.ts",
      ),
      "@los-papeles": path.resolve(
        __dirname,
        "../api-rest/src/oportunidades/postulacion/los-papeles.ts",
      ),
    },
  },
  server: {
    // El dev server debe poder leer api-rest/ (está fuera de frontend/)
    fs: { allow: [path.resolve(__dirname, "..")] },
  },
});
