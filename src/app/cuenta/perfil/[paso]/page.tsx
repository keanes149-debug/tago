import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PasoPerfil } from "@/components/cuenta/PasoPerfil";
import { Pantalla } from "@/components/tagora/Pantalla";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";
import { PASOS_PERFIL, type PasoPerfil as Paso } from "@/lib/cuenta/rumbo";

export default function PaginaPasoPerfil({ params }: PageProps<"/cuenta/perfil/[paso]">) {
  return (
    <Pantalla fondo="durazno">
      <Suspense fallback={<p className="font-semibold">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </Pantalla>
  );
}

async function Contenido({ params }: { params: PageProps<"/cuenta/perfil/[paso]">["params"] }) {
  const { paso } = await params;
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil, privados } = cuenta;
  if (perfil.rol === "admin") redirect("/admin");
  if (!perfil.rol) redirect("/inicio");
  const pasos = PASOS_PERFIL[perfil.rol];
  if (!pasos.includes(paso as Paso)) notFound();
  const i = pasos.indexOf(paso as Paso);

  return (
    <PasoPerfil
      paso={paso as Paso}
      numero={i + 1}
      total={pasos.length}
      atras={i === 0 ? "/cuenta/datos" : `/cuenta/perfil/${pasos[i - 1]}`}
      ultimo={i === pasos.length - 1}
      verificado={perfil.estado_verificacion === "verificado"}
      guardado={{
        fotoUrl: cuenta.fotoUrl,
        idiomas: perfil.idiomas,
        intereses: perfil.intereses.join(", "),
        celular: privados?.celular ?? "",
        emergencia_nombre: privados?.emergencia_nombre ?? "",
        emergencia_celular: privados?.emergencia_celular ?? "",
        actividades: cuenta.actividades,
        horario: perfil.horario ?? "",
      }}
    />
  );
}
