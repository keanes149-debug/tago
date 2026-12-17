import { reglas } from "@/config/reglas";
import { calcularTarifa } from "@/lib/tarifa";

/**
 * Cuadro de precio: "Hasta 3 horas / Primeras 3 horas", horas extra y el
 * total. `montoBs` es el monto guardado del plan (si ya existe); si la
 * tarifa cambió desde que se publicó, se muestra solo el total guardado.
 */
export function Precio({
  minutos,
  montoBs,
  etiquetaTotal,
  comisionBs = 0,
  claro = false,
}: {
  minutos: number;
  montoBs?: number | null;
  etiquetaTotal: "Total" | "Ganás";
  comisionBs?: number;
  claro?: boolean;
}) {
  const { baseBs, horasIncluidas, horaExtraBs } = reglas.tarifa;
  const calculado = calcularTarifa(minutos);
  const monto = montoBs ?? calculado;
  const extras = Math.max(0, Math.ceil((minutos - horasIncluidas * 60) / 60));
  const desglosar = monto === calculado;
  const total = etiquetaTotal === "Total" ? monto + comisionBs : monto;
  return (
    <dl className={`grid gap-1 rounded-2xl px-4 py-3 ${claro ? "bg-crema" : "bg-white"} text-marca-800`}>
      {desglosar && (
        <>
          <div className="flex justify-between">
            <dt>{extras ? `Primeras ${horasIncluidas} horas` : `Hasta ${horasIncluidas} horas`}</dt>
            <dd className="font-bold">Bs {baseBs}</dd>
          </div>
          {extras > 0 && (
            <div className="flex justify-between">
              <dt>
                {extras} {extras === 1 ? "hora extra" : "horas extra"}
              </dt>
              <dd className="font-bold">Bs {extras * horaExtraBs}</dd>
            </div>
          )}
        </>
      )}
      {etiquetaTotal === "Total" && comisionBs > 0 && (
        <div className="flex justify-between">
          <dt>Servicio</dt>
          <dd className="font-bold">Bs {comisionBs}</dd>
        </div>
      )}
      <div className="flex justify-between border-t border-marca-100 pt-1 text-xl font-bold">
        <dt>{etiquetaTotal}</dt>
        <dd>Bs {total}</dd>
      </div>
    </dl>
  );
}
