import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Globo, ImagenErika } from "@/components/tagora/Erika";
import { Pantalla } from "@/components/tagora/Pantalla";
import { obtenerMiCuenta } from "@/lib/cuenta/datos";

// Verificación: los pasos reales y en cuál está la cuenta.
export default function PaginaVerificacion() {
  return (
    <Pantalla fondo="oscuro" className="justify-center gap-6 px-6">
      <Suspense fallback={<p className="font-semibold">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </Pantalla>
  );
}

async function Contenido() {
  const cuenta = await obtenerMiCuenta();
  if (!cuenta) redirect("/ingresar");
  const { perfil } = cuenta;
  if (perfil.rol === "admin") redirect("/admin");
  if (!perfil.rol) redirect("/inicio");

  const completo = cuenta.faltan.length === 0;
  const verificado = perfil.estado_verificacion === "verificado";
  const esCompanero = perfil.rol === "companero";
  const principal = esCompanero ? "/eventos" : "/cuenta";

  return (
    <>
      <Globo colita="46%">
        {verificado
          ? "¡Listo! Ya nos conocimos. Ya podés usar Tagora."
          : "Antes de tu primera salida nos conocemos en persona. Así todos van seguros."}
      </Globo>
      <ImagenErika pose={verificado ? "feliz" : "saluda"} ancho={150} prioridad className="mt-4 self-center" />
      <ol className="pasos" aria-label="Pasos para verificar tu cuenta">
        <li className={completo ? "ya" : ""}>Perfil completo</li>
        <li className={verificado ? "ya" : ""}>Charla en persona con el equipo</li>
        <li className={verificado ? "ya" : ""}>{esCompanero ? "Empezás a recibir eventos" : "Ya podés publicar planes"}</li>
      </ol>
      {!completo ? (
        <Link href={cuenta.rumbo} className="btn">
          Completar mi perfil
        </Link>
      ) : verificado ? (
        <Link href={principal} className="btn">
          {esCompanero ? "Ver eventos para vos" : "Ir a mis planes"}
        </Link>
      ) : (
        <>
          <p className="text-[17px] text-[#f6dfd4]">
            Te escribimos por WhatsApp para coordinar una charla corta en un lugar público. Llevá tu carnet para
            mostrarlo: no lo fotografiamos ni guardamos sus datos.
          </p>
          <Link href="/cuenta" className="btn">
            Ver mi cuenta
          </Link>
        </>
      )}
    </>
  );
}
