// Los mensajes de error de nuestras funciones de la base están en español
// y se pueden mostrar. Los de Postgres (en inglés, con nombres internos)
// no: para esos mostramos un mensaje general.

const CODIGOS_PROPIOS = new Set(["23514", "TG001", "TG002", "TG003", "42501", "P0002", "54000"]);

export function mensajeDeError(
  error: { code?: string; message?: string } | null | undefined,
  porDefecto = "Algo salió mal. Probá de nuevo en un rato.",
): string {
  if (!error) return porDefecto;
  const m = error.message ?? "";
  const tecnico = /violates|permission denied|relation|column|function|syntax|null value/i.test(m);
  if (error.code && CODIGOS_PROPIOS.has(error.code) && m && !tecnico) return m;
  return porDefecto;
}

export type EstadoAccion = { error?: string; ok?: string };
