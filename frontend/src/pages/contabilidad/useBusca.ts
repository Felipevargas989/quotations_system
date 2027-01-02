import { useEffect, useState } from "react";

/** Lo escrito y lo que se busca: se pregunta cuando se deja de escribir. */
export function useBusca() {
  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState("");
  useEffect(() => {
    const espera = setTimeout(() => setBusca(texto.trim()), 350);
    return () => clearTimeout(espera);
  }, [texto]);
  return { texto, setTexto, busca };
}
