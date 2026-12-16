"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { configSupabase, crearClienteServidor } from "@/lib/supabase/servidor";
import { destinoSeguro } from "./destino";

/** Arma la dirección de la página (https://...) a partir del pedido. */
async function origen(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  const protocolo = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${protocolo}://${host}`;
}

/** Botón "Entrar con Google". */
export async function entrarConGoogle(formData: FormData) {
  if (!configSupabase()) redirect("/ingresar?error=config");
  const siguiente = destinoSeguro(String(formData.get("siguiente") ?? ""));
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await origen()}/auth/callback?siguiente=${encodeURIComponent(siguiente)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/ingresar?error=google");
  redirect(data.url);
}

export async function salirDeCuenta() {
  if (configSupabase()) {
    const supabase = await crearClienteServidor();
    await supabase.auth.signOut();
  }
  redirect("/");
}
