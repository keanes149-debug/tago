"use client";

import { useActionState, useId } from "react";
import type { EstadoAccion } from "@/lib/errores";

type Variante = "primario" | "secundario" | "peligro";

const ESTILOS: Record<Variante, string> = {
  primario: "bg-marca-700 text-white hover:bg-marca-800",
  secundario: "border border-tinta-300 bg-white text-tinta-800 hover:bg-tinta-100",
  peligro: "border border-red-300 bg-white text-red-800 hover:bg-red-50",
};

/**
 * Un botón que llama a una acción del servidor y muestra el resultado.
 * - `campos`: datos ocultos que se mandan (ids, etc.).
 * - `casilla`: si se pasa, hay que marcarla antes (ej. "La vi en persona").
 * - `pregunta`: pide confirmar con un cuadro antes de enviar.
 */
export function BotonAccion({
  accion,
  campos,
  texto,
  variante = "primario",
  casilla,
  pregunta,
  className = "",
}: {
  accion: (anterior: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;
  campos: Record<string, string>;
  texto: string;
  variante?: Variante;
  casilla?: { nombre: string; texto: string };
  pregunta?: string;
  className?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const idCasilla = useId();

  return (
    <form
      action={enviar}
      onSubmit={(e) => {
        if (pregunta && !window.confirm(pregunta)) e.preventDefault();
      }}
      className={className}
    >
      {Object.entries(campos).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      {casilla && (
        <label htmlFor={idCasilla} className="mb-2 flex items-start gap-2 text-sm text-tinta-700">
          <input id={idCasilla} type="checkbox" name={casilla.nombre} value="si" required className="mt-0.5 size-5 shrink-0 accent-marca-700" />
          <span>{casilla.texto}</span>
        </label>
      )}
      <button
        type="submit"
        disabled={enviando}
        className={`min-h-11 w-full rounded-xl px-4 text-sm font-semibold transition disabled:opacity-60 ${ESTILOS[variante]}`}
      >
        {enviando ? "Un momento…" : texto}
      </button>
      {estado.error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700">
          {estado.error}
        </p>
      )}
      {estado.ok && (
        <p role="status" className="mt-2 text-sm font-medium text-marca-800">
          {estado.ok}
        </p>
      )}
    </form>
  );
}
