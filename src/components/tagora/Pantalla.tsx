// Fondo de cada pantalla, ocupando todo el celular.
// - "guindo" / "oscuro" / "durazno" / "blanco": color liso.
// - "franja": guindo con una franja durazno a la derecha (como "Erika se presenta").
// - "franjaIzquierda": durazno con una franja guindo a la izquierda (como "Datos y permisos").

export type Fondo = "guindo" | "oscuro" | "durazno" | "blanco" | "franja" | "franjaIzquierda";

const FONDOS: Record<Fondo, string> = {
  guindo: "bg-marca-800 text-white",
  oscuro: "bg-oscuro text-white",
  durazno: "bg-acento-400 text-marca-800",
  blanco: "bg-white text-marca-800",
  franja: "bg-[linear-gradient(90deg,#4a1528_80%,#f2c4ae_80%)] text-white",
  franjaIzquierda: "bg-[linear-gradient(90deg,#4a1528_8%,#f2c4ae_8%)] text-marca-800",
};

export function Pantalla({
  fondo,
  children,
  className = "",
}: {
  fondo: Fondo;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <main className={`flex min-h-dvh w-full flex-1 flex-col ${FONDOS[fondo]}`}>
      <div className={`mx-auto flex w-full max-w-md flex-1 flex-col px-[18px] py-5 ${fondo === "franjaIzquierda" ? "pl-[calc(8%+18px)]" : ""} ${className}`}>
        {children}
      </div>
    </main>
  );
}

/** "TAGORA 2" grande, en la franja (pantalla de presentación). */
export function MarcaGrande({ nombre }: { nombre: string }) {
  return (
    <p aria-hidden="true" className="flex w-full font-condensada text-[min(22vw,96px)] font-bold leading-none">
      <b className="w-4/5 text-center text-white">{nombre.toUpperCase()}</b>
      <b className="w-1/5 text-center text-marca-800">2</b>
    </p>
  );
}
