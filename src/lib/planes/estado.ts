// Qué le mostramos a cada persona sobre un plan. Una cancelación se ve
// siempre igual ("Plan cancelado"): nunca se muestra el motivo.

export type Tono = "espera" | "bien" | "apagado" | "alerta";

type PlanParaEtiqueta = {
  cliente_id: string;
  companero_id: string | null;
  estado: "solicitada" | "aceptada" | "rechazada" | "cancelada";
  lugar_estado: "pendiente" | "aprobado" | "rechazado";
  inicio: string;
};

export function etiquetaPlan(
  plan: PlanParaEtiqueta,
  yo: string,
  miRespuesta: "aceptada" | "rechazada" | "retirada" | null,
  ahora = Date.now(),
): { texto: string; tono: Tono } {
  if (plan.estado === "cancelada") return { texto: "Plan cancelado", tono: "apagado" };
  if (plan.estado === "rechazada") return { texto: "El lugar no fue aprobado", tono: "apagado" };

  const esCliente = plan.cliente_id === yo;
  const vencido = new Date(plan.inicio).getTime() <= ahora;

  if (plan.estado === "aceptada") {
    if (esCliente || plan.companero_id === yo) return { texto: "Plan confirmado", tono: "bien" };
    return { texto: "El cliente eligió a otra persona", tono: "apagado" };
  }

  // solicitada
  if (vencido) return { texto: "Plan cancelado", tono: "apagado" };
  if (esCliente) {
    return plan.lugar_estado === "pendiente"
      ? { texto: "El equipo está revisando el lugar", tono: "espera" }
      : { texto: "Buscando compañero", tono: "espera" };
  }
  if (miRespuesta === "aceptada") return { texto: "Aceptaste: esperando que el cliente elija", tono: "espera" };
  if (miRespuesta === "rechazada") return { texto: "Dijiste que no", tono: "apagado" };
  if (miRespuesta === "retirada") return { texto: "Retiraste tu aceptación", tono: "apagado" };
  return { texto: "Nuevo plan para vos", tono: "alerta" };
}

export const COLORES_TONO: Record<Tono, string> = {
  espera: "bg-acento-100 text-tinta-800",
  bien: "bg-emerald-100 text-emerald-900",
  apagado: "bg-tinta-100 text-tinta-600",
  alerta: "bg-marca-700 text-white",
};
