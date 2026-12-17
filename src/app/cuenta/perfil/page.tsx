import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormularioPerfil } from "@/components/FormularioPerfil";
import { obtenerMiCuenta, tienePermisos } from "@/lib/cuenta/datos";

export default function PaginaPerfil() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Link href="/cuenta" className="text-sm font-semibold text-marca-700">
        ← Mi cuenta
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-tinta-900">Tu perfil</h1>
      <p className="mt-1 text-tinta-600">
        Otras personas solo ven tu nombre, tu foto, tus intereses e idiomas, y solo cuando corresponde a un plan.
      </p>
      <Suspense fallback={<p className="mt-6 text-tinta-600">Cargando…</p>}>
        <Formulario />
      </Suspense>
    </main>
  );
}

async function Formulario() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil, privados } = cuenta;
  if (perfil.rol === "admin") redirect("/admin");

  return (
    <FormularioPerfil
      guardado={{
        rol: perfil.rol,
        nombre: perfil.nombre,
        intereses: perfil.intereses.join(", "),
        idiomas: perfil.idiomas,
        celular: privados?.celular ?? "",
        emergencia_nombre: privados?.emergencia_nombre ?? "",
        emergencia_celular: privados?.emergencia_celular ?? "",
        mayor_de_edad: perfil.mayor_de_edad,
        actividades: cuenta.actividades,
        horario: perfil.horario ?? "",
        verificado: perfil.estado_verificacion === "verificado",
        fotoUrl: cuenta.fotoUrl,
        permisosAceptados: tienePermisos(perfil),
        avisos: Boolean(perfil.acepto_avisos_en),
      }}
    />
  );
}
