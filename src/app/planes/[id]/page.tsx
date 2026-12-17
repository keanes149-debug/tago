import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonAccion } from "@/components/BotonAccion";
import { DatosPlan, TarjetaPersona } from "@/components/planes/Piezas";
import { ErikaDice, Globo, ImagenErika } from "@/components/tagora/Erika";
import { Pantalla } from "@/components/tagora/Pantalla";
import { Precio } from "@/components/tagora/Precio";
import { Sobre } from "@/components/tagora/Sobre";
import { reglas } from "@/config/reglas";
import { ahoraMs } from "@/lib/formato";
import { cancelarPlan, elegirCompanero, responderPlan } from "@/lib/planes/acciones";
import { obtenerPlan, type PersonaVisible, type PlanFila } from "@/lib/planes/datos";
import { COLORES_TONO, etiquetaPlan } from "@/lib/planes/estado";
import { minutosEntre } from "@/lib/tarifa";

export default function PaginaPlan({ params }: PageProps<"/planes/[id]">) {
  return (
    <Suspense
      fallback={
        <Pantalla fondo="oscuro">
          <p className="font-semibold">Cargando…</p>
        </Pantalla>
      }
    >
      <DetallePlan params={params} />
    </Suspense>
  );
}

const CIERRE_MS = reglas.cierreAntesDelInicioMinutos * 60_000;
const SIN_DINERO = "Se paga en persona. La app no cobra ni guarda dinero.";

async function DetallePlan({ params }: { params: PageProps<"/planes/[id]">["params"] }) {
  const { id: planId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(planId)) redirect("/inicio");
  const datos = await obtenerPlan(planId);
  if (!datos) redirect("/ingresar");
  const { id: yo, plan } = datos;
  if (!plan) {
    return (
      <Pantalla fondo="durazno" className="gap-4">
        <Volver href="/inicio" />
        <ErikaDice pose="duda">No encontramos este plan, o no lo podés ver.</ErikaDice>
      </Pantalla>
    );
  }
  const { miRespuesta, personas } = datos;
  const esCliente = plan.cliente_id === yo;
  // Abierto hasta una hora antes del inicio (después, la base lo cancela sola).
  const abierto = plan.estado === "solicitada" && new Date(plan.inicio).getTime() - CIERRE_MS > ahoraMs();

  if (plan.estado === "aceptada" && (esCliente || plan.companero_id === yo)) {
    const otro = esCliente ? personas.find((p) => p.id === plan.companero_id) : personas[0];
    return <TeAceptaron plan={plan} esCliente={esCliente} otro={otro} />;
  }
  if (esCliente && abierto) {
    return personas.length === 0 ? <Espera plan={plan} /> : <Elegir plan={plan} personas={personas} />;
  }
  if (!esCliente && abierto && miRespuesta !== "rechazada") {
    return <ParaCompanero plan={plan} miRespuesta={miRespuesta} />;
  }
  return <Cerrado plan={plan} yo={yo} miRespuesta={miRespuesta} esCliente={esCliente} />;
}

function Volver({ href, claro = false }: { href: string; claro?: boolean }) {
  return (
    <Link href={href} className={`-ml-2 flex min-h-11 w-fit items-center px-2 font-bold ${claro ? "text-white" : ""}`}>
      ← Volver
    </Link>
  );
}

function PrecioPlan({ plan, esCliente, claro = false }: { plan: PlanFila; esCliente: boolean; claro?: boolean }) {
  return (
    <Precio
      minutos={minutosEntre(plan.inicio, plan.fin)}
      montoBs={plan.monto_bs}
      etiquetaTotal={esCliente ? "Total" : "Ganás"}
      comisionBs={esCliente ? plan.comision_bs : 0}
      claro={claro}
    />
  );
}

function BotonCancelar({ planId, esCliente }: { planId: string; esCliente: boolean }) {
  return (
    <BotonAccion
      accion={cancelarPlan}
      campos={{ salida: planId }}
      texto="Cancelar el plan"
      variante="peligro"
      grande
      pregunta={esCliente ? "¿Seguro que querés cancelar el plan?" : "¿Seguro que querés cancelar? No hay castigo."}
    />
  );
}

/** Pantalla 10: esperando respuestas. Solo pasos reales, sin horas inventadas. */
function Espera({ plan }: { plan: PlanFila }) {
  const lugarListo = plan.lugar_estado === "aprobado";
  return (
    <Pantalla fondo="oscuro" className="gap-5">
      <Volver href="/cuenta" claro />
      <Sobre />
      <ErikaDice pose="guino" ancho={104} prioridad>
        {lugarListo ? "Podés cerrar la app. Yo te aviso" : "Esperemos… El equipo está revisando el lugar"}
      </ErikaDice>
      <ol className="pasos" aria-label="En qué va tu plan">
        <li className="ya">Solicitud enviada</li>
        <li className={lugarListo ? "ya" : ""}>El equipo revisa el lugar</li>
        <li className={lugarListo ? "ya" : ""}>Los compañeros la reciben</li>
      </ol>
      <p className="text-[15px] text-[#e8cfc6]">
        Podés cerrar la app: cuando alguien acepte, lo vas a ver acá. Si una hora antes del inicio no elegiste a nadie, el
        plan se cancela solo.
      </p>
      {/* Enlace común: vuelve a cargar la página para ver si alguien aceptó. */}
      <a href={`/planes/${plan.id}`} className="btn">
        Ver si alguien aceptó
      </a>
      <details className="rounded-2xl bg-white/10 p-4">
        <summary className="cursor-pointer font-bold">Ver mi plan</summary>
        <div className="mt-3 grid gap-3">
          <DatosPlan plan={plan} />
          <PrecioPlan plan={plan} esCliente />
          <p className="text-sm text-[#e8cfc6]">{SIN_DINERO}</p>
          <BotonCancelar planId={plan.id} esCliente />
        </div>
      </details>
    </Pantalla>
  );
}

/** Pantalla 11: elegir compañero. El precio va arriba, igual con cualquiera. */
function Elegir({ plan, personas }: { plan: PlanFila; personas: PersonaVisible[] }) {
  return (
    <Pantalla fondo="durazno" className="gap-3.5">
      <Volver href="/cuenta" />
      <div>
        <h1 className="text-[32px] leading-tight font-bold">
          {personas.length === 1 ? "Aceptó 1 persona" : `Aceptaron ${personas.length} personas`}
        </h1>
      </div>
      <div className="tarjeta bg-crema!" aria-label="Precio">
        <PrecioPlan plan={plan} esCliente claro />
      </div>
      <p className="-mt-1 text-sm">El precio es el mismo con cualquiera y le pagás directo. La app no cobra ni guarda dinero.</p>
      <div className="grid gap-3">
        {personas.map((p) => (
          <TarjetaPersona key={p.id} persona={p}>
            <BotonAccion
              accion={elegirCompanero}
              campos={{ salida: plan.id, companero: p.id }}
              texto={`Elegir a ${p.nombre_pila}`}
              pregunta={`¿Elegís a ${p.nombre_pila} para este plan?`}
              grande
            />
          </TarjetaPersona>
        ))}
      </div>
      <ErikaDice pose="calma" ancho={92} className="mt-auto">
        Elegí con quién querés ir
      </ErikaDice>
      <details className="rounded-2xl bg-white/60 p-4">
        <summary className="cursor-pointer font-bold">Ver mi plan</summary>
        <div className="mt-3 grid gap-3">
          <DatosPlan plan={plan} />
          <BotonCancelar planId={plan.id} esCliente />
        </div>
      </details>
    </Pantalla>
  );
}

/** Pantalla 13: plan confirmado. Sin chat: el equipo coordina por WhatsApp. */
function TeAceptaron({ plan, esCliente, otro }: { plan: PlanFila; esCliente: boolean; otro?: PersonaVisible }) {
  const nombre = otro?.nombre_pila ?? (esCliente ? "tu compañero" : plan.cliente_nombre_pila);
  return (
    <Pantalla fondo="oscuro" className="gap-5">
      <Volver href={esCliente ? "/cuenta" : "/eventos"} claro />
      <Globo colita="46%" className="text-[clamp(18px,5.2vw,21px)]">
        {esCliente ? `Te ponemos en contacto con ${nombre}.` : `¡${nombre} te eligió!`} Sé respetuoso y educado en todo
        momento. Si tenés algún inconveniente, yo te ayudo.
      </Globo>
      <ImagenErika pose="duda" ancho={170} prioridad className="mt-5 self-center" />
      <div className="tarjeta">
        <p className="font-bold">¿Cómo siguen?</p>
        <p>
          El equipo de Tagora te escribe por WhatsApp para coordinar. Nadie ve tu número: ni vos el de {nombre}, ni{" "}
          {nombre} el tuyo.
        </p>
      </div>
      {otro && <TarjetaPersona persona={otro} />}
      <div className="tarjeta">
        <DatosPlan plan={plan} />
        <PrecioPlan plan={plan} esCliente={esCliente} claro />
        <p className="text-sm">{SIN_DINERO}</p>
      </div>
      {!esCliente && <p className="text-[15px] text-[#e8cfc6]">Si algo no te cierra, podés cancelar sin ningún castigo.</p>}
      <BotonCancelar planId={plan.id} esCliente={esCliente} />
    </Pantalla>
  );
}

/** Un plan abierto visto por un compañero (también está en "Eventos para vos"). */
function ParaCompanero({ plan, miRespuesta }: { plan: PlanFila; miRespuesta: string | null }) {
  return (
    <Pantalla fondo="durazno" className="gap-4">
      <Volver href="/eventos" />
      <article className="tarjeta text-texto">
        <DatosPlan plan={plan} conCliente />
        <PrecioPlan plan={plan} esCliente={false} claro />
        {miRespuesta === "aceptada" ? (
          <>
            <p className="rounded-xl bg-[#ffe7a3] px-3.5 py-2.5 font-semibold">Aceptaste. Falta que el cliente elija.</p>
            <BotonAccion
              accion={responderPlan}
              campos={{ salida: plan.id, respuesta: "retirada" }}
              texto="Ya no puedo ir"
              variante="secundario"
              grande
            />
          </>
        ) : (
          <div className="grid grid-cols-[1.3fr_1fr] gap-2">
            <BotonAccion accion={responderPlan} campos={{ salida: plan.id, respuesta: "aceptada" }} texto="Quiero ir" grande />
            <BotonAccion accion={responderPlan} campos={{ salida: plan.id, respuesta: "rechazada" }} texto="No puedo" variante="secundario" grande />
          </div>
        )}
      </article>
      <p className="text-sm">Decir que no, no tiene multa ni castigo.</p>
    </Pantalla>
  );
}

/** Planes cerrados: cancelados, vencidos, con otra persona o ya rechazados. */
function Cerrado({
  plan,
  yo,
  miRespuesta,
  esCliente,
}: {
  plan: PlanFila;
  yo: string;
  miRespuesta: "aceptada" | "rechazada" | "retirada" | null;
  esCliente: boolean;
}) {
  const etiqueta = etiquetaPlan(plan, yo, miRespuesta, ahoraMs());
  return (
    <Pantalla fondo="durazno" className="gap-4">
      <Volver href={esCliente ? "/cuenta" : "/eventos"} />
      <ErikaDice pose={etiqueta.tono === "bien" ? "feliz" : "calma"} ancho={92}>
        {etiqueta.texto}
      </ErikaDice>
      <article className="tarjeta text-texto">
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${COLORES_TONO[etiqueta.tono]}`}>{etiqueta.texto}</span>
        <DatosPlan plan={plan} conCliente={!esCliente} />
      </article>
    </Pantalla>
  );
}
