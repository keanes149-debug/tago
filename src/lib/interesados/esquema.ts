import { z } from "zod";
import { SLUGS_ACTIVIDADES } from "@/config/actividades";

// Límites del monto por hora en Bs. La base de datos tiene los mismos.
export const MONTO_MIN_BS = 10;
export const MONTO_MAX_BS = 5000;

/**
 * Deja el celular como 8 dígitos (formato boliviano, empieza con 6 o 7).
 * Acepta espacios, guiones y el prefijo +591.
 */
export function normalizarCelular(valor: string): string {
  let digitos = valor.replace(/[^\d]/g, "");
  if (digitos.length === 11 && digitos.startsWith("591")) {
    digitos = digitos.slice(3);
  }
  return digitos;
}

const texto = (min: number, max: number, mensaje: string) =>
  z
    .string({ error: mensaje })
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(min, mensaje).max(max, `Máximo ${max} caracteres.`));

const casilla = (mensaje: string) =>
  z.literal("si", { error: mensaje }).transform(() => true as const);

export const esquemaInteresado = z.object({
  tipo: z.enum(["cliente", "companero"], { error: "Elegí una opción." }),
  nombre: texto(2, 80, "Escribí tu nombre."),
  celular: z
    .string({ error: "Escribí tu celular." })
    .transform(normalizarCelular)
    .pipe(
      z
        .string()
        .regex(/^[67]\d{7}$/, "Escribí un celular boliviano de 8 dígitos (ej. 71234567)."),
    ),
  actividad: z.enum(SLUGS_ACTIVIDADES, { error: "Elegí una actividad de la lista." }),
  zona: texto(2, 60, "Escribí tu zona."),
  monto_bs: z
    .string({ error: "Escribí un monto en Bs." })
    .transform((v) => v.trim())
    .pipe(z.string().regex(/^\d+$/, "Escribí solo números, sin centavos."))
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(MONTO_MIN_BS, `El mínimo es ${MONTO_MIN_BS} Bs.`)
        .max(MONTO_MAX_BS, `El máximo es ${MONTO_MAX_BS} Bs.`),
    ),
  es_mayor_de_edad: casilla("Tenés que ser mayor de 18 años."),
  acepta_contacto: casilla("Necesitamos tu permiso para contactarte."),
});

export type Interesado = z.output<typeof esquemaInteresado>;
export type CampoInteresado = keyof z.input<typeof esquemaInteresado>;

export type ResultadoValidacion =
  | { ok: true; datos: Interesado }
  | { ok: false; errores: Partial<Record<CampoInteresado, string>> };

/** Valida los datos crudos de un formulario. Se usa en el servidor. */
export function validarInteresado(crudo: Record<string, unknown>): ResultadoValidacion {
  const resultado = esquemaInteresado.safeParse(crudo);
  if (resultado.success) return { ok: true, datos: resultado.data };

  const errores: Partial<Record<CampoInteresado, string>> = {};
  for (const problema of resultado.error.issues) {
    const campo = problema.path[0] as CampoInteresado | undefined;
    if (campo && !errores[campo]) errores[campo] = problema.message;
  }
  return { ok: false, errores };
}
