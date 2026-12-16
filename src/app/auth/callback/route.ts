import { NextResponse, type NextRequest } from "next/server";
import { destinoSeguro } from "@/lib/auth/destino";
import { crearClienteServidor } from "@/lib/supabase/servidor";

// Google vuelve acá con un código. Lo cambiamos por la sesión y seguimos.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const codigo = searchParams.get("code");
  const siguiente = destinoSeguro(searchParams.get("siguiente"));
  const volverConError = NextResponse.redirect(new URL("/ingresar?error=google", request.url));

  if (!codigo) return volverConError;

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.exchangeCodeForSession(codigo);
  if (error) return volverConError;

  return NextResponse.redirect(new URL(siguiente, request.url));
}
