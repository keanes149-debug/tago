import "server-only";
import { enlacesFotos, sesionActual } from "@/lib/cuenta/datos";

export type EstadoPlan = "solicitada" | "aceptada" | "rechazada" | "cancelada";
export type EstadoLugar = "pendiente" | "aprobado" | "rechazado";
export type Respuesta = "aceptada" | "rechazada" | "retirada";

export type PlanFila = {
  id: string;
  cliente_id: string;
  cliente_nombre_pila: string;
  actividad: string;
  lugar: string;
  lugar_detalle: string | null;
  lugar_estado: EstadoLugar;
  lugar_marcado: string | null;
  lugar_aprobado_id: string | null;
  inicio: string;
  fin: string;
  estado: EstadoPlan;
  vencida: boolean;
  companero_id: string | null;
  vestimenta: string | null;
  otro_detalle: string | null;
  /** Lo que recibe el compañero. Fijo desde que se publicó el plan. */
  monto_bs: number | null;
  /** Servicio de la app, lo paga el cliente. Fijo desde que se publicó. */
  comision_bs: number;
  creada_en: string;
};

export const COLUMNAS_PLAN =
  "id, cliente_id, cliente_nombre_pila, actividad, lugar, lugar_detalle, lugar_estado, lugar_marcado, lugar_aprobado_id, inicio, fin, estado, vencida, companero_id, vestimenta, otro_detalle, monto_bs, comision_bs, creada_en";

/** Lugares aprobados que puede elegir el cliente (la base muestra solo los activos). */
export async function listarLugaresAprobados() {
  const sesion = await sesionActual();
  if (!sesion) return [];
  const { data } = await sesion.supabase
    .from("lugares_aprobados")
    .select("id, nombre, direccion")
    .eq("activo", true)
    .order("nombre")
    .returns<{ id: string; nombre: string; direccion: string | null }[]>();
  return data ?? [];
}

export type PersonaVisible = {
  id: string;
  nombre_pila: string;
  foto_path: string | null;
  intereses: string[];
  idiomas: string[];
  fotoUrl: string | null;
};

/**
 * Lista de planes para el inicio de la cuenta. Antes, cancela los vencidos
 * (lo calcula la base; esto solo asegura que esté al día).
 * Las reglas de la base deciden qué planes ve cada uno.
 */
export async function listarPlanes() {
  const sesion = await sesionActual();
  if (!sesion) return null;
  const { supabase, id } = sesion;
  await supabase.rpc("vencer_salidas");

  const [planes, respuestas] = await Promise.all([
    supabase.from("salidas").select(COLUMNAS_PLAN).order("inicio", { ascending: true }).limit(100).returns<PlanFila[]>(),
    supabase
      .from("respuestas_salida")
      .select("salida_id, respuesta")
      .eq("companero_id", id)
      .returns<{ salida_id: string; respuesta: Respuesta }[]>(),
  ]);
  const misRespuestas = Object.fromEntries((respuestas.data ?? []).map((r) => [r.salida_id, r.respuesta]));
  return { id, planes: planes.data ?? [], misRespuestas };
}

/** Un plan con lo que cada uno puede ver: aceptados (cliente) o cliente (compañero elegido). */
export async function obtenerPlan(planId: string) {
  const sesion = await sesionActual();
  if (!sesion) return null;
  const { supabase, id } = sesion;
  await supabase.rpc("vencer_salidas");

  const { data: plan } = await supabase.from("salidas").select(COLUMNAS_PLAN).eq("id", planId).maybeSingle<PlanFila>();
  if (!plan) return { id, plan: null } as const;

  // Respuestas que la base deja ver: el cliente ve solo las aceptadas;
  // el compañero, solo la suya.
  const { data: respuestas } = await supabase
    .from("respuestas_salida")
    .select("companero_id, respuesta")
    .eq("salida_id", planId)
    .returns<{ companero_id: string; respuesta: Respuesta }[]>();

  const miRespuesta = respuestas?.find((r) => r.companero_id === id)?.respuesta ?? null;

  // Personas de este plan. La base decide a quién puedo ver y entrega solo
  // nombre de pila, foto, intereses e idiomas (función ver_personas).
  const otrosIds = [
    ...(plan.cliente_id === id ? (respuestas ?? []).filter((r) => r.respuesta === "aceptada").map((r) => r.companero_id) : []),
    ...(plan.companero_id && plan.cliente_id === id ? [plan.companero_id] : []),
    ...(plan.companero_id === id ? [plan.cliente_id] : []),
  ];
  let personas: PersonaVisible[] = [];
  if (otrosIds.length) {
    const { data } = await supabase.rpc("ver_personas", { p_ids: [...new Set(otrosIds)] });
    const filas = (data ?? []) as Omit<PersonaVisible, "fotoUrl">[];
    const fotos = await enlacesFotos(supabase, filas.map((p) => p.foto_path));
    personas = filas.map((p) => ({ ...p, fotoUrl: p.foto_path ? (fotos[p.foto_path] ?? null) : null }));
  }

  return { id, plan, miRespuesta, personas } as const;
}
