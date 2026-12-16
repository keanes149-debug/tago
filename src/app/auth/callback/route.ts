import { NextResponse, type NextRequest } from "next/server";
import { destinoSeguro } from "@/lib/auth/destino";
import { crearClienteServidor } from "@/lib/supabase/servidor";

/**
 * Dirección pública de la página, tal como la ve el navegador. Detrás de
 * Vercel (o de cualquier proxy), request.url puede traer una dirección
 * interna; si redirigimos ahí, la sesión recién guardada se pierde.
 */
function origenPublico(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const protocolo = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  return `${protocolo}://${host}`;
}

// Google vuelve acá con un código. Lo cambiamos por la sesión y seguimos.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origen = origenPublico(request);
  const codigo = searchParams.get("code");
  const siguiente = destinoSeguro(searchParams.get("siguiente"));
  const volverConError = NextResponse.redirect(new URL("/ingresar?error=google", origen));

  if (!codigo) return volverConError;

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.exchangeCodeForSession(codigo);
  if (error) return volverConError;

  return NextResponse.redirect(new URL(siguiente, origen));
}
