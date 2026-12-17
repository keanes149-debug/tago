import { z } from "zod";
import { SLUGS_ACTIVIDADES } from "@/config/actividades";
import { CODIGOS_IDIOMAS } from "@/config/idiomas";
import { normalizarCelular } from "@/lib/interesados/esquema";
import { MENSAJE_SIN_CONTACTO, tieneDatosDeContacto } from "@/lib/textos";

export const MAX_INTERESES = 10;
export const MAX_LARGO_INTERES = 30;

// Foto de rostro: el celular la achica antes de subirla.
export const FOTO_TIPOS = ["image/jpeg", "image/png", "image/webp"] as const;
export const FOTO_MAX_BYTES = 1024 * 1024;

const texto = (min: number, max: number, mensaje: string) =>
  z
    .string({ error: mensaje })
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(min, mensaje).max(max, `Máximo ${max} caracteres.`));

const celular = (mensaje: string, patron: RegExp) =>
  z
    .string({ error: mensaje })
    .transform(normalizarCelular)
    .pipe(z.string().regex(patron, mensaje));

/** "música, fútbol,  cine" -> ["música", "fútbol", "cine"], sin repetidos. */
export function separarIntereses(valor: string): string[] {
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const parte of valor.split(",")) {
    const limpio = parte.trim().replace(/\s+/g, " ");
    const clave = limpio.toLocaleLowerCase("es");
    if (limpio && !vistos.has(clave)) {
      vistos.add(clave);
      lista.push(limpio);
    }
  }
  return lista;
}

// Cada grupo de campos se valida por separado (el perfil se guarda paso a
// paso) y también todo junto (validarPerfil).
const camposDatos = {
  nombre: texto(2, 80, "Escribí tu nombre.").refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO),
  mayor_de_edad: z.literal("si", { error: "Tagora es solo para mayores de 18." }).transform(() => true as const),
};

const camposGustos = {
  intereses: z
    .string()
    .optional()
    .transform((v) => separarIntereses(v ?? ""))
    .pipe(
      z
        .array(
          z
            .string()
            .max(MAX_LARGO_INTERES, `Cada interés puede tener hasta ${MAX_LARGO_INTERES} letras.`)
            .refine((v) => !tieneDatosDeContacto(v), MENSAJE_SIN_CONTACTO),
        )
        .max(MAX_INTERESES, `Poné hasta ${MAX_INTERESES} intereses.`),
    ),
  idiomas: z
    .array(z.enum(CODIGOS_IDIOMAS, { error: "Elegí idiomas de la lista." }))
    .min(1, "Marcá al menos un idioma."),
};

const camposContacto = {
  celular: celular("Escribí un celular boliviano de 8 dígitos (ej. 71234567).", /^[67]\d{7}$/),
  emergencia_nombre: texto(2, 80, "Escribí el nombre de tu contacto de emergencia."),
  emergencia_celular: celular("Escribí un número de 8 dígitos (celular o fijo).", /^[2-7]\d{7}$/),
};

const camposEventos = {
  actividades: z
    .array(z.enum(SLUGS_ACTIVIDADES, { error: "Elegí actividades de la lista." }))
    .min(1, "Marcá al menos una actividad."),
  horario: texto(3, 200, "Contá cuándo podés (ej. sábados de 14 a 22).").refine(
    (v) => !tieneDatosDeContacto(v),
    MENSAJE_SIN_CONTACTO,
  ),
};

const MENSAJE_EMERGENCIA_DISTINTA = "El contacto de emergencia tiene que ser otra persona, con otro número.";

const base = z.object({ ...camposDatos, ...camposGustos, ...camposContacto });

const cliente = base.extend({
  rol: z.literal("cliente"),
});

const companero = base.extend({
  rol: z.literal("companero"),
  ...camposEventos,
});

export const esquemaPerfil = z
  .discriminatedUnion("rol", [cliente, companero], {
    error: "Elegí si querés ir a planes o acompañar.",
  })
  .refine((d) => d.emergencia_celular !== d.celular, {
    message: MENSAJE_EMERGENCIA_DISTINTA,
    path: ["emergencia_celular"],
  });

/** Los pasos del perfil, cada uno con sus campos. */
export const esquemasPorPaso = {
  datos: z.object(camposDatos),
  gustos: z.object(camposGustos),
  contacto: z.object(camposContacto).refine((d) => d.emergencia_celular !== d.celular, {
    message: MENSAJE_EMERGENCIA_DISTINTA,
    path: ["emergencia_celular"],
  }),
  eventos: z.object(camposEventos),
};

export type PasoValidable = keyof typeof esquemasPorPaso;

/** Valida los campos de un solo paso. Se usa en el servidor. */
export function validarPaso<P extends PasoValidable>(
  paso: P,
  crudo: Record<string, unknown>,
):
  | { ok: true; datos: z.output<(typeof esquemasPorPaso)[P]> }
  | { ok: false; errores: Partial<Record<CampoPerfil, string>> } {
  const r = esquemasPorPaso[paso].safeParse(crudo);
  if (r.success) return { ok: true, datos: r.data as z.output<(typeof esquemasPorPaso)[P]> };
  const errores: Partial<Record<CampoPerfil, string>> = {};
  for (const problema of r.error.issues) {
    const campo = (problema.path[0] ?? "nombre") as CampoPerfil;
    if (!errores[campo]) errores[campo] = problema.message;
  }
  return { ok: false, errores };
}

export type Perfil = z.output<typeof esquemaPerfil>;
export type CampoPerfil =
  | "rol"
  | "nombre"
  | "intereses"
  | "idiomas"
  | "celular"
  | "emergencia_nombre"
  | "emergencia_celular"
  | "mayor_de_edad"
  | "actividades"
  | "permisos"
  | "horario"
  | "foto";

export type ResultadoPerfil =
  | { ok: true; datos: Perfil }
  | { ok: false; errores: Partial<Record<CampoPerfil, string>> };

/** Valida los datos de un formulario de perfil. Se usa en el servidor. */
export function validarPerfil(crudo: Record<string, unknown>): ResultadoPerfil {
  const r = esquemaPerfil.safeParse(crudo);
  if (r.success) return { ok: true, datos: r.data };
  const errores: Partial<Record<CampoPerfil, string>> = {};
  for (const problema of r.error.issues) {
    const campo = (problema.path[0] ?? "rol") as CampoPerfil;
    if (!errores[campo]) errores[campo] = problema.message;
  }
  return { ok: false, errores };
}

/** Revisa la foto que llega del formulario. Devuelve un error o null. */
export function revisarFoto(foto: { type: string; size: number }): string | null {
  if (!(FOTO_TIPOS as readonly string[]).includes(foto.type)) {
    return "La foto tiene que ser JPG, PNG o WEBP.";
  }
  if (foto.size > FOTO_MAX_BYTES) return "La foto pesa demasiado (máximo 1 MB).";
  if (foto.size === 0) return "La foto está vacía.";
  return null;
}

export type DatosParaCompletar = {
  rol: string;
  nombre: string;
  foto_path: string | null;
  idiomas: string[];
  mayor_de_edad: boolean;
  horario: string | null;
  tieneDatosPrivados: boolean;
  cantidadActividades: number;
  /** ¿Aceptó las reglas, el uso de sus datos y compartir su ubicación? */
  tienePermisos: boolean;
};

/**
 * Lo que le falta a un perfil para poder verificarse. Son las mismas
 * condiciones que revisa la base en cambiar_verificacion.
 */
export function faltantesPerfil(p: DatosParaCompletar): string[] {
  const faltan: string[] = [];
  if (p.nombre.trim().length < 2) faltan.push("tu nombre");
  if (!p.foto_path) faltan.push("una foto de tu rostro");
  if (p.idiomas.length === 0) faltan.push("tus idiomas");
  if (!p.tieneDatosPrivados) faltan.push("tu celular y un contacto de emergencia");
  if (!p.mayor_de_edad) faltan.push("confirmar que tenés 18 años o más");
  if (p.rol === "companero") {
    if (p.cantidadActividades === 0) faltan.push("las actividades a las que te sumás");
    if (!p.horario) faltan.push("tu horario");
  }
  if (!p.tienePermisos) faltan.push("aceptar las reglas, el uso de tus datos y compartir tu ubicación");
  return faltan;
}
