// La migración del mensaje 2 tiene que funcionar sobre una base que ya
// tiene cuentas y planes (como la base real), y poder correrse entera, de
// una sola vez, como al pegarla en el SQL Editor de Supabase.
// Datos inventados, nunca personas reales.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aplicarMigracion, recrearBase, URL_PRUEBAS, urlSegura } from "./preparar";

const MIGRACION = "20261218000000_reglas_negocio.sql";
const CLIENTE = randomUUID();
const COMPA = randomUUID();
const ACORDADO = randomUUID();
const ABIERTO = randomUUID();

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

describe.skipIf(!hayBase)("migración del mensaje 2 sobre una base con datos", () => {
  let db: Client;

  beforeAll(async () => {
    // 1. La base "como está hoy": todas las migraciones anteriores.
    await recrearBase({ antesDe: MIGRACION });
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();

    // 2. Datos como los que ya hay: cuentas, un plan acordado con precio
    //    por hora, un plan abierto sin monto y un interesado con presupuesto.
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data) values
         ($1, 'cliente@ejemplo.test', '{"full_name": "Clienta Inventada"}'),
         ($2, 'compa@ejemplo.test', '{"full_name": "Compa Inventado"}')`,
      [CLIENTE, COMPA],
    );
    await db.query("update public.perfiles set rol = 'cliente', estado_verificacion = 'verificado' where id = $1", [CLIENTE]);
    await db.query(
      "update public.perfiles set rol = 'companero', estado_verificacion = 'verificado', precio_hora_bs = 100 where id = $1",
      [COMPA],
    );
    await db.query(
      `insert into public.salidas (id, cliente_id, cliente_nombre_pila, actividad, lugar, lugar_estado, inicio, fin,
                                   estado, companero_id, precio_hora_bs, monto_bs)
       values ($1, $3, 'Clienta', 'boda', 'Salón Inventado', 'aprobado', now() + interval '3 days',
               now() + interval '3 days 4 hours 30 minutes', 'aceptada', $4, 100, 450),
              ($2, $3, 'Clienta', 'cine', 'Cine Inventado', 'aprobado', now() + interval '5 days',
               now() + interval '5 days 4 hours', 'solicitada', null, null, null)`,
      [ACORDADO, ABIERTO, CLIENTE, COMPA],
    );
    await db.query(
      "insert into public.respuestas_salida (salida_id, companero_id, respuesta, precio_hora_bs) values ($1, $2, 'aceptada', 100)",
      [ACORDADO, COMPA],
    );
    await db.query(
      `insert into public.interesados (tipo, nombre, celular, actividad, zona, monto_bs, es_mayor_de_edad, acepta_contacto)
       values ('cliente', 'Persona Inventada', '71234567', 'cine', 'Sur', 80, true, true)`,
    );

    // 3. La migración nueva, entera y de una sola vez.
    await aplicarMigracion(db, MIGRACION);
  });

  afterAll(async () => {
    await db?.end();
  });

  it("el plan ya acordado conserva su monto y su precio; la comisión queda en 0", async () => {
    const { rows } = await db.query(
      "select estado, monto_bs, precio_hora_bs, comision_bs, vencida from public.salidas where id = $1",
      [ACORDADO],
    );
    expect(rows[0]).toEqual({ estado: "aceptada", monto_bs: 450, precio_hora_bs: 100, comision_bs: 0, vencida: false });
    const r = await db.query("select precio_hora_bs from public.respuestas_salida where salida_id = $1", [ACORDADO]);
    expect(r.rows).toEqual([{ precio_hora_bs: 100 }]);
  });

  it("el plan abierto sin monto recibe la tarifa fija (4 horas: Bs 165)", async () => {
    const { rows } = await db.query("select monto_bs, comision_bs from public.salidas where id = $1", [ABIERTO]);
    expect(rows[0]).toEqual({ monto_bs: 165, comision_bs: 0 });
  });

  it("no se borra ningún dato: el interesado conserva su presupuesto y el compañero su precio viejo", async () => {
    const i = await db.query("select monto_bs from public.interesados");
    expect(i.rows).toEqual([{ monto_bs: 80 }]);
    const p = await db.query("select precio_hora_bs from public.perfiles where id = $1", [COMPA]);
    expect(p.rows).toEqual([{ precio_hora_bs: 100 }]);
  });

  it("las cuentas verificadas siguen verificadas, sin permisos aceptados todavía", async () => {
    const { rows } = await db.query(
      "select estado_verificacion, acepto_reglas_en from public.perfiles where id = any($1) order by id",
      [[CLIENTE, COMPA]],
    );
    expect(rows).toEqual([
      { estado_verificacion: "verificado", acepto_reglas_en: null },
      { estado_verificacion: "verificado", acepto_reglas_en: null },
    ]);
  });

  it("queda la configuración, la tabla de lugares vacía y la nueva forma de publicar", async () => {
    const c = await db.query("select tarifa_base_bs, comision_bs from public.configuracion");
    expect(c.rows).toEqual([{ tarifa_base_bs: 130, comision_bs: 0 }]);
    const l = await db.query("select count(*)::int as n from public.lugares_aprobados");
    expect(l.rows[0].n).toBe(0);
    const f = await db.query(
      "select pg_get_function_identity_arguments(oid) as args from pg_proc where proname = 'crear_salida'",
    );
    expect(f.rows).toHaveLength(1); // la versión vieja se borró
    expect(f.rows[0].args).toContain("p_vestimenta");
  });

  it("el formulario de la portada ya puede guardar sin presupuesto", async () => {
    await db.query("begin");
    try {
      await db.query("set local role anon");
      await db.query(
        `insert into public.interesados (tipo, nombre, celular, actividad, zona, es_mayor_de_edad, acepta_contacto)
         values ('companero', 'Otra Persona', '72345678', 'cine', 'Norte', true, true)`,
      );
    } finally {
      await db.query("rollback");
    }
  });

  it("todas las tablas siguen con RLS activado", async () => {
    const { rows } = await db.query(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });
});
