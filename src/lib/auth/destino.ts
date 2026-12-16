// Después de entrar con Google, solo se vuelve a páginas nuestras
// (nunca a otra web que alguien ponga en el enlace).
const PERMITIDOS = ["/cuenta", "/admin"];

export function destinoSeguro(valor: string | null | undefined): string {
  if (!valor) return "/cuenta";
  return PERMITIDOS.find((p) => valor === p || valor.startsWith(`${p}/`)) && !valor.includes("//")
    ? valor
    : "/cuenta";
}
