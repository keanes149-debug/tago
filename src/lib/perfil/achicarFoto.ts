// Corre en el celular: achica la foto antes de subirla (menos datos
// móviles) y la pasa a JPG. Al redibujarla en un canvas, también se pierden
// los datos escondidos; igual el servidor los vuelve a borrar por las dudas.

const LADO_MAXIMO = 800;
const CALIDAD = 0.85;

export async function achicarFoto(archivo: File): Promise<Blob> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const ancho = Math.round(imagen.width * escala);
  const alto = Math.round(imagen.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la foto.");
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();

  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", CALIDAD));
  if (!blob) throw new Error("No se pudo procesar la foto.");
  return blob;
}
