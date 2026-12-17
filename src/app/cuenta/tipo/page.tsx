import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormularioTipo } from "@/components/cuenta/FormularioTipo";
import { Pantalla } from "@/components/tagora/Pantalla";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";

export default function PaginaTipo() {
  return (
    <Pantalla fondo="guindo">
      <Suspense fallback={<p className="font-semibold">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </Pantalla>
  );
}

async function Contenido() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  // Ya eligió: no se vuelve a elegir (la base tampoco lo deja).
  if (cuenta.perfil.rol) redirect(cuenta.rumbo);
  return <FormularioTipo />;
}
