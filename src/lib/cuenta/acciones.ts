"use server";

import { randomUUID } from "node:crypto";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type EstadoAccion, mensajeDeError } from "@/lib/errores";
import { esJpeg, quitarMetadatosJpeg } from "@/lib/perfil/metadatos";
import { type CampoPerfil, FOTO_MAX_BYTES, validarPaso } from "@/lib/perfil/esquema";
import { crearClienteSecreto } from "@/lib/supabase/secreto";
import { BUCKET_FOTOS, obtenerMiCuenta, sesionActual } from "./datos";

// El alta de cuenta va por pasos y cada paso se guarda solo. Cada acción
// valida en el servidor, guarda y manda a la pantalla que sigue (el paso
// que falta o la pantalla principal; ver rumbo.ts).

/** Después de guardar: borra lo que el celular tenía guardado y sigue. */
async function seguir(): Promise<never> {
  revalidatePath("/", "layout");
  const cuenta = await obtenerMiCuenta();
  redirect(cuenta?.rumbo ?? "/inicio");
}

export type EstadoPaso =
  | { estado: "inicial" }
  | {
      estado: "error";
      mensaje: string;
      errores: Partial<Record<CampoPerfil, string>>;
      valores: Record<string, string | string[]>;
    };

type Actual = {
  rol: "cliente" | "companero" | "admin" | null;
  foto_path: string | null;
  acepto_reglas_en: string | null;
  acepto_datos_en: string | null;
  acepto_ubicacion_en: string | null;
};

const PERMISOS_OBLIGATORIOS = ["acepto_reglas", "acepto_datos", "acepto_ubicacion"] as const;

function leerValores(formData: FormData, textos: readonly string[], listas: readonly string[] = []) {
  const valores: Record<string, string | string[]> = {};
  for (const campo of textos) {
    const v = formData.get(campo);
    if (typeof v === "string") valores[campo] = v;
  }
  for (const campo of listas) valores[campo] = formData.getAll(campo).map(String);
  return valores;
}

function armarFallo(valores: Record<string, string | string[]>) {
  return (mensaje: string, errores: Partial<Record<CampoPerfil, string>> = {}): EstadoPaso => ({
    estado: "error",
    mensaje,
    errores,
    valores,
  });
}

/** Sesión y perfil actual. Devuelve un mensaje si no se puede seguir. */
async function preparar(): Promise<
  | { ok: true; sesion: NonNullable<Awaited<ReturnType<typeof sesionActual>>>; actual: Actual }
  | { ok: false; mensaje: string }
> {
  const sesion = await sesionActual();
  if (!sesion) return { ok: false, mensaje: "Tu sesión se cerró. Volvé a entrar." };
  const { data: actual } = await sesion.supabase
    .from("perfiles")
    .select("rol, foto_path, acepto_reglas_en, acepto_datos_en, acepto_ubicacion_en")
    .eq("id", sesion.id)
    .single<Actual>();
  if (!actual) return { ok: false, mensaje: "No encontramos tu perfil." };
  if (actual.rol === "admin") return { ok: false, mensaje: "El perfil de administrador se edita desde Supabase." };
  return { ok: true, sesion, actual };
}

/** Pantalla "Tipo de cuenta": se elige una sola vez (la base lo exige). */
export async function elegirTipo(_anterior: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rol = formData.get("rol");
  if (rol !== "cliente" && rol !== "companero") return { error: "Elegí una de las dos." };
  const p = await preparar();
  if (!p.ok) return { error: p.mensaje };
  if (!p.actual.rol) {
    const { error } = await p.sesion.supabase.from("perfiles").update({ rol }).eq("id", p.sesion.id);
    if (error) return { error: mensajeDeError(error, "No pudimos guardar. Probá de nuevo.") };
  }
  return seguir();
}

/** Pantalla "Datos y permisos": nombre, 18+ y los permisos, cada uno por separado. */
export async function guardarDatos(_anterior: EstadoPaso, formData: FormData): Promise<EstadoPaso> {
  const valores = leerValores(formData, ["nombre", "mayor_de_edad", ...PERMISOS_OBLIGATORIOS, "acepto_avisos"]);
  const fallo = armarFallo(valores);
  const p = await preparar();
  if (!p.ok) return fallo(p.mensaje);
  const { sesion, actual } = p;
  if (!actual.rol) return fallo("Primero elegí cómo querés usar Tagora.");

  const r = validarPaso("datos", valores);
  if (!r.ok) return fallo(Object.values(r.errores)[0] ?? "Revisá los datos.", r.errores);

  const yaAcepto = Boolean(actual.acepto_reglas_en && actual.acepto_datos_en && actual.acepto_ubicacion_en);
  if (!yaAcepto) {
    const mensajes: Record<(typeof PERMISOS_OBLIGATORIOS)[number], string> = {
      acepto_reglas: "Falta aceptar las reglas.",
      acepto_datos: "Falta aceptar el uso de tus datos.",
      acepto_ubicacion: "Sin ubicación no hay salida. Es por tu seguridad.",
    };
    const falta = PERMISOS_OBLIGATORIOS.find((c) => formData.get(c) !== "si");
    if (falta) return fallo(mensajes[falta], { permisos: mensajes[falta] });
  }

  const { error } = await sesion.supabase
    .from("perfiles")
    .update({ nombre: r.datos.nombre, mayor_de_edad: true })
    .eq("id", sesion.id);
  if (error) return fallo(mensajeDeError(error, "No pudimos guardar. Probá de nuevo."));

  // La fecha la pone la base. Los avisos son opcionales y se pueden apagar.
  const permisos = await sesion.supabase.rpc("aceptar_permisos", {
    p_reglas: formData.get("acepto_reglas") === "si",
    p_datos: formData.get("acepto_datos") === "si",
    p_ubicacion: formData.get("acepto_ubicacion") === "si",
    p_avisos: formData.get("acepto_avisos") === "si",
  });
  if (permisos.error) return fallo(mensajeDeError(permisos.error, "No pudimos guardar tus permisos."));

  return seguir();
}

/**
 * Paso "Tu foto". La foto llega ya achicada desde el celular; acá se
 * revisa que sea JPG, se le borra la ubicación escondida y la sube el servidor.
 */
export async function guardarFoto(_anterior: EstadoPaso, formData: FormData): Promise<EstadoPaso> {
  const fallo = armarFallo({});
  const p = await preparar();
  if (!p.ok) return fallo(p.mensaje);
  const { sesion, actual } = p;
  if (!actual.rol) return fallo("Primero elegí cómo querés usar Tagora.");

  const foto = formData.get("foto");
  if (!(foto instanceof File) || foto.size === 0) {
    if (actual.foto_path) return seguir(); // ya tenía y no la cambió
    return fallo("Subí una foto de tu rostro.", { foto: "Subí una foto de tu rostro." });
  }
  if (foto.size > FOTO_MAX_BYTES) return fallo("La foto pesa demasiado.", { foto: "La foto pesa demasiado (máximo 1 MB)." });
  const bytes = new Uint8Array(await foto.arrayBuffer());
  if (!esJpeg(bytes)) return fallo("La foto tiene que ser JPG.", { foto: "La foto tiene que ser JPG." });
  let limpia: Uint8Array;
  try {
    limpia = quitarMetadatosJpeg(bytes);
  } catch {
    return fallo("No pudimos leer la foto.", { foto: "No pudimos leer la foto. Probá con otra." });
  }
  const secreto = crearClienteSecreto();
  if (!secreto) return fallo("Falta configurar SUPABASE_SECRET_KEY en el servidor.");
  const ruta = `${sesion.id}/${randomUUID()}.jpg`;
  const subida = await secreto.storage.from(BUCKET_FOTOS).upload(ruta, limpia, { contentType: "image/jpeg", upsert: false });
  if (subida.error) {
    console.error("Error al subir foto:", subida.error.message);
    return fallo("No pudimos subir la foto. Probá de nuevo.");
  }
  const { error } = await sesion.supabase.from("perfiles").update({ foto_path: ruta }).eq("id", sesion.id);
  if (error) {
    await secreto.storage.from(BUCKET_FOTOS).remove([ruta]);
    return fallo(mensajeDeError(error, "No pudimos guardar la foto. Probá de nuevo."));
  }
  // La foto anterior se borra (privacidad).
  if (actual.foto_path) await secreto.storage.from(BUCKET_FOTOS).remove([actual.foto_path]);
  return seguir();
}

/** Paso "Idiomas e intereses". */
export async function guardarGustos(_anterior: EstadoPaso, formData: FormData): Promise<EstadoPaso> {
  const valores = leerValores(formData, ["intereses"], ["idiomas"]);
  const fallo = armarFallo(valores);
  const p = await preparar();
  if (!p.ok) return fallo(p.mensaje);
  if (!p.actual.rol) return fallo("Primero elegí cómo querés usar Tagora.");
  const r = validarPaso("gustos", valores);
  if (!r.ok) return fallo(Object.values(r.errores)[0] ?? "Revisá los datos.", r.errores);
  const { error } = await p.sesion.supabase
    .from("perfiles")
    .update({ idiomas: r.datos.idiomas, intereses: r.datos.intereses })
    .eq("id", p.sesion.id);
  if (error) return fallo(mensajeDeError(error, "No pudimos guardar. Probá de nuevo."));
  return seguir();
}

/** Paso "Celular y contacto de emergencia". Solo los ven la persona y el equipo. */
export async function guardarContacto(_anterior: EstadoPaso, formData: FormData): Promise<EstadoPaso> {
  const valores = leerValores(formData, ["celular", "emergencia_nombre", "emergencia_celular"]);
  const fallo = armarFallo(valores);
  const p = await preparar();
  if (!p.ok) return fallo(p.mensaje);
  if (!p.actual.rol) return fallo("Primero elegí cómo querés usar Tagora.");
  const r = validarPaso("contacto", valores);
  if (!r.ok) return fallo(Object.values(r.errores)[0] ?? "Revisá los datos.", r.errores);
  const { error } = await p.sesion.supabase
    .from("datos_privados")
    .upsert({ perfil_id: p.sesion.id, ...r.datos }, { onConflict: "perfil_id" });
  if (error) {
    console.error("Error al guardar datos privados:", error.code, error.message);
    return fallo(mensajeDeError(error, "No pudimos guardar tu celular. Probá de nuevo."));
  }
  return seguir();
}

/** Paso "Tus eventos y horario". Solo compañeros. */
export async function guardarEventos(_anterior: EstadoPaso, formData: FormData): Promise<EstadoPaso> {
  const valores = leerValores(formData, ["horario"], ["actividades"]);
  const fallo = armarFallo(valores);
  const p = await preparar();
  if (!p.ok) return fallo(p.mensaje);
  const { sesion, actual } = p;
  if (actual.rol !== "companero") return fallo("Este paso es solo para compañeros.");
  const r = validarPaso("eventos", valores);
  if (!r.ok) return fallo(Object.values(r.errores)[0] ?? "Revisá los datos.", r.errores);

  const { error } = await sesion.supabase.from("perfiles").update({ horario: r.datos.horario }).eq("id", sesion.id);
  if (error) return fallo(mensajeDeError(error, "No pudimos guardar tu horario."));

  // Actividades: se dejan exactamente las marcadas.
  const nuevas: string[] = r.datos.actividades;
  const { data: previas } = await sesion.supabase.from("perfil_actividades").select("actividad").eq("perfil_id", sesion.id);
  const anteriores = (previas ?? []).map((a) => a.actividad as string);
  const quitar = anteriores.filter((a) => !nuevas.includes(a));
  const agregar = nuevas.filter((a) => !anteriores.includes(a));
  if (quitar.length) {
    const q = await sesion.supabase.from("perfil_actividades").delete().eq("perfil_id", sesion.id).in("actividad", quitar);
    if (q.error) return fallo(mensajeDeError(q.error, "No pudimos guardar tus eventos."));
  }
  if (agregar.length) {
    const a = await sesion.supabase
      .from("perfil_actividades")
      .insert(agregar.map((actividad) => ({ perfil_id: sesion.id, actividad })));
    if (a.error) return fallo(mensajeDeError(a.error, "No pudimos guardar tus eventos."));
  }
  return seguir();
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
