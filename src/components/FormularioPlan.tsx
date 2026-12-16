"use client";

import { useActionState } from "react";
import { ACTIVIDADES } from "@/config/actividades";
import { crearPlan, type EstadoNuevoPlan } from "@/lib/planes/acciones";

const inicial: EstadoNuevoPlan = { estado: "inicial" };

export function FormularioPlan({ fechaMinima }: { fechaMinima: string }) {
  const [estado, enviar, enviando] = useActionState(crearPlan, inicial);
  const errores = estado.estado === "error" ? estado.errores : {};
  const valores = estado.estado === "error" ? estado.valores : {};
  const llave = estado.estado === "error" ? JSON.stringify(valores) : "inicial";

  return (
    <form key={llave} action={enviar} className="mt-6 space-y-5">
      <Campo id="actividad" etiqueta="Actividad" error={errores.actividad}>
        <select id="actividad" name="actividad" required defaultValue={valores.actividad ?? ""} className={input(errores.actividad)}>
          <option value="" disabled>
            Elegí una actividad
          </option>
          {ACTIVIDADES.map((a) => (
            <option key={a.slug} value={a.slug}>
              {a.nombre}
            </option>
          ))}
        </select>
      </Campo>

      <Campo
        id="lugar"
        etiqueta="Lugar"
        ayuda="Solo lugares públicos: salón, estadio, cine, restaurante, plaza. Nada de casas, hoteles, moteles ni deptos. El equipo revisa el lugar antes de publicarlo."
        error={errores.lugar}
      >
        <input id="lugar" name="lugar" required maxLength={120} placeholder="Ej.: Estadio Tahuichi Aguilera" defaultValue={valores.lugar} className={input(errores.lugar)} />
      </Campo>

      <Campo id="lugar_detalle" etiqueta="Dirección o referencia (opcional)" error={errores.lugar_detalle}>
        <input id="lugar_detalle" name="lugar_detalle" maxLength={200} defaultValue={valores.lugar_detalle} className={input(errores.lugar_detalle)} />
      </Campo>

      <Campo id="fecha" etiqueta="Fecha" ayuda="Con al menos 24 horas de anticipación." error={errores.fecha}>
        <input id="fecha" name="fecha" type="date" required min={fechaMinima} defaultValue={valores.fecha} className={input(errores.fecha)} />
      </Campo>

      <div className="grid grid-cols-2 gap-3">
        <Campo id="desde" etiqueta="Desde" error={errores.desde}>
          <input id="desde" name="desde" type="time" required defaultValue={valores.desde} className={input(errores.desde)} />
        </Campo>
        <Campo id="hasta" etiqueta="Hasta" error={errores.hasta}>
          <input id="hasta" name="hasta" type="time" required defaultValue={valores.hasta} className={input(errores.hasta)} />
        </Campo>
      </div>
      <p className="-mt-2 text-sm text-tinta-500">
        Desde las 7:00, máximo 8 horas. Si termina después de medianoche (hasta las 2:00), poné esa hora: la tomamos
        del día siguiente.
      </p>

      {estado.estado === "error" && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
          {estado.mensaje}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="min-h-14 w-full rounded-2xl bg-verde-700 text-lg font-bold text-white hover:bg-verde-800 disabled:opacity-60"
      >
        {enviando ? "Publicando…" : "Publicar plan"}
      </button>
    </form>
  );
}

function input(error?: string) {
  return `block min-h-12 w-full rounded-xl border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-verde-600 ${
    error ? "border-red-500" : "border-tinta-300"
  }`;
}

function Campo({ id, etiqueta, ayuda, error, children }: { id: string; etiqueta: string; ayuda?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold text-tinta-800">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1 text-sm text-tinta-500">{ayuda}</p>}
      {error && (
        <p className="mt-1 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
