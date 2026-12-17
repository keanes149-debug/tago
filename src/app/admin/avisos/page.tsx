import Link from "next/link";
import { Suspense } from "react";
import { EncabezadoAdmin, SinAcceso } from "@/components/admin/Encabezado";
import { BotonAccion } from "@/components/BotonAccion";
import { marcarAvisoAtendido } from "@/lib/admin/acciones";
import { exigirAdmin } from "@/lib/admin/sesion";
import { ahoraMs, cuantoFalta, fechaCorta } from "@/lib/formato";

type Aviso = {
  id: string;
  tipo: "cambio_celular" | "plan_aceptado" | "lugar_por_revisar" | "plan_cancelado";
  perfil_id: string | null;
  salida_id: string | null;
  detalle: string | null;
  creado_en: string;
};

const TITULOS: Record<Exclude<Aviso["tipo"], "cambio_celular">, string> = {
  plan_aceptado: "Plan confirmado: escribiles por WhatsApp para coordinar",
  lugar_por_revisar: "Plan nuevo con un lugar por revisar",
  plan_cancelado: "Se canceló un plan que ya estaba acordado",
};

export default function PaginaAvisos() {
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

  const { data } = await supabase
    .from("avisos_admin")
    .select("id, tipo, perfil_id, salida_id, detalle, creado_en")
    .is("atendido_en", null)
    .order("creado_en", { ascending: true })
    .returns<Aviso[]>();
  const avisos = data ?? [];
  const ahora = ahoraMs();

  // Datos para cada aviso: nombres y celulares (solo el admin los ve).
  const salidaIds = avisos.map((a) => a.salida_id).filter((x): x is string => Boolean(x));
  const { data: salidas } = salidaIds.length
    ? await supabase.from("salidas").select("id, cliente_id, companero_id, lugar, inicio").in("id", salidaIds)
    : { data: [] };
  const personas = [
    ...new Set([
      ...avisos.map((a) => a.perfil_id),
      ...(salidas ?? []).flatMap((s) => [s.cliente_id, s.companero_id]),
    ].filter((x): x is string => Boolean(x))),
  ];
  const [perfiles, privados] = await Promise.all([
    personas.length ? supabase.from("perfiles").select("id, nombre").in("id", personas) : Promise.resolve({ data: [] }),
    personas.length ? supabase.from("datos_privados").select("perfil_id, celular").in("perfil_id", personas) : Promise.resolve({ data: [] }),
  ]);
  const nombre = new Map((perfiles.data ?? []).map((p) => [p.id as string, p.nombre as string]));
  const celular = new Map((privados.data ?? []).map((p) => [p.perfil_id as string, p.celular as string]));
  const salidaDe = new Map((salidas ?? []).map((s) => [s.id as string, s]));

  const contacto = (id: string | null | undefined) =>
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

  return (
    <>
      <EncabezadoAdmin titulo="Avisos" actual="/admin/avisos" sesion={sesion} />
      {avisos.length === 0 && <p className="mt-4 rounded-2xl bg-white p-6 text-tinta-600">No hay avisos sin atender. 👌</p>}
      <ul className="mt-4 space-y-3">
        {avisos.map((a) => {
          const s = a.salida_id ? salidaDe.get(a.salida_id) : undefined;
          return (
            <li key={a.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs text-tinta-500">{fechaCorta(a.creado_en)}</p>
              {a.tipo === "cambio_celular" ? (
                <>
                  <p className="font-bold">Cambio de celular</p>
                  <p className="text-sm">Persona: {contacto(a.perfil_id)}</p>
                  {a.detalle && <p className="text-sm text-tinta-600">{a.detalle}</p>}
                </>
              ) : (
                <>
                  <p className="font-bold">{TITULOS[a.tipo]}</p>
                  {a.detalle && a.tipo !== "plan_aceptado" && <p className="text-sm text-tinta-600">{a.detalle}</p>}
                  {s && (
                    <>
                      <p className="text-sm">
                        {s.lugar} · {fechaCorta(s.inicio)} · <strong>{cuantoFalta(s.inicio, ahora)}</strong>
                      </p>
                      <p className="text-sm">Cliente: {contacto(s.cliente_id)}</p>
                      {s.companero_id && <p className="text-sm">Compañero: {contacto(s.companero_id)}</p>}
                    </>
                  )}
                  <Link href="/admin/planes" className="text-sm font-semibold text-marca-800 underline">
                    {a.tipo === "lugar_por_revisar" ? "Revisar el lugar en Planes" : "Ver planes"}
                  </Link>
                </>
              )}
              {a.tipo === "lugar_por_revisar" ? (
                <p className="mt-3 text-sm text-tinta-600">Se cierra solo cuando revisás el lugar, o si el plan se cancela o vence.</p>
              ) : (
                <BotonAccion accion={marcarAvisoAtendido} campos={{ aviso: a.id }} texto="Listo, ya lo atendí" variante="secundario" className="mt-3" />
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
