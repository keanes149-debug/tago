// El botón T2: el ícono de la entrada con un texto abajo ("Confirmar", "Enviar").

type Props = {
  texto: string;
  /** Late suave para invitar a tocarlo. */
  late?: boolean;
  disabled?: boolean;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">;

export function BotonT2({ texto, late = false, disabled, className = "", type = "submit", ...resto }: Props) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`grid w-[92px] flex-none justify-items-center gap-1 font-bold disabled:opacity-50 ${className}`}
      {...resto}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icono.svg"
        alt=""
        width={84}
        height={84}
        className={`size-[84px] rounded-[20px] shadow-[0_0_0_2px_#F2C4AE70,0_5px_14px_#0007] ${late ? "anima-late" : ""}`}
      />
      <span>{texto}</span>
    </button>
  );
}
