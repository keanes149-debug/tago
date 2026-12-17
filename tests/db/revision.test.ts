// Pruebas de los 7 puntos de la revisión de la Fase 2.
// Todas llaman directo a la base, como podría hacerlo cualquiera con la
// clave pública y su sesión. Datos inventados, nunca personas reales.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  codigoDeError,
  como,
  horaBolivia,
  noVe,
  pasarA,
  recrearBase,
  URL_PRUEBAS,
  urlSegura,
} from "./preparar";

const ADMIN = randomUUID();
const CLIENTE = randomUUID();
const COMPA1 = randomUUID();
const COMPA2 = randomUUID();

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

describe.skipIf(!hayBase)("revisión de la Fase 2", () => {
  let db: Client;

  async function crearPlan(o: { dia?: number; desde?: string; hasta?: string; lugar?: string; detalle?: string | null } = {}) {
    await pasarA(db, CLIENTE);
    const { rows } = await db.query("select public.crear_salida('concierto', null, $1, $2, $3, $4, 'casual', null) as id", [
      o.lugar ?? "Estadio Tahuichi",
      o.detalle ?? null,
      horaBolivia(o.dia ?? 3, o.desde ?? "15:00"),
      horaBolivia(o.dia ?? 3, o.hasta ?? "19:00"),
    ]);
    return rows[0].id as string;
  }
  const errorAlCrear = (o: { dia?: number; desde?: string; hasta?: string; lugar?: string; detalle?: string | null }) =>
    codigoDeError(db, "select public.crear_salida('concierto', null, $1, $2, $3, $4, 'casual', null)", [
      o.lugar ?? "Estadio Tahuichi",
      o.detalle ?? null,
      horaBolivia(o.dia ?? 3, o.desde ?? "15:00"),
      horaBolivia(o.dia ?? 3, o.hasta ?? "19:00"),
    ]);
  async function aprobar(id: string) {
    await pasarA(db, ADMIN);
    await db.query("select public.revisar_lugar($1, true)", [id]);
  }
  async function aceptar(companero: string, id: string) {
    await pasarA(db, companero);
    await db.query("select public.responder_salida($1, 'aceptada')", [id]);
  }
  async function elegir(id: string, companero: string) {
    await pasarA(db, CLIENTE);
    await db.query("select public.elegir_companero($1, $2)", [id, companero]);
  }
  async function estadoDe(id: string) {
    await db.query("reset role");
    const { rows } = await db.query("select estado_verificacion from public.perfiles where id = $1", [id]);
    await db.query("set local role authenticated");
    return rows[0].estado_verificacion as string;
  }

  beforeAll(async () => {
    await recrearBase();
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();
    for (const [id, nombre] of [
      [ADMIN, "Admin Inventado"],
      [CLIENTE, "Clienta Inventada Pérez"],
      [COMPA1, "Compa Uno Gómez"],
      [COMPA2, "Compa Dos Rojas"],
    ]) {
      await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        id,
        `${id}@ejemplo.test`,
        JSON.stringify({ full_name: nombre }),
      ]);
    }
    await db.query("update public.perfiles set rol = 'admin', estado_verificacion = 'verificado' where id = $1", [ADMIN]);
    await db.query(
      `update public.perfiles set rol = 'cliente', estado_verificacion = 'verificado', foto_path = id::text || '/rostro.jpg',
              idiomas = '{es}', mayor_de_edad = true, intereses = '{cine}'
        where id = $1`,
      [CLIENTE],
    );
    await db.query(
      `update public.perfiles set rol = 'companero', estado_verificacion = 'verificado', foto_path = id::text || '/rostro.jpg',
              idiomas = '{es}', mayor_de_edad = true, precio_hora_bs = 80, horario = 'Fines de semana', intereses = '{música}'
        where id = any($1)`,
      [[COMPA1, COMPA2]],
    );
    await db.query("insert into public.perfil_actividades values ($1, 'concierto'), ($2, 'concierto')", [COMPA1, COMPA2]);
    await db.query(
      `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
       values ($1, '71000001', 'Contacto Inventado', '33000000'), ($2, '72000002', 'Contacto Inventado', '33000000'),
              ($3, '73000003', 'Contacto Inventado', '33000000')`,
      [CLIENTE, COMPA1, COMPA2],
    );
    await db.query(
      "insert into storage.objects (bucket_id, name) select 'fotos-perfil', foto_path from public.perfiles where foto_path is not null",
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

  // ---------------------------------------------------------------
  describe("1. textos del perfil y del lugar", () => {
    it.each([
      ["intereses", "update public.perfiles set intereses = '{cine,teatro}' where id = $1"],
      ["horario", "update public.perfiles set horario = 'Solo domingos' where id = $1"],
    ])("si una cuenta verificada cambia %s, vuelve a pendiente", async (_campo, sql) => {
      await como(db, { rol: "authenticated", id: COMPA1 }, async () => {
        await db.query(sql, [COMPA1]);
        expect(await estadoDe(COMPA1)).toBe("pendiente");
      });
    });

    it.each([
      ["nombre con celular", "update public.perfiles set nombre = 'Compa 71234567' where id = $1"],
      ["nombre con usuario de red", "update public.perfiles set nombre = 'Compa @compa_uno' where id = $1"],
      ["intereses con enlace", "update public.perfiles set intereses = '{cine,www.compa.com}' where id = $1"],
      ["intereses con red", "update public.perfiles set intereses = '{\"mi insta\"}' where id = $1"],
      ["horario con teléfono separado", "update public.perfiles set horario = 'escribime al 7 123 45 67' where id = $1"],
      ["horario con WhatsApp", "update public.perfiles set horario = 'por wsp' where id = $1"],
    ])("rechaza %s", async (_caso, sql) => {
      await como(db, { rol: "authenticated", id: COMPA1 }, async () => {
        expect(await codigoDeError(db, sql, [COMPA1])).toBe("23514");
      });
    });

    it("acepta textos comunes con números cortos", async () => {
      await como(db, { rol: "authenticated", id: COMPA1 }, async () => {
        const r = await db.query(
          "update public.perfiles set horario = 'Sábados de 14 a 22, cerca del 4to anillo' where id = $1",
          [COMPA1],
        );
        expect(r.rowCount).toBe(1);
      });
    });

    it.each([
      ["lugar con celular", "Estadio, llamame al +591 71234567", null],
      ["lugar con enlace", "https://maps.example.com/estadio", null],
      ["detalle con usuario de red", "Estadio Tahuichi", "preguntá por @porteria_norte"],
      ["detalle con TikTok", "Estadio Tahuichi", "el de tiktok"],
    ])("rechaza el %s al publicar un plan", async (_caso, lugar, detalle) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(await errorAlCrear({ lugar, detalle })).toBe("23514");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("2. entre usuarios se ve solo el nombre de pila", () => {
    it("la tabla perfiles le entrega a cada uno solo su fila, aunque tenga un plan con el otro", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await aceptar(COMPA1, id);
        await elegir(id, COMPA1);
        for (const [yo, otro] of [
          [CLIENTE, COMPA1],
          [COMPA1, CLIENTE],
        ]) {
          await pasarA(db, yo);
          const { rows } = await db.query("select id from public.perfiles");
          expect(rows).toEqual([{ id: yo }]);
          await noVe(db, `select nombre, horario, verificado_por, borrado_solicitado_en from public.perfiles where id = '${otro}'`);
        }
      });
    });

    it("ver_personas entrega solo nombre de pila, foto, intereses e idiomas", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await aceptar(COMPA1, id);
        await pasarA(db, CLIENTE);
        const { rows, fields } = await db.query("select * from public.ver_personas($1)", [[COMPA1, COMPA2]]);
        expect(fields.map((f) => f.name)).toEqual(["id", "nombre_pila", "foto_path", "intereses", "idiomas"]);
        expect(rows).toEqual([
          { id: COMPA1, nombre_pila: "Compa", foto_path: `${COMPA1}/rostro.jpg`, intereses: ["música"], idiomas: ["es"] },
        ]);
      });
    });

    it("el admin sí ve el nombre completo", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const { rows } = await db.query("select nombre from public.perfiles where id = $1", [COMPA1]);
        expect(rows[0].nombre).toBe("Compa Uno Gómez");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("3. se dejan de ver 24 horas después del fin", () => {
    async function planAceptadoQueTermino(haceHoras: number) {
      await db.query("reset role");
      const { rows } = await db.query(
        `insert into public.salidas (cliente_id, cliente_nombre_pila, actividad, lugar, lugar_estado, inicio, fin, estado, companero_id)
         values ($1, 'Clienta', 'concierto', 'Estadio', 'aprobado', now() - make_interval(hours => $3 + 3), now() - make_interval(hours => $3), 'aceptada', $2)
         returning id`,
        [CLIENTE, COMPA1, haceHoras],
      );
      await db.query("set local role authenticated");
      return rows[0].id;
    }

    it("23 horas después del fin, todavía se ven (perfil y foto)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await planAceptadoQueTermino(23);
        await pasarA(db, CLIENTE);
        expect((await db.query("select id from public.ver_personas($1)", [[COMPA1]])).rows).toEqual([{ id: COMPA1 }]);
        await pasarA(db, COMPA1);
        expect((await db.query("select id from public.ver_personas($1)", [[CLIENTE]])).rows).toEqual([{ id: CLIENTE }]);
        const fotos = await db.query("select name from storage.objects where name like $1 || '/%'", [CLIENTE]);
        expect(fotos.rowCount).toBe(1);
      });
    });

    it("25 horas después del fin, ya no (ni perfil ni foto)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await planAceptadoQueTermino(25);
        await pasarA(db, CLIENTE);
        await noVe(db, `select * from public.ver_personas(array['${COMPA1}'::uuid])`);
        await noVe(db, `select name from storage.objects where name like '${COMPA1}/%'`);
        await pasarA(db, COMPA1);
        await noVe(db, `select * from public.ver_personas(array['${CLIENTE}'::uuid])`);
        await noVe(db, `select name from storage.objects where name like '${CLIENTE}/%'`);
      });
    });
  });

  // ---------------------------------------------------------------
  describe("4. un plan cerrado solo lo ven cliente, elegido y admin", () => {
    it("después de elegir, el otro compañero que aceptó ya no lo ve", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await aceptar(COMPA1, id);
        await aceptar(COMPA2, id);
        await elegir(id, COMPA1);
        await pasarA(db, COMPA2);
        await noVe(db, "select * from public.salidas");
        for (const yo of [CLIENTE, COMPA1, ADMIN]) {
          await pasarA(db, yo);
          expect((await db.query("select id from public.salidas")).rows).toEqual([{ id }]);
        }
      });
    });

    it("si el cliente cancela un plan abierto, quien había aceptado ya no lo ve", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await aceptar(COMPA2, id);
        await pasarA(db, CLIENTE);
        await db.query("select public.cancelar_salida($1)", [id]);
        await pasarA(db, COMPA2);
        await noVe(db, "select * from public.salidas");
      });
    });

    it("el elegido sigue viendo el plan aunque después se cancele", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await aceptar(COMPA1, id);
        await elegir(id, COMPA1);
        await pasarA(db, CLIENTE);
        await db.query("select public.cancelar_salida($1)", [id]);
        await pasarA(db, COMPA1);
        expect((await db.query("select estado from public.salidas where id = $1", [id])).rows).toEqual([{ estado: "cancelada" }]);
      });
    });
  });

  // ---------------------------------------------------------------
  describe("5. máximo 3 planes abiertos y sin cruces", () => {
    it("el cuarto plan abierto se rechaza", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await crearPlan({ desde: "08:00", hasta: "10:00" });
        await crearPlan({ desde: "11:00", hasta: "13:00" });
        await crearPlan({ desde: "14:00", hasta: "16:00" });
        await pasarA(db, CLIENTE);
        expect(await errorAlCrear({ dia: 5 })).toBe("23514");
      });
    });

    it("no se cruza con otro plan abierto suyo", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await crearPlan({ desde: "15:00", hasta: "19:00" });
        await pasarA(db, CLIENTE);
        expect(await errorAlCrear({ desde: "18:00", hasta: "20:00" })).toBe("23514");
      });
    });

    it("no se cruza con un plan aceptado suyo (que ya no cuenta como abierto)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ desde: "15:00", hasta: "19:00" });
        await aprobar(id);
        await aceptar(COMPA1, id);
        await elegir(id, COMPA1);
        await pasarA(db, CLIENTE);
        expect(await errorAlCrear({ desde: "16:00", hasta: "17:00" })).toBe("23514");
        // Uno que no se cruza sí se puede.
        await crearPlan({ desde: "20:00", hasta: "22:00" });
      });
    });

    describe("con pedidos simultáneos", () => {
      const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

      async function abrirComoCliente() {
        const c = new Client({ connectionString: URL_PRUEBAS });
        await c.connect();
        await c.query("begin");
        await c.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ role: "authenticated", sub: CLIENTE }),
        ]);
        await c.query("set local role authenticated");
        return c;
      }
      const crearEn = (c: Client, dia: number, desde: string, hasta: string) =>
        c.query("select public.crear_salida('concierto', null, 'Estadio Tahuichi', null, $1, $2, 'casual', null)", [
          horaBolivia(dia, desde),
          horaBolivia(dia, hasta),
        ]);

      async function dosALaVez(antes: () => Promise<void>, primero: [number, string, string], segundo: [number, string, string]) {
        await antes();
        const a = await abrirComoCliente();
        const b = await abrirComoCliente();
        try {
          await crearEn(a, ...primero); // queda sin confirmar
          let termino = false;
          const pedidoB = crearEn(b, ...segundo).then(
            () => ((termino = true), undefined),
            (e) => ((termino = true), e as { code?: string }),
          );
          await dormir(300);
          const esperoAlPrimero = !termino; // el segundo tiene que estar esperando
          await a.query("commit");
          const error = await pedidoB;
          await b.query("rollback");
          return { esperoAlPrimero, error };
        } finally {
          await a.end();
          await b.end();
          await db.query("delete from public.salidas where cliente_id = $1", [CLIENTE]);
        }
      }

      it("dos planes que se cruzan, mandados a la vez: entra uno solo", async () => {
        const r = await dosALaVez(async () => {}, [6, "15:00", "19:00"], [6, "16:00", "18:00"]);
        expect(r.esperoAlPrimero).toBe(true);
        expect(r.error?.code).toBe("23514");
      });

      it("con 2 abiertos, dos más mandados a la vez: entra uno solo (máximo 3)", async () => {
        const r = await dosALaVez(
          async () => {
            await db.query(
              `insert into public.salidas (cliente_id, cliente_nombre_pila, actividad, lugar, inicio, fin)
               select $1, 'Clienta', 'concierto', 'Estadio', now() + make_interval(days => d), now() + make_interval(days => d, hours => 2)
               from unnest(array[10, 11]) as d`,
              [CLIENTE],
            );
          },
          [6, "08:00", "10:00"],
          [7, "08:00", "10:00"],
        );
        expect(r.esperoAlPrimero).toBe(true);
        expect(r.error?.code).toBe("23514");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("6. palabras que se marcan para revisión", () => {
    it.each([
      ["Departamento de un amigo", "departamento"],
      ["Airbnb del centro", "airbnb"],
      ["Mi domicilio", "domicilio"],
      ["Cabaña en el Urubó", "cabana"],
      ["Quinta Las Palmeras", "quinta"],
      ["Hostal Central", "hostal"],
      ["Habitación del salón", "habitacion"],
      ["Condominio Las Lomas", "condominio"],
    ])("\"%s\" llega marcado (\"%s\"), sin rechazarse", async (lugar, palabra) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ lugar });
        await db.query("reset role");
        const { rows } = await db.query("select lugar_estado, lugar_marcado from public.salidas where id = $1", [id]);
        expect(rows[0]).toEqual({ lugar_estado: "pendiente", lugar_marcado: palabra });
        await db.query("set local role authenticated");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("7. al verificar, la foto es la que vio el admin", () => {
    it("si la foto cambió desde que el admin la abrió, no se verifica", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("reset role");
        await db.query("update public.perfiles set estado_verificacion = 'pendiente' where id = $1", [COMPA2]);
        await db.query("set local role authenticated");
        const vista = `${COMPA2}/rostro.jpg`; // la que el admin tenía en pantalla
        await pasarA(db, COMPA2);
        await db.query("update public.perfiles set foto_path = $1 || '/otra.jpg' where id = $1", [COMPA2]);
        await pasarA(db, ADMIN);
        expect(await codigoDeError(db, "select public.cambiar_verificacion($1, 'verificado', $2)", [COMPA2, vista])).toBe("TG003");
        expect(await codigoDeError(db, "select public.cambiar_verificacion($1, 'verificado')", [COMPA2])).toBe("TG003");
        await db.query("select public.cambiar_verificacion($1, 'verificado', $2)", [COMPA2, `${COMPA2}/otra.jpg`]);
        expect(await estadoDe(COMPA2)).toBe("verificado");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("8. nombre de Google con teléfono o enlace", () => {
    it.each([
      ["Ana Lopez 70012345", ""],
      ["tiendaana.com", ""],
      ["Ana @ana_ventas", ""],
      ["Ana López", "Ana López"],
    ])("\"%s\": la cuenta se crea igual, con nombre \"%s\"", async (nombreGoogle, esperado) => {
      const id = randomUUID();
      await db.query("begin");
      try {
        await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
          id,
          `${id}@ejemplo.test`,
          JSON.stringify({ full_name: nombreGoogle }),
        ]);
        const { rows } = await db.query("select nombre, rol, estado_verificacion from public.perfiles where id = $1", [id]);
        expect(rows[0]).toEqual({ nombre: esperado, rol: null, estado_verificacion: "pendiente" });
      } finally {
        await db.query("rollback");
      }
    });

    it("después la persona escribe su nombre, pero tampoco con teléfono", async () => {
      const id = randomUUID();
      await db.query("begin");
      try {
        await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
          id,
          `${id}@ejemplo.test`,
          JSON.stringify({ full_name: "Ana Lopez 70012345" }),
        ]);
        await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "authenticated", sub: id })]);
        await db.query("set local role authenticated");
        expect(await codigoDeError(db, "update public.perfiles set nombre = 'Ana 70012345' where id = $1", [id])).toBe("23514");
        const r = await db.query("update public.perfiles set nombre = 'Ana Lopez' where id = $1", [id]);
        expect(r.rowCount).toBe(1);
      } finally {
        await db.query("rollback");
      }
    });
  });

  // ---------------------------------------------------------------
  describe("9. horarios normales no se confunden con teléfonos", () => {
    it.each(["14.00 - 22.00", "8.30-12.30", "14-18 / 19-22", "Lunes a viernes 18.30 – 23.00"])(
      "acepta el horario \"%s\"",
      async (horario) => {
        await como(db, { rol: "authenticated", id: COMPA2 }, async () => {
          const r = await db.query("update public.perfiles set horario = $1 where id = $2", [horario, COMPA2]);
          expect(r.rowCount).toBe(1);
        });
      },
    );

    it.each(["700-12-345", "7 0 0 1 2 3 4 5", "70.01.23.45", "sábados 14-18, al 700-12-345"])(
      "rechaza el teléfono \"%s\"",
      async (horario) => {
        await como(db, { rol: "authenticated", id: COMPA2 }, async () => {
          expect(await codigoDeError(db, "update public.perfiles set horario = $1 where id = $2", [horario, COMPA2])).toBe(
            "23514",
          );
        });
      },
    );

    it("un lugar con horario se acepta, con teléfono no", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(await errorAlCrear({ detalle: "entrada 14.00 - 22.00, puerta 3" })).toBeUndefined();
        expect(await errorAlCrear({ dia: 4, detalle: "preguntá al 7 0 0 1 2 3 4 5" })).toBe("23514");
      });
    });
  });
});
