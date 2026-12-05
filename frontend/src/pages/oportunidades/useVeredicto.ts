import { useQuery } from "@tanstack/react-query";
import { getAdjuntos } from "../../services/oportunidades.service";
import { getVeredicto } from "../../services/veredicto.service";
import { claveDeLaPostulacion } from "./useGeneraciones";

// EL VEREDICTO DE «VALIDAR TODO», UNO PARA TODA LA FICHA (decisión 159.3,
// 05-12). Lo pinta «Validar todo» y, desde la 159.3, también «Bases y
// criterios»: cómo vas en los documentos, lo que te deja fuera y lo que
// tienes que presentar. Nadie más calcula si un documento está: lo dice el
// motor (`el-veredicto.ts`).

export const claveDelVeredicto = (oportunidadId: number) => [
  "oportunidades",
  "validacion",
  oportunidadId,
  "veredicto",
];

export function useVeredicto(oportunidadId: number) {
  // Lo que cambia en «Mi postulación» (subir, firmar, editar) cambia el
  // veredicto: entra a la clave para que se vuelva a pedir.
  const { data: postulacion = [] } = useQuery({
    queryKey: claveDeLaPostulacion(oportunidadId),
    queryFn: () => getAdjuntos(oportunidadId, "postulacion"),
  });
  const marca = postulacion
    .map((a) => `${a.id}:${a.origen}:${a.editado_en ?? a.creado_en}`)
    .join("|");
  return useQuery({
    queryKey: [...claveDelVeredicto(oportunidadId), marca],
    queryFn: () => getVeredicto(oportunidadId),
    refetchInterval: (q) =>
      q.state.data?.cartel === "validando" ? 5000 : false,
  });
}
