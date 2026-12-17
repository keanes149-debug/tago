import { z } from "zod";
import { SLUGS_ACTIVIDADES } from "@/config/actividades";
import { VALORES_VESTIMENTA } from "@/config/vestimentas";
import { MENSAJE_LUGAR_PROHIBIDO, MENSAJE_SIN_CONTACTO, tieneDatosDeContacto, tieneLugarProhibido } from "@/lib/textos";

// Bolivia está siempre en UTC-4 (no cambia la hora en verano).
const DESFASE_BOLIVIA = "-04:00";

/** Suma días a una fecha "2026-12-20" sin depender de la zona del servidor. */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Convierte fecha y horas de Bolivia a fechas completas.
 * Si la hora de fin es menor o igual a la de inicio, se toma como del
 * día siguiente (planes que terminan después de medianoche, hasta las 2:00).
 */
export function convertirHorario(fecha: string, desde: string, hasta: string) {
  const diaFin = hasta <= desde ? sumarDias(fecha, 1) : fecha;
  return {
    inicio: `${fecha}T${desde}:00${DESFASE_BOLIVIA}`,
    fin: `${diaFin}T${hasta}:00${DESFASE_BOLIVIA}`,
  };
}

const hora = z.string({ error: "Elegí una hora." }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elegí una hora.");

const textoLibre = (max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim().replace(/\s+/g, " "))
    .pipe(z.string().max(max, `Máximo ${max} caracteres.`))
    .refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const esquemaPlan = z
  .object({
    actividad: z.enum(SLUGS_ACTIVIDADES, { error: "Elegí una actividad de la lista." }),
    // Un lugar de la lista aprobada (su id) o vacío para escribir otro.
    lugar_aprobado: z
      .string()
      .optional()
      .transform((v) => (v && UUID.test(v) ? v : null)),
    lugar: textoLibre(120),
    lugar_detalle: textoLibre(200),
    vestimenta: z.enum(VALORES_VESTIMENTA, { error: "Elegí la vestimenta del evento." }),
    otro_detalle: textoLibre(240).refine((v) => !tieneLugarProhibido(v), MENSAJE_LUGAR_PROHIBIDO),
    fecha: z.string({ error: "Elegí la fecha." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí la fecha."),
    desde: hora,
    hasta: hora,
  })
  .superRefine((d, ctx) => {
    // Si no eligió uno de la lista, tiene que escribir el lugar.
    if (!d.lugar_aprobado && d.lugar.length < 3) {
      ctx.addIssue({ code: "custom", path: ["lugar"], message: "Elegí un lugar de la lista o escribí otro." });
    }
    if (!d.lugar_aprobado && tieneLugarProhibido(`${d.lugar} ${d.lugar_detalle}`)) {
      ctx.addIssue({ code: "custom", path: ["lugar"], message: MENSAJE_LUGAR_PROHIBIDO });
    }
  })
  .transform((d) => ({ ...d, ...convertirHorario(d.fecha, d.desde, d.hasta) }));

export type Plan = z.output<typeof esquemaPlan>;
export type CampoPlan =
  | "actividad"
  | "lugar_aprobado"
  | "lugar"
  | "lugar_detalle"
  | "vestimenta"
  | "otro_detalle"
  | "fecha"
  | "desde"
  | "hasta";

export function validarPlan(
  crudo: Record<string, unknown>,
): { ok: true; datos: Plan } | { ok: false; errores: Partial<Record<CampoPlan, string>> } {
  const r = esquemaPlan.safeParse(crudo);
  if (r.success) return { ok: true, datos: r.data };
  const errores: Partial<Record<CampoPlan, string>> = {};
  for (const p of r.error.issues) {
    const campo = p.path[0] as CampoPlan | undefined;
    if (campo && !errores[campo]) errores[campo] = p.message;
  }
  // Si otro campo falló, la revisión del lugar no llegó a correr: la hacemos
  // igual, para mostrar todos los errores de una sola vez.
  const sinLugarDeLista = !UUID.test(String(crudo.lugar_aprobado ?? ""));
  if (!errores.lugar && sinLugarDeLista && String(crudo.lugar ?? "").trim().length < 3) {
    errores.lugar = "Elegí un lugar de la lista o escribí otro.";
  }
  return { ok: false, errores };
}
