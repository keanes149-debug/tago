import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Pantalla } from "@/components/tagora/Pantalla";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";

// Después de entrar (o de guardar un paso) se pasa por acá: manda a cada
// persona al paso que le falta o, si tiene todo, a su pantalla principal.
export default function PaginaInicio() {
  return (
    <Suspense fallback={<Cargando />}>
      <Rumbo />
    </Suspense>
  );
}

async function Rumbo() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  redirect(cuenta.rumbo);
  return null;
}

function Cargando() {
  return (
    <Pantalla fondo="guindo" className="items-center justify-center">
      <p className="font-semibold">Cargando…</p>
    </Pantalla>
  );
}
