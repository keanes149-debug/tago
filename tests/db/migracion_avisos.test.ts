// La migración de avisos de lugar, sobre una base con datos y corrida de
// una sola vez (como en el SQL Editor). Datos inventados.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aplicarMigracion, recrearBase, URL_PRUEBAS, urlSegura } from "./preparar";

const MIGRACION = "20261219000000_avisos_lugar.sql";
const CLIENTE = randomUUID();
const PENDIENTE = randomUUID();
const CANCELADO = randomUUID();
const APROBADO = randomUUID();

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

describe.skipIf(!hayBase)("migración de avisos de lugar sobre una base con datos", () => {
  let db: Client;

  beforeAll(async () => {
    await recrearBase({ antesDe: MIGRACION });
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();
    await db.query("insert into auth.users (id, email) values ($1, 'cliente@ejemplo.test')", [CLIENTE]);
    await db.query(
      `insert into public.salidas (id, cliente_id, cliente_nombre_pila, actividad, lugar, lugar_estado, estado, inicio, fin, vestimenta)
       values ($1, $4, 'Clienta', 'cine', 'Casa Inventada', 'pendiente', 'solicitada', now() + interval '3 days', now() + interval '3 days 2 hours', 'casual'),
              ($2, $4, 'Clienta', 'cine', 'Casa Inventada', 'pendiente', 'cancelada', now() + interval '3 days', now() + interval '3 days 2 hours', 'casual'),
              ($3, $4, 'Clienta', 'cine', 'Casa Inventada', 'aprobado', 'solicitada', now() + interval '4 days', now() + interval '4 days 2 hours', 'casual')`,
      [PENDIENTE, CANCELADO, APROBADO, CLIENTE],
    );
    await db.query(
      "insert into public.avisos_admin (tipo, salida_id) select 'lugar_por_revisar', id from public.salidas",
    );
    await aplicarMigracion(db, MIGRACION);
  });

  afterAll(async () => {
    await db?.end();
  });

  it("cierra los avisos que ya no tienen nada que revisar y deja abierto el pendiente", async () => {
    const { rows } = await db.query(
      "select salida_id, atendido_en is not null as atendido from public.avisos_admin order by atendido, salida_id",
    );
    const por = Object.fromEntries(rows.map((r) => [r.salida_id, r.atendido]));
    expect(por).toEqual({ [PENDIENTE]: false, [CANCELADO]: true, [APROBADO]: true });
  });
});
