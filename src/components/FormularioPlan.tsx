"use client";

import { useActionState, useState } from "react";
import { BotonT2 } from "@/components/tagora/BotonT2";
import { Campo, ErrorCampo } from "@/components/tagora/Campos";
import { ErikaDice, Globo, ImagenErika, type Pose } from "@/components/tagora/Erika";
import { Opciones } from "@/components/tagora/Opciones";
import { Pantalla } from "@/components/tagora/Pantalla";
import { Precio } from "@/components/tagora/Precio";
import { ACTIVIDADES } from "@/config/actividades";
import { reglas } from "@/config/reglas";
import { VESTIMENTAS } from "@/config/vestimentas";
import { crearPlan, type EstadoNuevoPlan } from "@/lib/planes/acciones";
import { MENSAJE_LUGAR_PROHIBIDO, tieneLugarProhibido } from "@/lib/textos";

const inicial: EstadoNuevoPlan = { estado: "inicial" };

type LugarAprobado = { id: string; nombre: string; direccion: string | null };

const OTRO = "otro";
const CAMPOS_LUGAR = ["lugar_aprobado", "lugar", "lugar_detalle"];

/** Minutos entre dos horas "HH:MM". Si la de fin es menor, es del día siguiente. */
function minutosDe(desde: string, hasta: string): number {
  if (!/^\d\d:\d\d$/.test(desde) || !/^\d\d:\d\d$/.test(hasta)) return 0;
  const a = Number(desde.slice(0, 2)) * 60 + Number(desde.slice(3));
  const b = Number(hasta.slice(0, 2)) * 60 + Number(hasta.slice(3));
  return b > a ? b - a : b + 24 * 60 - a;
}

const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Nuevo plan en dos pasos, en un solo formulario: 1) el lugar (de la lista
 * aprobada, con buscador, u otro que revisa el equipo) y 2) el evento.
 * Sin mapa. La base revisa todo de nuevo al publicar.
 */
export function FormularioPlan({ fechaMinima, lugares }: { fechaMinima: string; lugares: LugarAprobado[] }) {
  const [estado, enviar, enviando] = useActionState(crearPlan, inicial);
  const error = estado.estado === "error" ? estado : null;
  const errores = error?.errores ?? {};
  const valores = error?.valores ?? {};
  const llave = error ? JSON.stringify(valores) : "inicial";
  return (
    <Formulario
      key={llave}
      fechaMinima={fechaMinima}
      lugares={lugares}
      enviar={enviar}
      enviando={enviando}
      mensaje={error ? (Object.values(errores)[0] ?? error.mensaje) : null}
      errores={errores}
      valores={valores}
      pasoInicial={error && Object.keys(errores).some((c) => CAMPOS_LUGAR.includes(c)) ? 1 : error ? 2 : 1}
    />
  );
}

function Formulario({
  fechaMinima,
  lugares,
  enviar,
  enviando,
  mensaje,
  errores,
  valores,
  pasoInicial,
}: {
  fechaMinima: string;
  lugares: LugarAprobado[];
  enviar: (f: FormData) => void;
  enviando: boolean;
  mensaje: string | null;
  errores: Record<string, string | undefined>;
  valores: Record<string, string>;
  pasoInicial: 1 | 2;
}) {
  const [paso, setPaso] = useState<1 | 2>(pasoInicial);
  const [elegido, setElegido] = useState<string>(
    valores.lugar_aprobado || (valores.lugar ? OTRO : ""),
  );
  const [busqueda, setBusqueda] = useState("");
  const [otroLugar, setOtroLugar] = useState(`${valores.lugar ?? ""} ${valores.lugar_detalle ?? ""}`);
  const [desde, setDesde] = useState(valores.desde ?? "");
  const [hasta, setHasta] = useState(valores.hasta ?? "");
  const [aviso, setAviso] = useState<{ pose: Pose; texto: string } | null>(
    mensaje ? { pose: "duda", texto: mensaje } : null,
  );

  const prohibido = elegido === OTRO && tieneLugarProhibido(otroLugar);
  const visibles = lugares.filter(
    (l) => l.id === elegido || sinTildes(`${l.nombre} ${l.direccion ?? ""}`).includes(sinTildes(busqueda.trim())),
  );
  const minutos = minutosDe(desde, hasta);

  function confirmarLugar() {
    if (!elegido) return setAviso({ pose: "duda", texto: "Primero elegí el lugar del evento" });
    if (prohibido) return setAviso({ pose: "triste", texto: "Solo vamos a lugares públicos. Elegí otro" });
    if (elegido === OTRO && otroLugar.trim().length < 3) return setAviso({ pose: "duda", texto: "¿Cómo se llama ese lugar?" });
    setAviso(null);
    setPaso(2);
    window.scrollTo(0, 0);
  }

  // Erika del paso 1
  const erika1 = aviso && paso === 1
    ? aviso
    : prohibido
      ? { pose: "triste" as const, texto: "Solo vamos a lugares públicos. Elegí otro" }
      : elegido
        ? { pose: "saluda" as const, texto: "Presioná T2 para confirmar el lugar" }
        : { pose: "saluda" as const, texto: "¿Dónde es el evento?" };
  const erika2 = aviso && paso === 2 ? aviso : { pose: "calma" as const, texto: "Describí tu evento y enviá la solicitud" };

  return (
    <form action={enviar} noValidate>
      {/* Paso 1: lugar */}
      <div hidden={paso !== 1}>
        <Pantalla fondo="durazno" className="gap-4">
          <p className="font-semibold">Nuevo plan · Paso 1 de 2</p>
          <ErikaDice key={erika1.texto} pose={erika1.pose} ancho={96} prioridad>
            {erika1.texto}
          </ErikaDice>
          {prohibido && (
            <p role="alert" className="rounded-xl bg-white p-3 font-semibold">
              {MENSAJE_LUGAR_PROHIBIDO} Casas, departamentos y quintas los revisa el equipo antes.
            </p>
          )}
          {lugares.length > 0 && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-[17px] font-bold">Lugares ya aprobados</legend>
              <label className="campo">
                <span className="sr-only">Buscar un lugar</span>
                <input
                  type="search"
                  placeholder="Buscar: salón, estadio, cine…"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  autoComplete="off"
                />
              </label>
              {visibles.map((l) => (
                <label key={l.id} className={`tarjeta cursor-pointer border-2 ${elegido === l.id ? "border-marca-800" : "border-transparent"}`}>
                  <span className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="lugar_aprobado"
                      value={l.id}
                      checked={elegido === l.id}
                      onChange={() => setElegido(l.id)}
                      className="casilla mt-0.5 rounded-full"
                    />
                    <span>
                      <strong className="block text-[17px]">{l.nombre}</strong>
                      {l.direccion && <span className="block text-sm">{l.direccion}</span>}
                    </span>
                  </span>
                </label>
              ))}
              {visibles.length === 0 && <p className="text-sm">No hay lugares aprobados con ese nombre. Escribí otro abajo.</p>}
            </fieldset>
          )}
          <label className={`tarjeta cursor-pointer border-2 ${elegido === OTRO ? "border-marca-800" : "border-transparent"}`}>
            <span className="flex items-start gap-3">
              <input
                type="radio"
                name="lugar_aprobado"
                value=""
                checked={elegido === OTRO}
                onChange={() => setElegido(OTRO)}
                className="casilla mt-0.5 rounded-full"
              />
              <span>
                <strong className="block text-[17px]">{lugares.length > 0 ? "Otro lugar" : "Escribir el lugar"}</strong>
                <span className="block text-sm">El equipo lo revisa antes de que les llegue a los compañeros.</span>
              </span>
            </span>
          </label>
          {elegido === OTRO && (
            <div className="grid gap-3" onChange={(e) => {
              const f = (e.currentTarget as HTMLDivElement).querySelectorAll("input");
              setOtroLugar(Array.from(f).map((i) => i.value).join(" "));
            }}>
              <Campo etiqueta="Nombre del lugar" ayuda="Salón, estadio, teatro, restaurante, plaza" error={errores.lugar}>
                <input name="lugar" maxLength={120} defaultValue={valores.lugar} autoComplete="off" aria-invalid={Boolean(errores.lugar) || prohibido} />
              </Campo>
              <Campo etiqueta="Dirección o referencia (opcional)" error={errores.lugar_detalle}>
                <input name="lugar_detalle" maxLength={200} defaultValue={valores.lugar_detalle} autoComplete="off" />
              </Campo>
            </div>
          )}
          <div className="mt-auto flex justify-end pt-2">
            <BotonT2 type="button" texto="Confirmar" late={Boolean(elegido) && !prohibido} onClick={confirmarLugar} />
          </div>
        </Pantalla>
      </div>

      {/* Paso 2: el evento */}
      <div hidden={paso !== 2}>
        <Pantalla fondo="oscuro" className="gap-3">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => { setAviso(null); setPaso(1); }} className="-ml-2 flex min-h-11 items-center px-2 font-bold">
              ← Lugar
            </button>
            <p className="font-semibold">Paso 2 de 2</p>
          </div>
          <div className="papel">
            <Opciones
              nombre="actividad"
              leyenda="¿Qué evento tenés?"
              opciones={ACTIVIDADES.map((a) => ({ valor: a.slug, texto: a.nombre }))}
              marcadas={valores.actividad ? [valores.actividad] : []}
            />
            <ErrorCampo texto={errores.actividad} />
            <Campo
              etiqueta="¿Qué día?"
              ayuda={`Pedilo al menos ${reglas.anticipacionMinimaHoras} horas antes`}
              error={errores.fecha}
            >
              <input type="date" name="fecha" min={fechaMinima} defaultValue={valores.fecha} aria-invalid={Boolean(errores.fecha)} />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Desde" error={errores.desde}>
                <input type="time" name="desde" value={desde} onChange={(e) => setDesde(e.target.value)} aria-invalid={Boolean(errores.desde)} />
              </Campo>
              <Campo etiqueta="Hasta" error={errores.hasta}>
                <input type="time" name="hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} aria-invalid={Boolean(errores.hasta)} />
              </Campo>
            </div>
            <p className="-mt-2 text-sm">
              Desde las 7:00, máximo 8 horas. Si termina después de medianoche (hasta las 2:00), la tomamos del día siguiente.
            </p>
            <div role="status">
              {minutos > 0 ? (
                <Precio minutos={minutos} etiquetaTotal="Total" claro />
              ) : (
                <p className="rounded-xl bg-[#fbe3d8] px-3.5 py-2.5 font-bold">Poné desde y hasta qué hora</p>
              )}
            </div>
            <Opciones
              nombre="vestimenta"
              leyenda="Vestimenta del evento"
              opciones={VESTIMENTAS.map((v) => ({ valor: v.valor, texto: v.nombre }))}
              marcadas={valores.vestimenta ? [valores.vestimenta] : []}
            />
            <ErrorCampo texto={errores.vestimenta} />
            <Campo
              etiqueta="Otro detalle (opcional)"
              ayuda="Hasta 240 letras, sin teléfonos, enlaces ni redes."
              error={errores.otro_detalle}
            >
              <textarea
                name="otro_detalle"
                rows={2}
                maxLength={240}
                placeholder="Es la boda de mi primo, hay cena y baile"
                defaultValue={valores.otro_detalle}
                aria-invalid={Boolean(errores.otro_detalle)}
              />
            </Campo>
          </div>
          <div className="flex items-end gap-1">
            <ImagenErika key={erika2.texto} pose={erika2.pose} ancho={84} className="-ml-4" />
            <Globo key={`g-${erika2.texto}`} chico colita="4%" className="mr-2.5 mb-7 flex-1">
              {erika2.texto}
            </Globo>
            <BotonT2 texto={enviando ? "Enviando…" : "Enviar"} disabled={enviando} />
          </div>
        </Pantalla>
      </div>
    </form>
  );
}
