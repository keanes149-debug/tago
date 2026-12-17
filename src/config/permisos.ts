import { marca } from "@/config/marca";

// Permisos que cada persona acepta. La base guarda la fecha (nunca el
// navegador). Sin los tres obligatorios no se verifica la cuenta ni se puede
// publicar, aceptar o elegir. Los textos finales los revisa un abogado.
export const PERMISOS = [
  {
    campo: "acepto_reglas",
    corto: "Acepto las reglas",
    detalle: "Lugares públicos, respeto y nada romántico ni sexual.",
    texto: `Acepto las reglas de ${marca.nombre}: solo actividades en lugares públicos, nada romántico ni sexual, y seguimiento de seguridad durante toda la salida.`,
  },
  {
    campo: "acepto_datos",
    corto: "Acepto que usen mis datos para organizar la salida",
    detalle: "Tu celular, tu contacto de emergencia y tu foto. Solo para el piloto y tu seguridad.",
    texto: `Acepto que ${marca.nombre} use mis datos (celular, contacto de emergencia y foto) solo para el piloto y la seguridad de las salidas.`,
  },
  {
    campo: "acepto_ubicacion",
    corto: "Comparto mi ubicación durante la salida",
    detalle: "Solo la ve el equipo. En el piloto va por WhatsApp, desde que se encuentran hasta que termina.",
    texto: "Acepto compartir mi ubicación con el equipo durante cada salida (en el piloto, por WhatsApp).",
  },
] as const;

export const PERMISO_AVISOS = {
  campo: "acepto_avisos",
  corto: "Quiero recibir avisos",
  detalle: "Opcional. Lo podés cambiar después.",
  texto: "Quiero recibir avisos de planes nuevos (opcional).",
} as const;
