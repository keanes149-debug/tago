import { Suspense } from "react";
import { EncabezadoAdmin, SinAcceso } from "@/components/admin/Encabezado";
import { BotonAccion } from "@/components/BotonAccion";
import { nombreActividad } from "@/config/actividades";
import { cancelarPlanAdmin, revisarLugarAdmin } from "@/lib/admin/acciones";
import { exigirAdmin } from "@/lib/admin/sesion";
import { ahoraMs, cuantoFalta, rangoPlan } from "@/lib/formato";
import { nombreVestimenta } from "@/config/vestimentas";
import { COLUMNAS_PLAN, type PlanFila } from "@/lib/planes/datos";

/** Del historial (cancelados, rechazados y terminados) se muestran los más recientes. */
const LIMITE_HISTORIAL = 100;

const MOTIVOS: Record<string, string> = {
  cliente: "lo canceló el cliente",
  companero: "lo canceló el compañero",
  admin: "lo cancelaste vos",
  vencido: "venció sin compañero",
  cuenta: "una cuenta dejó de estar verificada",
};

export default function PaginaPlanesAdmin() {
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
  const { supabase } = sesion;
  await supabase.rpc("vencer_salidas");

  const ahora = ahoraMs();
  const ahoraIso = new Date(ahora).toISOString();
  // Los abiertos y los confirmados que todavía no terminaron se ven SIEMPRE
  // (sin límite), del más próximo al más lejano. El historial, aparte.
  const [activos, historial] = await Promise.all([
    supabase
      .from("salidas")
      .select(COLUMNAS_PLAN)
      .or(`estado.eq.solicitada,and(estado.eq.aceptada,fin.gt."${ahoraIso}")`)
      .order("inicio", { ascending: true })
      .returns<PlanFila[]>(),
    supabase
      .from("salidas")
      .select(COLUMNAS_PLAN)
      .or(`estado.in.(rechazada,cancelada),and(estado.eq.aceptada,fin.lte."${ahoraIso}")`)
      .order("inicio", { ascending: false })
      .limit(LIMITE_HISTORIAL)
      .returns<PlanFila[]>(),
  ]);
  const lista = [...(activos.data ?? []), ...(historial.data ?? [])];
  const idsPlanes = lista.map((p) => p.id);
  const ids = [...new Set(lista.flatMap((p) => [p.cliente_id, p.companero_id]).filter((x): x is string => Boolean(x)))];

  const [perfiles, privados, cancelaciones, respuestas] = await Promise.all([
    ids.length ? supabase.from("perfiles").select("id, nombre").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("datos_privados").select("perfil_id, celular").in("perfil_id", ids) : Promise.resolve({ data: [] }),
    idsPlanes.length ? supabase.from("cancelaciones").select("salida_id, motivo").in("salida_id", idsPlanes) : Promise.resolve({ data: [] }),
    idsPlanes.length
      ? supabase.from("respuestas_salida").select("salida_id, respuesta").eq("respuesta", "aceptada").in("salida_id", idsPlanes)
      : Promise.resolve({ data: [] }),
  ]);
  const nombre = new Map((perfiles.data ?? []).map((p) => [p.id as string, p.nombre as string]));
  const celular = new Map((privados.data ?? []).map((p) => [p.perfil_id as string, p.celular as string]));
  const motivo = new Map((cancelaciones.data ?? []).map((c) => [c.salida_id as string, c.motivo as string]));
  const aceptaciones = new Map<string, number>();
  for (const r of respuestas.data ?? []) aceptaciones.set(r.salida_id, (aceptaciones.get(r.salida_id) ?? 0) + 1);

  // Los activos vienen ordenados por hora de inicio: los más urgentes primero.
  const porRevisar = lista.filter((p) => p.estado === "solicitada" && p.lugar_estado === "pendiente");
  const confirmados = lista.filter((p) => p.estado === "aceptada" && new Date(p.fin).getTime() > ahora);
  const abiertos = lista.filter((p) => p.estado === "solicitada" && p.lugar_estado === "aprobado");
  const resto = historial.data ?? [];

  const persona = (id: string | null) =>
    id ? (
      <span>
        {nombre.get(id) ?? "?"}
        {celular.get(id) && (
          <>
            {" · "}
            <a className="font-semibold text-marca-800 underline" href={`https://wa.me/591${celular.get(id)}`} target="_blank" rel="noopener noreferrer">
              {celular.get(id)}
            </a>
          </>
        )}
      </span>
    ) : (
      "—"
    );

  const Tarjeta = ({ p, children }: { p: PlanFila; children?: React.ReactNode }) => (
    <li className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{nombreActividad(p.actividad)}</p>
        <span className="text-sm text-tinta-600">{rangoPlan(p.inicio, p.fin)}</span>
      </div>
      {(p.estado === "solicitada" || p.estado === "aceptada") && (
        <p className="text-sm font-bold text-marca-700">{cuantoFalta(p.inicio, ahora)}</p>
      )}
      <p className="mt-1 font-semibold">
        {p.lugar}
        {p.lugar_marcado && (
          <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900">Revisar: dice “{p.lugar_marcado}”</span>
        )}
      </p>
      {p.lugar_detalle && <p className="text-sm text-tinta-600">{p.lugar_detalle}</p>}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
        <dt className="text-tinta-500">Cliente</dt>
        <dd>{persona(p.cliente_id)}</dd>
        {p.companero_id && (
          <>
            <dt className="text-tinta-500">Compañero</dt>
            <dd>{persona(p.companero_id)}</dd>
          </>
        )}
        <dt className="text-tinta-500">Vestimenta</dt>
        <dd>{nombreVestimenta(p.vestimenta)}</dd>
        {p.otro_detalle && (
          <>
            <dt className="text-tinta-500">Detalle</dt>
            <dd className="break-words">{p.otro_detalle}</dd>
          </>
        )}
        {p.monto_bs !== null && (
          <>
            <dt className="text-tinta-500">Monto</dt>
            <dd>
              Bs {p.monto_bs}
              {p.comision_bs > 0 ? ` + Bs ${p.comision_bs} de servicio` : ""}
            </dd>
          </>
        )}
        {p.estado === "solicitada" && p.lugar_estado === "aprobado" && (
          <>
            <dt className="text-tinta-500">Aceptaron</dt>
            <dd>{aceptaciones.get(p.id) ?? 0}</dd>
          </>
        )}
        {p.estado === "cancelada" && (
          <>
            <dt className="text-tinta-500">Cancelado</dt>
            <dd>{MOTIVOS[motivo.get(p.id) ?? ""] ?? "—"}</dd>
          </>
        )}
        {p.estado === "rechazada" && (
          <>
            <dt className="text-tinta-500">Estado</dt>
            <dd>Lugar rechazado</dd>
          </>
        )}
      </dl>
      {children}
    </li>
  );

  return (
    <>
      <EncabezadoAdmin titulo="Planes" actual="/admin/planes" sesion={sesion} />

      <Seccion titulo="Lugares para revisar" vacio="No hay lugares por revisar.">
        {porRevisar.map((p) => (
          <Tarjeta key={p.id} p={p}>
            <p className="mt-2 text-sm text-tinta-600">¿Es un lugar público? Nada de casas, hoteles, moteles, deptos ni planes que pasen la noche.</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <BotonAccion accion={revisarLugarAdmin} campos={{ salida: p.id, aprobado: "si" }} texto="Aprobar lugar" />
              <BotonAccion accion={revisarLugarAdmin} campos={{ salida: p.id, aprobado: "no" }} texto="Rechazar" variante="peligro" pregunta="¿Rechazar este lugar? El plan queda rechazado." />
            </div>
          </Tarjeta>
        ))}
      </Seccion>

      <Seccion titulo="Confirmados: coordinar por WhatsApp" vacio="No hay planes confirmados.">
        {confirmados.map((p) => (
          <Tarjeta key={p.id} p={p}>
            <BotonAccion accion={cancelarPlanAdmin} campos={{ salida: p.id }} texto="Cancelar plan" variante="peligro" pregunta="¿Cancelar este plan?" className="mt-3" />
          </Tarjeta>
        ))}
      </Seccion>

      <Seccion titulo="Abiertos: buscando compañero" vacio="No hay planes abiertos.">
        {abiertos.map((p) => (
          <Tarjeta key={p.id} p={p}>
            <BotonAccion accion={cancelarPlanAdmin} campos={{ salida: p.id }} texto="Cancelar plan" variante="peligro" pregunta="¿Cancelar este plan?" className="mt-3" />
          </Tarjeta>
        ))}
      </Seccion>

      {resto.length > 0 && (
        <Seccion titulo={`Historial (los ${LIMITE_HISTORIAL} más recientes)`} vacio="">
          {resto.map((p) => (
            <Tarjeta key={p.id} p={p} />
          ))}
        </Seccion>
      )}
    </>
  );
}

function Seccion({ titulo, vacio, children }: { titulo: string; vacio: string; children: React.ReactNode[] | React.ReactNode }) {
  const hay = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="mt-6">
      <h2 className="text-lg font-extrabold text-tinta-900">{titulo}</h2>
      {hay ? <ul className="mt-3 space-y-3">{children}</ul> : <p className="mt-2 rounded-2xl bg-white p-4 text-tinta-600">{vacio}</p>}
    </section>
  );
}
