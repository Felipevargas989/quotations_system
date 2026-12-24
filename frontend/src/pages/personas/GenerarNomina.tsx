import { useState } from "react";
import ConfirmInline from "../../components/ConfirmInline";

/**
 * GENERAR LA NÓMINA PREGUNTA PRIMERO (doc 10 §29, 23-12-2026). Felipe
 * carga los pagos en el banco con esta ventana a la vista y después
 * genera; dos veces la generó sin haberlos cargado (18 y 23-12). La
 * pregunta sale donde estaba el botón, y el «No» cae justo ahí: un doble
 * clic no la contesta que sí.
 */
export default function GenerarNomina({
  resumen,
  generando,
  deshabilitado,
  onGenerar,
}: {
  /** «Nómina 23-12-2026 · 50 personas · $5.791.625». */
  readonly resumen: string;
  readonly generando: boolean;
  readonly deshabilitado: boolean;
  readonly onGenerar: () => void;
}) {
  const [preguntando, setPreguntando] = useState(false);
  if (preguntando)
    return (
      <ConfirmInline
        question={`${resumen}. ¿Ya la cargaste al banco?`}
        yesLabel="Sí, ya la cargué"
        tono="normal"
        busy={generando}
        onYes={onGenerar}
        onNo={() => setPreguntando(false)}
      />
    );
  return (
    <button
      type="button"
      onClick={() => setPreguntando(true)}
      disabled={deshabilitado}
      className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-black disabled:opacity-40 whitespace-nowrap"
    >
      Generar nómina
    </button>
  );
}
