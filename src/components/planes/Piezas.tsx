import { nombreActividad } from "@/config/actividades";
import { nombreIdioma } from "@/config/idiomas";
import { nombreVestimenta } from "@/config/vestimentas";
import { rangoPlan } from "@/lib/formato";
import type { PersonaVisible, PlanFila } from "@/lib/planes/datos";

/** Datos del plan en pocas líneas: evento, lugar, día y horas, vestimenta. */
export function DatosPlan({ plan, conCliente = false }: { plan: PlanFila; conCliente?: boolean }) {
  return (
    <div>
      <h2 className="text-2xl leading-tight font-bold">{nombreActividad(plan.actividad)}</h2>
      <p className="mt-1">
        <strong>{plan.lugar}</strong>
        {plan.lugar_detalle && <span className="block text-sm">{plan.lugar_detalle}</span>}
      </p>
      <p className="first-letter:uppercase">{rangoPlan(plan.inicio, plan.fin)}</p>
      <p>Vestimenta: {nombreVestimenta(plan.vestimenta).toLowerCase()}</p>
      {conCliente && <p>Con {plan.cliente_nombre_pila}</p>}
      {plan.otro_detalle && <p className="mt-1 text-sm break-words">“{plan.otro_detalle}”</p>}
    </div>
  );
}

/** Lo que se ve de otra persona: nombre de pila, foto, intereses, idiomas. */
export function TarjetaPersona({ persona: p, children }: { persona: PersonaVisible; children?: React.ReactNode }) {
  return (
    <article className="tarjeta text-texto">
      <div className="flex gap-4">
        {p.fotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.fotoUrl} alt={`Foto de ${p.nombre_pila}`} className="size-24 shrink-0 rounded-2xl object-cover" />
        ) : (
          <div className="size-24 shrink-0 rounded-2xl bg-crema" />
        )}
        <div className="min-w-0">
          <h3 className="text-2xl leading-tight font-bold text-marca-800">{p.nombre_pila}</h3>
          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-bold text-emerald-900">
            ✔ Verificado en persona
          </p>
          <p className="mt-1 text-[15px]">Habla {p.idiomas.map(nombreIdioma).join(", ").toLowerCase()}</p>
          {p.intereses.length > 0 && <p className="text-[15px]">Le gusta: {p.intereses.join(", ")}</p>}
        </div>
      </div>
      {children}
    </article>
  );
}
