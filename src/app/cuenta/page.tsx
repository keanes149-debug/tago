import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonAccion } from "@/components/BotonAccion";
import { FormularioPermisos } from "@/components/FormularioPermisos";
import { Logo } from "@/components/Logo";
import { nombreActividad } from "@/config/actividades";
import { nombreIdioma } from "@/config/idiomas";
import { salirDeCuenta } from "@/lib/auth/acciones";
import { cancelarPedidoBorrado, pedirBorrado } from "@/lib/cuenta/acciones";
import { type MiCuenta, obtenerMiCuenta, tienePermisos } from "@/lib/cuenta/datos";
import { reglas } from "@/config/reglas";
import { ahoraMs, rangoPlan } from "@/lib/formato";
import { listarPlanes, type PlanFila } from "@/lib/planes/datos";
import { COLORES_TONO, etiquetaPlan } from "@/lib/planes/estado";

export default function PaginaCuenta() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Suspense fallback={<p className="text-tinta-600">Cargando…</p>}>
        <Cuenta />
      </Suspense>
    </main>
  );
}

async function Cuenta() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  if (perfil.rol === "admin") redirect("/admin");
  // Al entrar por primera vez: completar el perfil (rol, celular, contacto, 18+).
  if (!perfil.rol) redirect("/cuenta/perfil");

  const verificado = perfil.estado_verificacion === "verificado";

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <div>
          <Link href="/" className="inline-block">
            <Logo variante="claro" />
          </Link>
          <h1 className="text-2xl font-extrabold text-tinta-900">Hola, {perfil.nombre.split(" ")[0] || "👋"}</h1>
        </div>
        <form action={salirDeCuenta}>
          <button type="submit" className="rounded-xl border border-tinta-300 bg-white px-4 py-2 text-sm font-semibold">
            Salir
          </button>
        </form>
      </header>

      <EstadoDeCuenta cuenta={cuenta} />

      {verificado && <Planes rol={perfil.rol} />}

      <Resumen cuenta={cuenta} />
    </>
  );
}

function EstadoDeCuenta({ cuenta }: { cuenta: MiCuenta }) {
  const estado = cuenta.perfil.estado_verificacion;
  const caja = "mt-5 rounded-2xl p-5";

  if (estado === "verificado") {
    return (
      <>
        <div className={`${caja} bg-emerald-100`}>
          <p className="font-bold text-emerald-900">✔ Tu cuenta está verificada</p>
        </div>
        {!tienePermisos(cuenta.perfil) && (
          <div className={`${caja} bg-acento-100`}>
            <p className="font-bold text-tinta-900">Falta un paso para usar la app</p>
            <p className="mt-1 text-sm text-tinta-700">
              Hasta que aceptes esto no podés publicar, aceptar ni elegir planes.
            </p>
            <FormularioPermisos />
          </div>
        )}
      </>
    );
  }
  if (estado === "suspendido") {
    return (
      <div className={`${caja} bg-red-50`}>
        <p className="font-bold text-red-900">Tu cuenta está suspendida</p>
        <p className="mt-1 text-red-900">Mientras la revisamos no podés ver ni sumarte a planes. Te escribimos por WhatsApp.</p>
      </div>
    );
  }
  if (estado === "rechazado") {
    return (
      <div className={`${caja} bg-tinta-100`}>
        <p className="font-bold">No pudimos verificar tu cuenta</p>
        <p className="mt-1 text-tinta-700">Si creés que es un error, escribile al equipo por WhatsApp.</p>
      </div>
    );
  }
  if (cuenta.faltan.length > 0) {
    return (
      <div className={`${caja} bg-acento-100`}>
        <p className="font-bold text-tinta-900">Completá tu perfil</p>
        <p className="mt-1 text-tinta-700">Te falta: {cuenta.faltan.join(", ")}.</p>
        <Link
          href="/cuenta/perfil"
          className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-marca-700 font-bold text-white"
        >
          Completar perfil
        </Link>
      </div>
    );
  }
  return (
    <div className={`${caja} bg-acento-100`}>
      <p className="font-bold text-tinta-900">Tu cuenta está en revisión</p>
      <p className="mt-1 text-tinta-700">
        Te vamos a escribir por WhatsApp para coordinar una reunión corta en persona, en un lugar público. Llevá tu
        carnet para mostrarlo: no lo fotografiamos ni guardamos sus datos. Hasta entonces solo podés editar tu perfil.
      </p>
    </div>
  );
}

async function Planes({ rol }: { rol: "cliente" | "companero" }) {
  const lista = await listarPlanes();
  if (!lista) return null;
  const { id: yo, planes, misRespuestas } = lista;

  if (rol === "cliente") {
    return (
      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-tinta-900">Mis planes</h2>
          <Link href="/planes/nuevo" className="rounded-xl bg-marca-700 px-4 py-2 text-sm font-bold text-white">
            Publicar plan
          </Link>
        </div>
        <ListaPlanes planes={planes} yo={yo} respuestas={misRespuestas} vacio="Todavía no publicaste ningún plan." />
      </section>
    );
  }

  const mios = planes.filter((p) => p.companero_id === yo);
  // Abierto hasta una hora antes del inicio.
  const limite = ahoraMs() + reglas.cierreAntesDelInicioMinutos * 60_000;
  const paraMi = planes.filter((p) => p.companero_id !== yo && p.estado === "solicitada" && new Date(p.inicio).getTime() > limite);
  const otros = planes.filter((p) => !mios.includes(p) && !paraMi.includes(p));
  return (
    <>
      <section className="mt-6">
        <h2 className="text-xl font-extrabold text-tinta-900">Planes para vos</h2>
        <p className="mt-1 text-sm text-tinta-600">Aceptá solo si querés. Decir que no no tiene ningún castigo.</p>
        <ListaPlanes planes={paraMi} yo={yo} respuestas={misRespuestas} vacio="Ahora no hay planes nuevos de tus actividades." />
      </section>
      <section className="mt-6">
        <h2 className="text-xl font-extrabold text-tinta-900">Planes donde te eligieron</h2>
        <ListaPlanes planes={mios} yo={yo} respuestas={misRespuestas} vacio="Todavía no te eligieron para ningún plan." />
      </section>
      {otros.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold text-tinta-700">Anteriores</h2>
          <ListaPlanes planes={otros} yo={yo} respuestas={misRespuestas} vacio="" />
        </section>
      )}
    </>
  );
}

function ListaPlanes({
  planes,
  yo,
  respuestas,
  vacio,
}: {
  planes: PlanFila[];
  yo: string;
  respuestas: Record<string, "aceptada" | "rechazada" | "retirada">;
  vacio: string;
}) {
  if (planes.length === 0) return vacio ? <p className="mt-3 rounded-2xl bg-white p-4 text-tinta-600">{vacio}</p> : null;
  return (
    <ul className="mt-3 space-y-3">
      {planes.map((p) => {
        const etiqueta = etiquetaPlan(p, yo, respuestas[p.id] ?? null);
        return (
          <li key={p.id}>
            <Link href={`/planes/${p.id}`} className="block rounded-2xl bg-white p-4 shadow-sm hover:bg-tinta-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-tinta-900">{nombreActividad(p.actividad)}</p>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${COLORES_TONO[etiqueta.tono]}`}>
                  {etiqueta.texto}
                </span>
              </div>
              <p className="mt-1 text-sm text-tinta-700">{p.lugar}</p>
              <p className="text-sm text-tinta-600">{rangoPlan(p.inicio, p.fin)}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Resumen({ cuenta }: { cuenta: MiCuenta }) {
  const { perfil, privados } = cuenta;
  const esCompanero = perfil.rol === "companero";
  return (
    <section className="mt-8 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-center gap-4">
        {cuenta.fotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cuenta.fotoUrl} alt="Tu foto" className="size-20 rounded-2xl object-cover" />
        ) : (
          <div className="flex size-20 items-center justify-center rounded-2xl bg-tinta-100 text-xs text-tinta-500">Sin foto</div>
        )}
        <div>
          <p className="text-lg font-bold">{perfil.nombre || "Sin nombre"}</p>
          <p className="text-sm text-tinta-600">{esCompanero ? "Compañero" : "Cliente"}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-tinta-500">Idiomas</dt>
        <dd>{perfil.idiomas.map(nombreIdioma).join(", ") || "—"}</dd>
        <dt className="text-tinta-500">Intereses</dt>
        <dd>{perfil.intereses.join(", ") || "—"}</dd>
        {esCompanero && (
          <>
            <dt className="text-tinta-500">Actividades</dt>
            <dd>{cuenta.actividades.map(nombreActividad).join(", ") || "—"}</dd>
            <dt className="text-tinta-500">Horario</dt>
            <dd>{perfil.horario || "—"}</dd>
          </>
        )}
      </dl>
      <div className="mt-4 rounded-xl bg-tinta-100 p-3 text-sm">
        <p className="font-semibold">Solo vos y el equipo ven esto:</p>
        <p>Celular: {privados?.celular ?? "—"}</p>
        <p>
          Contacto de emergencia: {privados ? `${privados.emergencia_nombre} (${privados.emergencia_celular})` : "—"}
        </p>
      </div>
      <Link
        href="/cuenta/perfil"
        className="mt-4 flex min-h-11 items-center justify-center rounded-xl border border-tinta-300 font-semibold"
      >
        Editar perfil
      </Link>

      <div className="mt-6 border-t border-tinta-100 pt-4">
        {perfil.borrado_solicitado_en ? (
          <>
            <p className="text-sm text-tinta-700">Pediste que borremos tu cuenta. El equipo lo va a hacer pronto.</p>
            <BotonAccion accion={cancelarPedidoBorrado} campos={{}} texto="Ya no quiero borrarla" variante="secundario" className="mt-2" />
          </>
        ) : (
          <details>
            <summary className="cursor-pointer text-sm text-tinta-600">Borrar mi cuenta</summary>
            <BotonAccion
              accion={pedirBorrado}
              campos={{}}
              texto="Pedir que borren mi cuenta"
              variante="peligro"
              casilla={{ nombre: "confirmo", texto: "Quiero que borren mi cuenta y mis datos." }}
              className="mt-3"
            />
          </details>
        )}
      </div>
    </section>
  );
}
