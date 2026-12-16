// Idiomas que se pueden marcar en el perfil. La base de datos acepta
// solo estos códigos (supabase/migrations, perfiles_idiomas).
export const IDIOMAS = [
  { codigo: "es", nombre: "Español" },
  { codigo: "en", nombre: "Inglés" },
  { codigo: "pt", nombre: "Portugués" },
  { codigo: "qu", nombre: "Quechua" },
  { codigo: "gn", nombre: "Guaraní" },
  { codigo: "ay", nombre: "Aymara" },
  { codigo: "fr", nombre: "Francés" },
  { codigo: "de", nombre: "Alemán" },
  { codigo: "it", nombre: "Italiano" },
] as const;

export type CodigoIdioma = (typeof IDIOMAS)[number]["codigo"];

export const CODIGOS_IDIOMAS = IDIOMAS.map((i) => i.codigo) as [CodigoIdioma, ...CodigoIdioma[]];

export function nombreIdioma(codigo: string): string {
  return IDIOMAS.find((i) => i.codigo === codigo)?.nombre ?? codigo;
}
