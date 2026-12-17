"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Globo, ImagenErika, type Pose } from "@/components/tagora/Erika";
import { MarcaGrande } from "@/components/tagora/Pantalla";
import { marca } from "@/config/marca";

const FRASES: [Pose, string][] = [
  ["feliz", "Holaaa, soy Erika"],
  ["duda", "Seré tu guía en todo momento"],
  ["guino", "Así que ¡vamos!"],
];

/** Se ve una sola vez por celular (localStorage). */
export const CLAVE_PRESENTACION = "tagora-presentacion-vista";

export function Presentacion() {
  const router = useRouter();
  const [i, setI] = useState(0);

  useEffect(() => {
    router.prefetch("/cuenta/tipo");
    try {
      if (localStorage.getItem(CLAVE_PRESENTACION)) router.replace("/cuenta/tipo");
    } catch {
      // sin almacenamiento: se muestra
    }
  }, [router]);

  function seguir() {
    if (i < FRASES.length - 1) {
      setI(i + 1);
      return;
    }
    try {
      localStorage.setItem(CLAVE_PRESENTACION, "1");
    } catch {
      // nada
    }
    router.push("/cuenta/tipo");
  }

  const [pose, frase] = FRASES[i];
  return (
    <button
      type="button"
      onClick={seguir}
      className="flex min-h-dvh w-full flex-1 flex-col bg-[linear-gradient(90deg,#4a1528_80%,#f2c4ae_80%)] text-left text-white"
    >
      <span className="mx-auto flex w-full max-w-md flex-1 flex-col pt-4">
        <MarcaGrande nombre={marca.nombre} />
        <span className="mt-[3vh] ml-[6%] w-[74%]">
          {/* key: el globo y Erika vuelven a entrar con cada frase */}
          <Globo key={frase} colita="30%" className="grid min-h-[16vh] place-items-center text-[clamp(22px,7.4vw,31px)]">
            {frase}
          </Globo>
        </span>
        <span className="mt-7 ml-[10%] block h-[38vh] w-[62%]">
          <ImagenErika key={pose} pose={pose} ancho={260} prioridad llenar />
        </span>
        <span className="mt-auto mr-[20%] mb-6 block text-center font-semibold text-[#f6dfd4]">Tocá para seguir</span>
      </span>
    </button>
  );
}
