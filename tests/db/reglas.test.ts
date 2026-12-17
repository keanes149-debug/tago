// Pruebas del mensaje 2 (reglas del negocio), llamando directo a la base.
// Datos inventados, nunca personas reales.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { reglas } from "@/config/reglas";
import { calcularTarifa } from "@/lib/tarifa";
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

const ADMIN = randomUUID();
const CLIENTE = randomUUID();
const COMPA = randomUUID();
const SIN_PERMISOS = randomUUID(); // cliente verificado que no aceptó los permisos
const COMPA_SIN_PERMISOS = randomUUID();
const NUEVO = randomUUID(); // sin verificar

const hayBase = Boolean(URL_PRUEBAS && urlSegura(URL_PRUEBAS));

// Una "hora actual" fija para probar los límites exactos de horario.
const HOY = "2030-06-10"; // un lunes cualquiera
const momento = (hora: string, dia = HOY) => `${dia}T${hora}-04:00`;
const MANANA = "2030-06-11";

describe.skipIf(!hayBase)("reglas del mensaje 2", () => {
  let db: Client;

  type Plan = {
    cliente?: string;
    lugarAprobado?: string | null;
    lugar?: string;
    detalle?: string | null;
    dia?: number;
    desde?: string;
    hasta?: string;
    vestimenta?: string | null;
    otro?: string | null;
  };
  const SQL_CREAR = "select public.crear_salida('concierto', $1, $2, $3, $4, $5, $6::public.vestimenta_evento, $7) as id";
  const params = (o: Plan) => [
    o.lugarAprobado ?? null,
    o.lugar ?? "Estadio Tahuichi",
    o.detalle ?? null,
    horaBolivia(o.dia ?? 3, o.desde ?? "15:00"),
    horaBolivia(o.dia ?? 3, o.hasta ?? "19:00"),
    o.vestimenta === undefined ? "casual" : o.vestimenta,
    o.otro ?? null,
  ];
  async function crearPlan(o: Plan = {}) {
    await pasarA(db, o.cliente ?? CLIENTE);
    const { rows } = await db.query(SQL_CREAR, params(o));
    return rows[0].id as string;
  }
  const errorAlCrear = (o: Plan = {}) => codigoDeError(db, SQL_CREAR, params(o));
  async function sistema<T = Record<string, unknown>>(sql: string, p: unknown[] = []) {
    await db.query("reset role");
    const { rows } = await db.query(sql, p);
    await db.query("set local role authenticated");
    return rows as T[];
  }
  async function aprobar(id: string) {
    await pasarA(db, ADMIN);
    await db.query("select public.revisar_lugar($1, true)", [id]);
  }

  beforeAll(async () => {
    await recrearBase();
    db = new Client({ connectionString: URL_PRUEBAS });
    await db.connect();
    for (const [id, nombre] of [
      [ADMIN, "Admin Inventado"],
      [CLIENTE, "Clienta Inventada"],
      [COMPA, "Compa Inventado"],
      [SIN_PERMISOS, "Sinpermisos Inventada"],
      [COMPA_SIN_PERMISOS, "Compasin Inventado"],
      [NUEVO, "Nuevo Inventado"],
    ]) {
      await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        id,
        `${id}@ejemplo.test`,
        JSON.stringify({ full_name: nombre }),
      ]);
    }
    await db.query("update public.perfiles set rol = 'admin', estado_verificacion = 'verificado' where id = $1", [ADMIN]);
    await db.query(
      `update public.perfiles set rol = 'cliente', estado_verificacion = 'verificado', foto_path = id::text || '/r.jpg',
              idiomas = '{es}', mayor_de_edad = true where id = any($1)`,
      [[CLIENTE, SIN_PERMISOS]],
    );
    await db.query(
      `update public.perfiles set rol = 'companero', estado_verificacion = 'verificado', foto_path = id::text || '/r.jpg',
              idiomas = '{es}', mayor_de_edad = true, horario = 'Fines de semana' where id = any($1)`,
      [[COMPA, COMPA_SIN_PERMISOS]],
    );
    await db.query(
      `update public.perfiles set rol = 'cliente', foto_path = id::text || '/r.jpg', idiomas = '{es}', mayor_de_edad = true
        where id = $1`,
      [NUEVO],
    );
    await db.query("insert into public.perfil_actividades values ($1, 'concierto'), ($2, 'concierto')", [
      COMPA,
      COMPA_SIN_PERMISOS,
    ]);
    await db.query(
      `insert into public.datos_privados (perfil_id, celular, emergencia_nombre, emergencia_celular)
       select id, '7' || lpad((row_number() over ())::text, 7, '0'), 'Contacto Inventado', '33000000'
       from public.perfiles where rol <> 'admin'`,
    );
    // Solo algunos aceptaron los tres permisos.
    await db.query(
      "update public.perfiles set acepto_reglas_en = now(), acepto_datos_en = now(), acepto_ubicacion_en = now() where id = any($1)",
      [[ADMIN, CLIENTE, COMPA, NUEVO]],
    );
  });

  afterAll(async () => {
    await db?.end();
  });

  // ---------------------------------------------------------------
  describe("1. precio fijo", () => {
    const CASOS: [string, number, number][] = [
      ["30 minutos", 30, 130],
      ["1 hora", 60, 130],
      ["3 horas justas", 180, 130],
      ["3 horas y un minuto", 181, 165],
      ["3 horas y media", 210, 165],
      ["4 horas", 240, 165],
      ["4 horas y un minuto", 241, 200],
      ["6 horas", 360, 235],
      ["8 horas", 480, 305],
    ];

    it.each(CASOS)("%s: la app y la base dan Bs %s… (esperado %i)", async (_nombre, minutos, esperado) => {
      const { rows } = await db.query(
        "select public.calcular_tarifa(now(), now() + make_interval(mins => $1)) as bs",
        [minutos],
      );
      expect(rows[0].bs).toBe(esperado);
      expect(calcularTarifa(minutos)).toBe(esperado);
    });

    it("la configuración de la base es la misma que la de la app", async () => {
      const { rows } = await db.query(
        `select tarifa_base_bs, horas_incluidas, hora_extra_bs, comision_bs,
                to_char(atencion_desde, 'HH24:MI') as desde, to_char(atencion_hasta, 'HH24:MI') as hasta,
                (extract(epoch from anticipacion_minima) / 3600)::int as anticipacion,
                (extract(epoch from ventana_atencion) / 3600)::int as ventana,
                (extract(epoch from cierre_antes_del_inicio) / 60)::int as cierre
           from public.configuracion`,
      );
      expect(rows[0]).toEqual({
        tarifa_base_bs: reglas.tarifa.baseBs,
        horas_incluidas: reglas.tarifa.horasIncluidas,
        hora_extra_bs: reglas.tarifa.horaExtraBs,
        comision_bs: reglas.comisionBs,
        desde: reglas.atencion.desde,
        hasta: reglas.atencion.hasta,
        anticipacion: reglas.anticipacionMinimaHoras,
        ventana: reglas.ventanaAtencionHoras,
        cierre: reglas.cierreAntesDelInicioMinutos,
      });
    });

    it("el monto y la comisión se guardan al publicar y no cambian aunque cambie la tarifa", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ desde: "15:00", hasta: "18:00" });
        let [p] = await sistema("select monto_bs, comision_bs from public.salidas where id = $1", [id]);
        expect(p).toEqual({ monto_bs: 130, comision_bs: 0 });

        // Cambia la tarifa y la comisión después de publicar.
        await sistema("update public.configuracion set tarifa_base_bs = 200, comision_bs = 25");
        await aprobar(id);
        await pasarA(db, COMPA);
        await db.query("select public.responder_salida($1, 'aceptada')", [id]);
        await pasarA(db, CLIENTE);
        await db.query("select public.elegir_companero($1, $2)", [id, COMPA]);
        [p] = await sistema("select monto_bs, comision_bs from public.salidas where id = $1", [id]);
        expect(p).toEqual({ monto_bs: 130, comision_bs: 0 });

        // Un plan nuevo ya usa la tarifa y la comisión nuevas.
        const otro = await crearPlan({ dia: 4, desde: "15:00", hasta: "18:00" });
        [p] = await sistema("select monto_bs, comision_bs from public.salidas where id = $1", [otro]);
        expect(p).toEqual({ monto_bs: 200, comision_bs: 25 });
      });
    });

    it("nadie puede cambiar el monto ni la configuración llamando directo a la base", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await noLogra(db, "update public.salidas set monto_bs = 1 where id = $1", [id]);
        await noLogra(db, "update public.configuracion set tarifa_base_bs = 1");
        await pasarA(db, ADMIN);
        await noLogra(db, "update public.configuracion set comision_bs = 99");
      });
    });

    it("la respuesta del compañero ya no lleva precio, ni se pide para verificar", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await pasarA(db, COMPA);
        await db.query("select public.responder_salida($1, 'aceptada')", [id]);
        const [r] = await sistema("select precio_hora_bs from public.respuestas_salida where salida_id = $1", [id]);
        expect(r).toEqual({ precio_hora_bs: null });
        const [perfil] = await sistema("select precio_hora_bs from public.perfiles where id = $1", [COMPA]);
        expect(perfil).toEqual({ precio_hora_bs: null }); // y aun así está verificado
      });
    });
  });

  // ---------------------------------------------------------------
  describe("3. anticipación y horario de atención", () => {
    // validar_horario es interna (nadie la llama desde la app): se prueba como sistema.
    const validar = async (inicio: string, fin: string, ahora: string) => {
      await db.query("begin");
      try {
        return await codigoDeError(db, "select public.validar_horario($1, $2, $3)", [inicio, fin, ahora]);
      } finally {
        await db.query("rollback");
      }
    };

    it("2 horas justas se puede; un minuto menos, no", async () => {
      expect(await validar(momento("12:00:00"), momento("14:00:00"), momento("10:00:00"))).toBeUndefined();
      expect(await validar(momento("12:00:00"), momento("14:00:00"), momento("10:00:01"))).toBe("23514");
      expect(await validar(momento("11:59:00"), momento("14:00:00"), momento("10:00:00"))).toBe("23514");
    });

    it("si empieza en menos de 12 horas: a las 8:00 en punto se puede, un segundo antes no", async () => {
      expect(await validar(momento("10:00:00"), momento("12:00:00"), momento("07:59:59"))).toBe("23514");
      expect(await validar(momento("10:00:00"), momento("12:00:00"), momento("08:00:00"))).toBeUndefined();
    });

    it("si empieza en menos de 12 horas: a las 21:59:59 se puede, a las 22:00 en punto ya no", async () => {
      expect(await validar(momento("08:00:00", MANANA), momento("10:00:00", MANANA), momento("21:59:59"))).toBeUndefined();
      expect(await validar(momento("08:00:00", MANANA), momento("10:00:00", MANANA), momento("22:00:00"))).toBe("23514");
    });

    it("el mensaje fuera de horario es el acordado", async () => {
      await db.query("begin");
      try {
        await db.query("select public.validar_horario($1, $2, $3)", [
          momento("08:00:00", MANANA),
          momento("10:00:00", MANANA),
          momento("23:30:00"),
        ]);
        throw new Error("tenía que fallar");
      } catch (e) {
        expect((e as Error).message).toBe("Ahora no hay nadie del equipo. Atendemos de 8:00 a 22:00.");
      } finally {
        await db.query("rollback");
      }
    });

    it("a 12 horas o más, se puede publicar fuera del horario de atención", async () => {
      // 23:30 -> 11:30 del día siguiente: 12 horas justas.
      expect(await validar(momento("11:30:00", MANANA), momento("13:00:00", MANANA), momento("23:30:00"))).toBeUndefined();
      expect(await validar(momento("11:29:00", MANANA), momento("13:00:00", MANANA), momento("23:30:00"))).toBe("23514");
    });

    it("siguen igual: desde las 7:00, máximo 8 horas y hasta las 2:00", async () => {
      const ahora = momento("09:00:00");
      expect(await validar(momento("06:59:00", MANANA), momento("09:00:00", MANANA), ahora)).toBe("23514");
      expect(await validar(momento("10:00:00", MANANA), momento("18:01:00", MANANA), ahora)).toBe("23514");
      expect(await validar(momento("20:00:00", MANANA), "2030-06-12T02:01:00-04:00", ahora)).toBe("23514");
      expect(await validar(momento("20:00:00", MANANA), "2030-06-12T02:00:00-04:00", ahora)).toBeUndefined();
    });

    it("nadie puede llamar directo a la validación con otra hora", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(
          await codigoDeError(db, "select public.validar_horario(now(), now(), now())"),
        ).toBe("42501");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("3. una hora antes del inicio", () => {
    async function planAbierto(minutosHastaInicio: number) {
      const [p] = await sistema<{ id: string }>(
        `insert into public.salidas (cliente_id, cliente_nombre_pila, actividad, lugar, lugar_estado, inicio, fin, vestimenta, monto_bs)
         values ($1, 'Clienta', 'concierto', 'Estadio', 'aprobado', now() + make_interval(mins => $2),
                 now() + make_interval(mins => $2 + 120), 'casual', 130)
         returning id`,
        [CLIENTE, minutosHastaInicio],
      );
      return p.id;
    }

    it("a una hora justa del inicio, sin compañero elegido, se cancela solo como vencido", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const justo = await planAbierto(60);
        const unoMas = await planAbierto(61);
        await db.query("select public.vencer_salidas()");
        const filas = await sistema<{ id: string; estado: string; vencida: boolean }>(
          "select id, estado, vencida from public.salidas where id = any($1)",
          [[justo, unoMas]],
        );
        const por = Object.fromEntries(filas.map((f) => [f.id, [f.estado, f.vencida]]));
        expect(por).toEqual({ [justo]: ["cancelada", true], [unoMas]: ["solicitada", false] });
        const [m] = await sistema("select motivo from public.cancelaciones where salida_id = $1", [justo]);
        expect(m).toEqual({ motivo: "vencido" });
        // El cliente ve que venció (para mostrar "No conseguimos compañero esta vez.").
        await pasarA(db, CLIENTE);
        const visto = await db.query("select vencida from public.salidas where id = $1", [justo]);
        expect(visto.rows).toEqual([{ vencida: true }]);
      });
    });

    it("con una hora justa no se puede aceptar; con un minuto más, sí", async () => {
      await como(db, { rol: "authenticated", id: COMPA }, async () => {
        const justo = await planAbierto(60);
        const unoMas = await planAbierto(61);
        await pasarA(db, COMPA);
        expect(await codigoDeError(db, "select public.responder_salida($1, 'aceptada')", [justo])).toBe("TG002");
        expect(await codigoDeError(db, "select public.responder_salida($1, 'aceptada')", [unoMas])).toBeUndefined();
      });
    });

    it("con una hora justa no se puede elegir compañero", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await planAbierto(61);
        await pasarA(db, COMPA);
        await db.query("select public.responder_salida($1, 'aceptada')", [id]);
        // Ahora falta exactamente una hora.
        await sistema("update public.salidas set inicio = now() + interval '1 hour', fin = now() + interval '3 hours' where id = $1", [id]);
        await pasarA(db, CLIENTE);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [id, COMPA])).toBe("TG002");
      });
    });

    it("un plan ya acordado no vence", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await planAbierto(90);
        await pasarA(db, COMPA);
        await db.query("select public.responder_salida($1, 'aceptada')", [id]);
        await pasarA(db, CLIENTE);
        await db.query("select public.elegir_companero($1, $2)", [id, COMPA]);
        await sistema("update public.salidas set inicio = now() + interval '30 minutes' where id = $1", [id]);
        await db.query("select public.vencer_salidas()");
        const [p] = await sistema("select estado from public.salidas where id = $1", [id]);
        expect(p).toEqual({ estado: "aceptada" });
      });
    });
  });

  // ---------------------------------------------------------------
  describe("4. lugares ya aprobados", () => {
    async function lugar(nombre: string, activo = true) {
      const [l] = await sistema<{ id: string }>(
        "insert into public.lugares_aprobados (nombre, direccion, activo) values ($1, 'Av. Inventada 123', $2) returning id",
        [nombre, activo],
      );
      return l.id;
    }

    it("solo el admin agrega o cambia lugares", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await noLogra(db, "insert into public.lugares_aprobados (nombre) values ('Mi lugar')");
        const id = await lugar("Estadio Tahuichi");
        await pasarA(db, CLIENTE);
        await noLogra(db, "update public.lugares_aprobados set activo = false where id = $1", [id]);
        await pasarA(db, ADMIN);
        await db.query("insert into public.lugares_aprobados (nombre) values ('Cine Center')");
        const r = await db.query("update public.lugares_aprobados set activo = false where id = $1", [id]);
        expect(r.rowCount).toBe(1);
      });
    });

    it("los ven las cuentas verificadas (solo los activos); las no verificadas, ninguno", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await lugar("Activo Inventado");
        await lugar("Inactivo Inventado", false);
        await pasarA(db, CLIENTE);
        const { rows } = await db.query("select nombre from public.lugares_aprobados");
        expect(rows).toEqual([{ nombre: "Activo Inventado" }]);
        await pasarA(db, NUEVO);
        await noVe(db, "select * from public.lugares_aprobados");
      });
    });

    it("elegir uno de la lista deja el lugar aprobado al instante, con el nombre y la dirección de la lista", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const l = await lugar("Estadio Tahuichi");
        const id = await crearPlan({ lugarAprobado: l, lugar: "Otro texto que manda el navegador", detalle: "ignorado" });
        const [p] = await sistema("select lugar, lugar_detalle, lugar_estado, lugar_aprobado_id from public.salidas where id = $1", [id]);
        expect(p).toEqual({ lugar: "Estadio Tahuichi", lugar_detalle: "Av. Inventada 123", lugar_estado: "aprobado", lugar_aprobado_id: l });
        const avisos = await sistema("select tipo from public.avisos_admin where salida_id = $1", [id]);
        expect(avisos).toEqual([]);
      });
    });

    it("escribir a mano el mismo nombre no cuenta: lo revisa el admin", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await lugar("Estadio Tahuichi");
        const id = await crearPlan({ lugar: "Estadio Tahuichi" });
        const [p] = await sistema("select lugar_estado from public.salidas where id = $1", [id]);
        expect(p).toEqual({ lugar_estado: "pendiente" });
      });
    });

    it("un lugar desactivado ya no se puede elegir", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const l = await lugar("Viejo Inventado", false);
        expect(await errorAlCrear({ lugarAprobado: l })).toBe("23514");
      });
    });

    it("si el detalle dice \"quinta\", va a revisión aunque el lugar sea de la lista", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const l = await lugar("Salón Inventado");
        const id = await crearPlan({ lugarAprobado: l, otro: "después vamos a la quinta de unos amigos" });
        const [p] = await sistema("select lugar_estado, lugar_marcado from public.salidas where id = $1", [id]);
        expect(p).toEqual({ lugar_estado: "pendiente", lugar_marcado: "quinta" });
      });
    });
  });

  // ---------------------------------------------------------------
  describe("5. vestimenta y otro detalle", () => {
    it("la vestimenta es obligatoria y de la lista cerrada", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(await errorAlCrear({ vestimenta: null })).toBe("23514");
        expect(await errorAlCrear({ vestimenta: "disfraz" })).toBe("22P02");
        for (const v of ["casual", "elegante_sport", "formal", "de_gala"]) {
          const id = await crearPlan({ vestimenta: v });
          await db.query("select public.cancelar_salida($1)", [id]); // para no llegar al límite de 3 abiertos
        }
      });
    });

    it.each([
      ["más de 240 letras", "a".repeat(241)],
      ["un teléfono", "llamame al 7 0 0 1 2 3 4 5"],
      ["un enlace", "mirá www.algo.bo"],
      ["un hotel", "la fiesta sigue en el hotel"],
      ["un depto", "nos juntamos en un depto"],
    ])("el detalle no acepta %s", async (_caso, otro) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        expect(await errorAlCrear({ otro })).toBe("23514");
      });
    });

    it("240 letras justas, sí", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        await crearPlan({ otro: "a".repeat(240) });
      });
    });

    it("el compañero ve la vestimenta y el detalle antes de aceptar", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ vestimenta: "formal", otro: "Es la boda de mi prima" });
        await aprobar(id);
        await pasarA(db, COMPA);
        const { rows } = await db.query("select vestimenta, otro_detalle from public.salidas where id = $1", [id]);
        expect(rows).toEqual([{ vestimenta: "formal", otro_detalle: "Es la boda de mi prima" }]);
      });
    });
  });

  // ---------------------------------------------------------------
  describe("6. permisos", () => {
    it("aceptar_permisos guarda la fecha; nadie la pone a mano", async () => {
      await como(db, { rol: "authenticated", id: SIN_PERMISOS }, async () => {
        await noLogra(db, "update public.perfiles set acepto_reglas_en = '2000-01-01' where id = $1", [SIN_PERMISOS]);
        await db.query("select public.aceptar_permisos(true, true, false, true)");
        let [p] = await sistema<{ r: boolean; d: boolean; u: boolean; a: boolean }>(
          `select acepto_reglas_en is not null as r, acepto_datos_en is not null as d,
                  acepto_ubicacion_en is not null as u, acepto_avisos_en is not null as a
             from public.perfiles where id = $1`,
          [SIN_PERMISOS],
        );
        expect(p).toEqual({ r: true, d: true, u: false, a: true });
        // Los avisos (opcionales) se pueden apagar; los otros no se borran.
        await db.query("select public.aceptar_permisos(false, false, true, false)");
        [p] = await sistema(
          `select acepto_reglas_en is not null as r, acepto_datos_en is not null as d,
                  acepto_ubicacion_en is not null as u, acepto_avisos_en is not null as a
             from public.perfiles where id = $1`,
          [SIN_PERMISOS],
        );
        expect(p).toEqual({ r: true, d: true, u: true, a: false });
      });
    });

    it("sin los tres permisos no se puede verificar la cuenta", async () => {
      await como(db, { rol: "authenticated", id: ADMIN }, async () => {
        await sistema("update public.perfiles set estado_verificacion = 'pendiente' where id = $1", [SIN_PERMISOS]);
        const verificar = "select public.cambiar_verificacion($1, 'verificado', (select foto_path from public.perfiles where id = $1))";
        expect(await codigoDeError(db, verificar, [SIN_PERMISOS])).toBe("23514");
        await pasarA(db, SIN_PERMISOS);
        await db.query("select public.aceptar_permisos(true, true, true, false)");
        await pasarA(db, ADMIN);
        expect(await codigoDeError(db, verificar, [SIN_PERMISOS])).toBeUndefined();
      });
    });

    it("una cuenta verificada sin los tres permisos no puede publicar, aceptar ni elegir", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        // Publicar
        await pasarA(db, SIN_PERMISOS);
        expect(await errorAlCrear()).toBe("42501");
        // Aceptar
        const id = await crearPlan();
        await aprobar(id);
        await pasarA(db, COMPA_SIN_PERMISOS);
        expect(await codigoDeError(db, "select public.responder_salida($1, 'aceptada')", [id])).toBe("42501");
        // Elegir: el cliente pierde los permisos después de que alguien aceptó.
        await pasarA(db, COMPA);
        await db.query("select public.responder_salida($1, 'aceptada')", [id]);
        await sistema("update public.perfiles set acepto_ubicacion_en = null where id = $1", [CLIENTE]);
        await pasarA(db, CLIENTE);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [id, COMPA])).toBe("42501");
      });
    });

    it("tampoco se puede elegir a un compañero que perdió los permisos", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await aprobar(id);
        await pasarA(db, COMPA);
        await db.query("select public.responder_salida($1, 'aceptada')", [id]);
        await sistema("update public.perfiles set acepto_datos_en = null where id = $1", [COMPA]);
        await pasarA(db, CLIENTE);
        expect(await codigoDeError(db, "select public.elegir_companero($1, $2)", [id, COMPA])).toBe("TG002");
      });
    });
  });

  // ---------------------------------------------------------------
  describe("avisos nuevos para el admin", () => {
    it("entra un plan con un lugar por revisar", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ lugar: "Casa de la Cultura" });
        const avisos = await sistema("select tipo from public.avisos_admin where salida_id = $1", [id]);
        expect(avisos).toEqual([{ tipo: "lugar_por_revisar" }]);
      });
    });

    it("se cancela un plan que ya estaba acordado (por cualquiera de los dos o por suspensión)", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const acordar = async (dia: number) => {
          const id = await crearPlan({ dia });
          await aprobar(id);
          await pasarA(db, COMPA);
          await db.query("select public.responder_salida($1, 'aceptada')", [id]);
          await pasarA(db, CLIENTE);
          await db.query("select public.elegir_companero($1, $2)", [id, COMPA]);
          return id;
        };
        const porCliente = await acordar(3);
        await pasarA(db, CLIENTE);
        await db.query("select public.cancelar_salida($1)", [porCliente]);
        const porSuspension = await acordar(4);
        await pasarA(db, ADMIN);
        await db.query("select public.cambiar_verificacion($1, 'suspendido')", [COMPA]);
        for (const id of [porCliente, porSuspension]) {
          const avisos = await sistema("select tipo from public.avisos_admin where salida_id = $1 and tipo = 'plan_cancelado'", [id]);
          expect(avisos).toHaveLength(1);
        }
      });
    });

    it("cancelar un plan que todavía no estaba acordado no genera aviso", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan();
        await pasarA(db, CLIENTE);
        await db.query("select public.cancelar_salida($1)", [id]);
        const avisos = await sistema("select tipo from public.avisos_admin where salida_id = $1 and tipo = 'plan_cancelado'", [id]);
        expect(avisos).toEqual([]);
      });
    });
  });

  // ---------------------------------------------------------------
  describe("el aviso de lugar por revisar se cierra solo", () => {
    const pendientes = (id: string) =>
      sistema<{ atendido: boolean }>(
        "select atendido_en is not null as atendido from public.avisos_admin where salida_id = $1 and tipo = 'lugar_por_revisar'",
        [id],
      );

    it("sigue abierto mientras el lugar está pendiente, y no se puede cerrar a mano", async () => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ lugar: "Casa de la Cultura" });
        const [aviso] = await sistema<{ id: string }>(
          "select id from public.avisos_admin where salida_id = $1 and tipo = 'lugar_por_revisar'",
          [id],
        );
        await pasarA(db, ADMIN);
        expect(await codigoDeError(db, "select public.marcar_aviso_atendido($1)", [aviso.id])).toBe("23514");
        expect(await pendientes(id)).toEqual([{ atendido: false }]);
      });
    });

    it.each([
      ["el admin aprueba el lugar", "aprobar"],
      ["el admin rechaza el lugar", "rechazar"],
      ["el cliente cancela el plan", "cancelar"],
      ["el plan vence", "vencer"],
    ])("se cierra cuando %s", async (_caso, accion) => {
      await como(db, { rol: "authenticated", id: CLIENTE }, async () => {
        const id = await crearPlan({ lugar: "Casa de la Cultura" });
        if (accion === "aprobar" || accion === "rechazar") {
          await pasarA(db, ADMIN);
          await db.query("select public.revisar_lugar($1, $2)", [id, accion === "aprobar"]);
        } else if (accion === "cancelar") {
          await pasarA(db, CLIENTE);
          await db.query("select public.cancelar_salida($1)", [id]);
        } else {
          await sistema("update public.salidas set inicio = now() + interval '30 minutes', fin = now() + interval '2 hours' where id = $1", [id]);
          await db.query("select public.vencer_salidas()");
        }
        expect(await pendientes(id)).toEqual([{ atendido: true }]);
      });
    });

    it("los otros avisos se siguen marcando a mano", async () => {
      await como(db, { rol: "authenticated", id: COMPA }, async () => {
        await db.query("update public.datos_privados set celular = '79999991' where perfil_id = $1", [COMPA]);
        const [aviso] = await sistema<{ id: string }>("select id from public.avisos_admin where tipo = 'cambio_celular'");
        await pasarA(db, ADMIN);
        await db.query("select public.marcar_aviso_atendido($1)", [aviso.id]);
        const [a] = await sistema("select atendido_en is not null as atendido from public.avisos_admin where id = $1", [aviso.id]);
        expect(a).toEqual({ atendido: true });
      });
    });
  });
});
