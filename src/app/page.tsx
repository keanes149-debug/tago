import Link from "next/link";
import { FormularioInteresado } from "@/components/FormularioInteresado";
import { Logo } from "@/components/Logo";
import { ACTIVIDADES } from "@/config/actividades";
import { marca } from "@/config/marca";
import { reglas } from "@/config/reglas";

const PASOS = [
  {
    titulo: "Elegís el plan",
    texto: "Un concierto, una boda, un partido, una feria. Siempre una actividad de la lista.",
  },
  {
    titulo: "Te conectamos con un compañero verificado",
    texto: "Cada persona pasa por una verificación en persona con nuestro equipo antes de poder salir.",
  },
  {
    titulo: "Acuerdan lugar y horario",
    texto: "Toda salida tiene lugar público, hora de inicio y hora de fin. Nada queda en el aire.",
  },
  {
    titulo: "Disfrutás con seguimiento",
    texto: "Durante la salida, los dos avisan por WhatsApp que todo está bien y una persona del equipo está atenta.",
  },
];

const REGLAS = [
  "Solo mayores de 18 años, de los dos lados.",
  "Nadie sale sin estar verificado en persona por nuestro equipo.",
  "Solo lugares públicos. Nada de casas, hoteles, moteles ni viajes con noche.",
  "En el piloto, el seguimiento es por WhatsApp: compartís tu ubicación en vivo con el equipo y respondés los mensajes de control.",
  "Al llegar, una foto de los dos (con permiso de ambos) y la ubicación.",
  "Reporte cada 15 minutos la primera hora, y después cada 30 (o cada 15 si preferís).",
  "Si alguien no responde, el equipo llama en pocos minutos. Si hace falta, llama al 110.",
  "Próximamente en la app: botones de “Todo bien”, “Llamame” y “Emergencia”, con llamada al 110 siempre a mano.",
  "El compañero puede decir que no o irse cuando quiera, sin multa ni castigo.",
];

export default function Inicio() {
  return (
    <main className="flex-1">
      {/* Portada */}
      <section className="bg-marca-800 px-5 pb-14 pt-10 text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between">
            <Logo variante="oscuro" prioridad />
            <Link href="/ingresar" className="rounded-xl border border-white/60 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">
              Entrar
            </Link>
          </div>
          <h1 className="mt-6 text-4xl font-extrabold leading-tight sm:text-5xl">{marca.titular}</h1>
          <p className="mt-4 text-lg leading-relaxed text-marca-100">
            ¿Tenés un concierto, una boda o un partido y no querés ir solo? En {marca.nombre}{" "}
            encontrás a alguien verificado que se suma a tu plan. Siempre en lugares públicos y con
            seguimiento de seguridad de principio a fin.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <a
              href="#quiero-ir"
              className="flex min-h-14 items-center justify-center rounded-2xl bg-acento-400 px-5 text-lg font-bold text-tinta-900 hover:bg-acento-500"
            >
              Quiero ir acompañado
            </a>
            <a
              href="#quiero-acompanar"
              className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-white/70 px-5 text-lg font-bold text-white hover:bg-white/10"
            >
              Quiero acompañar
            </a>
          </div>
          <p className="mt-6 text-sm text-marca-100">
            Piloto en {marca.ciudad} con un grupo chico de personas de confianza.
          </p>
        </div>
      </section>

      {/* Qué no es */}
      <section className="border-b border-acento-400 bg-acento-100 px-5 py-5">
        <p className="mx-auto max-w-2xl font-medium text-tinta-800">
          {marca.nombre} sirve para no ir solo a un plan: actividades en lugares públicos.
          Nada romántico ni sexual. Quien busque otra cosa queda fuera.
        </p>
      </section>

      {/* Cómo funciona */}
      <section className="px-5 py-12">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-2xl font-extrabold text-marca-900">Cómo funciona</h2>
          <ol className="mt-6 space-y-5">
            {PASOS.map((paso, i) => (
              <li key={paso.titulo} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marca-700 text-lg font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-bold text-tinta-900">{paso.titulo}</h3>
                  <p className="mt-1 text-tinta-600">{paso.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Actividades */}
      <section className="bg-marca-50 px-5 py-12">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-2xl font-extrabold text-marca-900">Planes a los que te podés sumar</h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {ACTIVIDADES.map((a) => (
              <li
                key={a.slug}
                className="rounded-full border border-marca-200 bg-white px-4 py-2 font-medium text-marca-900"
              >
                {a.nombre}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Seguridad */}
      <section className="px-5 py-12">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-2xl font-extrabold text-marca-900">Reglas de seguridad</h2>
          <ul className="mt-5 space-y-3">
            {REGLAS.map((regla) => (
              <li key={regla} className="flex gap-3">
                <span aria-hidden="true" className="mt-1 text-marca-700">
                  ✔
                </span>
                <span className="text-tinta-700">{regla}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pagos */}
      <section className="bg-tinta-100 px-5 py-12">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-2xl font-extrabold text-marca-900">¿Y la plata?</h2>
          <p className="mt-4 text-tinta-700">
            La tarifa es la misma para todos: Bs {reglas.tarifa.baseBs} hasta {reglas.tarifa.horasIncluidas} horas y Bs{" "}
            {reglas.tarifa.horaExtraBs} por cada hora extra. En el piloto, {marca.nombre} no maneja dinero: el cliente le
            paga directo al compañero. Al compañero nunca le descontamos nada.
          </p>
        </div>
      </section>

      {/* Formulario. Las anclas #quiero-ir y #quiero-acompanar eligen la pestaña. */}
      <section id="anotate" className="scroll-mt-4 px-5 py-12">
        <span id="quiero-ir" className="block scroll-mt-4" />
        <span id="quiero-acompanar" className="block scroll-mt-4" />
        <div className="mx-auto max-w-md">
          <h2 className="text-2xl font-extrabold text-marca-900">Anotate al piloto</h2>
          <p className="mb-6 mt-2 text-tinta-600">Te toma menos de un minuto.</p>
          <FormularioInteresado />
        </div>
      </section>

      <footer className="bg-marca-900 px-5 py-8 text-center text-sm text-marca-100">
        {marca.nombre} · Piloto en {marca.ciudad}, {marca.pais}
      </footer>
    </main>
  );
}
