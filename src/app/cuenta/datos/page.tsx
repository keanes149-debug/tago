import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormularioDatos } from "@/components/cuenta/FormularioDatos";
import { Pantalla } from "@/components/tagora/Pantalla";
import { obtenerMiCuenta, tienePermisos } from "@/lib/cuenta/datos";

export default function PaginaDatos() {
  return (
    <Pantalla fondo="franjaIzquierda">
      <Suspense fallback={<p className="font-semibold">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </Pantalla>
  );
}

async function Contenido() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  if (perfil.rol === "admin") redirect("/admin");
  if (!perfil.rol) redirect("/inicio");
  return (
    <FormularioDatos
      nombre={perfil.nombre}
      mayorDeEdad={perfil.mayor_de_edad}
      permisosAceptados={tienePermisos(perfil)}
      avisos={Boolean(perfil.acepto_avisos_en)}
      verificado={perfil.estado_verificacion === "verificado"}
    />
  );
}
