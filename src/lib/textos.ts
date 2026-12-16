// ¿El texto trae un teléfono, un enlace o una red social? Así nadie se pasa
// el contacto por fuera del equipo. Es la misma regla que tiene la base
// (tiene_datos_de_contacto, en supabase/migrations): acá solo sirve para
// mostrar el error antes; la base lo hace cumplir igual.

const REDES =
  /\b(instagram|insta|ig|tiktok|facebook|face|fb|whatsapp|wsp|wpp|wasap|guasap|telegram|snapchat|snap|onlyfans|twitter|threads)\b/;
const DOMINIO = /[a-z0-9-]+\.(com|net|org|bo|me|io|app|link|ly|co|info|xyz|gg|tv)\b/;

export function tieneDatosDeContacto(texto: string | null | undefined): boolean {
  if (!texto) return false;
  const sinSeparadores = texto.replace(/[\s.()/+-]/g, "");
  const minusculas = texto.toLowerCase();
  const sinTildes = minusculas.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return (
    /\d{7,}/.test(sinSeparadores) ||
    /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly)/.test(minusculas) ||
    DOMINIO.test(minusculas) ||
    /@[A-Za-z0-9_.]{2,}/.test(texto) ||
    REDES.test(sinTildes)
  );
}

export const MENSAJE_SIN_CONTACTO = "Sin teléfonos, enlaces ni redes sociales: el equipo coordina por WhatsApp.";
