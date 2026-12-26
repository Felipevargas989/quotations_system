// UNA FOTO DEL CELULAR PESA MÁS DE LO QUE RECIBE UN CHAT (doc 28 §87): se
// achica antes de subirla. Un PDF y una foto liviana quedan como están.

const LIVIANA = 1.5 * 1024 * 1024;
const LADO_MAXIMO = 2048;
const TAL_CUAL = new Set(["image/jpeg", "image/png"]);

export const NO_SE_LEE = "Esa foto no se pudo leer. Prueba con una JPG o PNG";

/** Cuánto mide achicada, sin deformarla. */
export const medidas = (ancho: number, alto: number) => {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
  return {
    ancho: Math.round(ancho * escala),
    alto: Math.round(alto * escala),
  };
};

export async function achicarFoto(archivo: File): Promise<File> {
  if (!archivo.type.startsWith("image/")) return archivo;
  if (TAL_CUAL.has(archivo.type) && archivo.size <= LIVIANA) return archivo;
  const foto = await createImageBitmap(archivo).catch(() => {
    throw new Error(NO_SE_LEE);
  });
  const { ancho, alto } = medidas(foto.width, foto.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error(NO_SE_LEE);
  // Lo transparente quedaría negro al pasar a JPG.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(foto, 0, 0, ancho, alto);
  foto.close();
  const listo = await new Promise<Blob | null>((r) =>
    lienzo.toBlob(r, "image/jpeg", 0.85),
  );
  if (!listo) throw new Error(NO_SE_LEE);
  return new File([listo], `${archivo.name.replace(/\.[^.]*$/, "")}.jpg`, {
    type: "image/jpeg",
  });
}
