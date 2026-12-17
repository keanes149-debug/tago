import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormularioPlan } from "@/components/FormularioPlan";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";
import { hoyEnBolivia } from "@/lib/formato";
import { listarLugaresAprobados } from "@/lib/planes/datos";

export default function PaginaNuevoPlan() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Link href="/cuenta" className="text-sm font-semibold text-marca-700">
        ← Mi cuenta
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-tinta-900">Publicar un plan</h1>
      <p className="mt-1 text-tinta-600">
        Le llega a los compañeros verificados que hacen esa actividad. Vos ves el perfil solo de quienes acepten, y elegís.
      </p>
      <Suspense fallback={<p className="mt-6 text-tinta-600">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </main>
  );
}

async function Contenido() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  // La base igual lo rechaza; esto es para mostrar la pantalla correcta.
  if (cuenta.perfil.rol !== "cliente" || cuenta.perfil.estado_verificacion !== "verificado") redirect("/cuenta");
  const lugares = await listarLugaresAprobados();
  return <FormularioPlan fechaMinima={hoyEnBolivia()} lugares={lugares} />;
}
