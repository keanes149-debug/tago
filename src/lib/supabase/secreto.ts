import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente con la clave SECRETA de Supabase (salta todas las reglas RLS).
 * Solo existe en el servidor y SOLO se usa para subir y borrar fotos de
 * perfil, después de quitarles la ubicación escondida. Para todo lo demás
 * se usa el cliente con la sesión de la persona (crearClienteServidor).
 *
 * La clave va en SUPABASE_SECRET_KEY, sin NEXT_PUBLIC_, para que nunca
 * llegue al celular.
 */
export function crearClienteSecreto() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !clave) return null;
  return createClient(url, clave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
