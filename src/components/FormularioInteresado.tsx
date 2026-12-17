"use client";

import { useActionState, useEffect, useState } from "react";
import { ACTIVIDADES, ZONAS_SUGERIDAS } from "@/config/actividades";
import { type EstadoFormulario, registrarInteresado } from "@/lib/interesados/acciones";
import { marca } from "@/config/marca";

type Tipo = "cliente" | "companero";

const TEXTOS: Record<Tipo, { pestaña: string; actividad: string; monto: string; ayudaMonto: string }> = {
  cliente: {
    pestaña: "Quiero ir acompañado",
    actividad: "¿A qué plan querés ir?",
    monto: "¿Cuánto pensás pagar por hora? (Bs)",
    ayudaMonto: "Es solo una idea. Cada compañero pone su precio.",
  },
  companero: {
    pestaña: "Quiero acompañar",
    actividad: "¿A qué plan te gustaría sumarte?",
    monto: "Tu precio por hora (Bs)",
    ayudaMonto: `Lo ponés vos y lo podés cambiar. ${marca.nombre} nunca te cobra comisión.`,
  },
};

const ANCLAS: Record<string, Tipo> = {
  "#quiero-ir": "cliente",
  "#quiero-acompanar": "companero",
};

const inicial: EstadoFormulario = { estado: "inicial" };

export function FormularioInteresado() {
  const [estado, enviar, enviando] = useActionState(registrarInteresado, inicial);
  const [tipo, setTipo] = useState<Tipo>("cliente");

  // Los botones de arriba de la página eligen la pestaña con el ancla (#).
  useEffect(() => {
    const leerAncla = () => {
      const elegido = ANCLAS[window.location.hash];
      if (elegido) setTipo(elegido);
    };
    leerAncla();
    window.addEventListener("hashchange", leerAncla);
    return () => window.removeEventListener("hashchange", leerAncla);
  }, []);

  if (estado.estado === "enviado") {
    return (
      <div role="status" className="rounded-2xl border border-marca-200 bg-marca-50 p-6 text-center">
        <p className="text-2xl font-bold text-marca-900">¡Listo, ya estás anotado!</p>
        <p className="mt-2 text-tinta-700">
          Te vamos a escribir por WhatsApp para contarte cómo sigue el piloto. Nunca te vamos a
          pedir datos de tu carnet por mensaje.
        </p>
      </div>
    );
  }

  const errores = estado.estado === "error" ? estado.errores : {};
  const valores = estado.estado === "error" ? estado.valores : {};
  const textos = TEXTOS[tipo];
  // Al cambiar de pestaña o reintentar, React vuelve a montar el formulario
  // con los valores que la persona ya había escrito.
  const llave = `${tipo}-${estado.estado === "error" ? JSON.stringify(valores) : ""}`;

  return (
    <div>
      <div role="tablist" aria-label="¿Qué querés hacer?" className="grid grid-cols-2 gap-2 rounded-2xl bg-tinta-100 p-1">
        {(Object.keys(TEXTOS) as Tipo[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tipo === t}
            onClick={() => setTipo(t)}
            className={`min-h-12 rounded-xl px-2 text-sm font-semibold transition sm:text-base ${
              tipo === t ? "bg-white text-marca-900 shadow" : "text-tinta-600"
            }`}
          >
            {TEXTOS[t].pestaña}
          </button>
        ))}
      </div>

      <form key={llave} action={enviar} className="mt-5 space-y-4">
        <input type="hidden" name="tipo" value={tipo} />

        {/* Campo trampa para robots. Las personas no lo ven. */}
        <div aria-hidden="true" className="hidden">
          <label>
            No llenar
            <input type="text" name="sitio_web" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <Campo nombre="nombre" etiqueta="Tu nombre" error={errores.nombre}>
          <input
            id="nombre"
            name="nombre"
            type="text"
            autoComplete="given-name"
            required
            maxLength={80}
            defaultValue={valores.nombre}
            className={claseInput(errores.nombre)}
          />
        </Campo>

        <Campo nombre="celular" etiqueta="Celular (WhatsApp)" error={errores.celular}>
          <div className="flex">
            <span className="flex items-center rounded-l-xl border border-r-0 border-tinta-300 bg-tinta-100 px-3 text-tinta-600">
              +591
            </span>
            <input
              id="celular"
              name="celular"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="71234567"
              required
              maxLength={16}
              defaultValue={valores.celular}
              className={`${claseInput(errores.celular)} rounded-l-none`}
            />
          </div>
        </Campo>

        <Campo nombre="actividad" etiqueta={textos.actividad} error={errores.actividad}>
          <select
            id="actividad"
            name="actividad"
            required
            defaultValue={valores.actividad ?? ""}
            className={claseInput(errores.actividad)}
          >
            <option value="" disabled>
              Elegí una actividad
            </option>
            {ACTIVIDADES.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.nombre}
              </option>
            ))}
          </select>
        </Campo>

        <Campo nombre="zona" etiqueta="¿En qué zona de Santa Cruz vivís?" error={errores.zona}>
          <input
            id="zona"
            name="zona"
            type="text"
            list="zonas"
            required
            maxLength={60}
            placeholder="Ej. Equipetrol"
            defaultValue={valores.zona}
            className={claseInput(errores.zona)}
          />
          <datalist id="zonas">
            {ZONAS_SUGERIDAS.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </Campo>

        <Campo nombre="monto_bs" etiqueta={textos.monto} ayuda={textos.ayudaMonto} error={errores.monto_bs}>
          <input
            id="monto_bs"
            name="monto_bs"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            placeholder="Ej. 80"
            defaultValue={valores.monto_bs}
            className={claseInput(errores.monto_bs)}
          />
        </Campo>

        <Casilla
          nombre="es_mayor_de_edad"
          texto="Tengo 18 años o más."
          error={errores.es_mayor_de_edad}
          marcada={valores.es_mayor_de_edad === "si"}
        />
        <Casilla
          nombre="acepta_contacto"
          texto={`Acepto que ${marca.nombre} me escriba o me llame a este número para hablar del piloto.`}
          error={errores.acepta_contacto}
          marcada={valores.acepta_contacto === "si"}
        />

        {estado.estado === "error" && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
            {estado.mensaje}
          </p>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="min-h-14 w-full rounded-2xl bg-marca-700 px-6 text-lg font-bold text-white shadow-sm transition hover:bg-marca-800 disabled:opacity-60"
        >
          {enviando ? "Enviando…" : "Anotarme"}
        </button>

        <p className="text-xs leading-relaxed text-tinta-500">
          Usamos tus datos solo para contactarte por este piloto. No te pedimos carnet. Podés
          pedirnos que borremos tus datos cuando quieras.
        </p>
      </form>
    </div>
  );
}

function claseInput(error?: string) {
  return `block min-h-12 w-full rounded-xl border bg-white px-3 text-base text-tinta-900 placeholder:text-tinta-400 focus:outline-none focus:ring-2 focus:ring-marca-600 ${
    error ? "border-red-500" : "border-tinta-300"
  }`;
}

function Campo({
  nombre,
  etiqueta,
  ayuda,
  error,
  children,
}: {
  nombre: string;
  etiqueta: string;
  ayuda?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={nombre} className="mb-1 block font-semibold text-tinta-800">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1 text-sm text-tinta-500">{ayuda}</p>}
      {error && (
        <p className="mt-1 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Casilla({
  nombre,
  texto,
  error,
  marcada,
}: {
  nombre: string;
  texto: string;
  error?: string;
  marcada: boolean;
}) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl p-1">
        <input
          type="checkbox"
          name={nombre}
          value="si"
          required
          defaultChecked={marcada}
          className="mt-0.5 size-6 shrink-0 accent-marca-700"
        />
        <span className="text-tinta-800">{texto}</span>
      </label>
      {error && (
        <p className="ml-10 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
