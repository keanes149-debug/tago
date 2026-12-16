import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, type PoolClient } from "pg";

// Las pruebas de base de datos borran y recrean todo. Por seguridad,
// solo corren contra una base cuyo nombre diga "prueba" o "test".
export const URL_PRUEBAS = process.env.TEST_DATABASE_URL;

export function urlSegura(url: string): boolean {
  const nombreBase = new URL(url).pathname.replace("/", "");
  return /prueba|test/i.test(nombreBase);
}

const raiz = fileURLToPath(new URL("../..", import.meta.url));

export async function recrearBase(): Promise<void> {
  if (!URL_PRUEBAS || !urlSegura(URL_PRUEBAS)) {
    throw new Error("TEST_DATABASE_URL tiene que apuntar a una base de pruebas.");
  }
  const cliente = new Client({ connectionString: URL_PRUEBAS });
  await cliente.connect();
  try {
    await cliente.query(`
      drop schema if exists public cascade;
      drop schema if exists auth cascade;
      create schema public;
    `);
    await cliente.query(
      readFileSync(join(raiz, "supabase", "tests", "simular_supabase.sql"), "utf8"),
    );
    const carpeta = join(raiz, "supabase", "migrations");
    for (const archivo of readdirSync(carpeta).filter((a) => a.endsWith(".sql")).sort()) {
      await cliente.query(readFileSync(join(carpeta, archivo), "utf8"));
    }
  } finally {
    await cliente.end();
  }
}

type Quien =
  | { rol: "anon" }
  | { rol: "authenticated"; id: string };

/**
 * Corre `fn` como si fuera un pedido desde la app (anon o un usuario con
 * sesión), dentro de una transacción que siempre se deshace.
 */
export async function como<T>(
  cliente: Client | PoolClient,
  quien: Quien,
  fn: () => Promise<T>,
): Promise<T> {
  await cliente.query("begin");
  try {
    const claims =
      quien.rol === "anon" ? { role: "anon" } : { role: "authenticated", sub: quien.id };
    await cliente.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims),
    ]);
    await cliente.query(`set local role ${quien.rol}`);
    return await fn();
  } finally {
    await cliente.query("rollback");
  }
}
