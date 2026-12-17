import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { faltantesPerfil } from "@/lib/perfil/esquema";
import { type EstadoParaRumbo, siguientePantalla } from "./rumbo";
import { configSupabase, crearClienteServidor } from "@/lib/supabase/servidor";

export type EstadoCuenta = "pendiente" | "verificado" | "rechazado" | "suspendido";
export type Rol = "cliente" | "companero" | "admin";

export type PerfilFila = {
  id: string;
  nombre: string;
  rol: Rol | null;
  foto_path: string | null;
  intereses: string[];
  idiomas: string[];
  horario: string | null;
  mayor_de_edad: boolean;
  estado_verificacion: EstadoCuenta;
  borrado_solicitado_en: string | null;
  acepto_reglas_en: string | null;
  acepto_datos_en: string | null;
  acepto_ubicacion_en: string | null;
  acepto_avisos_en: string | null;
};

/** ¿Aceptó los tres permisos obligatorios? (la base lo revisa igual) */
export function tienePermisos(p: Pick<PerfilFila, "acepto_reglas_en" | "acepto_datos_en" | "acepto_ubicacion_en">) {
  return Boolean(p.acepto_reglas_en && p.acepto_datos_en && p.acepto_ubicacion_en);
}

export type DatosPrivados = {
  celular: string;
  emergencia_nombre: string;
  emergencia_celular: string;
};

export type MiCuenta = {
  id: string;
  correo: string;
  perfil: PerfilFila;
  privados: DatosPrivados | null;
  actividades: string[];
  fotoUrl: string | null;
  faltan: string[];
  /** La pantalla que le toca (ver rumbo.ts). */
  rumbo: string;
};

export const COLUMNAS_PERFIL =
  "id, nombre, rol, foto_path, intereses, idiomas, horario, mayor_de_edad, estado_verificacion, borrado_solicitado_en, acepto_reglas_en, acepto_datos_en, acepto_ubicacion_en, acepto_avisos_en";

export const BUCKET_FOTOS = "fotos-perfil";
const DURACION_ENLACE_FOTO = 10 * 60; // segundos

/** Sesión actual con el cliente de Supabase, o null si no hay sesión. */
export async function sesionActual() {
  await cookies(); // dato de cada pedido: no se guarda armado
  // Supabase mira la hora al leer la sesión: esto avisa a Next que va en
  // cada pedido (si no, Next se queja de Date.now() al armar la página).
  await connection();
  if (!configSupabase()) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const correo = typeof data.claims.email === "string" ? data.claims.email : "";
  return { supabase, id, correo };
}

/** Todo lo de la cuenta de quien entra. null si no hay sesión. */
export async function obtenerMiCuenta(): Promise<MiCuenta | null> {
  const sesion = await sesionActual();
  if (!sesion) return null;
  const { supabase, id, correo } = sesion;

  const [perfil, privados, actividades] = await Promise.all([
    supabase.from("perfiles").select(COLUMNAS_PERFIL).eq("id", id).single<PerfilFila>(),
    supabase
      .from("datos_privados")
      .select("celular, emergencia_nombre, emergencia_celular")
      .eq("perfil_id", id)
      .maybeSingle<DatosPrivados>(),
    supabase.from("perfil_actividades").select("actividad").eq("perfil_id", id),
  ]);
  if (perfil.error || !perfil.data) return null;

  const fotoUrl = await enlaceFoto(supabase, perfil.data.foto_path);
  const listaActividades = (actividades.data ?? []).map((a) => a.actividad as string);
  const p = perfil.data;
  const paraRumbo: EstadoParaRumbo = {
    rol: p.rol,
    nombre: p.nombre,
    mayor_de_edad: p.mayor_de_edad,
    tienePermisos: tienePermisos(p),
    foto: Boolean(p.foto_path),
    idiomas: p.idiomas.length,
    datosPrivados: Boolean(privados.data),
    actividades: listaActividades.length,
    horario: Boolean(p.horario),
    estado: p.estado_verificacion,
  };

  return {
    id,
    correo,
    perfil: perfil.data,
    privados: privados.data ?? null,
    actividades: listaActividades,
    fotoUrl,
    faltan: faltantesPerfil({
      rol: perfil.data.rol ?? "",
      nombre: perfil.data.nombre,
      foto_path: perfil.data.foto_path,
      idiomas: perfil.data.idiomas,
      mayor_de_edad: perfil.data.mayor_de_edad,
      horario: perfil.data.horario,
      tieneDatosPrivados: Boolean(privados.data),
      cantidadActividades: listaActividades.length,
      tienePermisos: tienePermisos(perfil.data),
    }).concat(perfil.data.rol ? [] : ["elegir si vas a planes o acompañás"]),
    rumbo: siguientePantalla(paraRumbo),
  };
}

type ClienteSupabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Enlace temporal (10 minutos) a una foto. Las reglas deciden si se puede. */
export async function enlaceFoto(supabase: ClienteSupabase, ruta: string | null): Promise<string | null> {
  if (!ruta) return null;
  const { data } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrl(ruta, DURACION_ENLACE_FOTO);
  return data?.signedUrl ?? null;
}

/** Varios enlaces temporales de una vez. Devuelve ruta -> enlace. */
export async function enlacesFotos(
  supabase: ClienteSupabase,
  rutas: (string | null)[],
): Promise<Record<string, string>> {
  const validas = [...new Set(rutas.filter((r): r is string => Boolean(r)))];
  if (validas.length === 0) return {};
  const { data } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrls(validas, DURACION_ENLACE_FOTO);
  const mapa: Record<string, string> = {};
  for (const f of data ?? []) if (f.path && f.signedUrl) mapa[f.path] = f.signedUrl;
  return mapa;
}
