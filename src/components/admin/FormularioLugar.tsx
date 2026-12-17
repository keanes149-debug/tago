"use client";

import { useActionState } from "react";
import { agregarLugar } from "@/lib/admin/acciones";
import type { EstadoAccion } from "@/lib/errores";

const inicial: EstadoAccion = {};

export function FormularioLugar() {
  const [estado, enviar, enviando] = useActionState(agregarLugar, inicial);
  const input =
    "block min-h-12 w-full rounded-xl border border-tinta-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-600";
  return (
    <form key={estado.ok ?? "inicial"} action={enviar} className="mt-3 space-y-3">
      <div>
        <label htmlFor="nombre-lugar" className="mb-1 block text-sm font-semibold">
          Nombre
        </label>
        <input id="nombre-lugar" name="nombre" required maxLength={120} placeholder="Ej.: Estadio Tahuichi Aguilera" className={input} />
      </div>
      <div>
        <label htmlFor="direccion-lugar" className="mb-1 block text-sm font-semibold">
          Dirección o referencia (opcional)
        </label>
        <input id="direccion-lugar" name="direccion" maxLength={200} className={input} />
      </div>
      {estado.error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {estado.error}
        </p>
      )}
      {estado.ok && (
        <p role="status" className="text-sm font-medium text-emerald-800">
          {estado.ok}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-marca-700 font-bold text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Agregar lugar"}
      </button>
    </form>
  );
}
