import Link from "next/link";
import { Suspense } from "react";
import { EncabezadoAdmin, SinAcceso } from "@/components/admin/Encabezado";
import { BotonAccion } from "@/components/BotonAccion";
import { nombreActividad } from "@/config/actividades";
import { nombreIdioma } from "@/config/idiomas";
import { cambiarEstadoCuenta, cambiarRolCuenta } from "@/lib/admin/acciones";
import { exigirAdmin } from "@/lib/admin/sesion";
import { COLUMNAS_PERFIL, type DatosPrivados, enlacesFotos, type PerfilFila, tienePermisos } from "@/lib/cuenta/datos";
import { fechaCorta } from "@/lib/formato";
import { faltantesPerfil } from "@/lib/perfil/esquema";

const FILTROS = [
  { valor: "pendiente", texto: "Por verificar" },
  { valor: "verificado", texto: "Verificadas" },
  { valor: "suspendido", texto: "Suspendidas" },
  { valor: "rechazado", texto: "Rechazadas" },
  { valor: "borrado", texto: "Piden borrar" },
] as const;

type Filtro = (typeof FILTROS)[number]["valor"];

const ESTADOS: Record<string, { texto: string; clase: string }> = {
  pendiente: { texto: "Por verificar", clase: "bg-acento-100 text-tinta-800" },
  verificado: { texto: "Verificada", clase: "bg-emerald-100 text-emerald-900" },
  suspendido: { texto: "Suspendida", clase: "bg-red-100 text-red-900" },
  rechazado: { texto: "Rechazada", clase: "bg-tinta-100 text-tinta-700" },
};

export default function PaginaCuentas({ searchParams }: PageProps<"/admin/cuentas">) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Suspense fallback={<p className="text-tinta-600">Cargando…</p>}>
        <Panel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Panel({ searchParams }: { searchParams: PageProps<"/admin/cuentas">["searchParams"] }) {
  const sesion = await exigirAdmin();
  if (sesion.estado !== "admin") return <SinAcceso sesion={sesion} />;
  const { supabase } = sesion;

  const p = (await searchParams).estado;
  const filtro: Filtro = FILTROS.some((f) => f.valor === p) ? (p as Filtro) : "pendiente";

  let consulta = supabase
    .from("perfiles")
    .select(`${COLUMNAS_PERFIL}, creado_en, verificado_en`)
    .or("rol.is.null,rol.neq.admin")
    .order("creado_en", { ascending: false })
    .limit(200);
  consulta = filtro === "borrado" ? consulta.not("borrado_solicitado_en", "is", null) : consulta.eq("estado_verificacion", filtro);
  const { data: perfiles, error } = await consulta.returns<(PerfilFila & { creado_en: string; verificado_en: string | null })[]>();

  const ids = (perfiles ?? []).map((x) => x.id);
  const [privados, actividades, fotos] = await Promise.all([
    ids.length
      ? supabase.from("datos_privados").select("perfil_id, celular, emergencia_nombre, emergencia_celular").in("perfil_id", ids)
      : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("perfil_actividades").select("perfil_id, actividad").in("perfil_id", ids) : Promise.resolve({ data: [] }),
    enlacesFotos(supabase, (perfiles ?? []).map((x) => x.foto_path)),
  ]);
  const privadosDe = new Map((privados.data ?? []).map((d) => [d.perfil_id as string, d as DatosPrivados]));
  const actividadesDe = new Map<string, string[]>();
  for (const a of actividades.data ?? []) {
    actividadesDe.set(a.perfil_id, [...(actividadesDe.get(a.perfil_id) ?? []), a.actividad]);
  }

  return (
    <>
      <EncabezadoAdmin titulo="Cuentas" actual="/admin/cuentas" sesion={sesion} />
      <nav className="mt-3 flex gap-2 overflow-x-auto" aria-label="Filtrar">
        {FILTROS.map((f) => (
          <Link
            key={f.valor}
            href={`/admin/cuentas?estado=${f.valor}`}
            aria-current={filtro === f.valor ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${filtro === f.valor ? "bg-marca-700 text-white" : "bg-white text-tinta-700"}`}
          >
            {f.texto}
          </Link>
        ))}
      </nav>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-800">No se pudo cargar la lista. Recargá la página.</p>}
      {perfiles && perfiles.length === 0 && <p className="mt-4 rounded-2xl bg-white p-6 text-tinta-600">No hay cuentas en esta lista.</p>}

      <ul className="mt-4 space-y-4">
        {(perfiles ?? []).map((perfil) => {
          const priv = privadosDe.get(perfil.id) ?? null;
          const acts = actividadesDe.get(perfil.id) ?? [];
          const faltan = faltantesPerfil({
            rol: perfil.rol ?? "",
            nombre: perfil.nombre,
            foto_path: perfil.foto_path,
            idiomas: perfil.idiomas,
            mayor_de_edad: perfil.mayor_de_edad,
            horario: perfil.horario,
            tieneDatosPrivados: Boolean(priv),
            cantidadActividades: acts.length,
            tienePermisos: tienePermisos(perfil),
          }).concat(perfil.rol ? [] : ["el rol"]);
          const estado = ESTADOS[perfil.estado_verificacion];
          const foto = perfil.foto_path ? fotos[perfil.foto_path] : undefined;
          return (
            <li key={perfil.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex gap-4">
                {foto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={foto} alt={`Foto de ${perfil.nombre}`} className="size-28 shrink-0 rounded-2xl object-cover" />
                ) : (
                  <div className="flex size-28 shrink-0 items-center justify-center rounded-2xl bg-tinta-100 text-xs text-tinta-500">Sin foto</div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-lg font-bold text-tinta-900">{perfil.nombre || "(sin nombre)"}</p>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${estado.clase}`}>{estado.texto}</span>
                    {perfil.borrado_solicitado_en && <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-900">Pide borrar su cuenta</span>}
                  </div>
                  <p className="text-sm text-tinta-600">
                    {perfil.rol === "companero" ? "Compañero" : perfil.rol === "cliente" ? "Cliente" : "Sin rol"} · se registró {fechaCorta(perfil.creado_en)}
                  </p>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                    <dt className="text-tinta-500">Celular</dt>
                    <dd>{priv ? <a className="font-semibold text-marca-800 underline" href={`https://wa.me/591${priv.celular}`} target="_blank" rel="noopener noreferrer">{priv.celular}</a> : "—"}</dd>
                    <dt className="text-tinta-500">Emergencia</dt>
                    <dd>{priv ? `${priv.emergencia_nombre} · ${priv.emergencia_celular}` : "—"}</dd>
                    <dt className="text-tinta-500">Idiomas</dt>
                    <dd>{perfil.idiomas.map(nombreIdioma).join(", ") || "—"}</dd>
                    <dt className="text-tinta-500">Intereses</dt>
                    <dd>{perfil.intereses.join(", ") || "—"}</dd>
                    <dt className="text-tinta-500">Permisos</dt>
                    <dd>{tienePermisos(perfil) ? `Aceptados el ${fechaCorta(perfil.acepto_reglas_en ?? "")}` : "Sin aceptar"}</dd>
                    {perfil.rol === "companero" && (
                      <>
                        <dt className="text-tinta-500">Actividades</dt>
                        <dd>{acts.map(nombreActividad).join(", ") || "—"}</dd>
                        <dt className="text-tinta-500">Horario</dt>
                        <dd>{perfil.horario || "—"}</dd>
                      </>
                    )}
                  </dl>
                </div>
              </div>

              {faltan.length > 0 && (
                <p className="mt-3 rounded-xl bg-acento-100 p-2 text-sm">Perfil incompleto. Falta: {faltan.join(", ")}.</p>
              )}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {perfil.estado_verificacion !== "verificado" && faltan.length === 0 && (
                  <BotonAccion
                    accion={cambiarEstadoCuenta}
                    campos={{ perfil: perfil.id, estado: "verificado", foto: perfil.foto_path ?? "" }}
                    texto="Marcar verificada"
                    casilla={{
                      nombre: "en_persona",
                      texto: "La vi en persona: su cara coincide con la foto y es mayor de 18. No fotografié ni anoté su carnet.",
                    }}
                    className="sm:col-span-2"
                  />
                )}
                {perfil.estado_verificacion === "verificado" && (
                  <BotonAccion
                    accion={cambiarEstadoCuenta}
                    campos={{ perfil: perfil.id, estado: "suspendido" }}
                    texto="Suspender"
                    variante="peligro"
                    pregunta={`¿Suspender a ${perfil.nombre}? Se cancelan sus planes futuros y se retiran sus aceptaciones.`}
                  />
                )}
                {perfil.estado_verificacion === "pendiente" && (
                  <BotonAccion accion={cambiarEstadoCuenta} campos={{ perfil: perfil.id, estado: "rechazado" }} texto="Rechazar" variante="peligro" pregunta={`¿Rechazar a ${perfil.nombre}?`} />
                )}
                {perfil.estado_verificacion !== "pendiente" && (
                  <BotonAccion accion={cambiarEstadoCuenta} campos={{ perfil: perfil.id, estado: "pendiente" }} texto="Volver a pendiente" variante="secundario" />
                )}
                {perfil.rol && (
                  <BotonAccion
                    accion={cambiarRolCuenta}
                    campos={{ perfil: perfil.id, rol: perfil.rol === "cliente" ? "companero" : "cliente" }}
                    texto={perfil.rol === "cliente" ? "Cambiar a compañero" : "Cambiar a cliente"}
                    variante="secundario"
                    pregunta="¿Cambiar el rol? La cuenta vuelve a pendiente y se cancelan sus planes futuros."
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
