"use client";

import { useActionState, useState } from "react";
import { ACTIVIDADES } from "@/config/actividades";
import { VESTIMENTAS } from "@/config/vestimentas";
import { crearPlan, type EstadoNuevoPlan } from "@/lib/planes/acciones";

const inicial: EstadoNuevoPlan = { estado: "inicial" };

type LugarAprobado = { id: string; nombre: string; direccion: string | null };

export function FormularioPlan({ fechaMinima, lugares }: { fechaMinima: string; lugares: LugarAprobado[] }) {
  const [estado, enviar, enviando] = useActionState(crearPlan, inicial);
  const errores = estado.estado === "error" ? estado.errores : {};
  const valores = estado.estado === "error" ? estado.valores : {};
  const llave = estado.estado === "error" ? JSON.stringify(valores) : "inicial";
  // "" = escribir otro lugar. Si hay lugares aprobados, se ofrece primero la lista.
  const [lugarElegido, setLugarElegido] = useState<string>(valores.lugar_aprobado ?? (lugares[0]?.id ?? ""));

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

      {lugares.length > 0 && (
        <Campo
          id="lugar_aprobado"
          etiqueta="Lugar"
          ayuda="Los lugares de la lista ya están aprobados: tu plan sale enseguida."
          error={errores.lugar_aprobado}
        >
          <select
            id="lugar_aprobado"
            name="lugar_aprobado"
            value={lugarElegido}
            onChange={(e) => setLugarElegido(e.target.value)}
            className={input(errores.lugar_aprobado)}
          >
            {lugares.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
                {l.direccion ? ` · ${l.direccion}` : ""}
              </option>
            ))}
            <option value="">Escribir otro lugar</option>
          </select>
        </Campo>
      )}

      {lugarElegido === "" && (
        <>
          <Campo
            id="lugar"
            etiqueta={lugares.length > 0 ? "Otro lugar" : "Lugar"}
            ayuda="Solo lugares públicos: salón, estadio, cine, restaurante, plaza. Nada de casas, hoteles, moteles ni deptos. El equipo lo revisa antes de publicar tu plan."
            error={errores.lugar}
          >
            <input id="lugar" name="lugar" required maxLength={120} placeholder="Ej.: Estadio Tahuichi Aguilera" defaultValue={valores.lugar} className={input(errores.lugar)} />
          </Campo>

          <Campo id="lugar_detalle" etiqueta="Dirección o referencia (opcional)" error={errores.lugar_detalle}>
            <input id="lugar_detalle" name="lugar_detalle" maxLength={200} defaultValue={valores.lugar_detalle} className={input(errores.lugar_detalle)} />
          </Campo>
        </>
      )}

      <Campo
        id="vestimenta"
        etiqueta="Vestimenta del evento"
        ayuda="Cómo es el evento (no es un pedido sobre cómo se viste la otra persona)."
        error={errores.vestimenta}
      >
        <select id="vestimenta" name="vestimenta" required defaultValue={valores.vestimenta ?? ""} className={input(errores.vestimenta)}>
          <option value="" disabled>
            Elegí la vestimenta
          </option>
          {VESTIMENTAS.map((v) => (
            <option key={v.valor} value={v.valor}>
              {v.nombre}
            </option>
          ))}
        </select>
      </Campo>

      <Campo
        id="otro_detalle"
        etiqueta="Otro detalle (opcional)"
        ayuda="Algo que la otra persona tenga que saber. Hasta 240 letras, sin teléfonos, enlaces ni redes."
        error={errores.otro_detalle}
      >
        <textarea id="otro_detalle" name="otro_detalle" maxLength={240} rows={3} defaultValue={valores.otro_detalle} className={`${input(errores.otro_detalle)} py-2`} />
      </Campo>

      <Campo id="fecha" etiqueta="Fecha" ayuda="Con al menos 2 horas de anticipación. Si empieza en menos de 12 horas, publicalo entre las 8:00 y las 22:00, cuando hay alguien del equipo." error={errores.fecha}>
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
        className="min-h-14 w-full rounded-2xl bg-marca-700 text-lg font-bold text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando ? "Publicando…" : "Publicar plan"}
      </button>
    </form>
  );
}

function input(error?: string) {
  return `block min-h-12 w-full rounded-xl border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-600 ${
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
