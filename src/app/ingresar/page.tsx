import Link from "next/link";
import { Suspense } from "react";
import { EntrarConGoogle } from "@/components/EntrarConGoogle";
import { Logo } from "@/components/Logo";

const ERRORES: Record<string, string> = {
  google: "No pudimos entrar con Google. Probá de nuevo.",
  config: "La app todavía no está configurada. Avisale al equipo.",
};

export default function PaginaIngresar({ searchParams }: PageProps<"/ingresar">) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
      <Link href="/" className="inline-block">
        <Logo variante="claro" prioridad />
      </Link>
      <h1 className="mt-4 text-3xl font-extrabold text-tinta-900">Entrá a tu cuenta</h1>
      <p className="mt-3 text-tinta-700">
        Usamos Google para que no tengas que crear otra contraseña. No vemos tu contraseña de Google.
      </p>

      <Suspense>
        <MensajeError searchParams={searchParams} />
      </Suspense>

      <div className="mt-6">
        <EntrarConGoogle />
      </div>

      <ul className="mt-8 space-y-2 text-sm text-tinta-600">
        <li>• Tenés que tener 18 años o más.</li>
        <li>• Después de entrar, completás tu perfil.</li>
        <li>
          • Antes de poder sumarte a un plan, el equipo te verifica en persona. Nunca te pedimos el carnet
          por mensaje ni guardamos sus datos.
        </li>
      </ul>
    </main>
  );
}

async function MensajeError({ searchParams }: { searchParams: PageProps<"/ingresar">["searchParams"] }) {
  const { error } = await searchParams;
  const mensaje = typeof error === "string" ? ERRORES[error] : undefined;
  if (!mensaje) return null;
  return (
    <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
      {mensaje}
    </p>
  );
}
