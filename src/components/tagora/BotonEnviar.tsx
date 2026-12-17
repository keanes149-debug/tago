"use client";

import { useFormStatus } from "react-dom";

/** Botón grande que se desactiva mientras se guarda. */
export function BotonEnviar({
  texto,
  enviando = "Guardando…",
  variante = "oscuro",
}: {
  texto: string;
  enviando?: string;
  variante?: "oscuro" | "durazno" | "blanco";
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`btn ${variante === "durazno" ? "" : variante}`}>
      {pending ? enviando : texto}
    </button>
  );
}
