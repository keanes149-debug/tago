import { reglas } from "@/config/reglas";

/**
 * Tarifa de un plan según cuánto dura. Hasta 3 horas, Bs 130; cada hora
 * extra, Bs 35 (una hora empezada se cobra entera). Es solo para mostrar:
 * el monto que vale lo calcula y lo guarda la base al publicar el plan.
 */
export function calcularTarifa(minutos: number): number {
  const { baseBs, horasIncluidas, horaExtraBs } = reglas.tarifa;
  const extra = minutos - horasIncluidas * 60;
  if (extra <= 0) return baseBs;
  return baseBs + Math.ceil(extra / 60) * horaExtraBs;
}

export function minutosEntre(inicio: string, fin: string): number {
  return Math.round((new Date(fin).getTime() - new Date(inicio).getTime()) / 60_000);
}

/** Líneas para mostrarle al cliente. Con comisión 0, solo el total. */
export function desgloseCliente(montoBs: number, comisionBs: number) {
  return {
    companeroBs: montoBs,
    servicioBs: comisionBs,
    totalBs: montoBs + comisionBs,
    mostrarDesglose: comisionBs > 0,
  };
}
