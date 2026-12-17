"use client";

import { useActionState, useState } from "react";
import { ACTIVIDADES } from "@/config/actividades";
import { IDIOMAS } from "@/config/idiomas";
import { PERMISO_AVISOS, PERMISOS } from "@/config/permisos";
import { reglas } from "@/config/reglas";
import { type EstadoPerfil, guardarPerfil } from "@/lib/cuenta/acciones";
import { achicarFoto } from "@/lib/perfil/achicarFoto";

type Rol = "cliente" | "companero";

export type ValoresPerfil = {
  rol: Rol | null;
  nombre: string;
  intereses: string;
  idiomas: string[];
  celular: string;
  emergencia_nombre: string;
  emergencia_celular: string;
  mayor_de_edad: boolean;
  actividades: string[];
  horario: string;
  verificado: boolean;
  fotoUrl: string | null;
  /** ¿Ya aceptó los tres permisos obligatorios? */
  permisosAceptados: boolean;
  avisos: boolean;
};

const inicial: EstadoPerfil = { estado: "inicial" };

export function FormularioPerfil({ guardado }: { guardado: ValoresPerfil }) {
  const [estado, enviar, enviando] = useActionState(guardarPerfil, inicial);
  const rolFijo = guardado.rol;
  const [rol, setRol] = useState<Rol | null>(guardado.rol);
  // La foto achicada vive fuera del formulario: no se pierde si hay un error.
  const [foto, setFoto] = useState<{ blob: Blob; vista: string } | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);

  const errores = estado.estado === "error" ? estado.errores : {};
  const enviados = estado.estado === "error" ? estado.valores : null;
  const v = (campo: keyof ValoresPerfil): string => {
    const enviado = enviados?.[campo];
    if (typeof enviado === "string") return enviado;
    const g = guardado[campo];
    return typeof g === "string" ? g : "";
  };
  const lista = (campo: "idiomas" | "actividades"): string[] => {
    const enviado = enviados?.[campo];
    return Array.isArray(enviado) ? enviado : guardado[campo];
  };
  // Si hubo error, React vuelve a armar el formulario con lo que la persona escribió.
  const llave = enviados ? JSON.stringify(enviados) : "inicial";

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

  function enviarConFoto(formData: FormData) {
    if (foto) formData.set("foto", foto.blob, "rostro.jpg");
    enviar(formData);
  }

  const vistaFoto = foto?.vista ?? guardado.fotoUrl;

  return (
    <form key={llave} action={enviarConFoto} className="mt-6 space-y-5">
      {/* Rol: se elige una sola vez */}
      <fieldset>
        <legend className="mb-2 font-semibold text-tinta-800">¿Qué querés hacer en la app?</legend>
        {rolFijo ? (
          <p className="rounded-xl bg-tinta-100 p-3 text-tinta-700">
            {rolFijo === "cliente" ? "Ir acompañado a planes" : "Acompañar en planes"}. Para cambiarlo, hablá con el equipo.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["cliente", "Quiero ir acompañado"],
                ["companero", "Quiero acompañar"],
              ] as const
            ).map(([valor, texto]) => (
              <label
                key={valor}
                className={`flex min-h-14 cursor-pointer items-center justify-center rounded-xl border-2 px-2 text-center text-sm font-semibold ${
                  rol === valor ? "border-marca-700 bg-marca-50 text-marca-900" : "border-tinta-300 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="rol"
                  value={valor}
                  checked={rol === valor}
                  onChange={() => setRol(valor)}
                  required
                  className="sr-only"
                />
                {texto}
              </label>
            ))}
          </div>
        )}
        {!rolFijo && <p className="mt-1 text-xs text-tinta-500">Lo elegís una sola vez.</p>}
        <Error texto={errores.rol} />
      </fieldset>

      <Campo id="nombre" etiqueta="Tu nombre" error={errores.nombre}>
        <input id="nombre" name="nombre" defaultValue={v("nombre")} required maxLength={80} autoComplete="name" className={input(errores.nombre)} />
      </Campo>

      {/* Foto de rostro */}
      <div>
        <p className="mb-1 font-semibold text-tinta-800">Foto de tu rostro</p>
        <div className="flex items-center gap-4">
          {vistaFoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vistaFoto} alt="Tu foto" className="size-24 rounded-2xl object-cover" />
          ) : (
            <div className="flex size-24 items-center justify-center rounded-2xl bg-tinta-100 text-xs text-tinta-500">Sin foto</div>
          )}
          <label className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border border-tinta-300 bg-white px-3 text-center font-semibold">
            {procesando ? "Preparando…" : vistaFoto ? "Cambiar foto" : "Elegir o sacar foto"}
            <input type="file" accept="image/*" onChange={elegirFoto} className="sr-only" aria-label="Foto de tu rostro" />
          </label>
        </div>
        <p className="mt-2 text-xs text-tinta-500">
          Tu celular te va a pedir permiso para usar la cámara o tus fotos. Usamos la foto solo para tu perfil y la
          verificación. Una foto clara de tu cara, sin lentes de sol. Le borramos la ubicación que traen escondida las fotos.
        </p>
        <Error texto={errorFoto ?? errores.foto} />
      </div>

      <fieldset>
        <legend className="mb-1 font-semibold text-tinta-800">Idiomas que hablás</legend>
        <div className="grid grid-cols-2 gap-1">
          {IDIOMAS.map((i) => (
            <label key={i.codigo} className="flex min-h-10 items-center gap-2">
              <input type="checkbox" name="idiomas" value={i.codigo} defaultChecked={lista("idiomas").includes(i.codigo)} className="size-5 accent-marca-700" />
              {i.nombre}
            </label>
          ))}
        </div>
        <Error texto={errores.idiomas} />
      </fieldset>

      <Campo id="intereses" etiqueta="Intereses (opcional)" ayuda="Separalos con comas. Ej.: música, fútbol, cine. Sin teléfonos, enlaces ni redes." error={errores.intereses}>
        <input id="intereses" name="intereses" defaultValue={v("intereses")} maxLength={330} className={input(errores.intereses)} />
      </Campo>

      {rol === "companero" && (
        <div className="space-y-5 rounded-2xl bg-marca-50 p-4">
          <fieldset>
            <legend className="mb-1 font-semibold text-tinta-800">¿A qué planes te sumás?</legend>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {ACTIVIDADES.map((a) => (
                <label key={a.slug} className="flex min-h-10 items-center gap-2">
                  <input type="checkbox" name="actividades" value={a.slug} defaultChecked={lista("actividades").includes(a.slug)} className="size-5 accent-marca-700" />
                  {a.nombre}
                </label>
              ))}
            </div>
            <Error texto={errores.actividades} />
          </fieldset>
          <p className="text-sm text-tinta-700">
            La tarifa es la misma para todos: Bs {reglas.tarifa.baseBs} hasta {reglas.tarifa.horasIncluidas} horas y Bs{" "}
            {reglas.tarifa.horaExtraBs} por cada hora extra. Al compañero nunca se le descuenta comisión.
          </p>
          <Campo id="horario" etiqueta="¿Cuándo podés?" ayuda="Ej.: sábados y domingos de 14 a 22" error={errores.horario}>
            <textarea id="horario" name="horario" defaultValue={v("horario")} required maxLength={200} rows={2} className={`${input(errores.horario)} py-2`} />
          </Campo>
        </div>
      )}

      <div className="space-y-5 rounded-2xl bg-tinta-100 p-4">
        <p className="text-sm font-semibold text-tinta-700">Solo vos y el equipo ven estos datos. Nunca se muestran a otra persona.</p>
        <Campo id="celular" etiqueta="Tu celular (WhatsApp)" error={errores.celular}>
          <input id="celular" name="celular" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="71234567" defaultValue={v("celular")} required className={input(errores.celular)} />
        </Campo>
        <Campo id="emergencia_nombre" etiqueta="Contacto de emergencia: nombre" error={errores.emergencia_nombre}>
          <input id="emergencia_nombre" name="emergencia_nombre" defaultValue={v("emergencia_nombre")} required maxLength={80} className={input(errores.emergencia_nombre)} />
        </Campo>
        <Campo id="emergencia_celular" etiqueta="Contacto de emergencia: número" ayuda="Alguien de confianza. Puede ser un fijo." error={errores.emergencia_celular}>
          <input id="emergencia_celular" name="emergencia_celular" type="tel" inputMode="numeric" defaultValue={v("emergencia_celular")} required className={input(errores.emergencia_celular)} />
        </Campo>
      </div>

      <div>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="mayor_de_edad" value="si" required defaultChecked={guardado.mayor_de_edad || v("mayor_de_edad") === "si"} className="mt-0.5 size-6 shrink-0 accent-marca-700" />
          <span>Tengo 18 años o más.</span>
        </label>
        <Error texto={errores.mayor_de_edad} />
      </div>

      <fieldset className="space-y-3 rounded-2xl bg-acento-100 p-4">
        <legend className="sr-only">Permisos</legend>
        {guardado.permisosAceptados ? (
          <p className="text-sm text-tinta-700">✔ Ya aceptaste las reglas, el uso de tus datos y compartir tu ubicación.</p>
        ) : (
          PERMISOS.map((p) => (
            <label key={p.campo} className="flex items-start gap-3 text-sm text-tinta-800">
              <input
                type="checkbox"
                name={p.campo}
                value="si"
                required
                defaultChecked={v(p.campo as keyof ValoresPerfil) === "si"}
                className="mt-0.5 size-6 shrink-0 accent-marca-700"
              />
              <span>{p.texto}</span>
            </label>
          ))
        )}
        <label className="flex items-start gap-3 text-sm text-tinta-700">
          <input
            type="checkbox"
            name={PERMISO_AVISOS.campo}
            value="si"
            defaultChecked={enviados ? enviados.acepto_avisos === "si" : guardado.avisos}
            className="mt-0.5 size-6 shrink-0 accent-marca-700"
          />
          <span>{PERMISO_AVISOS.texto}</span>
        </label>
        <Error texto={errores.permisos} />
      </fieldset>

      {guardado.verificado && (
        <p className="rounded-xl bg-acento-100 p-3 text-sm text-tinta-800">
          Si cambiás tu foto, tu nombre, tus intereses o tu horario, tu cuenta vuelve a revisión y se cancelan tus
          planes futuros.
        </p>
      )}

      {estado.estado === "error" && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
          {estado.mensaje}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando || procesando}
        className="min-h-14 w-full rounded-2xl bg-marca-700 text-lg font-bold text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar perfil"}
      </button>
    </form>
  );
}

function input(error?: string) {
  return `block min-h-12 w-full rounded-xl border bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-600 ${
    error ? "border-red-500" : "border-tinta-300"
  }`;
}

function Error({ texto }: { texto?: string | null }) {
  if (!texto) return null;
  return (
    <p className="mt-1 text-sm font-medium text-red-700" role="alert">
      {texto}
    </p>
  );
}

function Campo({
  id,
  etiqueta,
  ayuda,
  error,
  children,
}: {
  id: string;
  etiqueta: string;
  ayuda?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold text-tinta-800">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1 text-sm text-tinta-500">{ayuda}</p>}
      <Error texto={error} />
    </div>
  );
}
