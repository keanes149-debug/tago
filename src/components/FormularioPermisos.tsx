"use client";

import { useActionState } from "react";
import { PERMISO_AVISOS, PERMISOS } from "@/config/permisos";
import { aceptarPermisos } from "@/lib/cuenta/acciones";
import type { EstadoAccion } from "@/lib/errores";

const inicial: EstadoAccion = {};

/** Casillas para aceptar los tres permisos (y el opcional de avisos). */
export function FormularioPermisos() {
  const [estado, enviar, enviando] = useActionState(aceptarPermisos, inicial);
  return (
    <form action={enviar} className="mt-3 space-y-3">
      {PERMISOS.map((p) => (
        <label key={p.campo} className="flex items-start gap-3 text-sm text-tinta-800">
          <input type="checkbox" name={p.campo} value="si" required className="mt-0.5 size-5 shrink-0 accent-marca-700" />
          <span>{p.texto}</span>
        </label>
      ))}
      <label className="flex items-start gap-3 text-sm text-tinta-700">
        <input type="checkbox" name={PERMISO_AVISOS.campo} value="si" className="mt-0.5 size-5 shrink-0 accent-marca-700" />
        <span>{PERMISO_AVISOS.texto}</span>
      </label>
      {estado.error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {estado.error}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-marca-700 font-bold text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Aceptar"}
      </button>
    </form>
  );
}
