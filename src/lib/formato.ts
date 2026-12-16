import { marca } from "@/config/marca";

const fechaHora = new Intl.DateTimeFormat("es-BO", {
  timeZone: marca.zonaHoraria,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const soloHora = new Intl.DateTimeFormat("es-BO", {
  timeZone: marca.zonaHoraria,
  hour: "2-digit",
  minute: "2-digit",
});

/** "sáb, 20 dic, 15:00 a 19:00" en hora de Bolivia. */
export function rangoPlan(inicio: string, fin: string): string {
  return `${fechaHora.format(new Date(inicio))} a ${soloHora.format(new Date(fin))}`;
}

export function fechaCorta(iso: string): string {
  return fechaHora.format(new Date(iso));
}

/** Fecha de hoy en Bolivia, "2026-12-16". */
export function hoyEnBolivia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: marca.zonaHoraria }).format(new Date());
}

/** Momento actual en milisegundos (se calcula en el servidor, en cada pedido). */
export function ahoraMs(): number {
  return Date.now();
}
