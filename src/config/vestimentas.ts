// Vestimenta del EVENTO (no es un pedido sobre cómo se viste la otra persona).
// Lista cerrada: tiene que coincidir con el tipo vestimenta_evento de la base.
export const VESTIMENTAS = [
  { valor: "casual", nombre: "Casual" },
  { valor: "elegante_sport", nombre: "Elegante sport" },
  { valor: "formal", nombre: "Formal" },
  { valor: "de_gala", nombre: "De gala" },
] as const;

export type Vestimenta = (typeof VESTIMENTAS)[number]["valor"];
export const VALORES_VESTIMENTA = VESTIMENTAS.map((v) => v.valor) as [Vestimenta, ...Vestimenta[]];

export function nombreVestimenta(valor: string | null): string {
  return VESTIMENTAS.find((v) => v.valor === valor)?.nombre ?? "—";
}
