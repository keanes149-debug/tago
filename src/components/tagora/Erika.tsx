// Erika, la guía, con su globo. El texto del globo es texto real (se puede
// leer en voz alta) y avisa a los lectores de pantalla cuando cambia.

export type Pose = "feliz" | "saluda" | "calma" | "guino" | "duda" | "triste";

const COLITA = (
  <svg className="colita" viewBox="0 0 34 38" aria-hidden="true">
    <path d="M2 0C8 14 8 24 1 36 18 30 28 16 30 0" fill="#fff" stroke="#1E1015" strokeWidth="4" strokeLinejoin="round" />
  </svg>
);

/** Solo el globo. `colita` es dónde sale la colita (porcentaje desde la izquierda). */
export function Globo({
  children,
  chico = false,
  colita = "62%",
  className = "",
}: {
  children: React.ReactNode;
  chico?: boolean;
  colita?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`globo anima-globo ${chico ? "chico" : ""} ${className}`}
      style={{ "--colita": colita } as React.CSSProperties}
    >
      {children}
      {COLITA}
    </div>
  );
}

/** La imagen de Erika en una pose. */
export function ImagenErika({
  pose,
  ancho = 104,
  prioridad = false,
  llenar = false,
  className = "",
}: {
  pose: Pose;
  ancho?: number;
  prioridad?: boolean;
  /** Ocupa todo el lugar de su contenedor (sin ancho fijo). */
  llenar?: boolean;
  className?: string;
}) {
  return (
    // Imágenes chicas (webp de ~25 KB): no hace falta optimizarlas.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/erika/${pose}.webp`}
      alt=""
      width={ancho}
      height={ancho}
      loading={prioridad ? "eager" : "lazy"}
      decoding="async"
      className={`anima-erika shrink-0 object-contain ${llenar ? "size-full" : "h-auto"} ${className}`}
      style={llenar ? undefined : { width: ancho }}
    />
  );
}

/** Erika al costado y el globo arriba, como en la demo. */
export function ErikaDice({
  pose,
  children,
  ancho = 100,
  chico = true,
  prioridad = false,
  className = "",
}: {
  pose: Pose;
  children: React.ReactNode;
  ancho?: number;
  chico?: boolean;
  prioridad?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-end ${className}`}>
      <ImagenErika pose={pose} ancho={ancho} prioridad={prioridad} className="-ml-2" />
      <Globo chico={chico} colita="4%" className="mb-9 flex-1">
        {children}
      </Globo>
    </div>
  );
}
