import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormularioPlan } from "@/components/FormularioPlan";
import { Pantalla } from "@/components/tagora/Pantalla";
import { obtenerMiCuenta, tienePermisos } from "@/lib/cuenta/datos";
import { hoyEnBolivia } from "@/lib/formato";
import { listarLugaresAprobados } from "@/lib/planes/datos";

export default function PaginaNuevoPlan() {
  return (
    <Suspense
      fallback={
        <Pantalla fondo="durazno">
          <p className="font-semibold">Cargando…</p>
        </Pantalla>
      }
    >
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  // La base igual lo rechaza; esto es para mostrar la pantalla correcta.
  if (perfil.rol !== "cliente" || perfil.estado_verificacion !== "verificado" || !tienePermisos(perfil)) {
    redirect(cuenta.rumbo);
  }
  const lugares = await listarLugaresAprobados();
  return <FormularioPlan fechaMinima={hoyEnBolivia()} lugares={lugares} />;
}
