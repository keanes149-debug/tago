"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { type EstadoAccion, mensajeDeError } from "@/lib/errores";
import { esJpeg, quitarMetadatosJpeg } from "@/lib/perfil/metadatos";
import { type CampoPerfil, FOTO_MAX_BYTES, validarPerfil } from "@/lib/perfil/esquema";
import { crearClienteSecreto } from "@/lib/supabase/secreto";
import { BUCKET_FOTOS, sesionActual } from "./datos";

export type EstadoPerfil =
  | { estado: "inicial" }
  | {
      estado: "error";
      mensaje: string;
      errores: Partial<Record<CampoPerfil, string>>;
      valores: Record<string, string | string[]>;
    };

const CAMPOS_TEXTO = [
  "rol",
  "nombre",
  "intereses",
  "celular",
  "emergencia_nombre",
  "emergencia_celular",
  "mayor_de_edad",
  "horario",
  "acepto_reglas",
  "acepto_datos",
  "acepto_ubicacion",
  "acepto_avisos",
] as const;

/**
 * Guarda el perfil. Valida todo en el servidor. La foto llega ya achicada
 * desde el celular; acá se revisa que sea JPG, se le borra la ubicación
 * escondida y la sube el servidor.
 */
export async function guardarPerfil(_anterior: EstadoPerfil, formData: FormData): Promise<EstadoPerfil> {
  const valores: Record<string, string | string[]> = {};
  for (const campo of CAMPOS_TEXTO) {
    const v = formData.get(campo);
    if (typeof v === "string") valores[campo] = v;
  }
  valores.idiomas = formData.getAll("idiomas").map(String);
  valores.actividades = formData.getAll("actividades").map(String);
  const fallo = (mensaje: string, errores: Partial<Record<CampoPerfil, string>> = {}): EstadoPerfil => ({
    estado: "error",
    mensaje,
    errores,
    valores,
  });

  const sesion = await sesionActual();
  if (!sesion) return fallo("Tu sesión se cerró. Volvé a entrar.");
  const { supabase, id } = sesion;

  const { data: actual } = await supabase
    .from("perfiles")
    .select("rol, foto_path, acepto_reglas_en, acepto_datos_en, acepto_ubicacion_en")
    .eq("id", id)
    .single<{
      rol: string | null;
      foto_path: string | null;
      acepto_reglas_en: string | null;
      acepto_datos_en: string | null;
      acepto_ubicacion_en: string | null;
    }>();
  if (!actual) return fallo("No encontramos tu perfil.");
  if (actual.rol === "admin") return fallo("El perfil de administrador se edita desde Supabase.");

  // El rol se elige una sola vez: si ya tiene, se usa el guardado.
  const resultado = validarPerfil({ ...valores, rol: actual.rol ?? valores.rol });
  if (!resultado.ok) return fallo("Revisá los campos marcados.", resultado.errores);
  const datos = resultado.datos;

  // Permisos: los tres obligatorios, si todavía no los aceptó.
  const yaAcepto = Boolean(actual.acepto_reglas_en && actual.acepto_datos_en && actual.acepto_ubicacion_en);
  const marcoLosTres = ["acepto_reglas", "acepto_datos", "acepto_ubicacion"].every((c) => formData.get(c) === "si");
  if (!yaAcepto && !marcoLosTres) {
    return fallo("Revisá los campos marcados.", {
      permisos: "Para usar la app tenés que aceptar las reglas, el uso de tus datos y compartir tu ubicación.",
    });
  }

  // Foto
  const foto = formData.get("foto");
  let fotoNueva: string | null = null;
  if (foto instanceof File && foto.size > 0) {
    if (foto.size > FOTO_MAX_BYTES) return fallo("Revisá la foto.", { foto: "La foto pesa demasiado (máximo 1 MB)." });
    const bytes = new Uint8Array(await foto.arrayBuffer());
    if (!esJpeg(bytes)) return fallo("Revisá la foto.", { foto: "La foto tiene que ser JPG." });
    let limpia: Uint8Array;
    try {
      limpia = quitarMetadatosJpeg(bytes);
    } catch {
      return fallo("Revisá la foto.", { foto: "No pudimos leer la foto. Probá con otra." });
    }
    const secreto = crearClienteSecreto();
    if (!secreto) return fallo("Falta configurar SUPABASE_SECRET_KEY en el servidor.");
    fotoNueva = `${id}/${randomUUID()}.jpg`;
    const { error } = await secreto.storage
      .from(BUCKET_FOTOS)
      .upload(fotoNueva, limpia, { contentType: "image/jpeg", upsert: false });
    if (error) {
      console.error("Error al subir foto:", error.message);
      return fallo("No pudimos subir la foto. Probá de nuevo.");
    }
  } else if (!actual.foto_path) {
    return fallo("Revisá los campos marcados.", { foto: "Subí una foto de tu rostro." });
  }

  const esCompanero = datos.rol === "companero";
  const cambios: Record<string, unknown> = {
    nombre: datos.nombre,
    intereses: datos.intereses,
    idiomas: datos.idiomas,
    mayor_de_edad: true,
    horario: esCompanero ? datos.horario : null,
  };
  if (!actual.rol) cambios.rol = datos.rol;
  if (fotoNueva) cambios.foto_path = fotoNueva;

  const perfil = await supabase.from("perfiles").update(cambios).eq("id", id);
  if (perfil.error) {
    console.error("Error al guardar perfil:", perfil.error.code, perfil.error.message);
    if (fotoNueva) await crearClienteSecreto()?.storage.from(BUCKET_FOTOS).remove([fotoNueva]);
    return fallo(mensajeDeError(perfil.error, "No pudimos guardar tu perfil. Probá de nuevo."));
  }

  const privados = await supabase.from("datos_privados").upsert(
    {
      perfil_id: id,
      celular: datos.celular,
      emergencia_nombre: datos.emergencia_nombre,
      emergencia_celular: datos.emergencia_celular,
    },
    { onConflict: "perfil_id" },
  );
  if (privados.error) {
    console.error("Error al guardar datos privados:", privados.error.code, privados.error.message);
    return fallo(mensajeDeError(privados.error, "No pudimos guardar tu celular. Probá de nuevo."));
  }

  // Actividades: se dejan exactamente las marcadas.
  const nuevas = esCompanero ? datos.actividades : [];
  const { data: previas } = await supabase.from("perfil_actividades").select("actividad").eq("perfil_id", id);
  const anteriores = (previas ?? []).map((a) => a.actividad as string);
  const quitar = anteriores.filter((a) => !nuevas.includes(a as never));
  const agregar = nuevas.filter((a) => !anteriores.includes(a));
  if (quitar.length) await supabase.from("perfil_actividades").delete().eq("perfil_id", id).in("actividad", quitar);
  if (agregar.length) {
    const r = await supabase.from("perfil_actividades").insert(agregar.map((actividad) => ({ perfil_id: id, actividad })));
    if (r.error) return fallo(mensajeDeError(r.error, "No pudimos guardar tus actividades."));
  }

  // Permisos: la fecha la pone la base. Los avisos son opcionales.
  const permisos = await supabase.rpc("aceptar_permisos", {
    p_reglas: formData.get("acepto_reglas") === "si",
    p_datos: formData.get("acepto_datos") === "si",
    p_ubicacion: formData.get("acepto_ubicacion") === "si",
    p_avisos: formData.get("acepto_avisos") === "si",
  });
  if (permisos.error) return fallo(mensajeDeError(permisos.error, "No pudimos guardar tus permisos."));

  // La foto anterior se borra (privacidad).
  if (fotoNueva && actual.foto_path) {
    await crearClienteSecreto()?.storage.from(BUCKET_FOTOS).remove([actual.foto_path]);
  }

  redirect("/cuenta");
}

export async function pedirBorrado(_anterior: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  if (formData.get("confirmo") !== "si") return { error: "Marcá la casilla para confirmar." };
  const { error } = await sesion.supabase
    .from("perfiles")
    .update({ borrado_solicitado_en: new Date().toISOString() })
    .eq("id", sesion.id);
  if (error) return { error: mensajeDeError(error) };
  refresh();
  return { ok: "Listo. El equipo va a borrar tu cuenta y te avisa por WhatsApp." };
}

export async function cancelarPedidoBorrado(): Promise<EstadoAccion> {
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const { error } = await sesion.supabase.from("perfiles").update({ borrado_solicitado_en: null }).eq("id", sesion.id);
  if (error) return { error: mensajeDeError(error) };
  refresh();
  return { ok: "Listo, ya no vamos a borrar tu cuenta." };
}

/** Desde Mi cuenta: aceptar los permisos sin volver a guardar todo el perfil. */
export async function aceptarPermisos(_anterior: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const marcoLosTres = ["acepto_reglas", "acepto_datos", "acepto_ubicacion"].every((c) => formData.get(c) === "si");
  if (!marcoLosTres) return { error: "Marcá las tres casillas para seguir." };
  const { error } = await sesion.supabase.rpc("aceptar_permisos", {
    p_reglas: true,
    p_datos: true,
    p_ubicacion: true,
    p_avisos: formData.get("acepto_avisos") === "si",
  });
  if (error) return { error: mensajeDeError(error) };
  refresh();
  return { ok: "Listo, gracias." };
}
