"use client";

import { useActionState, useState } from "react";
import { BotonT2 } from "@/components/tagora/BotonT2";
import { ErikaDice } from "@/components/tagora/Erika";
import { elegirTipo } from "@/lib/cuenta/acciones";

/** Tipo de cuenta: el boleto partido en dos. Se elige una sola vez. */
export function FormularioTipo() {
  const [estado, enviar, enviando] = useActionState(elegirTipo, {});
  const [elegido, setElegido] = useState<string | null>(null);

  const [pose, texto] = estado.error
    ? (["duda", estado.error] as const)
    : elegido
      ? (["guino", "¡Buena! Presioná T2 para confirmar"] as const)
      : (["calma", "¿Cómo querés usar Tagora?"] as const);

  return (
    <form action={enviar} className="flex flex-1 flex-col">
      <ErikaDice key={texto} pose={pose} prioridad>
        {texto}
      </ErikaDice>
      {/* div y no fieldset: un fieldset no se estira para llenar la pantalla. */}
      <div
        role="radiogroup"
        aria-label="¿Cómo querés usar Tagora?"
        className="boleto"
        onChange={(e) => setElegido((e.target as EventTarget as HTMLInputElement).value)}
      >
        <label className="arriba">
          <input type="radio" name="rol" value="cliente" required />
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path d="M5 13h38v7a4 4 0 0 0 0 8v7H5v-7a4 4 0 0 0 0-8zM30 14v4M30 22v4M30 30v4" />
          </svg>
          <strong>Tengo un evento</strong>
          <span>Quiero ir con alguien</span>
        </label>
        <label className="abajo">
          <input type="radio" name="rol" value="companero" required />
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <circle cx="16" cy="16" r="7" />
            <circle cx="33" cy="16" r="7" />
            <path d="M4 40c0-8 5-13 12-13 4 0 7 2 8.5 4.5C26 29 29 27 33 27c7 0 11 5 11 13" />
          </svg>
          <strong>Quiero ser compañero</strong>
          <span>Elegí a qué eventos ir</span>
        </label>
      </div>
      <div className="flex items-center gap-4 pt-5">
        <p className="flex-1 font-semibold text-[#f6dfd4]">Lo elegís una sola vez, al crear tu cuenta.</p>
        <BotonT2 texto={enviando ? "Guardando…" : "Confirmar"} late={Boolean(elegido) && !enviando} disabled={enviando} />
      </div>
    </form>
  );
}
