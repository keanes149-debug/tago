import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonAccion } from "@/components/BotonAccion";
import { DatosPlan } from "@/components/planes/Piezas";
import { ErikaDice } from "@/components/tagora/Erika";
import { Pantalla } from "@/components/tagora/Pantalla";
import { Precio } from "@/components/tagora/Precio";
import { reglas } from "@/config/reglas";
import { obtenerMiCuenta, tienePermisos } from "@/lib/cuenta/datos";
import { ahoraMs } from "@/lib/formato";
import { responderPlan } from "@/lib/planes/acciones";
import { listarPlanes, type PlanFila, type Respuesta } from "@/lib/planes/datos";
import { minutosEntre } from "@/lib/tarifa";

// Pantalla principal del compañero: los planes abiertos de sus eventos.
export default function PaginaEventos() {
  return (
    <Pantalla fondo="durazno" className="gap-3">
      <Suspense fallback={<p className="font-semibold">Cargando…</p>}>
        <Eventos />
      </Suspense>
    </Pantalla>
  );
}

async function Eventos() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  // Solo compañeros verificados y con los permisos aceptados.
  if (perfil.rol !== "companero" || perfil.estado_verificacion !== "verificado" || !tienePermisos(perfil)) {
    redirect(cuenta.rumbo === "/eventos" ? "/cuenta" : cuenta.rumbo);
  }
  const lista = await listarPlanes();
  if (!lista) redirect("/ingresar");
  const { id: yo, planes, misRespuestas } = lista;

  // Abierto hasta una hora antes del inicio.
  const limite = ahoraMs() + reglas.cierreAntesDelInicioMinutos * 60_000;
  const abiertos = planes.filter(
    (p) => p.estado === "solicitada" && new Date(p.inicio).getTime() > limite && misRespuestas[p.id] !== "rechazada",
  );
  const confirmados = planes.filter((p) => p.estado === "aceptada" && p.companero_id === yo);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[32px] leading-tight font-bold">Eventos para vos</h1>
        <Link href="/cuenta" className="flex min-h-11 shrink-0 items-center rounded-xl border-2 border-marca-800 bg-white px-3 font-bold">
          Mi cuenta
        </Link>
      </div>
      <p>Elegí a cuáles querés ir. Decir que no, no tiene multa ni castigo.</p>

      {confirmados.length > 0 && (
        <section className="grid gap-3">
          <h2 className="mt-2 text-xl font-bold">Te eligieron</h2>
          {confirmados.map((p) => (
            <article key={p.id} className="tarjeta text-texto">
              <DatosPlan plan={p} conCliente />
              <Link href={`/planes/${p.id}`} className="btn oscuro">
                Te eligieron. Ver
              </Link>
            </article>
          ))}
        </section>
      )}

      <section className="grid gap-3">
        {confirmados.length > 0 && <h2 className="mt-2 text-xl font-bold">Abiertos</h2>}
        {abiertos.length === 0 ? (
          <p className="tarjeta">Ahora no hay planes nuevos de tus eventos. Cuando haya, aparecen acá.</p>
        ) : (
          abiertos.map((p) => <Evento key={p.id} plan={p} respuesta={misRespuestas[p.id] ?? null} />)
        )}
      </section>

      <ErikaDice pose="calma" ancho={84} className="mt-auto pt-2">
        {abiertos.length ? "Elegí los eventos que te gusten" : "Te aviso cuando haya eventos"}
      </ErikaDice>
    </>
  );
}

function Evento({ plan, respuesta }: { plan: PlanFila; respuesta: Respuesta | null }) {
  return (
    <article className="tarjeta text-texto">
      <DatosPlan plan={plan} conCliente />
      <Precio minutos={minutosEntre(plan.inicio, plan.fin)} montoBs={plan.monto_bs} etiquetaTotal="Ganás" claro />
      {respuesta === "aceptada" ? (
        <>
          <p className="rounded-xl bg-[#ffe7a3] px-3.5 py-2.5 font-semibold">Aceptaste. Falta que el cliente elija.</p>
          <BotonAccion accion={responderPlan} campos={{ salida: plan.id, respuesta: "retirada" }} texto="Ya no puedo ir" variante="secundario" grande />
        </>
      ) : (
        <div className="grid grid-cols-[1.3fr_1fr] gap-2">
          <BotonAccion accion={responderPlan} campos={{ salida: plan.id, respuesta: "aceptada" }} texto="Quiero ir" grande />
          <BotonAccion accion={responderPlan} campos={{ salida: plan.id, respuesta: "rechazada" }} texto="No puedo" variante="secundario" grande />
        </div>
      )}
    </article>
  );
}
