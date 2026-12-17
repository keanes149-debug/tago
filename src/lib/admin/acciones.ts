"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sesionActual } from "@/lib/cuenta/datos";
import { type EstadoAccion, mensajeDeError } from "@/lib/errores";
import { MENSAJE_SIN_CONTACTO, tieneDatosDeContacto } from "@/lib/textos";
import { crearClienteServidor, configSupabase } from "@/lib/supabase/servidor";

export type EstadoIngreso = { error?: string; correo?: string };

const esquemaIngreso = z.object({
  correo: z.email().max(200),
  clave: z.string().min(6).max(200),
});

export async function ingresar(
  _anterior: EstadoIngreso,
  formData: FormData,
): Promise<EstadoIngreso> {
  const correo = String(formData.get("correo") ?? "").trim();
  const datos = esquemaIngreso.safeParse({ correo, clave: formData.get("clave") });
  if (!datos.success) {
    return { error: "Escribí un correo y una contraseña válidos.", correo };
  }
  if (!configSupabase()) {
    return { error: "Falta configurar Supabase en .env.local.", correo };
  }

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: datos.data.correo,
    password: datos.data.clave,
  });
  if (error) {
    // Mismo mensaje para correo o clave incorrectos: no damos pistas.
    return { error: "Correo o contraseña incorrectos.", correo };
  }
  redirect("/admin");
}

export async function salir() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/admin/ingresar");
}

// ---------------------------------------------------------------
// Fase 2: cuentas, lugares, planes y avisos.
// Cada función de la base vuelve a revisar que quien llama sea admin.
// ---------------------------------------------------------------
const uuid = z.uuid();

async function llamarComoAdmin(fn: string, args: Record<string, unknown>, listo: string): Promise<EstadoAccion> {
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const { error } = await sesion.supabase.rpc(fn, args);
  if (error) return { error: mensajeDeError(error) };
  refresh();
  return { ok: listo };
}

const TEXTOS_ESTADO = {
  verificado: "Cuenta verificada.",
  rechazado: "Cuenta rechazada.",
  suspendido: "Cuenta suspendida. Se cancelaron sus planes futuros.",
  pendiente: "La cuenta volvió a pendiente.",
} as const;

/** Verificar, rechazar, suspender o volver a pendiente. */
export async function cambiarEstadoCuenta(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const perfil = uuid.safeParse(formData.get("perfil"));
  const estado = z.enum(["verificado", "rechazado", "suspendido", "pendiente"]).safeParse(formData.get("estado"));
  if (!perfil.success || !estado.success) return { error: "Pedido inválido." };
  if (estado.data === "verificado" && formData.get("en_persona") !== "si") {
    return { error: "Confirmá que la verificaste en persona." };
  }
  // La foto que el admin tenía en pantalla: la base comprueba que sea la actual.
  const foto = formData.get("foto");
  return llamarComoAdmin(
    "cambiar_verificacion",
    { p_perfil: perfil.data, p_estado: estado.data, p_foto: typeof foto === "string" && foto ? foto : null },
    TEXTOS_ESTADO[estado.data],
  );
}

export async function cambiarRolCuenta(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const perfil = uuid.safeParse(formData.get("perfil"));
  const rol = z.enum(["cliente", "companero"]).safeParse(formData.get("rol"));
  if (!perfil.success || !rol.success) return { error: "Pedido inválido." };
  return llamarComoAdmin("cambiar_rol", { p_perfil: perfil.data, p_rol: rol.data }, "Rol cambiado. La cuenta tiene que verificarse de nuevo.");
}

export async function revisarLugarAdmin(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const salida = uuid.safeParse(formData.get("salida"));
  const aprobado = formData.get("aprobado") === "si";
  if (!salida.success) return { error: "Pedido inválido." };
  return llamarComoAdmin(
    "revisar_lugar",
    { p_salida: salida.data, p_aprobado: aprobado },
    aprobado ? "Lugar aprobado: el plan ya les llega a los compañeros." : "Lugar rechazado.",
  );
}

export async function cancelarPlanAdmin(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const salida = uuid.safeParse(formData.get("salida"));
  if (!salida.success) return { error: "Pedido inválido." };
  return llamarComoAdmin("cancelar_salida", { p_salida: salida.data }, "Plan cancelado.");
}

export async function marcarAvisoAtendido(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const aviso = uuid.safeParse(formData.get("aviso"));
  if (!aviso.success) return { error: "Pedido inválido." };
  return llamarComoAdmin("marcar_aviso_atendido", { p_aviso: aviso.data }, "Aviso atendido.");
}

// ---------------------------------------------------------------
// Lugares ya aprobados (mensaje 2). La base solo deja cambiarlos al admin.
// ---------------------------------------------------------------
const esquemaLugar = z.object({
  nombre: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(3, "Escribí el nombre del lugar.").max(120, "Máximo 120 caracteres."))
    .refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO),
  direccion: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim().replace(/\s+/g, " "))
    .pipe(z.string().max(200, "Máximo 200 caracteres."))
    .refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO),
});

export async function agregarLugar(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const r = esquemaLugar.safeParse({ nombre: formData.get("nombre") ?? "", direccion: formData.get("direccion") ?? "" });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá el lugar." };
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const { error } = await sesion.supabase
    .from("lugares_aprobados")
    .insert({ nombre: r.data.nombre, direccion: r.data.direccion || null });
  if (error) return { error: mensajeDeError(error, "No pudimos guardar el lugar.") };
  refresh();
  return { ok: `Listo: "${r.data.nombre}" ya se puede elegir.` };
}

export async function cambiarLugarActivo(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const lugar = uuid.safeParse(formData.get("lugar"));
  const activo = formData.get("activo") === "si";
  if (!lugar.success) return { error: "Pedido inválido." };
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const { data, error } = await sesion.supabase
    .from("lugares_aprobados")
    .update({ activo })
    .eq("id", lugar.data)
    .select("id");
  if (error || !data?.length) return { error: mensajeDeError(error, "No pudimos cambiar el lugar.") };
  refresh();
  return { ok: activo ? "Lugar activado." : "Lugar desactivado: ya no aparece en la lista." };
}
