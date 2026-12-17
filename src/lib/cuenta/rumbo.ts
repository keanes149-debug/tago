// A dónde va cada persona según cómo está su cuenta. Es una función pura
// (sin base de datos) para poder probarla.
//
// - Quien no eligió tipo de cuenta empieza por la presentación de Erika.
// - Quien tiene algo sin completar va directo al paso que le falta.
// - Quien tiene todo completo va a su pantalla principal, sin repetir nada:
//   el cliente a /cuenta, el compañero verificado a /eventos.

export type PasoPerfil = "foto" | "gustos" | "contacto" | "eventos";

export const PASOS_PERFIL: Record<"cliente" | "companero", PasoPerfil[]> = {
  cliente: ["foto", "gustos", "contacto"],
  companero: ["foto", "gustos", "contacto", "eventos"],
};

export type EstadoParaRumbo = {
  rol: "cliente" | "companero" | "admin" | null;
  nombre: string;
  mayor_de_edad: boolean;
  tienePermisos: boolean;
  foto: boolean;
  idiomas: number;
  datosPrivados: boolean;
  actividades: number;
  horario: boolean;
  estado: "pendiente" | "verificado" | "rechazado" | "suspendido";
};

/** El primer paso del perfil que falta, o null si está completo. */
export function pasoQueFalta(c: EstadoParaRumbo): PasoPerfil | null {
  if (!c.foto) return "foto";
  if (c.idiomas === 0) return "gustos";
  if (!c.datosPrivados) return "contacto";
  if (c.rol === "companero" && (c.actividades === 0 || !c.horario)) return "eventos";
  return null;
}

/** La pantalla que le toca a una cuenta. */
export function siguientePantalla(c: EstadoParaRumbo): string {
  if (c.rol === "admin") return "/admin";
  if (!c.rol) return "/cuenta/bienvenida";
  if (c.nombre.trim().length < 2 || !c.mayor_de_edad || !c.tienePermisos) return "/cuenta/datos";
  const falta = pasoQueFalta(c);
  if (falta) return `/cuenta/perfil/${falta}`;
  if (c.estado === "pendiente") return "/cuenta/verificacion";
  if (c.estado === "verificado" && c.rol === "companero") return "/eventos";
  return "/cuenta";
}

/** El paso que sigue a `paso` en el perfil, o null si era el último. */
export function pasoSiguiente(rol: "cliente" | "companero", paso: PasoPerfil): PasoPerfil | null {
  const lista = PASOS_PERFIL[rol];
  const i = lista.indexOf(paso);
  return i >= 0 && i < lista.length - 1 ? lista[i + 1] : null;
}
