import Link from "next/link";
import { Suspense } from "react";
import { nombreActividad } from "@/config/actividades";
import { marca } from "@/config/marca";
import { salir } from "@/lib/admin/acciones";
import { exigirAdmin } from "@/lib/admin/sesion";

type Fila = {
  id: string;
  tipo: "cliente" | "companero";
  nombre: string;
  celular: string;
  actividad: string;
  zona: string;
  monto_bs: number;
  creado_en: string;
};

const FILTROS = [
  { valor: "todos", texto: "Todos" },
  { valor: "cliente", texto: "Quieren ir" },
  { valor: "companero", texto: "Quieren acompañar" },
] as const;

const formatoFecha = new Intl.DateTimeFormat("es-BO", {
  timeZone: marca.zonaHoraria,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function PaginaAdmin({ searchParams }: PageProps<"/admin">) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Suspense fallback={<p className="text-tinta-600">Cargando…</p>}>
        <Panel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Panel({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const sesion = await exigirAdmin();

  if (sesion.estado === "sin_configurar") {
    return (
      <div className="rounded-2xl bg-white p-6">
        <h1 className="text-xl font-bold">Falta configurar Supabase</h1>
        <p className="mt-2 text-tinta-600">
          Completá NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ver README).
        </p>
      </div>
    );
  }

  if (sesion.estado === "sin_permiso") {
    return (
      <div className="rounded-2xl bg-white p-6">
        <h1 className="text-xl font-bold">Sin permiso</h1>
        <p className="mt-2 text-tinta-600">
          La cuenta {sesion.correo} no es de administrador. Pedile a quien maneja {marca.nombre}{" "}
          que te dé permiso.
        </p>
        <BotonSalir />
      </div>
    );
  }

  const { supabase } = sesion;

  const parametro = (await searchParams).tipo;
  const filtro = parametro === "cliente" || parametro === "companero" ? parametro : "todos";

  let consulta = supabase
    .from("interesados")
    .select("id, tipo, nombre, celular, actividad, zona, monto_bs, creado_en")
    .order("creado_en", { ascending: false })
    .limit(500);
  if (filtro !== "todos") consulta = consulta.eq("tipo", filtro);
  const { data, error } = await consulta.returns<Fila[]>();

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-verde-700">{marca.nombre} · Admin</p>
          <h1 className="text-2xl font-extrabold text-tinta-900">Interesados</h1>
        </div>
        <BotonSalir />
      </header>

      <nav className="mt-4 flex gap-2 overflow-x-auto" aria-label="Filtrar">
        {FILTROS.map((f) => (
          <Link
            key={f.valor}
            href={f.valor === "todos" ? "/admin" : `/admin?tipo=${f.valor}`}
            aria-current={filtro === f.valor ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${
              filtro === f.valor ? "bg-verde-700 text-white" : "bg-white text-tinta-700"
            }`}
          >
            {f.texto}
          </Link>
        ))}
      </nav>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-red-800">
          No se pudo cargar la lista. Recargá la página.
        </p>
      )}

      {data && (
        <>
          <p className="mt-4 text-sm text-tinta-600">
            {data.length === 1 ? "1 persona" : `${data.length} personas`}
          </p>
          {data.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-white p-6 text-tinta-600">Todavía no hay nadie anotado.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {data.map((p) => (
                <Tarjeta key={p.id} persona={p} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function Tarjeta({ persona: p }: { persona: Fila }) {
  const esCliente = p.tipo === "cliente";
  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-lg font-bold text-tinta-900">{p.nombre}</p>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            esCliente ? "bg-sol-100 text-tinta-800" : "bg-verde-100 text-verde-900"
          }`}
        >
          {esCliente ? "Quiere ir" : "Quiere acompañar"}
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-tinta-500">Actividad</dt>
        <dd>{nombreActividad(p.actividad)}</dd>
        <dt className="text-tinta-500">Zona</dt>
        <dd>{p.zona}</dd>
        <dt className="text-tinta-500">{esCliente ? "Presupuesto" : "Precio"}</dt>
        <dd>{p.monto_bs} Bs por hora</dd>
        <dt className="text-tinta-500">Anotado</dt>
        <dd>{formatoFecha.format(new Date(p.creado_en))}</dd>
      </dl>
      <div className="mt-3 flex gap-2">
        <a
          href={`https://wa.me/591${p.celular}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-verde-700 px-3 font-semibold text-white"
        >
          WhatsApp {p.celular}
        </a>
        <a
          href={`tel:+591${p.celular}`}
          className="flex min-h-11 items-center justify-center rounded-xl border border-tinta-300 px-4 font-semibold"
        >
          Llamar
        </a>
      </div>
    </li>
  );
}

function BotonSalir() {
  return (
    <form action={salir}>
      <button type="submit" className="mt-2 rounded-xl border border-tinta-300 bg-white px-4 py-2 text-sm font-semibold">
        Salir
      </button>
    </form>
  );
}
