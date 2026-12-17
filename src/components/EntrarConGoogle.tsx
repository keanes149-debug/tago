"use client";

import { useEffect, useState } from "react";
import { entrarConGoogle } from "@/lib/auth/acciones";
import { appQueEnvuelve, enlaceAbrirEnNavegador, esAndroid } from "@/lib/navegador";

/**
 * Botón "Entrar con Google". Si la página está abierta dentro de
 * Instagram, TikTok o Facebook, Google no deja entrar: en ese caso
 * mostramos cómo abrirla en el navegador del celular.
 */
export function EntrarConGoogle({ siguiente = "/inicio" }: { siguiente?: string }) {
  const [app, setApp] = useState<string | null>(null);
  const [android, setAndroid] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [url, setUrl] = useState("");

  useEffect(() => {
    // Solo en el celular se sabe dónde está abierta la página.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setApp(appQueEnvuelve(navigator.userAgent));
    setAndroid(esAndroid(navigator.userAgent));
    setUrl(window.location.href);
  }, []);

  if (app) {
    return (
      <div className="rounded-2xl border border-acento-400 bg-acento-100 p-5" role="alert">
        <p className="font-bold text-tinta-900">Abrí esta página en el navegador</p>
        <p className="mt-2 text-tinta-700">
          Estás dentro de {app}, y ahí Google no deja entrar. Abrí la página en Chrome o Safari.
        </p>
        {android ? (
          <a
            href={enlaceAbrirEnNavegador(url)}
            className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-marca-700 px-4 font-bold text-white"
          >
            Abrir en el navegador
          </a>
        ) : (
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-tinta-700">
            <li>Tocá los tres puntos (···) o el ícono de compartir, arriba o abajo de la pantalla.</li>
            <li>
              Elegí <strong>Abrir en el navegador</strong> (o “Abrir en Safari”).
            </li>
          </ol>
        )}
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard?.writeText(url);
            setCopiado(true);
          }}
          className="mt-3 min-h-11 w-full rounded-xl border border-tinta-300 bg-white px-4 font-semibold"
        >
          {copiado ? "Enlace copiado ✔" : "Copiar el enlace"}
        </button>
      </div>
    );
  }

  return (
    <form action={entrarConGoogle}>
      <input type="hidden" name="siguiente" value={siguiente} />
      <button
        type="submit"
        className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-[14px] border-[1.5px] border-[#cdb9bf] bg-white px-5 text-lg font-bold text-[#23161a] hover:bg-crema"
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-6">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continuar con Google
      </button>
    </form>
  );
}
