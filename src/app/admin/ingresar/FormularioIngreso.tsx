"use client";

import { useActionState } from "react";
import { type EstadoIngreso, ingresar } from "@/lib/admin/acciones";

const inicial: EstadoIngreso = {};

export function FormularioIngreso() {
  const [estado, enviar, enviando] = useActionState(ingresar, inicial);
  const input =
    "block min-h-12 w-full rounded-xl border border-tinta-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-600";

  return (
    <form action={enviar} className="mt-6 space-y-4">
      <div>
        <label htmlFor="correo" className="mb-1 block font-semibold">
          Correo
        </label>
        <input
          id="correo"
          name="correo"
          type="email"
          autoComplete="username"
          required
          defaultValue={estado.correo}
          className={input}
        />
      </div>
      <div>
        <label htmlFor="clave" className="mb-1 block font-semibold">
          Contraseña
        </label>
        <input
          id="clave"
          name="clave"
          type="password"
          autoComplete="current-password"
          required
          className={input}
        />
      </div>
      {estado.error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
          {estado.error}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-marca-700 font-bold text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
