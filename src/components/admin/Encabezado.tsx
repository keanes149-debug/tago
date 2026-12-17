import Link from "next/link";
import { marca } from "@/config/marca";
import { salir } from "@/lib/admin/acciones";
import type { exigirAdmin } from "@/lib/admin/sesion";

type SesionAdmin = Extract<Awaited<ReturnType<typeof exigirAdmin>>, { estado: "admin" }>;

const PESTANAS = [
  { href: "/admin", texto: "Interesados" },
  { href: "/admin/cuentas", texto: "Cuentas" },
  { href: "/admin/planes", texto: "Planes" },
  { href: "/admin/lugares", texto: "Lugares" },
  { href: "/admin/avisos", texto: "Avisos" },
] as const;

/** Encabezado del panel: título, pestañas y cuántos avisos hay sin atender. */
export async function EncabezadoAdmin({
  titulo,
  actual,
  sesion,
}: {
  titulo: string;
  actual: (typeof PESTANAS)[number]["href"];
  sesion: SesionAdmin;
}) {
  const { count } = await sesion.supabase
    .from("avisos_admin")
    .select("id", { count: "exact", head: true })
    .is("atendido_en", null);
  const avisos = count ?? 0;

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-marca-700">{marca.nombre} · Admin</p>
          <h1 className="text-2xl font-extrabold text-tinta-900">{titulo}</h1>
        </div>
        <BotonSalir />
      </header>
      <nav className="mt-4 flex gap-2 overflow-x-auto border-b border-tinta-300 pb-3" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            aria-current={actual === p.href ? "page" : undefined}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold ${
              actual === p.href ? "bg-tinta-900 text-white" : "bg-white text-tinta-700"
            }`}
          >
            {p.texto}
            {p.href === "/admin/avisos" && avisos > 0 && (
              <span className="ml-1.5 rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{avisos}</span>
            )}
          </Link>
        ))}
      </nav>
      {avisos > 0 && actual !== "/admin/avisos" && (
        <Link href="/admin/avisos" className="mt-3 block rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-900">
          Tenés {avisos === 1 ? "1 aviso" : `${avisos} avisos`} sin atender →
        </Link>
      )}
    </>
  );
}

export function BotonSalir() {
  return (
    <form action={salir}>
      <button type="submit" className="rounded-xl border border-tinta-300 bg-white px-4 py-2 text-sm font-semibold">
        Salir
      </button>
    </form>
  );
}

/** Lo que se muestra si falta configurar Supabase o la cuenta no es admin. */
export function SinAcceso({ sesion }: { sesion: { estado: "sin_configurar" } | { estado: "sin_permiso"; correo: string } }) {
  if (sesion.estado === "sin_configurar") {
    return (
      <div className="rounded-2xl bg-white p-6">
        <h1 className="text-xl font-bold">Falta configurar Supabase</h1>
        <p className="mt-2 text-tinta-600">Completá NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ver README).</p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-white p-6">
      <h1 className="text-xl font-bold">Sin permiso</h1>
      <p className="mt-2 text-tinta-600">
        La cuenta {sesion.correo} no es de administrador. Pedile a quien maneja {marca.nombre} que te dé permiso.
      </p>
      <BotonSalir />
    </div>
  );
}
