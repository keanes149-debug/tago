import { Suspense } from "react";
import { EncabezadoAdmin, SinAcceso } from "@/components/admin/Encabezado";
import { FormularioLugar } from "@/components/admin/FormularioLugar";
import { BotonAccion } from "@/components/BotonAccion";
import { cambiarLugarActivo } from "@/lib/admin/acciones";
import { exigirAdmin } from "@/lib/admin/sesion";

type Lugar = { id: string; nombre: string; direccion: string | null; activo: boolean };

export default function PaginaLugares() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Suspense fallback={<p className="text-tinta-600">Cargando…</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

async function Panel() {
  const sesion = await exigirAdmin();
  if (sesion.estado !== "admin") return <SinAcceso sesion={sesion} />;
  const { data } = await sesion.supabase
    .from("lugares_aprobados")
    .select("id, nombre, direccion, activo")
    .order("activo", { ascending: false })
    .order("nombre")
    .returns<Lugar[]>();
  const lugares = data ?? [];

  return (
    <>
      <EncabezadoAdmin titulo="Lugares aprobados" actual="/admin/lugares" sesion={sesion} />
      <p className="mt-4 text-tinta-700">
        Si el cliente elige un lugar de esta lista, su plan sale enseguida, sin pasar por tu revisión. Si escribe otro, lo
        revisás vos. Solo lugares públicos.
      </p>

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-extrabold">Agregar un lugar</h2>
        <FormularioLugar />
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-extrabold text-tinta-900">Lista</h2>
        {lugares.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-tinta-600">Todavía no cargaste ningún lugar.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {lugares.map((l) => (
              <li key={l.id} className={`flex items-center justify-between gap-3 rounded-2xl p-4 shadow-sm ${l.activo ? "bg-white" : "bg-tinta-100"}`}>
                <div className="min-w-0">
                  <p className="font-bold">{l.nombre}</p>
                  {l.direccion && <p className="text-sm text-tinta-600">{l.direccion}</p>}
                  {!l.activo && <p className="text-xs font-bold text-tinta-500">Desactivado</p>}
                </div>
                <BotonAccion
                  accion={cambiarLugarActivo}
                  campos={{ lugar: l.id, activo: l.activo ? "no" : "si" }}
                  texto={l.activo ? "Desactivar" : "Activar"}
                  variante={l.activo ? "peligro" : "secundario"}
                  className="w-32 shrink-0"
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
