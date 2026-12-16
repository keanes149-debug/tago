// Lista cerrada de actividades permitidas. No existe la opción "otro".
// Tiene que coincidir con la tabla `actividades` de la base de datos
// (supabase/migrations). Una prueba revisa que sean iguales.
export const ACTIVIDADES = [
  { slug: "boda", nombre: "Boda" },
  { slug: "cumpleanos", nombre: "Cumpleaños en salón o local" },
  { slug: "cena_empresa", nombre: "Cena de empresa" },
  { slug: "concierto", nombre: "Concierto" },
  { slug: "cine", nombre: "Cine" },
  { slug: "partido", nombre: "Partido" },
  { slug: "feria", nombre: "Feria" },
  { slug: "gimnasio", nombre: "Gimnasio" },
  { slug: "caminata_deporte", nombre: "Caminata o deporte" },
  { slug: "compras", nombre: "Compras" },
  { slug: "tramites", nombre: "Trámites" },
  { slug: "conocer_ciudad", nombre: "Conocer la ciudad" },
] as const;

export type SlugActividad = (typeof ACTIVIDADES)[number]["slug"];

export const SLUGS_ACTIVIDADES = ACTIVIDADES.map((a) => a.slug) as [
  SlugActividad,
  ...SlugActividad[],
];

export function nombreActividad(slug: string): string {
  return ACTIVIDADES.find((a) => a.slug === slug)?.nombre ?? slug;
}

// Sugerencias para el campo "zona". Se puede escribir otra.
export const ZONAS_SUGERIDAS = [
  "Centro (casco viejo)",
  "Equipetrol",
  "Urbarí",
  "Las Palmas",
  "Norte",
  "Sur",
  "Este",
  "Oeste",
  "Urubó",
  "Plan 3000",
  "Villa 1ro de Mayo",
  "Pampa de la Isla",
] as const;
