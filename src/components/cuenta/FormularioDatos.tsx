"use client";

import { useActionState } from "react";
import { BotonEnviar } from "@/components/tagora/BotonEnviar";
import { Campo, Casilla, ErrorCampo } from "@/components/tagora/Campos";
import { ErikaDice } from "@/components/tagora/Erika";
import { PERMISO_AVISOS, PERMISOS } from "@/config/permisos";
import { type EstadoPaso, guardarDatos } from "@/lib/cuenta/acciones";

const inicial: EstadoPaso = { estado: "inicial" };

/**
 * Datos y permisos. Cada permiso es una casilla aparte y ninguna viene
 * marcada. Si ya los aceptó antes, se lo decimos en vez de pedirlos otra vez.
 */
export function FormularioDatos({
  nombre,
  mayorDeEdad,
  permisosAceptados,
  avisos,
  verificado,
}: {
  nombre: string;
  mayorDeEdad: boolean;
  permisosAceptados: boolean;
  avisos: boolean;
  verificado: boolean;
}) {
  const [estado, enviar] = useActionState(guardarDatos, inicial);
  const error = estado.estado === "error" ? estado : null;
  const v = error?.valores ?? {};
  // Si hubo un error, se rearma el formulario con lo que la persona marcó.
  const llave = error ? JSON.stringify(v) : "inicial";
  const marcado = (campo: string, guardado = false) => (error ? v[campo] === "si" : guardado);

  return (
    <form key={llave} action={enviar} className="flex flex-1 flex-col">
      <ErikaDice key={error?.mensaje ?? "hola"} pose={error ? "duda" : "calma"} ancho={112} prioridad className="pt-6">
        {error?.mensaje ?? "Primero registrate y aceptá para seguir"}
      </ErikaDice>
      <h1 className="mt-3 mb-2.5 text-3xl font-bold">Datos y permisos</h1>

      <Campo etiqueta="Tu nombre" error={error?.errores.nombre}>
        <input
          name="nombre"
          defaultValue={typeof v.nombre === "string" ? v.nombre : nombre}
          autoComplete="given-name"
          maxLength={80}
          required
          aria-invalid={Boolean(error?.errores.nombre)}
        />
      </Campo>

      <div className="mt-2 mb-1.5">
        <Casilla nombre="mayor_de_edad" texto="Tengo 18 años o más" marcada={marcado("mayor_de_edad", mayorDeEdad)} />
        <ErrorCampo texto={error?.errores.mayor_de_edad} />
        {permisosAceptados ? (
          <p className="py-2.5 font-semibold">
            ✔ Ya aceptaste las reglas, el uso de tus datos y compartir tu ubicación durante la salida.
          </p>
        ) : (
          PERMISOS.map((p) => <Casilla key={p.campo} nombre={p.campo} texto={p.corto} detalle={p.detalle} marcada={marcado(p.campo)} />)
        )}
        <ErrorCampo texto={error?.errores.permisos} />
        <Casilla
          nombre={PERMISO_AVISOS.campo}
          texto={PERMISO_AVISOS.corto}
          detalle={PERMISO_AVISOS.detalle}
          marcada={marcado(PERMISO_AVISOS.campo, avisos)}
        />
      </div>

      {verificado && (
        <p className="mb-3 rounded-xl bg-white/70 p-3 text-sm">
          Si cambiás tu nombre, tu cuenta vuelve a revisión y se cancelan tus planes futuros.
        </p>
      )}
      <div className="mt-auto pt-2">
        <BotonEnviar texto="Listo" />
      </div>
    </form>
  );
}
