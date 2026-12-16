import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ACTIVIDADES } from "@/config/actividades";
import { como, recrearBase, URL_PRUEBAS, urlSegura } from "./preparar";

// Datos inventados. Nunca personas reales.
const ADMIN = randomUUID();
const USUARIA = randomUUID();
const OTRO = randomUUID();

const interesadoValido = {
  tipo: "cliente",
  nombre: "Persona Inventada",
  celular: "70000001",
  actividad: "concierto",
  zona: "Equipetrol",
  monto_bs: 80,
  es_mayor_de_edad: true,
  acepta_contacto: true,
};

function insertarInteresado(db: Client, cambios: Partial<typeof interesadoValido> = {}) {
  const d = { ...interesadoValido, ...cambios };
  return db.query(
    `insert into public.interesados
       (tipo, nombre, celular, actividad, zona, monto_bs, es_mayor_de_edad, acepta_contacto)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [d.tipo, d.nombre, d.celular, d.actividad, d.zona, d.monto_bs, d.es_mayor_de_edad, d.acepta_contacto],
  );
}

/**
 * Pasa si la operación no cambió nada: o la base la rechazó por falta de
 * permiso, o las reglas RLS dejaron 0 filas. Usa un savepoint para que la
 * transacción siga sirviendo después de un error.
 */
async function noLogra(db: Client, sql: string, params: unknown[] = []) {
  await db.query("savepoint intento");
  try {
    const r = await db.query(sql, params);
    expect(r.rowCount).toBe(0);
  } catch (e) {
    expect(String(e)).toMatch(/permission denied|row-level security/);
  } finally {
    await db.query("rollback to savepoint intento");
  }
}

/** Pasa si la consulta no devuelve nada: permiso denegado o 0 filas. */
async function noVe(db: Client, sql: string) {
  await db.query("savepoint lectura");
  try {
    const { rows } = await db.query(sql);
    expect(rows).toEqual([]);
  } catch (e) {
    expect(String(e)).toMatch(/permission denied/);
  } finally {
    await db.query("rollback to savepoint lectura");
  }
}

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

describe.skipIf(!hayBase)("permisos de la base de datos (RLS)", () => {
  let db: Client;

  beforeAll(async () => {
    await recrearBase();
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();
    // Preparación como superusuario: usuarios y perfiles inventados.
    await db.query(
      `insert into auth.users (id, email) values
         ($1, 'admin@ejemplo.test'), ($2, 'usuaria@ejemplo.test'), ($3, 'otro@ejemplo.test')`,
      [ADMIN, USUARIA, OTRO],
    );
    await db.query(
      `insert into public.perfiles (id, nombre, rol) values
         ($1, 'Admin Inventado', 'admin'),
         ($2, 'Usuaria Inventada', 'cliente'),
         ($3, 'Otro Inventado', 'companero')`,
      [ADMIN, USUARIA, OTRO],
    );
    await insertarInteresado(db, { nombre: "Ya Anotado", celular: "60000002" });
  });

  afterAll(async () => {
    await db?.end();
  });

  it("todas las tablas públicas tienen RLS activado", async () => {
    const { rows } = await db.query(
      `select c.relname
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it("la lista de actividades de la base es igual a la del código", async () => {
    const { rows } = await db.query(
      "select slug, nombre from public.actividades order by orden",
    );
    expect(rows).toEqual(ACTIVIDADES.map(({ slug, nombre }) => ({ slug, nombre })));
  });

  describe("visitante sin sesión (anon)", () => {
    it("puede anotarse como interesado", async () => {
      await como(db, { rol: "anon" }, async () => {
        await expect(insertarInteresado(db)).resolves.toBeDefined();
      });
    });

    it("no puede leer la lista de interesados", async () => {
      await como(db, { rol: "anon" }, async () => {
        await noVe(db, "select * from public.interesados");
      });
    });

    it("no puede borrar ni cambiar interesados", async () => {
      await como(db, { rol: "anon" }, async () => {
        await noLogra(db, "delete from public.interesados");
        await noLogra(db, "update public.interesados set zona = 'X'");
      });
    });

    it("no puede anotarse si no es mayor de 18", async () => {
      await como(db, { rol: "anon" }, async () => {
        await expect(insertarInteresado(db, { es_mayor_de_edad: false })).rejects.toThrow();
      });
    });

    it("no puede anotarse sin permiso de contacto", async () => {
      await como(db, { rol: "anon" }, async () => {
        await expect(insertarInteresado(db, { acepta_contacto: false })).rejects.toThrow();
      });
    });

    it("no puede usar una actividad fuera de la lista", async () => {
      await como(db, { rol: "anon" }, async () => {
        await expect(insertarInteresado(db, { actividad: "otro" })).rejects.toThrow();
      });
    });

    it("no puede guardar un celular inválido", async () => {
      await como(db, { rol: "anon" }, async () => {
        await expect(insertarInteresado(db, { celular: "123" })).rejects.toThrow();
      });
    });

    it("no puede ver perfiles", async () => {
      await como(db, { rol: "anon" }, async () => {
        await noVe(db, "select * from public.perfiles");
      });
    });

    it("no puede cambiar la lista de actividades", async () => {
      await como(db, { rol: "anon" }, async () => {
        await expect(
          db.query("insert into public.actividades (slug, nombre, orden) values ('otro', 'Otro', 99)"),
        ).rejects.toThrow();
      });
    });
  });

  describe("límite de envíos del formulario", () => {
    /** Corre en una transacción que se deshace; `fn` puede cambiar de rol. */
    async function enTransaccion(fn: () => Promise<void>) {
      await db.query("begin");
      try {
        await fn();
      } finally {
        await db.query("rollback");
      }
    }

    async function contar(celular: string) {
      await db.query("reset role");
      const { rows } = await db.query(
        "select tipo from public.interesados where celular = $1 order by tipo",
        [celular],
      );
      return rows.map((r) => r.tipo);
    }

    it("si el celular ya está anotado con el mismo tipo, no se guarda de nuevo y no da error", async () => {
      await enTransaccion(async () => {
        await db.query("set local role anon");
        await insertarInteresado(db, { celular: "71111111" });
        await expect(insertarInteresado(db, { celular: "71111111", zona: "Otra" })).resolves.toBeDefined();
        expect(await contar("71111111")).toEqual(["cliente"]);
      });
    });

    it("el mismo celular se puede anotar como cliente y como compañero", async () => {
      await enTransaccion(async () => {
        await db.query("set local role anon");
        await insertarInteresado(db, { celular: "71111112" });
        await insertarInteresado(db, { celular: "71111112", tipo: "companero" });
        expect(await contar("71111112")).toEqual(["cliente", "companero"]);
      });
    });

    it("la fecha la pone la base, aunque manden otra", async () => {
      await enTransaccion(async () => {
        await db.query("set local role anon");
        await db.query(
          `insert into public.interesados
             (tipo, nombre, celular, actividad, zona, monto_bs, es_mayor_de_edad, acepta_contacto, creado_en)
           values ('cliente', 'Persona Inventada', '71111113', 'cine', 'Sur', 50, true, true, '2000-01-01')`,
        );
        await db.query("reset role");
        const { rows } = await db.query(
          "select creado_en > now() - interval '1 minute' as reciente from public.interesados where celular = '71111113'",
        );
        expect(rows[0].reciente).toBe(true);
      });
    });

    it("después de 30 registros en una hora, rechaza los nuevos", async () => {
      await enTransaccion(async () => {
        const { rows } = await db.query(
          "select count(*)::int as n from public.interesados where creado_en > now() - interval '1 hour'",
        );
        for (let i = rows[0].n; i < 30; i++) {
          await insertarInteresado(db, { celular: `7200${String(i).padStart(4, "0")}` });
        }
        await db.query("set local role anon");
        const error = await insertarInteresado(db, { celular: "72999999" }).catch((e) => e);
        expect(error?.code).toBe("54000");
      });
    });
  });

  describe("usuario con sesión que no es admin", () => {
    it("no puede leer la lista de interesados", async () => {
      await como(db, { rol: "authenticated", id: USUARIA }, async () => {
        const { rows } = await db.query("select * from public.interesados");
        expect(rows).toEqual([]);
      });
    });

    it("no puede borrar ni cambiar interesados", async () => {
      await como(db, { rol: "authenticated", id: USUARIA }, async () => {
        await noLogra(db, "delete from public.interesados");
        await noLogra(db, "update public.interesados set zona = 'X'");
      });
    });

    it("ve su propio perfil pero no el de otra persona", async () => {
      await como(db, { rol: "authenticated", id: USUARIA }, async () => {
        const { rows } = await db.query("select id from public.perfiles");
        expect(rows).toEqual([{ id: USUARIA }]);
      });
    });

    it("no puede hacerse admin", async () => {
      await como(db, { rol: "authenticated", id: USUARIA }, async () => {
        await noLogra(db, "update public.perfiles set rol = 'admin' where id = $1", [USUARIA]);
        const { rows } = await db.query("select public.es_admin() as admin");
        expect(rows[0].admin).toBe(false);
      });
    });

    it("no puede crearse otro perfil de admin", async () => {
      await como(db, { rol: "authenticated", id: USUARIA }, async () => {
        await expect(
          db.query("insert into public.perfiles (id, rol) values ($1, 'admin')", [OTRO]),
        ).rejects.toThrow();
      });
    });
  });

  describe("administrador", () => {
    it("puede leer la lista de interesados", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const { rows } = await db.query("select nombre from public.interesados");
        expect(rows.map((r) => r.nombre)).toContain("Ya Anotado");
      });
    });

    it("puede ver todos los perfiles", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const { rows } = await db.query("select id from public.perfiles");
        expect(rows).toHaveLength(3);
      });
    });

    it("puede borrar un interesado que lo pida", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const borrado = await db.query(
          "delete from public.interesados where nombre = 'Ya Anotado'",
        );
        expect(borrado.rowCount).toBe(1);
      });
    });
  });
});
