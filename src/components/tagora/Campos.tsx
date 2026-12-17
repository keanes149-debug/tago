// Campos de formulario con el estilo de Tagora.

export function ErrorCampo({ id, texto }: { id?: string; texto?: string | null }) {
  if (!texto) return null;
  return (
    <p id={id} role="alert" className="text-[15px] font-semibold text-[#a3131f]">
      {texto}
    </p>
  );
}

/** Etiqueta + campo + ayuda + error. El campo va como hijo. */
export function Campo({
  etiqueta,
  ayuda,
  error,
  children,
  className = "",
}: {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`campo ${className}`}>
      {etiqueta}
      {children}
      {ayuda && !error && <small>{ayuda}</small>}
      <ErrorCampo texto={error} />
    </label>
  );
}

/** Casilla grande, con texto y detalle chico. Nunca viene marcada si no lo dice `marcada`. */
export function Casilla({
  nombre,
  texto,
  detalle,
  marcada = false,
}: {
  nombre: string;
  texto: string;
  detalle?: string;
  marcada?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-2.5 leading-snug font-semibold">
      <input type="checkbox" name={nombre} value="si" defaultChecked={marcada} className="casilla mt-0.5" />
      <span>
        {texto}
        {detalle && <small className="block text-sm font-medium">{detalle}</small>}
      </span>
    </label>
  );
}
