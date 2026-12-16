import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonAccion } from "@/components/BotonAccion";
import { nombreActividad } from "@/config/actividades";
import { nombreIdioma } from "@/config/idiomas";
import { rangoPlan } from "@/lib/formato";
import { cancelarPlan, elegirCompanero, responderPlan } from "@/lib/planes/acciones";
import { horasDe, obtenerPlan, type PersonaVisible } from "@/lib/planes/datos";
import { COLORES_TONO, etiquetaPlan } from "@/lib/planes/estado";

export default function PaginaPlan({ params }: PageProps<"/planes/[id]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Link href="/cuenta" className="text-sm font-semibold text-verde-700">
        ← Mi cuenta
      </Link>
      <Suspense fallback={<p className="mt-6 text-tinta-600">Cargando…</p>}>
        <DetallePlan params={params} />
      </Suspense>
    </main>
  );
}

const MENSAJE_WHATSAPP = "El equipo te escribe por WhatsApp para coordinar. Nadie ve tu celular: ni vos el del otro, ni el otro el tuyo.";

async function DetallePlan({ params }: { params: PageProps<"/planes/[id]">["params"] }) {
  const { id: planId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(planId)) redirect("/cuenta");
  const datos = await obtenerPlan(planId);
  if (!datos) redirect("/ingresar");
  const { id: yo, plan } = datos;
  if (!plan) {
    return <p className="mt-6 rounded-2xl bg-white p-5 text-tinta-700">No encontramos este plan, o no lo podés ver.</p>;
  }
  const { miRespuesta, personas, precios } = datos;

  const esCliente = plan.cliente_id === yo;
  const soyElegido = plan.companero_id === yo;
  const etiqueta = etiquetaPlan(plan, yo, miRespuesta);
  const abierto = plan.estado === "solicitada" && new Date(plan.inicio) > new Date();
  const horas = horasDe(plan);

  return (
    <>
      <header className="mt-3 rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold text-tinta-900">{nombreActividad(plan.actividad)}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${COLORES_TONO[etiqueta.tono]}`}>{etiqueta.texto}</span>
        </div>
        <p className="mt-2 font-semibold">{plan.lugar}</p>
        {plan.lugar_detalle && <p className="text-sm text-tinta-600">{plan.lugar_detalle}</p>}
        <p className="mt-1 text-tinta-700">{rangoPlan(plan.inicio, plan.fin)}</p>
        {!esCliente && <p className="mt-1 text-sm text-tinta-600">Cliente: {plan.cliente_nombre_pila}</p>}
        {plan.monto_bs !== null && (esCliente || soyElegido) && (
          <p className="mt-2 text-sm text-tinta-700">
            Monto acordado: <strong>{plan.monto_bs} Bs</strong> ({plan.precio_hora_bs} Bs por hora). Se paga directo, en persona:
            la app no cobra nada.
          </p>
        )}
      </header>

      {esCliente ? (
        <VistaCliente planId={plan.id} abierto={abierto} estado={plan.estado} lugarAprobado={plan.lugar_estado === "aprobado"} personas={personas} precios={precios} horas={horas} elegido={plan.companero_id} />
      ) : (
        <VistaCompanero planId={plan.id} abierto={abierto} soyElegido={soyElegido} estado={plan.estado} miRespuesta={miRespuesta} personas={personas} horas={horas} precio={precios[yo]} />
      )}
    </>
  );
}

function VistaCliente({
  planId,
  abierto,
  estado,
  lugarAprobado,
  personas,
  precios,
  horas,
  elegido,
}: {
  planId: string;
  abierto: boolean;
  estado: string;
  lugarAprobado: boolean;
  personas: PersonaVisible[];
  precios: Record<string, number>;
  horas: number;
  elegido: string | null;
}) {
  if (estado === "aceptada") {
    const persona = personas.find((p) => p.id === elegido);
    return (
      <section className="mt-5 space-y-4">
        <p className="rounded-2xl bg-verde-50 p-4 font-medium text-verde-900">{MENSAJE_WHATSAPP}</p>
        {persona && <TarjetaPersona persona={persona} />}
        <BotonAccion accion={cancelarPlan} campos={{ salida: planId }} texto="Cancelar el plan" variante="peligro" pregunta="¿Seguro que querés cancelar el plan?" />
      </section>
    );
  }
  if (!abierto) return null;

  return (
    <section className="mt-5 space-y-4">
      {!lugarAprobado ? (
        <p className="rounded-2xl bg-sol-100 p-4 text-tinta-800">
          El equipo está revisando el lugar. Cuando lo apruebe, el plan les llega a los compañeros de esa actividad.
        </p>
      ) : personas.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-tinta-700">Todavía nadie aceptó. Volvé a mirar más tarde.</p>
      ) : (
        <>
          <h2 className="text-lg font-extrabold">Aceptaron tu plan</h2>
          <p className="-mt-2 text-sm text-tinta-600">Elegí a una persona. Las demás quedan libres.</p>
          {personas.map((p) => {
            const precio = precios[p.id];
            return (
              <div key={p.id} className="space-y-2">
                <TarjetaPersona persona={p} precio={precio} monto={precio ? Math.round(precio * horas) : undefined} />
                <BotonAccion
                  accion={elegirCompanero}
                  campos={{ salida: planId, companero: p.id }}
                  texto={`Elegir a ${p.nombre.split(" ")[0]}`}
                  pregunta={`¿Elegís a ${p.nombre.split(" ")[0]} para este plan?`}
                />
              </div>
            );
          })}
        </>
      )}
      <BotonAccion accion={cancelarPlan} campos={{ salida: planId }} texto="Cancelar el plan" variante="peligro" pregunta="¿Seguro que querés cancelar el plan?" />
    </section>
  );
}

function VistaCompanero({
  planId,
  abierto,
  soyElegido,
  estado,
  miRespuesta,
  personas,
  horas,
  precio,
}: {
  planId: string;
  abierto: boolean;
  soyElegido: boolean;
  estado: string;
  miRespuesta: string | null;
  personas: PersonaVisible[];
  horas: number;
  precio?: number;
}) {
  if (soyElegido && estado === "aceptada") {
    return (
      <section className="mt-5 space-y-4">
        <p className="rounded-2xl bg-verde-50 p-4 font-medium text-verde-900">¡Te eligieron! {MENSAJE_WHATSAPP}</p>
        {personas[0] && <TarjetaPersona persona={personas[0]} />}
        <p className="text-sm text-tinta-600">Si algo no te cierra, podés cancelar sin ningún castigo.</p>
        <BotonAccion accion={cancelarPlan} campos={{ salida: planId }} texto="Cancelar el plan" variante="peligro" pregunta="¿Seguro que querés cancelar? No hay castigo." />
      </section>
    );
  }
  if (!abierto) return null;

  return (
    <section className="mt-5 space-y-3">
      <p className="text-sm text-tinta-600">
        Con tu precio{precio ? ` (${precio} Bs por hora)` : ""}, serían unos{" "}
        <strong>{precio ? Math.round(precio * horas) : "—"} Bs</strong> por {horas.toLocaleString("es-BO", { maximumFractionDigits: 1 })} horas. Decir que no
        no tiene ningún castigo.
      </p>
      {miRespuesta === "aceptada" ? (
        <BotonAccion accion={responderPlan} campos={{ salida: planId, respuesta: "retirada" }} texto="Retirar mi aceptación" variante="secundario" />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <BotonAccion accion={responderPlan} campos={{ salida: planId, respuesta: "aceptada" }} texto="Acepto" />
          {miRespuesta !== "rechazada" && (
            <BotonAccion accion={responderPlan} campos={{ salida: planId, respuesta: "rechazada" }} texto="No puedo" variante="secundario" />
          )}
        </div>
      )}
    </section>
  );
}

function TarjetaPersona({ persona: p, precio, monto }: { persona: PersonaVisible; precio?: number; monto?: number }) {
  return (
    <div className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm">
      {p.fotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.fotoUrl} alt={`Foto de ${p.nombre}`} className="size-24 shrink-0 rounded-2xl object-cover" />
      ) : (
        <div className="size-24 shrink-0 rounded-2xl bg-tinta-100" />
      )}
      <div className="min-w-0 text-sm">
        <p className="text-lg font-bold text-tinta-900">{p.nombre}</p>
        <p className="text-tinta-700">Habla: {p.idiomas.map(nombreIdioma).join(", ")}</p>
        {p.intereses.length > 0 && <p className="text-tinta-700">Le gusta: {p.intereses.join(", ")}</p>}
        {precio !== undefined && (
          <p className="mt-1 font-semibold text-verde-900">
            {precio} Bs por hora{monto !== undefined ? ` · ${monto} Bs en total` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
