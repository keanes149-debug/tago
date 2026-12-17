"use client";

import { useEffect, useState } from "react";

const CLAVE = "tagora-intro";

/**
 * La entrada T2 que se parte, al abrir "Entrá a Tagora". Se ve una vez por
 * visita (se guarda en sessionStorage) y se salta tocando. La animación es
 * solo CSS; si el celular pide menos movimiento, no se muestra.
 */
export function Intro() {
  const [oculta, setOculta] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (sessionStorage.getItem(CLAVE)) setOculta(true);
      else sessionStorage.setItem(CLAVE, "1");
    } catch {
      // Sin almacenamiento (modo privado): se ve igual, una vez por carga.
    }
  }, []);

  return (
    <button
      type="button"
      className={`intro ${oculta ? "salto" : ""}`}
      aria-label="Saltar la presentación"
      onClick={() => setOculta(true)}
    >
      <span className="caja" aria-hidden="true">
        <span className="bT" />
        <span className="b2" />
        <span className="pieza pT">
          <svg viewBox="0 0 66 80">
            <path d="M9 0H58A8 8 0 0 0 66 8V72A8 8 0 0 0 58 80H9A9 9 0 0 1 0 71V9A9 9 0 0 1 9 0Z" fill="#F2C4AE" />
            <text x="32" y="60" textAnchor="middle" fontFamily="var(--font-barlow-condensada),sans-serif" fontWeight="700" fontSize="58" fill="#4A1528">
              T
            </text>
          </svg>
        </span>
        <span className="pieza p2">
          <svg viewBox="0 0 66 80">
            <path d="M57 0H8A8 8 0 0 1 0 8V72A8 8 0 0 1 8 80H57A9 9 0 0 0 66 71V9A9 9 0 0 0 57 0Z" fill="#fff" />
            <text x="34" y="60" textAnchor="middle" fontFamily="var(--font-barlow-condensada),sans-serif" fontWeight="700" fontSize="58" fill="#4A1528">
              2
            </text>
          </svg>
        </span>
        <span className="blanco" />
      </span>
    </button>
  );
}
