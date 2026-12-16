"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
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
