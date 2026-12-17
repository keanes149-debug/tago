"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sesionActual } from "@/lib/cuenta/datos";
import { type EstadoAccion, mensajeDeError } from "@/lib/errores";
import { type CampoPlan, validarPlan } from "./esquema";

export type EstadoNuevoPlan =
  | { estado: "inicial" }
  | { estado: "error"; mensaje: string; errores: Partial<Record<CampoPlan, string>>; valores: Record<string, string> };

const uuid = z.uuid();

/** El cliente publica un plan. Las reglas de lugar y horario las revisa la base. */
export async function crearPlan(_anterior: EstadoNuevoPlan, formData: FormData): Promise<EstadoNuevoPlan> {
  const valores: Record<string, string> = {};
  for (const c of ["actividad", "lugar_aprobado", "lugar", "lugar_detalle", "vestimenta", "otro_detalle", "fecha", "desde", "hasta"]) {
    const v = formData.get(c);
    if (typeof v === "string") valores[c] = v;
  }
  const r = validarPlan(valores);
  if (!r.ok) return { estado: "error", mensaje: "Revisá los campos marcados.", errores: r.errores, valores };

  const sesion = await sesionActual();
  if (!sesion) return { estado: "error", mensaje: "Tu sesión se cerró. Volvé a entrar.", errores: {}, valores };

  // El monto y la comisión los calcula y los guarda la base: no se mandan.
  const { data, error } = await sesion.supabase.rpc("crear_salida", {
    p_actividad: r.datos.actividad,
    p_lugar_aprobado: r.datos.lugar_aprobado,
    p_lugar: r.datos.lugar_aprobado ? null : r.datos.lugar,
    p_lugar_detalle: r.datos.lugar_aprobado ? null : r.datos.lugar_detalle || null,
    p_inicio: r.datos.inicio,
    p_fin: r.datos.fin,
    p_vestimenta: r.datos.vestimenta,
    p_otro_detalle: r.datos.otro_detalle || null,
  });
  if (error || !data) {
    return { estado: "error", mensaje: mensajeDeError(error, "No pudimos publicar el plan."), errores: {}, valores };
  }
  redirect(`/planes/${data}`);
}

async function llamar(fn: string, args: Record<string, unknown>, listo: string): Promise<EstadoAccion> {
  const sesion = await sesionActual();
  if (!sesion) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const { error } = await sesion.supabase.rpc(fn, args);
  if (error) return { error: mensajeDeError(error) };
  refresh();
  return { ok: listo };
}

/** El compañero acepta, rechaza o retira su aceptación. */
export async function responderPlan(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const salida = uuid.safeParse(formData.get("salida"));
  const respuesta = z.enum(["aceptada", "rechazada", "retirada"]).safeParse(formData.get("respuesta"));
  if (!salida.success || !respuesta.success) return { error: "Pedido inválido." };
  const textos = {
    aceptada: "Aceptaste. Si el cliente te elige, te avisamos.",
    rechazada: "Listo, no te vamos a mostrar más este plan como pendiente.",
    retirada: "Retiraste tu aceptación.",
  };
  return llamar("responder_salida", { p_salida: salida.data, p_respuesta: respuesta.data }, textos[respuesta.data]);
}

/** El cliente elige a uno de los que aceptaron. */
export async function elegirCompanero(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const salida = uuid.safeParse(formData.get("salida"));
  const companero = uuid.safeParse(formData.get("companero"));
  if (!salida.success || !companero.success) return { error: "Pedido inválido." };
  return llamar(
    "elegir_companero",
    { p_salida: salida.data, p_companero: companero.data },
    "¡Listo! El equipo te escribe por WhatsApp para coordinar.",
  );
}

/** Cancela el plan (cliente o compañero elegido), sin castigo. */
export async function cancelarPlan(_a: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const salida = uuid.safeParse(formData.get("salida"));
  if (!salida.success) return { error: "Pedido inválido." };
  return llamar("cancelar_salida", { p_salida: salida.data }, "Plan cancelado.");
}
