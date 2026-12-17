import { marca } from "@/config/marca";

/**
 * Logo de la app, 148 × 42.
 * - "oscuro": va sobre el fondo guindo (portada).
 * - "claro": va sobre fondo blanco.
 */
export function Logo({ variante, prioridad = false }: { variante: "oscuro" | "claro"; prioridad?: boolean }) {
  return (
    // Es un SVG chico y fijo: no hace falta optimizarlo.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={variante === "oscuro" ? "/logo-oscuro.svg" : "/logo-claro.svg"}
      alt={marca.nombre}
      width={148}
      height={42}
      fetchPriority={prioridad ? "high" : undefined}
      className="block h-[42px] w-[148px]"
    />
  );
}
