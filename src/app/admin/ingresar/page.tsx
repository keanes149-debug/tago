import { marca } from "@/config/marca";
import { FormularioIngreso } from "./FormularioIngreso";

export default function PaginaIngreso() {
  return (
    <main className="mx-auto max-w-sm px-5 py-16">
      <p className="font-bold text-verde-700">{marca.nombre}</p>
      <h1 className="mt-2 text-2xl font-extrabold text-tinta-900">Ingreso del administrador</h1>
      <FormularioIngreso />
    </main>
  );
}
