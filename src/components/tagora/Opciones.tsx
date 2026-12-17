// Opciones en forma de botón. Son radios o casillas de verdad: andan con el
// teclado, con lectores de pantalla y sin JavaScript.

export function Opciones({
  nombre,
  opciones,
  multiple = false,
  marcadas = [],
  requerido = false,
  leyenda,
}: {
  nombre: string;
  opciones: readonly { valor: string; texto: string }[];
  multiple?: boolean;
  marcadas?: readonly string[];
  requerido?: boolean;
  leyenda: string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-[17px] font-bold">{leyenda}</legend>
      <div className="opciones">
        {opciones.map((o) => (
          <label key={o.valor}>
            <input
              type={multiple ? "checkbox" : "radio"}
              name={nombre}
              value={o.valor}
              defaultChecked={marcadas.includes(o.valor)}
              required={requerido && !multiple}
            />
            <span>{o.texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
