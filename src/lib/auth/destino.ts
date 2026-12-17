// Después de entrar con Google, solo se vuelve a páginas nuestras
// (nunca a otra web que alguien ponga en el enlace). Por defecto se va a
// /inicio, que decide la pantalla según cómo está la cuenta.
const PERMITIDOS = ["/inicio", "/cuenta", "/admin", "/eventos", "/planes"];
const POR_DEFECTO = "/inicio";

export function destinoSeguro(valor: string | null | undefined): string {
  if (!valor) return POR_DEFECTO;
  return PERMITIDOS.find((p) => valor === p || valor.startsWith(`${p}/`)) && !valor.includes("//")
    ? valor
    : POR_DEFECTO;
}
