import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, type PoolClient } from "pg";
import { expect } from "vitest";

// Las pruebas de base de datos borran y recrean todo. Por seguridad,
// solo corren contra una base cuyo nombre diga "prueba" o "test".
export const URL_PRUEBAS = process.env.TEST_DATABASE_URL;

export function urlSegura(url: string): boolean {
  const nombreBase = new URL(url).pathname.replace("/", "");
  return /prueba|test/i.test(nombreBase);
}

const raiz = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Borra todo y aplica las migraciones en orden. Cada archivo se manda
 * entero en una sola consulta, igual que al pegarlo en el SQL Editor de
 * Supabase: Postgres lo corre todo junto, en una sola transacción.
 * Con `antesDe`, se detiene antes de esa migración (para simular una base
 * real que todavía no la tiene).
 */
export async function recrearBase(opciones: { antesDe?: string } = {}): Promise<void> {
  if (!URL_PRUEBAS || !urlSegura(URL_PRUEBAS)) {
    throw new Error("TEST_DATABASE_URL tiene que apuntar a una base de pruebas.");
  }
  const cliente = new Client({ connectionString: URL_PRUEBAS });
  await cliente.connect();
  try {
    await cliente.query(`
      drop schema if exists public cascade;
      drop schema if exists auth cascade;
      drop schema if exists storage cascade;
      create schema public;
    `);
    await cliente.query(
      readFileSync(join(raiz, "supabase", "tests", "simular_supabase.sql"), "utf8"),
    );
    const carpeta = join(raiz, "supabase", "migrations");
    for (const archivo of readdirSync(carpeta).filter((a) => a.endsWith(".sql")).sort()) {
      if (opciones.antesDe && archivo >= opciones.antesDe) break;
      await cliente.query(readFileSync(join(carpeta, archivo), "utf8"));
    }
  } finally {
    await cliente.end();
  }
}

/** Corre un archivo de migración entero, de una sola vez (como el SQL Editor). */
export async function aplicarMigracion(cliente: Client, archivo: string): Promise<void> {
  await cliente.query(readFileSync(join(raiz, "supabase", "migrations", archivo), "utf8"));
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

/**
 * Pasa si la operación no cambió nada: o la base la rechazó por falta de
 * permiso, o las reglas RLS dejaron 0 filas. Usa un savepoint para que la
 * transacción siga sirviendo después de un error.
 */
export async function noLogra(db: Client, sql: string, params: unknown[] = []) {
  await db.query("savepoint intento");
  try {
    const r = await db.query(sql, params);
    expect(r.rowCount).toBe(0);
  } catch (e) {
    // 42501 = sin permiso (grant, regla RLS o protección de la base).
    expect((e as { code?: string }).code).toBe("42501");
  } finally {
    await db.query("rollback to savepoint intento");
  }
}

/** Pasa si la consulta no devuelve nada: permiso denegado o 0 filas. */
export async function noVe(db: Client, sql: string) {
  await db.query("savepoint lectura");
  try {
    const { rows } = await db.query(sql);
    expect(rows).toEqual([]);
  } catch (e) {
    expect((e as { code?: string }).code).toBe("42501");
  } finally {
    await db.query("rollback to savepoint lectura");
  }
}

/** Dentro de una prueba, cambia qué usuario está haciendo las consultas. */
export async function pasarA(db: Client, id: string) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ role: "authenticated", sub: id }),
  ]);
}

/** Corre la consulta y devuelve el código de error (o undefined si anduvo). */
export async function codigoDeError(
  db: Client,
  sql: string,
  params: unknown[] = [],
): Promise<string | undefined> {
  await db.query("savepoint error_esperado");
  try {
    await db.query(sql, params);
    return undefined;
  } catch (e) {
    return (e as { code?: string }).code;
  } finally {
    await db.query("rollback to savepoint error_esperado");
  }
}

/** Fecha y hora de Bolivia (UTC-4, sin horario de verano) dentro de `dias` días. */
export function horaBolivia(dias: number, hora: string): string {
  const fecha = new Date(Date.now() - 4 * 3600_000 + dias * 86_400_000);
  return `${fecha.toISOString().slice(0, 10)}T${hora}:00-04:00`;
}
