import { EntrarConGoogle } from "@/components/EntrarConGoogle";
import { marca } from "@/config/marca";
import { FormularioIngreso } from "./FormularioIngreso";

export default function PaginaIngreso() {
  return (
    <main className="mx-auto max-w-sm px-5 py-16">
      <p className="font-bold text-verde-700">{marca.nombre}</p>
      <h1 className="mt-2 text-2xl font-extrabold text-tinta-900">Ingreso del administrador</h1>
      <div className="mt-6">
        <EntrarConGoogle siguiente="/admin" />
      </div>
      {/* Se quita cuando confirmemos que el ingreso con Google funciona. */}
      <details className="mt-8">
        <summary className="cursor-pointer text-sm text-tinta-600">Entrar con correo y contraseña</summary>
        <FormularioIngreso />
      </details>
    </main>
  );
}
