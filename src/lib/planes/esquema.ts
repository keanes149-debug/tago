import { z } from "zod";
import { SLUGS_ACTIVIDADES } from "@/config/actividades";
import { MENSAJE_SIN_CONTACTO, tieneDatosDeContacto } from "@/lib/textos";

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

export const esquemaPlan = z
  .object({
    actividad: z.enum(SLUGS_ACTIVIDADES, { error: "Elegí una actividad de la lista." }),
    lugar: z
      .string({ error: "Escribí el lugar." })
      .transform((v) => v.trim().replace(/\s+/g, " "))
      .pipe(z.string().min(3, "Escribí el lugar.").max(120, "Máximo 120 caracteres."))
      .refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO),
    lugar_detalle: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim().replace(/\s+/g, " "))
      .pipe(z.string().max(200, "Máximo 200 caracteres."))
      .refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO),
    fecha: z.string({ error: "Elegí la fecha." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí la fecha."),
    desde: hora,
    hasta: hora,
  })
  .transform((d) => ({ ...d, ...convertirHorario(d.fecha, d.desde, d.hasta) }));

export type Plan = z.output<typeof esquemaPlan>;
export type CampoPlan = "actividad" | "lugar" | "lugar_detalle" | "fecha" | "desde" | "hasta";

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
  return { ok: false, errores };
}
