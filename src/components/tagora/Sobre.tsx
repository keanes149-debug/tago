// El sobre de "Esperemos…", con la entrada T2 adentro.
export function Sobre() {
  return (
    <svg className="anima-sobre mx-auto block w-[56vw] max-w-[230px]" viewBox="0 0 230 150" aria-hidden="true">
      <rect x="3" y="3" width="224" height="144" rx="12" fill="#F2C4AE" />
      <path d="M6 142 92 72M224 142 138 72" stroke="#C98F76" strokeWidth="4" />
      <path d="M6 8 106 90a14 14 0 0 0 18 0L224 8Z" fill="#FBF1EC" stroke="#C98F76" strokeWidth="4" strokeLinejoin="round" />
      <g transform="translate(87 62) scale(.56)">
        <path d="M6 0H47A6 6 0 0 0 59 0H94A6 6 0 0 1 100 6V60A6 6 0 0 1 94 66H59A6 6 0 0 0 47 66H6A6 6 0 0 1 0 60V6A6 6 0 0 1 6 0Z" fill="#4A1528" />
        <text x="26" y="50" textAnchor="middle" fontFamily="var(--font-barlow-condensada),sans-serif" fontWeight="700" fontSize="50" fill="#F2C4AE">T</text>
        <text x="76" y="50" textAnchor="middle" fontFamily="var(--font-barlow-condensada),sans-serif" fontWeight="700" fontSize="50" fill="#fff">2</text>
      </g>
    </svg>
  );
}
