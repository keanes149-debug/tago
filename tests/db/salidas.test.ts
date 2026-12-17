import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  codigoDeError,
  como,
  horaBolivia,
  noLogra,
  noVe,
  pasarA,
  recrearBase,
  URL_PRUEBAS,
  urlSegura,
} from "./preparar";

// Datos inventados. Nunca personas reales.
const ADMIN = randomUUID();
const CLIENTE = randomUUID();
const CLIENTE2 = randomUUID();
const COMPA1 = randomUUID(); // concierto, 80 Bs/h
const COMPA2 = randomUUID(); // concierto, 100 Bs/h
const COMPA_CINE = randomUUID(); // solo cine
const NUEVO = randomUUID(); // cliente sin verificar
const NUEVO_COMPA = randomUUID(); // compañero de concierto sin verificar

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

type OpcionesPlan = {
  cliente?: string;
  actividad?: string;
  lugar?: string;
  detalle?: string | null;
  dia?: number;
  desde?: string;
  hasta?: string;
};

describe.skipIf(!hayBase)("planes (salidas) de la Fase 2", () => {
  let db: Client;

  /** Publica un plan como cliente. Devuelve su id. */
  async function crearPlan(o: OpcionesPlan = {}): Promise<string> {
    await pasarA(db, o.cliente ?? CLIENTE);
    const { rows } = await db.query("select public.crear_salida($1, null, $2, $3, $4, $5, 'casual', null) as id", [
      o.actividad ?? "concierto",
      o.lugar ?? "Estadio Tahuichi",
      o.detalle ?? null,
      horaBolivia(o.dia ?? 3, o.desde ?? "15:00"),
      horaBolivia(o.dia ?? 3, o.hasta ?? "19:00"),
    ]);
    return rows[0].id;
  }

  async function aprobarLugar(id: string) {
    await pasarA(db, ADMIN);
    await db.query("select public.revisar_lugar($1, true)", [id]);
  }

  async function responder(companero: string, id: string, respuesta = "aceptada") {
    await pasarA(db, companero);
    await db.query("select public.responder_salida($1, $2)", [id, respuesta]);
  }

  async function elegir(id: string, companero: string, cliente = CLIENTE) {
    await pasarA(db, cliente);
    await db.query("select public.elegir_companero($1, $2)", [id, companero]);
  }

  /** Consulta como superusuario (sin reglas), dentro de la misma transacción. */
  async function verComoSistema<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    await db.query("reset role");
    const { rows } = await db.query(sql, params);
    await db.query("set local role authenticated");
    return rows as T[];
  }

  beforeAll(async () => {
    await recrearBase();
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();

    const usuarios: [string, string][] = [
      [ADMIN, "Admin Inventado"],
      [CLIENTE, "Clienta Inventada Pérez"],
      [CLIENTE2, "Cliente Dos"],
      [COMPA1, "Compa Uno"],
      [COMPA2, "Compa Dos"],
      [COMPA_CINE, "Compa Cine"],
      [NUEVO, "Nuevo Sinverificar"],
      [NUEVO_COMPA, "Nuevo Compa"],
    ];
    for (const [id, nombre] of usuarios) {
      await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        id,
        `${id}@ejemplo.test`,
        JSON.stringify({ full_name: nombre }),
      ]);
    }
    // Preparación a mano: roles, perfiles y estados.
    await db.query("update public.perfiles set rol = 'admin', estado_verificacion = 'verificado' where id = $1", [
      ADMIN,
    ]);
    await db.query(
      `update public.perfiles set rol = 'cliente', estado_verificacion = 'verificado',
              foto_path = id::text || '/rostro.jpg', idiomas = '{es}', mayor_de_edad = true
        where id = any($1)`,
      [[CLIENTE, CLIENTE2]],
    );
    await db.query(
      `update public.perfiles set rol = 'companero', estado_verificacion = 'verificado',
              foto_path = id::text || '/rostro.jpg', idiomas = '{es}', mayor_de_edad = true,
              precio_hora_bs = case when id = $2 then 100 else 80 end, horario = 'Fines de semana'
        where id = any($1)`,
      [[COMPA1, COMPA2, COMPA_CINE], COMPA2],
    );
    await db.query("update public.perfiles set rol = 'cliente' where id = $1", [NUEVO]);
    await db.query("update public.perfiles set rol = 'companero', precio_hora_bs = 80 where id = $1", [NUEVO_COMPA]);
    await db.query(
      `insert into public.perfil_actividades (perfil_id, actividad) values
         ($1, 'concierto'), ($2, 'concierto'), ($3, 'cine'), ($4, 'concierto')`,
      [COMPA1, COMPA2, COMPA_CINE, NUEVO_COMPA],
    );
    await db.query(
      `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
       select id, '7' || lpad((row_number() over ())::text, 7, '0'), 'Contacto Inventado', '33000000'
       from public.perfiles where rol is not null and rol <> 'admin'`,
    );
    await db.query(
      `insert into storage.objects (bucket_id, name)
       select 'fotos-perfil', id::text || '/rostro.jpg' from public.perfiles where foto_path is not null`,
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
  // Criterio de "lista" de la Fase 2
  // ---------------------------------------------------------------
  describe("una cuenta sin verificar no puede pedir ni aceptar nada (ni llamando directo a la base)", () => {
    it("no puede publicar un plan", async () => {
      await como(db, { rol: "authenticated", id: NUEVO }, async () => {
        expect(
          await codigoDeError(db, "select public.crear_salida('concierto', null, 'Estadio', null, $1, $2, 'casual', null)", [
            horaBolivia(3, "15:00"),
            horaBolivia(3, "18:00"),
          ]),
        ).toBe("42501");
      });
    });

    it("no ve planes abiertos de su actividad ni puede aceptarlos", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await pasarA(db, NUEVO_COMPA);
        await noVe(db, "select * from public.salidas");
        expect(await codigoDeError(db, "select public.responder_salida($1, 'aceptada')", [id])).toBe("42501");
      });
    });

    it("no puede elegir compañero ni ver perfiles, respuestas o fotos de otros", async () => {
      await como(db, { rol: "authenticated", id: NUEVO }, async () => {
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [randomUUID(), COMPA1])).toBe(
          "42501",
        );
        const { rows } = await db.query("select id from public.perfiles");
        expect(rows).toEqual([{ id: NUEVO }]);
        await noVe(db, "select * from public.respuestas_salida");
        await noVe(db, "select * from public.cancelaciones");
        await noVe(db, "select * from storage.objects where name not like $1 || '/%'".replace("$1", `'${NUEVO}'`));
      });
    });

    it("nadie escribe en las tablas de planes sin pasar por las funciones", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await noLogra(
          db,
          `insert into public.salidas (cliente_id, cliente_nombre_pila, actividad, lugar, inicio, fin)
           values ($1, 'X', 'cine', 'Cine Center', now() + interval '2 days', now() + interval '2 days 2 hours')`,
          [CLIENTE],
        );
        const id = await crearPlan();
        await pasarA(db, CLIENTE);
        await noLogra(db, "update public.salidas set estado = 'aceptada' where id = $1", [id]);
        await noLogra(db, "update public.salidas set lugar_estado = 'aprobado' where id = $1", [id]);
        await noLogra(db, "delete from public.salidas where id = $1", [id]);
        await noLogra(
          db,
          "insert into public.respuestas_salida (salida_id, companero_id, respuesta, precio_hora_bs) values ($1, $2, 'aceptada', 1)",
          [id, COMPA1],
        );
        expect(
          await codigoDeError(db, "select public._cambiar_estado_salida($1, 'aceptada')", [id]),
        ).toBe("42501");
      });
    });

    it("una cuenta suspendida tampoco puede", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await db.query("select public.cambiar_verificacion($1, 'suspendido')", [CLIENTE2]);
        await pasarA(db, CLIENTE2);
        expect(
          await codigoDeError(db, "select public.crear_salida('concierto', null, 'Estadio', null, $1, $2, 'casual', null)", [
            horaBolivia(3, "15:00"),
            horaBolivia(3, "18:00"),
          ]),
        ).toBe("42501");
      });
    });
  });

  // ---------------------------------------------------------------
  // Ajuste 4: filtro de lugar
  // ---------------------------------------------------------------
  describe("filtro de lugar", () => {
    it.each([
      "Motel Las Palmas",
      "Hotel Los Tajibos",
      "HOTEL Cortez",
      "Alojamiento El Sol",
      "Depto de un amigo",
      "hoteles del centro",
    ])("rechaza al instante: %s", async (lugar) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await pasarA(db, CLIENTE);
        expect(
          await codigoDeError(db, "select public.crear_salida('concierto', null, $1, null, $2, $3, 'casual', null)", [
            lugar,
            horaBolivia(3, "15:00"),
            horaBolivia(3, "18:00"),
          ]),
        ).toBe("23514");
      });
    });

    it("también revisa el detalle del lugar", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(
          await codigoDeError(db, "select public.crear_salida('concierto', null, 'Zona norte', 'al lado del motel', $1, $2, 'casual', null)", [
            horaBolivia(3, "15:00"),
            horaBolivia(3, "18:00"),
          ]),
        ).toBe("23514");
      });
    });

    it.each([
      ["Casa de la Cultura", "casa"],
      ["Residencial Los Pinos", "residencial"],
    ])("no rechaza \"%s\": lo marca para que el admin lo revise", async (lugar, palabra) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ lugar });
        const filas = await verComoSistema("select lugar_estado, lugar_marcado from public.salidas where id = $1", [id]);
        expect(filas[0]).toEqual({ lugar_estado: "pendiente", lugar_marcado: palabra });
      });
    });

    it("un lugar común queda pendiente de aprobación, sin marca", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ lugar: "Estadio Tahuichi Aguilera" });
        const filas = await verComoSistema("select lugar_estado, lugar_marcado from public.salidas where id = $1", [id]);
        expect(filas[0]).toEqual({ lugar_estado: "pendiente", lugar_marcado: null });
      });
    });

    it("solo el admin aprueba o rechaza el lugar; si lo rechaza, el plan queda rechazado", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        expect(await codigoDeError(db, "select public.revisar_lugar($1, true)", [id])).toBe("42501");
        await pasarA(db, ADMIN);
        await db.query("select public.revisar_lugar($1, false)", [id]);
        const filas = await verComoSistema("select estado, lugar_estado from public.salidas where id = $1", [id]);
        expect(filas[0]).toEqual({ estado: "rechazada", lugar_estado: "rechazado" });
      });
    });
  });

  // ---------------------------------------------------------------
  // Horarios
  // ---------------------------------------------------------------
  describe("horarios permitidos", () => {
    it.each([
      ["un horario que ya pasó", -1, "15:00", "17:00"],
      ["antes de las 7:00", 3, "06:00", "09:00"],
      ["más de 8 horas", 3, "08:00", "16:30"],
      ["menos de 30 minutos", 3, "15:00", "15:20"],
      ["termina antes de empezar", 3, "18:00", "15:00"],
    ])("rechaza: %s", async (_motivo, dia, desde, hasta) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(
          await codigoDeError(db, "select public.crear_salida('concierto', null, 'Estadio', null, $1, $2, 'casual', null)", [
            horaBolivia(dia, desde),
            horaBolivia(dia, hasta),
          ]),
        ).toBe("23514");
      });
    });

    it("rechaza un plan que termina después de las 2:00", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(
          await codigoDeError(db, "select public.crear_salida('concierto', null, 'Estadio', null, $1, $2, 'casual', null)", [
            horaBolivia(3, "22:00"),
            horaBolivia(4, "02:30"),
          ]),
        ).toBe("23514");
      });
    });

    it("acepta de 7:00 en adelante y hasta las 2:00 del día siguiente", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await crearPlan({ desde: "07:00", hasta: "10:00" });
        await pasarA(db, CLIENTE);
        await db.query("select public.crear_salida('boda', null, 'Salón Los Jardines', null, $1, $2, 'casual', null)", [
          horaBolivia(3, "20:00"),
          horaBolivia(4, "02:00"),
        ]);
      });
    });
  });

  // ---------------------------------------------------------------
  // Quién ve qué
  // ---------------------------------------------------------------
  describe("quién ve qué", () => {
    it("un plan con el lugar sin aprobar no le llega a ningún compañero", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await crearPlan();
        await pasarA(db, COMPA1);
        await noVe(db, "select * from public.salidas");
      });
    });

    it("con el lugar aprobado, le llega solo a compañeros verificados de esa actividad", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        for (const companero of [COMPA1, COMPA2]) {
          await pasarA(db, companero);
          const { rows } = await db.query("select id, cliente_nombre_pila from public.salidas");
          expect(rows).toEqual([{ id, cliente_nombre_pila: "Clienta" }]);
        }
        await pasarA(db, COMPA_CINE);
        await noVe(db, "select * from public.salidas");
        await pasarA(db, CLIENTE2);
        await noVe(db, "select * from public.salidas");
      });
    });

    it("antes de que lo elijan, el compañero no ve el perfil ni la foto del cliente", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await pasarA(db, COMPA1);
        const { rows } = await db.query("select id from public.perfiles");
        expect(rows).toEqual([{ id: COMPA1 }]);
        const fotos = await db.query("select name from storage.objects");
        expect(fotos.rows).toEqual([{ name: `${COMPA1}/rostro.jpg` }]);
      });
    });

    it("el cliente ve perfil y foto solo de quienes aceptaron (no de quien rechazó)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id, "aceptada");
        await responder(COMPA2, id, "rechazada");
        await pasarA(db, CLIENTE);
        const personas = await db.query("select id from public.ver_personas($1)", [[COMPA1, COMPA2]]);
        expect(personas.rows).toEqual([{ id: COMPA1 }]);
        const respuestas = await db.query("select companero_id, respuesta, precio_hora_bs from public.respuestas_salida");
        // Desde el mensaje 2 la respuesta ya no lleva precio (la tarifa es fija).
        expect(respuestas.rows).toEqual([{ companero_id: COMPA1, respuesta: "aceptada", precio_hora_bs: null }]);
        const fotos = await db.query("select name from storage.objects order by name");
        expect(fotos.rows.map((r) => r.name).sort()).toEqual(
          [`${CLIENTE}/rostro.jpg`, `${COMPA1}/rostro.jpg`].sort(),
        );
      });
    });

    it("con el plan aceptado: se ven los perfiles, pero ninguno ve el celular del otro, y el admin recibe un aviso", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await elegir(id, COMPA1);

        await pasarA(db, COMPA1);
        const personas = await db.query("select id, nombre_pila from public.ver_personas($1)", [[CLIENTE]]);
        expect(personas.rows).toEqual([{ id: CLIENTE, nombre_pila: "Clienta" }]);
        const privados = await db.query("select perfil_id from public.datos_privados");
        expect(privados.rows).toEqual([{ perfil_id: COMPA1 }]);

        await pasarA(db, CLIENTE);
        const privadosCliente = await db.query("select perfil_id from public.datos_privados");
        expect(privadosCliente.rows).toEqual([{ perfil_id: CLIENTE }]);

        const avisos = await verComoSistema("select tipo, salida_id from public.avisos_admin order by tipo::text");
        expect(avisos).toEqual([
          { tipo: "lugar_por_revisar", salida_id: id },
          { tipo: "plan_aceptado", salida_id: id },
        ]);
      });
    });

    it("el monto es la tarifa fija y no cambia al elegir (no cobra nada)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ desde: "15:00", hasta: "19:30" });
        await aprobarLugar(id);
        await responder(COMPA2, id);
        await elegir(id, COMPA2);
        const filas = await verComoSistema(
          "select estado, companero_id, precio_hora_bs, monto_bs from public.salidas where id = $1",
          [id],
        );
        // 4 horas y media: 130 + 2 horas extra de 35 = 200. Sin precio por hora.
        expect(filas[0]).toEqual({ estado: "aceptada", companero_id: COMPA2, precio_hora_bs: null, monto_bs: 200 });
      });
    });
  });

  // ---------------------------------------------------------------
  // Ajuste 6: al elegir, la base revisa de nuevo
  // ---------------------------------------------------------------
  describe("al elegir un compañero", () => {
    it("si lo eligen, se retiran sus aceptaciones que se cruzan (las que no se cruzan quedan)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const a = await crearPlan({ desde: "15:00", hasta: "19:00" });
        const cruzado = await crearPlan({ cliente: CLIENTE2, desde: "18:00", hasta: "21:00" });
        const otroDia = await crearPlan({ cliente: CLIENTE2, dia: 4 });
        for (const id of [a, cruzado, otroDia]) {
          await aprobarLugar(id);
          await responder(COMPA1, id);
        }
        await elegir(a, COMPA1);
        const filas = await verComoSistema<{ salida_id: string; respuesta: string }>(
          "select salida_id, respuesta from public.respuestas_salida where companero_id = $1",
          [COMPA1],
        );
        const por = Object.fromEntries(filas.map((f) => [f.salida_id, f.respuesta]));
        expect(por).toEqual({ [a]: "aceptada", [cruzado]: "retirada", [otroDia]: "aceptada" });

        // Y el otro cliente ya no puede elegirlo para el plan que se cruza.
        await pasarA(db, CLIENTE2);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [cruzado, COMPA1])).toBe("TG002");
      });
    });

    it("revisa que siga libre aunque su aceptación siga en pie", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const a = await crearPlan({ desde: "15:00", hasta: "19:00" });
        const b = await crearPlan({ cliente: CLIENTE2, desde: "16:00", hasta: "18:00" });
        for (const id of [a, b]) {
          await aprobarLugar(id);
          await responder(COMPA1, id);
        }
        await elegir(a, COMPA1);
        // Forzamos su aceptación de b como si no se hubiera retirado.
        await verComoSistema("update public.respuestas_salida set respuesta = 'aceptada' where salida_id = $1", [b]);
        await pasarA(db, CLIENTE2);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [b, COMPA1])).toBe("TG002");
      });
    });

    it("revisa que siga verificado", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const a = await crearPlan();
        await aprobarLugar(a);
        await responder(COMPA1, a);
        // Lo pasamos a pendiente y forzamos que su aceptación siga en pie.
        await verComoSistema("update public.perfiles set estado_verificacion = 'pendiente' where id = $1", [COMPA1]);
        await verComoSistema("update public.respuestas_salida set respuesta = 'aceptada' where salida_id = $1", [a]);
        await pasarA(db, CLIENTE);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [a, COMPA1])).toBe("TG002");
      });
    });

    it("un compañero con un plan aceptado no puede aceptar otro que se cruza", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const a = await crearPlan({ desde: "15:00", hasta: "19:00" });
        await aprobarLugar(a);
        await responder(COMPA1, a);
        await elegir(a, COMPA1);
        const b = await crearPlan({ cliente: CLIENTE2, desde: "18:30", hasta: "20:00" });
        await aprobarLugar(b);
        await pasarA(db, COMPA1);
        expect(await codigoDeError(db, "select public.responder_salida($1, 'aceptada')", [b])).toBe("TG002");
      });
    });

    it("solo se puede elegir a alguien que aceptó", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const a = await crearPlan();
        await aprobarLugar(a);
        await responder(COMPA2, a, "rechazada");
        await pasarA(db, CLIENTE);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [a, COMPA2])).toBe("TG002");
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [a, COMPA1])).toBe("TG002");
      });
    });

    it("solo el dueño del plan elige", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const a = await crearPlan();
        await aprobarLugar(a);
        await responder(COMPA1, a);
        await pasarA(db, CLIENTE2);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [a, COMPA1])).toBe("42501");
      });
    });
  });

  // ---------------------------------------------------------------
  // Ajuste 3: al suspender o volver a pendiente
  // ---------------------------------------------------------------
  describe("si una cuenta deja de estar verificada", () => {
    it("al suspender a un compañero: se cancela su plan aceptado futuro y se retiran sus aceptaciones", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const aceptado = await crearPlan({ desde: "10:00", hasta: "12:00" });
        const abierto = await crearPlan({ cliente: CLIENTE2, dia: 5 });
        for (const id of [aceptado, abierto]) {
          await aprobarLugar(id);
          await responder(COMPA1, id);
        }
        await elegir(aceptado, COMPA1);

        await pasarA(db, ADMIN);
        await db.query("select public.cambiar_verificacion($1, 'suspendido')", [COMPA1]);

        const salidas = await verComoSistema<{ id: string; estado: string }>(
          "select id, estado from public.salidas where id = any($1)",
          [[aceptado, abierto]],
        );
        expect(Object.fromEntries(salidas.map((s) => [s.id, s.estado]))).toEqual({
          [aceptado]: "cancelada",
          [abierto]: "solicitada",
        });
        const respuestas = await verComoSistema(
          "select respuesta from public.respuestas_salida where salida_id = $1 and companero_id = $2",
          [abierto, COMPA1],
        );
        expect(respuestas[0]).toEqual({ respuesta: "retirada" });
      });
    });

    it("el cliente ve \"cancelada\", sin el motivo; el admin sí ve el motivo", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await elegir(id, COMPA1);
        await pasarA(db, ADMIN);
        await db.query("select public.cambiar_verificacion($1, 'suspendido')", [COMPA1]);

        await pasarA(db, CLIENTE);
        const { rows } = await db.query("select estado from public.salidas where id = $1", [id]);
        expect(rows[0].estado).toBe("cancelada");
        await noVe(db, "select * from public.cancelaciones");

        await pasarA(db, ADMIN);
        const motivo = await db.query("select motivo from public.cancelaciones where salida_id = $1", [id]);
        expect(motivo.rows[0].motivo).toBe("cuenta");
      });
    });

    it("al suspender a un cliente: se cancelan sus planes futuros abiertos y aceptados", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const abierto = await crearPlan({ dia: 4 });
        const aceptado = await crearPlan();
        await aprobarLugar(aceptado);
        await responder(COMPA1, aceptado);
        await elegir(aceptado, COMPA1);
        await pasarA(db, ADMIN);
        await db.query("select public.cambiar_verificacion($1, 'suspendido')", [CLIENTE]);
        const filas = await verComoSistema<{ estado: string }>(
          "select estado from public.salidas where id = any($1)",
          [[abierto, aceptado]],
        );
        expect(filas.map((f) => f.estado)).toEqual(["cancelada", "cancelada"]);
      });
    });

    it("si un compañero cambia su foto y vuelve a pendiente, pasa lo mismo", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await elegir(id, COMPA1);
        await pasarA(db, COMPA1);
        await db.query("update public.perfiles set foto_path = id::text || '/nueva.jpg' where id = $1", [COMPA1]);
        const filas = await verComoSistema("select estado from public.salidas where id = $1", [id]);
        expect(filas[0]).toEqual({ estado: "cancelada" });
      });
    });
  });

  // ---------------------------------------------------------------
  // La función única de estados
  // ---------------------------------------------------------------
  describe("cambios de estado", () => {
    it("rechaza saltos no permitidos", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await elegir(id, COMPA1);
        await db.query("reset role");
        for (const nuevo of ["solicitada", "aceptada", "rechazada"]) {
          expect(await codigoDeError(db, "select public._cambiar_estado_salida($1, $2)", [id, nuevo])).toBe("TG001");
        }
        await db.query("select public._cambiar_estado_salida($1, 'cancelada', 'admin')", [id]);
        for (const nuevo of ["solicitada", "aceptada", "rechazada", "cancelada"]) {
          expect(await codigoDeError(db, "select public._cambiar_estado_salida($1, $2)", [id, nuevo])).toBe("TG001");
        }
        await db.query("set local role authenticated");
      });
    });

    it("un plan rechazado no se puede cancelar ni aceptar", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await pasarA(db, ADMIN);
        await db.query("select public.revisar_lugar($1, false)", [id]);
        await pasarA(db, CLIENTE);
        expect(await codigoDeError(db, "select public.cancelar_salida($1)", [id])).toBe("TG001");
        await pasarA(db, COMPA1);
        expect(await codigoDeError(db, "select public.responder_salida($1, 'aceptada')", [id])).toBe("TG002");
      });
    });

    it("el compañero puede retirar su aceptación antes de que lo elijan", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await responder(COMPA1, id, "retirada");
        await pasarA(db, CLIENTE);
        await noVe(db, "select * from public.respuestas_salida");
      });
    });

    it("cancelan el cliente o el compañero elegido, sin castigo; otros no", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobarLugar(id);
        await responder(COMPA1, id);
        await responder(COMPA2, id);
        await elegir(id, COMPA1);
        await pasarA(db, COMPA2);
        expect(await codigoDeError(db, "select public.cancelar_salida($1)", [id])).toBe("42501");
        await pasarA(db, CLIENTE2);
        expect(await codigoDeError(db, "select public.cancelar_salida($1)", [id])).toBe("42501");
        await pasarA(db, COMPA1);
        await db.query("select public.cancelar_salida($1)", [id]);
        const motivo = await verComoSistema("select motivo from public.cancelaciones where salida_id = $1", [id]);
        expect(motivo[0]).toEqual({ motivo: "companero" });
        // Sigue verificado: cancelar no tiene castigo.
        const estado = await verComoSistema("select estado_verificacion from public.perfiles where id = $1", [COMPA1]);
        expect(estado[0]).toEqual({ estado_verificacion: "verificado" });
      });
    });
  });

  // ---------------------------------------------------------------
  // Ajuste 5: planes vencidos
  // ---------------------------------------------------------------
  describe("planes vencidos", () => {
    it("un plan sin compañero elegido que llegó a su hora pasa a cancelada, motivo vencido", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const [vencido] = await verComoSistema<{ id: string }>(
          `insert into public.salidas (cliente_id, cliente_nombre_pila, actividad, lugar, lugar_estado, inicio, fin)
           values ($1, 'Clienta', 'cine', 'Cine Center', 'aprobado', now() - interval '1 hour', now() + interval '1 hour')
           returning id`,
          [CLIENTE],
        );
        const futuro = await crearPlan();
        const { rows } = await db.query("select public.vencer_salidas() as n");
        expect(rows[0].n).toBe(1);
        const filas = await verComoSistema<{ id: string; estado: string }>(
          "select id, estado from public.salidas where id = any($1)",
          [[vencido.id, futuro]],
        );
        expect(Object.fromEntries(filas.map((f) => [f.id, f.estado]))).toEqual({
          [vencido.id]: "cancelada",
          [futuro]: "solicitada",
        });
        const motivo = await verComoSistema("select motivo from public.cancelaciones where salida_id = $1", [
          vencido.id,
        ]);
        expect(motivo[0]).toEqual({ motivo: "vencido" });
      });
    });
  });
});
