import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonAccion } from "@/components/BotonAccion";
import { nombreActividad } from "@/config/actividades";
import { nombreIdioma } from "@/config/idiomas";
import { marca } from "@/config/marca";
import { reglas } from "@/config/reglas";
import { nombreVestimenta } from "@/config/vestimentas";
import { ahoraMs, rangoPlan } from "@/lib/formato";
import { cancelarPlan, elegirCompanero, responderPlan } from "@/lib/planes/acciones";
import { obtenerPlan, type PersonaVisible, type PlanFila } from "@/lib/planes/datos";
import { COLORES_TONO, etiquetaPlan } from "@/lib/planes/estado";
import { desgloseCliente } from "@/lib/tarifa";

export default function PaginaPlan({ params }: PageProps<"/planes/[id]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Link href="/cuenta" className="text-sm font-semibold text-marca-700">
        ← Mi cuenta
      </Link>
      <Suspense fallback={<p className="mt-6 text-tinta-600">Cargando…</p>}>
        <DetallePlan params={params} />
      </Suspense>
    </main>
  );
}

const MENSAJE_WHATSAPP = "El equipo te escribe por WhatsApp para coordinar. Nadie ve tu celular: ni vos el del otro, ni el otro el tuyo.";
const CIERRE_MS = reglas.cierreAntesDelInicioMinutos * 60_000;

async function DetallePlan({ params }: { params: PageProps<"/planes/[id]">["params"] }) {
  const { id: planId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(planId)) redirect("/cuenta");
  const datos = await obtenerPlan(planId);
  if (!datos) redirect("/ingresar");
  const { id: yo, plan } = datos;
  if (!plan) {
    return <p className="mt-6 rounded-2xl bg-white p-5 text-tinta-700">No encontramos este plan, o no lo podés ver.</p>;
  }
  const { miRespuesta, personas } = datos;

  const esCliente = plan.cliente_id === yo;
  const soyElegido = plan.companero_id === yo;
  const etiqueta = etiquetaPlan(plan, yo, miRespuesta, ahoraMs());
  // Abierto hasta una hora antes del inicio (después, la base lo cancela sola).
  const abierto = plan.estado === "solicitada" && new Date(plan.inicio).getTime() - CIERRE_MS > ahoraMs();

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
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {!esCliente && (
            <>
              <dt className="text-tinta-500">Cliente</dt>
              <dd>{plan.cliente_nombre_pila}</dd>
            </>
          )}
          <dt className="text-tinta-500">Vestimenta</dt>
          <dd>{nombreVestimenta(plan.vestimenta)}</dd>
          {plan.otro_detalle && (
            <>
              <dt className="text-tinta-500">Detalle</dt>
              <dd className="break-words">{plan.otro_detalle}</dd>
            </>
          )}
        </dl>
        <Monto plan={plan} esCliente={esCliente} />
      </header>

      {esCliente ? (
        <VistaCliente planId={plan.id} abierto={abierto} estado={plan.estado} lugarAprobado={plan.lugar_estado === "aprobado"} personas={personas} elegido={plan.companero_id} />
      ) : (
        <VistaCompanero planId={plan.id} abierto={abierto} soyElegido={soyElegido} estado={plan.estado} miRespuesta={miRespuesta} personas={personas} />
      )}
    </>
  );
}

/**
 * El monto quedó fijo al publicar el plan. Al compañero nunca se le
 * descuenta nada. Si hay comisión, el cliente ve el desglose.
 */
function Monto({ plan, esCliente }: { plan: PlanFila; esCliente: boolean }) {
  if (plan.monto_bs === null) return null;
  const d = desgloseCliente(plan.monto_bs, plan.comision_bs);
  return (
    <div className="mt-3 rounded-xl bg-tinta-100 p-3 text-sm">
      {esCliente && d.mostrarDesglose ? (
        <dl className="grid grid-cols-[1fr_auto] gap-y-1">
          <dt>Compañero</dt>
          <dd>Bs {d.companeroBs}</dd>
          <dt>Servicio {marca.nombre}</dt>
          <dd>Bs {d.servicioBs}</dd>
          <dt className="font-bold">Total</dt>
          <dd className="font-bold">Bs {d.totalBs}</dd>
        </dl>
      ) : (
        <p>
          {esCliente ? "Total" : "Recibís"}: <strong>Bs {esCliente ? d.totalBs : d.companeroBs}</strong>
        </p>
      )}
      <p className="mt-1 text-tinta-600">Se paga en persona. La app no cobra ni guarda dinero.</p>
    </div>
  );
}

function VistaCliente({
  planId,
  abierto,
  estado,
  lugarAprobado,
  personas,
  elegido,
}: {
  planId: string;
  abierto: boolean;
  estado: string;
  lugarAprobado: boolean;
  personas: PersonaVisible[];
  elegido: string | null;
}) {
  if (estado === "aceptada") {
    const persona = personas.find((p) => p.id === elegido);
    return (
      <section className="mt-5 space-y-4">
        <p className="rounded-2xl bg-emerald-100 p-4 font-medium text-emerald-900">{MENSAJE_WHATSAPP}</p>
        {persona && <TarjetaPersona persona={persona} />}
        <BotonAccion accion={cancelarPlan} campos={{ salida: planId }} texto="Cancelar el plan" variante="peligro" pregunta="¿Seguro que querés cancelar el plan?" />
      </section>
    );
  }
  if (!abierto) return null;

  return (
    <section className="mt-5 space-y-4">
      {!lugarAprobado ? (
        <p className="rounded-2xl bg-acento-100 p-4 text-tinta-800">
          El equipo está revisando el lugar. Cuando lo apruebe, el plan les llega a los compañeros de esa actividad.
        </p>
      ) : personas.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-tinta-700">
          Todavía nadie aceptó. Volvé a mirar más tarde. Si una hora antes del inicio no elegiste a nadie, el plan se cancela solo.
        </p>
      ) : (
        <>
          <h2 className="text-lg font-extrabold">Aceptaron tu plan</h2>
          <p className="-mt-2 text-sm text-tinta-600">Elegí a una persona. Las demás quedan libres.</p>
          {personas.map((p) => (
            <div key={p.id} className="space-y-2">
              <TarjetaPersona persona={p} />
              <BotonAccion
                accion={elegirCompanero}
                campos={{ salida: planId, companero: p.id }}
                texto={`Elegir a ${p.nombre_pila}`}
                pregunta={`¿Elegís a ${p.nombre_pila} para este plan?`}
              />
            </div>
          ))}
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
}: {
  planId: string;
  abierto: boolean;
  soyElegido: boolean;
  estado: string;
  miRespuesta: string | null;
  personas: PersonaVisible[];
}) {
  if (soyElegido && estado === "aceptada") {
    return (
      <section className="mt-5 space-y-4">
        <p className="rounded-2xl bg-emerald-100 p-4 font-medium text-emerald-900">¡Te eligieron! {MENSAJE_WHATSAPP}</p>
        {personas[0] && <TarjetaPersona persona={personas[0]} />}
        <p className="text-sm text-tinta-600">Si algo no te cierra, podés cancelar sin ningún castigo.</p>
        <BotonAccion accion={cancelarPlan} campos={{ salida: planId }} texto="Cancelar el plan" variante="peligro" pregunta="¿Seguro que querés cancelar? No hay castigo." />
      </section>
    );
  }
  if (!abierto) return null;

  return (
    <section className="mt-5 space-y-3">
      <p className="text-sm text-tinta-600">Decir que no no tiene ningún castigo.</p>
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

function TarjetaPersona({ persona: p }: { persona: PersonaVisible }) {
  return (
    <div className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm">
      {p.fotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.fotoUrl} alt={`Foto de ${p.nombre_pila}`} className="size-24 shrink-0 rounded-2xl object-cover" />
      ) : (
        <div className="size-24 shrink-0 rounded-2xl bg-tinta-100" />
      )}
      <div className="min-w-0 text-sm">
        <p className="text-lg font-bold text-tinta-900">{p.nombre_pila}</p>
        <p className="text-tinta-700">Habla: {p.idiomas.map(nombreIdioma).join(", ")}</p>
        {p.intereses.length > 0 && <p className="text-tinta-700">Le gusta: {p.intereses.join(", ")}</p>}
      </div>
    </div>
  );
}
