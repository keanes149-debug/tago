import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EntrarConGoogle } from "@/components/EntrarConGoogle";
import { Intro } from "@/components/tagora/Intro";
import { Pantalla } from "@/components/tagora/Pantalla";
import { marca } from "@/config/marca";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";

const ERRORES: Record<string, string> = {
  google: "No pudimos entrar con Google. Probá de nuevo.",
  config: "La app todavía no está configurada. Avisale al equipo.",
};

export default function PaginaIngresar({ searchParams }: PageProps<"/ingresar">) {
  return (
    <Pantalla fondo="blanco" className="justify-center gap-3.5 px-7 text-center">
      <Intro />
      <h1 className="text-[38px] leading-tight font-bold">Entrá a {marca.nombre}</h1>
      <p className="mb-3.5 text-[#6d4a55]">{marca.frase}</p>
      <Suspense>
        <SiYaEntro />
        <MensajeError searchParams={searchParams} />
      </Suspense>
      <div className="text-left">
        <EntrarConGoogle />
      </div>
      <p className="text-sm text-[#6d4a55]">Solo para mayores de 18 años</p>
      <p className="mt-4 text-sm text-[#6d4a55]">
        Usamos Google para que no tengas que crear otra contraseña. No vemos tu contraseña.
      </p>
    </Pantalla>
  );
}

/** Si ya tiene sesión, no repite nada: va directo a su pantalla. */
async function SiYaEntro() {
  const cuenta = await obtenerMiCuenta();
  if (cuenta) redirect(cuenta.rumbo);
  return null;
}

async function MensajeError({ searchParams }: { searchParams: PageProps<"/ingresar">["searchParams"] }) {
  const { error } = await searchParams;
  const mensaje = typeof error === "string" ? ERRORES[error] : undefined;
  if (!mensaje) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
      {mensaje}
    </p>
  );
}
