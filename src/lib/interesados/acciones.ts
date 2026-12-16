"use server";

import { createClient } from "@supabase/supabase-js";
import { configSupabase } from "@/lib/supabase/servidor";
import { type CampoInteresado, validarInteresado } from "./esquema";

export type EstadoFormulario =
  | { estado: "inicial" }
  | { estado: "enviado" }
  | {
      estado: "error";
      mensaje: string;
      errores: Partial<Record<CampoInteresado, string>>;
      valores: Record<string, string>;
    };

const CAMPOS: CampoInteresado[] = [
  "tipo",
  "nombre",
  "celular",
  "actividad",
  "zona",
  "monto_bs",
  "es_mayor_de_edad",
  "acepta_contacto",
];

/**
 * Guarda a una persona interesada. Valida todo de nuevo en el servidor,
 * aunque el formulario ya lo haya revisado en el celular.
 */
export async function registrarInteresado(
  _anterior: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  // Campo trampa: las personas no lo ven; los robots lo llenan.
  if (String(formData.get("sitio_web") ?? "") !== "") {
    return { estado: "enviado" };
  }

  const crudo: Record<string, string> = {};
  for (const campo of CAMPOS) {
    const valor = formData.get(campo);
    if (typeof valor === "string") crudo[campo] = valor;
  }

  const resultado = validarInteresado(crudo);
  if (!resultado.ok) {
    return {
      estado: "error",
      mensaje: "Revisá los campos marcados.",
      errores: resultado.errores,
      valores: crudo,
    };
  }

  const config = configSupabase();
  if (!config) {
    console.error("Supabase no está configurado (.env.local).");
    return {
      estado: "error",
      mensaje: "No pudimos guardar tus datos. Probá de nuevo en un rato.",
      errores: {},
      valores: crudo,
    };
  }

  // Sin sesión: la regla RLS solo deja insertar, no leer.
  const supabase = createClient(config.url, config.clave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from("interesados").insert(resultado.datos);

  // Si el celular ya estaba anotado, la base no da error y la persona ve
  // el mismo "Listo": así nadie puede averiguar quién está en la lista.
  if (error) {
    const muchos = error.code === "54000";
    if (!muchos) console.error("Error al guardar interesado:", error.code, error.message);
    return {
      estado: "error",
      mensaje: muchos
        ? "Hay muchos registros en este momento. Probá de nuevo en un rato."
        : "No pudimos guardar tus datos. Probá de nuevo en un rato.",
      errores: {},
      valores: crudo,
    };
  }

  return { estado: "enviado" };
}
