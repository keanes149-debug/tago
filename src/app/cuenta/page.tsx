import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonAccion } from "@/components/BotonAccion";
import { ErikaDice } from "@/components/tagora/Erika";
import { Pantalla } from "@/components/tagora/Pantalla";
import { nombreActividad } from "@/config/actividades";
import { nombreIdioma } from "@/config/idiomas";
import { salirDeCuenta } from "@/lib/auth/acciones";
import { cancelarPedidoBorrado, pedirBorrado } from "@/lib/cuenta/acciones";
import { type MiCuenta, obtenerMiCuenta } from "@/lib/cuenta/datos";
import { PASOS_PERFIL } from "@/lib/cuenta/rumbo";
import { reglas } from "@/config/reglas";
import { ahoraMs, rangoPlan } from "@/lib/formato";
import { listarPlanes, type PlanFila } from "@/lib/planes/datos";
import { COLORES_TONO, etiquetaPlan } from "@/lib/planes/estado";

export default function PaginaCuenta() {
  return (
    <Pantalla fondo="durazno">
      <Suspense fallback={<p className="font-semibold">Cargando…</p>}>
        <Cuenta />
      </Suspense>
    </Pantalla>
  );
}

async function Cuenta() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  if (perfil.rol === "admin") redirect("/admin");
  // Si le falta algo (tipo de cuenta, datos, permisos o un paso del perfil),
  // va directo a ese paso.
  if (/^\/cuenta\/(bienvenida|datos|perfil)/.test(cuenta.rumbo)) redirect(cuenta.rumbo);
  if (!perfil.rol) redirect("/inicio");

  const verificado = perfil.estado_verificacion === "verificado";

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-[32px] leading-tight font-bold">Hola, {perfil.nombre.split(" ")[0]}</h1>
        <form action={salirDeCuenta}>
          <button type="submit" className="min-h-11 rounded-xl border-2 border-marca-800 bg-white px-4 font-bold">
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
      <div className={`${caja} bg-emerald-100`}>
        <p className="font-bold text-emerald-900">✔ Tu cuenta está verificada</p>
      </div>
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
  return (
    <div className={`${caja} bg-white`}>
      <p className="font-bold">Tu cuenta está en revisión</p>
      <p className="mt-1">
        Te vamos a escribir por WhatsApp para coordinar una charla corta en persona, en un lugar público. Hasta
        entonces solo podés editar tu perfil.
      </p>
      <Link href="/cuenta/verificacion" className="btn oscuro mt-3">
        Ver los pasos
      </Link>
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
        <ErikaDice pose="saluda" ancho={92}>
          ¿Tenés un evento? Contame dónde es
        </ErikaDice>
        <Link href="/planes/nuevo" className="btn oscuro mt-1">
          Nuevo plan
        </Link>
        <h2 className="mt-6 text-2xl font-bold">Mis planes</h2>
        <ListaPlanes planes={planes} yo={yo} respuestas={misRespuestas} vacio="Todavía no publicaste ningún plan." />
      </section>
    );
  }

  // Los planes abiertos están en "Eventos para vos"; acá, el resto.
  const limite = ahoraMs() + reglas.cierreAntesDelInicioMinutos * 60_000;
  const anteriores = planes.filter(
    (p) => !(p.estado === "solicitada" && new Date(p.inicio).getTime() > limite) && !(p.companero_id === yo && p.estado === "aceptada"),
  );
  return (
    <section className="mt-6">
      <Link href="/eventos" className="btn oscuro">
        Ver eventos para vos
      </Link>
      {anteriores.length > 0 && (
        <>
          <h2 className="mt-6 text-xl font-bold">Anteriores</h2>
          <ListaPlanes planes={anteriores} yo={yo} respuestas={misRespuestas} vacio="" />
        </>
      )}
    </section>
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
  if (planes.length === 0) return vacio ? <p className="mt-3 rounded-2xl bg-white p-4">{vacio}</p> : null;
  return (
    <ul className="mt-3 space-y-3">
      {planes.map((p) => {
        const etiqueta = etiquetaPlan(p, yo, respuestas[p.id] ?? null);
        return (
          <li key={p.id}>
            <Link href={`/planes/${p.id}`} className="block rounded-[20px] bg-white p-4 text-texto hover:bg-crema">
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

const NOMBRE_PASO = {
  foto: "Foto",
  gustos: "Idiomas e intereses",
  contacto: "Celular y contacto de emergencia",
  eventos: "Eventos y horario",
} as const;

function Resumen({ cuenta }: { cuenta: MiCuenta }) {
  const { perfil, privados } = cuenta;
  const esCompanero = perfil.rol === "companero";
  return (
    <section className="mt-8 rounded-[20px] bg-white p-5 text-texto">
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
      <h3 className="mt-5 font-bold">Editar</h3>
      <ul className="mt-2 grid gap-2">
        {[["/cuenta/datos", "Nombre y permisos"], ...PASOS_PERFIL[esCompanero ? "companero" : "cliente"].map((paso) => [`/cuenta/perfil/${paso}`, NOMBRE_PASO[paso]])].map(
          ([href, texto]) => (
            <li key={href}>
              <Link href={href} className="flex min-h-11 items-center rounded-xl border-2 border-marca-800 px-4 font-semibold hover:bg-crema">
                {texto}
              </Link>
            </li>
          ),
        )}
      </ul>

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
