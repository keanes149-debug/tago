import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Renueva la sesión de Supabase en las páginas con inicio de sesión.
// No decide permisos: eso lo hacen la página y las reglas RLS.
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) return respuesta;

  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista, encabezados) => {
        for (const { name, value } of lista) request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of lista) respuesta.cookies.set(name, value, options);
        for (const [clave, valor] of Object.entries(encabezados ?? {})) {
          respuesta.headers.set(clave, valor);
        }
      },
    },
  });

  // Leer las claims renueva el token si hace falta.
  await supabase.auth.getClaims();

  return respuesta;
}

export const config = {
  matcher: ["/admin/:path*", "/cuenta/:path*", "/planes/:path*", "/eventos", "/inicio", "/ingresar", "/auth/:path*"],
};
