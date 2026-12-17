import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  codigoDeError,
  como,
  noLogra,
  noVe,
  pasarA,
  recrearBase,
  URL_PRUEBAS,
  urlSegura,
} from "./preparar";

// Datos inventados. Nunca personas reales.
const ADMIN = randomUUID();
const CLIENTA = randomUUID(); // recién registrada: sin rol
const COMPA = randomUUID(); // compañero con perfil completo
const INCOMPLETO = randomUUID(); // compañero sin datos

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

describe.skipIf(!hayBase)("cuentas, perfiles y verificación (Fase 2)", () => {
  let db: Client;

  beforeAll(async () => {
    await recrearBase();
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();

    // Como si se registraran con Google: el perfil se crea solo.
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data) values
         ($1, 'admin@ejemplo.test', '{"full_name": "Admin Inventado"}'),
         ($2, 'clienta@ejemplo.test', '{"full_name": "Clienta Inventada"}'),
         ($3, 'compa@ejemplo.test', '{"name": "Compa Inventado"}'),
         ($4, 'incompleto@ejemplo.test', '{}')`,
      [ADMIN, CLIENTA, COMPA, INCOMPLETO],
    );
    // Preparación a mano (como en el panel de Supabase).
    await db.query(
      "update public.perfiles set rol = 'admin', estado_verificacion = 'verificado' where id = $1",
      [ADMIN],
    );
    await db.query(
      `update public.perfiles
          set rol = 'companero', foto_path = $1 || '/rostro.jpg', idiomas = '{es}',
              mayor_de_edad = true, precio_hora_bs = 80, horario = 'Sábados de 14 a 22'
        where id = $1`,
      [COMPA],
    );
    await db.query(
      `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
       values ($1, '70000010', 'Contacto Inventado', '70000011'),
              ($2, '70000020', 'Otro Contacto', '33000000')`,
      [COMPA, CLIENTA],
    );
    await db.query(
      "insert into public.perfil_actividades (perfil_id, actividad) values ($1, 'concierto')",
      [COMPA],
    );
    await db.query("update public.perfiles set rol = 'companero' where id = $1", [INCOMPLETO]);
    await db.query(
      `insert into storage.objects (bucket_id, name) values
         ('fotos-perfil', $1 || '/rostro.jpg'),
         ('fotos-perfil', $2 || '/rostro.jpg')`,
      [COMPA, CLIENTA],
    );
    // Desde el mensaje 2: para verificar, publicar, aceptar o elegir hacen
    // falta los tres permisos. Las personas inventadas ya los aceptaron.
    await db.query(
      "update public.perfiles set acepto_reglas_en = now(), acepto_datos_en = now(), acepto_ubicacion_en = now()",
    );
  });

  afterAll(async () => {
    await db?.end();
  });

  describe("crear cuenta", () => {
    it("crea el perfil con el nombre de Google, sin rol y pendiente", async () => {
      const { rows } = await db.query(
        "select nombre, rol, estado_verificacion from public.perfiles where id = $1",
        [CLIENTA],
      );
      expect(rows[0]).toEqual({ nombre: "Clienta Inventada", rol: null, estado_verificacion: "pendiente" });
    });

    it("si Google no manda nombre, queda vacío para completarlo", async () => {
      const { rows } = await db.query("select nombre from public.perfiles where id = $1", [INCOMPLETO]);
      expect(rows[0].nombre).toBe("");
    });
  });

  describe("rol: se elige una sola vez", () => {
    it("la persona elige cliente o compañero la primera vez", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        const r = await db.query("update public.perfiles set rol = 'cliente' where id = $1", [CLIENTA]);
        expect(r.rowCount).toBe(1);
      });
    });

    it("después no lo puede cambiar", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        await db.query("update public.perfiles set rol = 'cliente' where id = $1", [CLIENTA]);
        await noLogra(db, "update public.perfiles set rol = 'companero' where id = $1", [CLIENTA]);
      });
    });

    it("nunca puede elegir admin", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        await noLogra(db, "update public.perfiles set rol = 'admin' where id = $1", [CLIENTA]);
      });
    });

    it("el admin lo cambia (solo entre cliente y compañero) y la cuenta vuelve a pendiente", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [COMPA]);
        await db.query("select public.cambiar_rol($1, 'cliente')", [COMPA]);
        const { rows } = await db.query(
          "select rol, estado_verificacion from public.perfiles where id = $1",
          [COMPA],
        );
        expect(rows[0]).toEqual({ rol: "cliente", estado_verificacion: "pendiente" });
        expect(await codigoDeError(db, "select public.cambiar_rol($1, 'admin')", [COMPA])).toBe("42501");
      });
    });

    it("una persona común no puede usar cambiar_rol", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        expect(await codigoDeError(db, "select public.cambiar_rol($1, 'companero')", [CLIENTA])).toBe("42501");
      });
    });
  });

  describe("perfil propio", () => {
    it("puede cambiar su nombre, intereses e idiomas", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        const r = await db.query(
          `update public.perfiles set nombre = 'Nombre Nuevo', intereses = '{música,fútbol}', idiomas = '{es,en}'
            where id = $1`,
          [CLIENTA],
        );
        expect(r.rowCount).toBe(1);
      });
    });

    it("no puede marcarse como verificado ni usar cambiar_verificacion", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        await noLogra(db, "update public.perfiles set estado_verificacion = 'verificado' where id = $1", [CLIENTA]);
        await noLogra(db, "update public.perfiles set verificado_por = $1 where id = $1", [CLIENTA]);
        expect(
          await codigoDeError(db, "select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [CLIENTA]),
        ).toBe("42501");
      });
    });

    it("no puede cambiar el perfil de otra persona", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        await noLogra(db, "update public.perfiles set nombre = 'Hackeado' where id = $1", [COMPA]);
      });
    });

    it("no puede apuntar su foto a la carpeta de otra persona", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        expect(
          await codigoDeError(db, "update public.perfiles set foto_path = $1 || '/rostro.jpg' where id = $2", [
            COMPA,
            CLIENTA,
          ]),
        ).toBe("23514");
      });
    });

    it("no acepta idiomas fuera de la lista ni demasiados intereses", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        expect(await codigoDeError(db, "update public.perfiles set idiomas = '{xx}' where id = $1", [CLIENTA])).toBe(
          "23514",
        );
        const once = Array.from({ length: 11 }, (_, i) => `interes${i}`);
        expect(
          await codigoDeError(db, "update public.perfiles set intereses = $1 where id = $2", [once, CLIENTA]),
        ).toBe("23514");
      });
    });

    it("puede pedir que borren su cuenta", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        const r = await db.query("update public.perfiles set borrado_solicitado_en = now() where id = $1", [CLIENTA]);
        expect(r.rowCount).toBe(1);
      });
    });

    it("una cuenta sin verificar no ve a otras personas", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        const { rows } = await db.query("select id from public.perfiles");
        expect(rows).toEqual([{ id: CLIENTA }]);
      });
    });
  });

  describe("datos privados (celular y contacto de emergencia)", () => {
    it("cada uno ve los suyos y no los de otra persona", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        const { rows } = await db.query("select perfil_id from public.datos_privados");
        expect(rows).toEqual([{ perfil_id: CLIENTA }]);
      });
    });

    it("no puede guardar ni cambiar datos de otra persona", async () => {
      await como(db, { rol: "authenticated", id: INCOMPLETO }, async () => {
        await noLogra(
          db,
          `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
           values ($1, '70000030', 'Alguien', '70000031')`,
          [CLIENTA],
        );
        await noLogra(db, "update public.datos_privados set celular = '79999999' where perfil_id = $1", [CLIENTA]);
      });
    });

    it("puede guardar y corregir los suyos", async () => {
      await como(db, { rol: "authenticated", id: INCOMPLETO }, async () => {
        await db.query(
          `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
           values ($1, '70000030', 'Alguien Inventado', '70000031')`,
          [INCOMPLETO],
        );
        const r = await db.query(
          "update public.datos_privados set emergencia_nombre = 'Otra Persona' where perfil_id = $1",
          [INCOMPLETO],
        );
        expect(r.rowCount).toBe(1);
      });
    });

    it("el contacto de emergencia no puede ser su propio celular", async () => {
      await como(db, { rol: "authenticated", id: INCOMPLETO }, async () => {
        expect(
          await codigoDeError(
            db,
            `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
             values ($1, '70000030', 'Yo Mismo', '70000030')`,
            [INCOMPLETO],
          ),
        ).toBe("23514");
      });
    });

    it("un visitante sin sesión no ve perfiles, datos privados ni avisos", async () => {
      await como(db, { rol: "anon" }, async () => {
        await noVe(db, "select * from public.datos_privados");
        await noVe(db, "select * from public.perfiles");
        await noVe(db, "select * from public.perfil_actividades");
        await noVe(db, "select * from public.avisos_admin");
      });
    });

    it("el admin ve los de todos", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const { rows } = await db.query("select perfil_id from public.datos_privados");
        expect(rows).toHaveLength(2);
      });
    });
  });

  // Ajuste 1: foto o nombre -> pendiente; celular -> aviso al admin.
  describe("cambios después de verificar", () => {
    it("si cambia la foto, vuelve a pendiente (cambiar idiomas no)", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [COMPA]);
        await pasarA(db, COMPA);
        await db.query("update public.perfiles set idiomas = '{es,en}' where id = $1", [COMPA]);
        let { rows } = await db.query("select estado_verificacion from public.perfiles where id = $1", [COMPA]);
        expect(rows[0].estado_verificacion).toBe("verificado");

        await db.query("update public.perfiles set foto_path = $1 || '/otra.jpg' where id = $1", [COMPA]);
        ({ rows } = await db.query(
          "select estado_verificacion, verificado_por from public.perfiles where id = $1",
          [COMPA],
        ));
        expect(rows[0]).toEqual({ estado_verificacion: "pendiente", verificado_por: null });
      });
    });

    it("si cambia el nombre, vuelve a pendiente", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [COMPA]);
        await pasarA(db, COMPA);
        await db.query("update public.perfiles set nombre = 'Otro Nombre' where id = $1", [COMPA]);
        const { rows } = await db.query("select estado_verificacion from public.perfiles where id = $1", [COMPA]);
        expect(rows[0].estado_verificacion).toBe("pendiente");
      });
    });

    it("si cambia el celular, el admin recibe un aviso (y la persona no lo ve)", async () => {
      await como(db, { rol: "authenticated", id: COMPA }, async () => {
        await db.query("update public.datos_privados set celular = '79999990' where perfil_id = $1", [COMPA]);
        await noVe(db, "select * from public.avisos_admin");
        await pasarA(db, ADMIN);
        const { rows } = await db.query("select tipo, perfil_id, detalle from public.avisos_admin");
        expect(rows).toEqual([
          { tipo: "cambio_celular", perfil_id: COMPA, detalle: "Celular anterior: 70000010" },
        ]);
      });
    });

    it("cambiar solo el contacto de emergencia no genera aviso", async () => {
      await como(db, { rol: "authenticated", id: COMPA }, async () => {
        await db.query("update public.datos_privados set emergencia_nombre = 'Nuevo Contacto' where perfil_id = $1", [
          COMPA,
        ]);
        await pasarA(db, ADMIN);
        const { rows } = await db.query("select * from public.avisos_admin");
        expect(rows).toEqual([]);
      });
    });
  });

  describe("verificación en persona", () => {
    it("el admin no puede verificar un perfil incompleto", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        expect(await codigoDeError(db, "select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [INCOMPLETO])).toBe(
          "23514",
        );
      });
    });

    it("el admin no puede cambiar su propio estado", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        expect(await codigoDeError(db, "select public.cambiar_verificacion($1, 'suspendido')", [ADMIN])).toBe("42501");
      });
    });

    it("verifica un perfil completo y guarda solo quién y cuándo", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [COMPA]);
        const { rows } = await db.query(
          "select estado_verificacion, verificado_por, verificado_en from public.perfiles where id = $1",
          [COMPA],
        );
        expect(rows[0].estado_verificacion).toBe("verificado");
        expect(rows[0].verificado_por).toBe(ADMIN);
        expect(rows[0].verificado_en).toBeInstanceOf(Date);

        await pasarA(db, COMPA);
        expect((await db.query("select public.es_verificado() as v")).rows[0].v).toBe(true);
        await pasarA(db, CLIENTA);
        expect((await db.query("select public.es_verificado() as v")).rows[0].v).toBe(false);
      });
    });

    it("puede suspender una cuenta, que deja de estar verificada", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))", [COMPA]);
        await db.query("select public.cambiar_verificacion($1, 'suspendido')", [COMPA]);
        await pasarA(db, COMPA);
        expect((await db.query("select public.es_verificado() as v")).rows[0].v).toBe(false);
      });
    });

    it("no guarda nada del carnet: no hay columnas para eso", async () => {
      const { rows } = await db.query(
        `select table_name, column_name from information_schema.columns
          where table_schema = 'public' and column_name ~* '(carnet|ci_|cedula|documento|dni)'`,
      );
      expect(rows).toEqual([]);
    });
  });

  // Ajuste 2: fotos privadas, con los mismos permisos que el perfil.
  describe("fotos de rostro (almacenamiento privado)", () => {
    it("nadie sube ni borra fotos directo: solo el servidor (que les quita la ubicación)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        await noLogra(db, "insert into storage.objects (bucket_id, name) values ('fotos-perfil', $1 || '/x.jpg')", [
          CLIENTA,
        ]);
        await noLogra(db, "delete from storage.objects where name like $1 || '/%'", [CLIENTA]);
      });
    });

    it("cada uno ve su propia foto, pero no la de otra persona", async () => {
      await como(db, { rol: "authenticated", id: CLIENTA }, async () => {
        const { rows } = await db.query("select name from storage.objects");
        expect(rows).toEqual([{ name: `${CLIENTA}/rostro.jpg` }]);
      });
    });

    it("un visitante sin sesión no ve ninguna foto", async () => {
      await como(db, { rol: "anon" }, async () => {
        await noVe(db, "select name from storage.objects");
      });
    });

    it("el admin ve las fotos para verificar", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const { rows } = await db.query("select name from storage.objects order by name");
        expect(rows).toHaveLength(2);
      });
    });
  });
});
