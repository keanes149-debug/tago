import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { configSupabase, crearClienteServidor } from "@/lib/supabase/servidor";

/**
 * Revisa quién entra al panel. Si no hay sesión, manda a /admin/ingresar.
 * Aunque esta revisión fallara, las reglas RLS no dejan leer nada a
 * quien no es admin: esto es solo para mostrar la pantalla correcta.
 */
export async function exigirAdmin() {
  await cookies(); // Esta revisión es de cada pedido, nunca se guarda armada.
  await connection(); // Supabase mira la hora al leer la sesión.
  if (!configSupabase()) return { estado: "sin_configurar" as const };
  const supabase = await crearClienteServidor();

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/admin/ingresar");
  const correo = typeof data.claims.email === "string" ? data.claims.email : "";

  const { data: esAdmin, error } = await supabase.rpc("es_admin");
  if (error || esAdmin !== true) return { estado: "sin_permiso" as const, correo };

  return { estado: "admin" as const, supabase, correo };
}
