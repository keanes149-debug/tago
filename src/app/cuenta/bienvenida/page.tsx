import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Presentacion } from "@/components/cuenta/Presentacion";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";

// Erika se presenta. Solo mientras la cuenta no eligió tipo, y una sola vez
// por celular (si ya la vio, pasa directo a elegir el tipo de cuenta).
export default function PaginaBienvenida() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-marca-800" />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  if (cuenta.perfil.rol) redirect(cuenta.rumbo);
  return <Presentacion />;
}
