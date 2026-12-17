import { redirect } from "next/navigation";
import { Suspense } from "react";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";
import { pasoQueFalta } from "@/lib/cuenta/rumbo";

// El perfil va por pasos: /cuenta/perfil manda al paso que falta, o al primero.
export default function PaginaPerfil() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-acento-400" />}>
      <Rumbo />
    </Suspense>
  );
}

async function Rumbo() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  if (!perfil.rol || perfil.rol === "admin") redirect(cuenta.rumbo);
  const falta = pasoQueFalta({
    rol: perfil.rol,
    nombre: perfil.nombre,
    mayor_de_edad: perfil.mayor_de_edad,
    tienePermisos: true,
    foto: Boolean(perfil.foto_path),
    idiomas: perfil.idiomas.length,
    datosPrivados: Boolean(cuenta.privados),
    actividades: cuenta.actividades.length,
    horario: Boolean(perfil.horario),
    estado: perfil.estado_verificacion,
  });
  redirect(`/cuenta/perfil/${falta ?? "foto"}`);
  return null;
}
