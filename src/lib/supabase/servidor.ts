import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function configSupabase(): { url: string; clave: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) return null;
  return { url, clave };
}

/**
 * Cliente de Supabase para el servidor, con la sesión de quien hace el
 * pedido. Usa la clave pública: las reglas RLS deciden qué puede ver.
 * Crear uno nuevo en cada pedido, nunca compartirlo.
 */
export async function crearClienteServidor() {
  // Leer las cookies primero marca la página como "de cada pedido".
  const almacen = await cookies();
  const config = configSupabase();
  if (!config) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env.local",
    );
  }
  return createServerClient(config.url, config.clave, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) almacen.set(name, value, options);
        } catch {
          // Desde un Server Component no se pueden escribir cookies.
          // El proxy (src/proxy.ts) se encarga de renovar la sesión.
        }
      },
    },
  });
}
