"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { BotonEnviar } from "@/components/tagora/BotonEnviar";
import { Campo, ErrorCampo } from "@/components/tagora/Campos";
import { ErikaDice, type Pose } from "@/components/tagora/Erika";
import { Opciones } from "@/components/tagora/Opciones";
import { ACTIVIDADES } from "@/config/actividades";
import { IDIOMAS } from "@/config/idiomas";
import { reglas } from "@/config/reglas";
import {
  type EstadoPaso,
  guardarContacto,
  guardarEventos,
  guardarFoto,
  guardarGustos,
} from "@/lib/cuenta/acciones";
import type { PasoPerfil as Paso } from "@/lib/cuenta/rumbo";
import { achicarFoto } from "@/lib/perfil/achicarFoto";

export type Guardado = {
  fotoUrl: string | null;
  idiomas: string[];
  intereses: string;
  celular: string;
  emergencia_nombre: string;
  emergencia_celular: string;
  actividades: string[];
  horario: string;
};

const ACCIONES = {
  foto: guardarFoto,
  gustos: guardarGustos,
  contacto: guardarContacto,
  eventos: guardarEventos,
} as const;

// Lo que Erika explica en cada paso.
const PASOS: Record<Paso, { titulo: string; pose: Pose; erika: string }> = {
  foto: {
    titulo: "Tu foto",
    pose: "saluda",
    erika: "Una foto clara de tu cara, sin lentes de sol. Solo la ven las personas de tus planes.",
  },
  gustos: {
    titulo: "Idiomas e intereses",
    pose: "calma",
    erika: "¿Qué idiomas hablás y qué te gusta? Así es más fácil conversar.",
  },
  contacto: {
    titulo: "Tu celular y un contacto de emergencia",
    pose: "calma",
    erika: "Esto solo lo ve el equipo. Nunca se lo mostramos a otra persona.",
  },
  eventos: {
    titulo: "Tus eventos",
    pose: "guino",
    erika: "Elegí a qué eventos te gusta ir. La tarifa es la misma para todos.",
  },
};

// Cambiar estos datos hace que el equipo vuelva a verificar la cuenta.
const VUELVE_A_REVISION: Partial<Record<Paso, string>> = {
  foto: "Si cambiás tu foto, tu cuenta vuelve a revisión y se cancelan tus planes futuros.",
  gustos: "Si cambiás tus intereses, tu cuenta vuelve a revisión y se cancelan tus planes futuros.",
  eventos: "Si cambiás tu horario, tu cuenta vuelve a revisión y se cancelan tus planes futuros.",
};

const inicial: EstadoPaso = { estado: "inicial" };

export function PasoPerfil({
  paso,
  numero,
  total,
  atras,
  ultimo,
  verificado,
  guardado,
}: {
  paso: Paso;
  numero: number;
  total: number;
  atras: string;
  ultimo: boolean;
  verificado: boolean;
  guardado: Guardado;
}) {
  const [estado, enviar] = useActionState(ACCIONES[paso], inicial);
  const error = estado.estado === "error" ? estado : null;
  const v = error?.valores ?? {};
  const llave = error ? JSON.stringify(v) : "inicial";
  const texto = (campo: keyof Guardado) => {
    const enviado = v[campo];
    if (typeof enviado === "string") return enviado;
    const g = guardado[campo];
    return typeof g === "string" ? g : "";
  };
  const lista = (campo: "idiomas" | "actividades") => {
    const enviado = v[campo];
    return Array.isArray(enviado) ? enviado : guardado[campo];
  };

  // La foto achicada vive fuera del formulario: no se pierde si hay un error.
  const [foto, setFoto] = useState<{ blob: Blob; vista: string } | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);

  async function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setErrorFoto(null);
    setProcesando(true);
    try {
      const blob = await achicarFoto(archivo);
      setFoto({ blob, vista: URL.createObjectURL(blob) });
    } catch {
      setErrorFoto("No pudimos leer esa foto. Probá con otra o sacá una nueva.");
    } finally {
      setProcesando(false);
    }
  }

  function enviarPaso(formData: FormData) {
    if (paso === "foto" && foto) formData.set("foto", foto.blob, "rostro.jpg");
    enviar(formData);
  }

  const info = PASOS[paso];
  const mensajeErika = errorFoto ?? error?.mensaje ?? info.erika;
  const vistaFoto = foto?.vista ?? guardado.fotoUrl;

  return (
    <form key={llave} action={enviarPaso} className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between">
        <Link href={atras} className="-ml-2 flex min-h-11 items-center px-2 font-bold">
          ← Atrás
        </Link>
        <p className="font-semibold">
          Paso {numero} de {total}
        </p>
      </div>
      <h1 className="text-[30px] leading-tight font-bold">{info.titulo}</h1>
      <ErikaDice key={mensajeErika} pose={errorFoto || error ? "duda" : info.pose} ancho={88}>
        {mensajeErika}
      </ErikaDice>

      {paso === "foto" && (
        <div className="grid justify-items-center gap-3">
          {vistaFoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vistaFoto} alt="Tu foto" className="size-40 rounded-3xl border-4 border-white object-cover" />
          ) : (
            <div className="flex size-40 items-center justify-center rounded-3xl border-4 border-dashed border-marca-800/40 bg-white/60 text-center font-semibold">
              Sin foto
            </div>
          )}
          <label className="btn blanco cursor-pointer">
            {procesando ? "Preparando…" : vistaFoto ? "Cambiar foto" : "Elegir o sacar una foto"}
            <input type="file" accept="image/*" onChange={elegirFoto} className="sr-only" aria-label="Foto de tu rostro" />
          </label>
          <p className="text-center text-sm">
            Tu celular te va a pedir permiso para usar la cámara o tus fotos. La usamos solo para tu perfil y la
            verificación, y le borramos la ubicación que traen escondida las fotos.
          </p>
          <ErrorCampo texto={error?.errores.foto} />
        </div>
      )}

      {paso === "gustos" && (
        <>
          <Opciones
            nombre="idiomas"
            leyenda="Idiomas que hablás"
            multiple
            opciones={IDIOMAS.map((i) => ({ valor: i.codigo, texto: i.nombre }))}
            marcadas={lista("idiomas")}
          />
          <ErrorCampo texto={error?.errores.idiomas} />
          <Campo
            etiqueta="Intereses (opcional)"
            ayuda="Separalos con comas. Ej.: música, fútbol, cine. Sin teléfonos, enlaces ni redes."
            error={error?.errores.intereses}
          >
            <input name="intereses" defaultValue={texto("intereses")} maxLength={330} aria-invalid={Boolean(error?.errores.intereses)} />
          </Campo>
        </>
      )}

      {paso === "contacto" && (
        <>
          <Campo etiqueta="Tu celular (WhatsApp)" error={error?.errores.celular}>
            <input
              name="celular"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="71234567"
              defaultValue={texto("celular")}
              required
              aria-invalid={Boolean(error?.errores.celular)}
            />
          </Campo>
          <Campo etiqueta="Contacto de emergencia: nombre" error={error?.errores.emergencia_nombre}>
            <input
              name="emergencia_nombre"
              defaultValue={texto("emergencia_nombre")}
              maxLength={80}
              required
              aria-invalid={Boolean(error?.errores.emergencia_nombre)}
            />
          </Campo>
          <Campo
            etiqueta="Contacto de emergencia: número"
            ayuda="Alguien de confianza. Puede ser un fijo."
            error={error?.errores.emergencia_celular}
          >
            <input
              name="emergencia_celular"
              type="tel"
              inputMode="numeric"
              defaultValue={texto("emergencia_celular")}
              required
              aria-invalid={Boolean(error?.errores.emergencia_celular)}
            />
          </Campo>
        </>
      )}

      {paso === "eventos" && (
        <>
          <Opciones
            nombre="actividades"
            leyenda="¿A qué eventos te gusta ir?"
            multiple
            opciones={ACTIVIDADES.map((a) => ({ valor: a.slug, texto: a.nombre }))}
            marcadas={lista("actividades")}
          />
          <ErrorCampo texto={error?.errores.actividades} />
          <div className="tarjeta">
            <h2 className="text-xl font-bold">Cuánto ganás</h2>
            <p className="text-[17px]">
              Hasta {reglas.tarifa.horasIncluidas} horas, <strong>Bs {reglas.tarifa.baseBs}</strong>. Cada hora extra,{" "}
              <strong>Bs {reglas.tarifa.horaExtraBs}</strong>.
            </p>
            <p className="text-sm">Es igual para todos. Te pagan en persona y la app no te descuenta nada.</p>
          </div>
          <Campo etiqueta="¿Cuándo podés?" ayuda="Ej.: sábados y domingos de 14 a 22" error={error?.errores.horario}>
            <textarea
              name="horario"
              rows={2}
              maxLength={200}
              defaultValue={texto("horario")}
              required
              aria-invalid={Boolean(error?.errores.horario)}
            />
          </Campo>
        </>
      )}

      {verificado && VUELVE_A_REVISION[paso] && (
        <p className="rounded-xl bg-white/70 p-3 text-sm">{VUELVE_A_REVISION[paso]}</p>
      )}
      <div className="mt-auto pt-2">
        <BotonEnviar texto={ultimo ? "Guardar perfil" : "Seguir"} />
      </div>
    </form>
  );
}
