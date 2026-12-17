import { marca } from "@/config/marca";

const fechaHora = new Intl.DateTimeFormat("es-BO", {
  timeZone: marca.zonaHoraria,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23", // 19:00, no "07:00 p. m."
});

const soloHora = new Intl.DateTimeFormat("es-BO", {
  timeZone: marca.zonaHoraria,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23", // 19:00, no "07:00 p. m."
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

/** "faltan 3 h 20 min", "faltan 45 min" o "ya empezó". */
export function cuantoFalta(iso: string, ahora: number): string {
  const minutos = Math.floor((new Date(iso).getTime() - ahora) / 60_000);
  if (minutos <= 0) return "ya empezó";
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `faltan ${m} min`;
  if (h >= 48) return `faltan ${Math.floor(h / 24)} días`;
  return m === 0 ? `faltan ${h} h` : `faltan ${h} h ${m} min`;
}
