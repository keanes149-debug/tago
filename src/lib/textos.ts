// ¿El texto trae un teléfono, un enlace o una red social? Así nadie se pasa
// el contacto por fuera del equipo. Es la misma regla que tiene la base
// (tiene_datos_de_contacto, en supabase/migrations): acá solo sirve para
// mostrar el error antes; la base lo hace cumplir igual.

const REDES =
  /\b(instagram|insta|ig|tiktok|facebook|face|fb|whatsapp|wsp|wpp|wasap|guasap|telegram|snapchat|snap|onlyfans|twitter|threads)\b/;
const DOMINIO = /[a-z0-9-]+\.(com|net|org|bo|me|io|app|link|ly|co|info|xyz|gg|tv)\b/;

export function tieneDatosDeContacto(texto: string | null | undefined): boolean {
  if (!texto) return false;
  // Antes de buscar teléfonos se quitan las horas ("14.00", "8:30", "9h00")
  // y los rangos de horas ("14-18"). Solo si son horas reales y sin dígitos
  // pegados: "700-12-345" sigue siendo un teléfono.
  const sinHorarios = texto
    .replace(/(^|[^0-9.:])([01]?[0-9]|2[0-3])[.:hH][0-5][0-9](?![0-9]|[.:][0-9])/g, "$1 ")
    .replace(
      /(^|[^0-9.:–—-])([01]?[0-9]|2[0-4])\s*[-–—]\s*([01]?[0-9]|2[0-4])(?![0-9.:]|\s*[-–—]\s*[0-9])/g,
      "$1 ",
    );
  const sinSeparadores = sinHorarios.replace(/[\s.()/+–—-]/g, "");
  const minusculas = texto.toLowerCase();
  const sinTildes = minusculas.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return (
    /\d{7,}/.test(sinSeparadores) ||
    /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly)/.test(minusculas) ||
    DOMINIO.test(minusculas) ||
    /@[A-Za-z0-9_.]{2,}/.test(texto) ||
    REDES.test(sinTildes)
  );
}

export const MENSAJE_SIN_CONTACTO = "Sin teléfonos, enlaces ni redes sociales: el equipo coordina por WhatsApp.";

/** Hoteles, moteles, alojamientos y deptos: no se aceptan (misma regla que la base). */
export function tieneLugarProhibido(texto: string | null | undefined): boolean {
  if (!texto) return false;
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /\b(motel|moteles|hotel|hoteles|alojamiento|alojamientos|depto|deptos)\b/.test(t);
}

export const MENSAJE_LUGAR_PROHIBIDO = "Solo lugares públicos: nada de hoteles, moteles, alojamientos ni deptos.";
