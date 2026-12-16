// Las fotos de celular traen datos escondidos (EXIF): modelo del celular,
// fecha y a veces la ubicación GPS de donde se sacó. Antes de guardar una
// foto, el servidor le borra todo eso.

/** ¿Los bytes son un JPG? (empiezan con FF D8 FF) */
export function esJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/**
 * Devuelve el mismo JPG sin metadatos: quita los bloques APP1 a APP15
 * (EXIF con GPS, XMP, etc.) y los comentarios. Deja la imagen igual.
 * Si el archivo no es un JPG válido, lanza un error.
 */
export function quitarMetadatosJpeg(bytes: Uint8Array): Uint8Array {
  if (!esJpeg(bytes)) throw new Error("No es un JPG.");

  const partes: Uint8Array[] = [bytes.subarray(0, 2)]; // SOI
  let i = 2;

  while (i < bytes.length) {
    if (bytes[i] !== 0xff) throw new Error("JPG dañado.");
    // Puede haber varios FF de relleno seguidos.
    while (bytes[i] === 0xff && bytes[i + 1] === 0xff) i++;
    const marcador = bytes[i + 1];
    if (marcador === undefined) throw new Error("JPG dañado.");

    // SOS (FFDA): desde acá viene la imagen comprimida hasta el final.
    if (marcador === 0xda) {
      partes.push(bytes.subarray(i));
      break;
    }
    // EOI sin imagen
    if (marcador === 0xd9) {
      partes.push(bytes.subarray(i, i + 2));
      break;
    }
    // Marcadores sin largo (RSTn, TEM)
    if ((marcador >= 0xd0 && marcador <= 0xd7) || marcador === 0x01) {
      partes.push(bytes.subarray(i, i + 2));
      i += 2;
      continue;
    }

    const largo = (bytes[i + 2] << 8) | bytes[i + 3];
    if (!largo || largo < 2 || i + 2 + largo > bytes.length) throw new Error("JPG dañado.");
    const fin = i + 2 + largo;

    const esMetadato = (marcador >= 0xe1 && marcador <= 0xef) || marcador === 0xfe;
    if (!esMetadato) partes.push(bytes.subarray(i, fin));
    i = fin;
  }

  const total = partes.reduce((n, p) => n + p.length, 0);
  const salida = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    salida.set(p, pos);
    pos += p.length;
  }
  return salida;
}
