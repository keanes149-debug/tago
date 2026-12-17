import { describe, expect, it } from "vitest";
import { destinoSeguro } from "@/lib/auth/destino";
import { cuantoFalta } from "@/lib/formato";
import { appQueEnvuelve, enlaceAbrirEnNavegador, esAndroid } from "@/lib/navegador";
import { validarPerfil } from "@/lib/perfil/esquema";
import { esJpeg, quitarMetadatosJpeg } from "@/lib/perfil/metadatos";
import { tieneDatosDeContacto } from "@/lib/textos";
import { convertirHorario, sumarDias, validarPlan } from "@/lib/planes/esquema";
import { etiquetaPlan } from "@/lib/planes/estado";
import { calcularTarifa, desgloseCliente } from "@/lib/tarifa";

// ---------------------------------------------------------------
// Fotos: borrar la ubicación escondida (ajuste 2)
// ---------------------------------------------------------------
const texto = (s: string) => Array.from(new TextEncoder().encode(s));

function segmento(marcador: number, contenido: number[]): number[] {
  const largo = contenido.length + 2;
  return [0xff, marcador, largo >> 8, largo & 0xff, ...contenido];
}

/** Un JPG mínimo inventado, con EXIF (GPS), XMP y un comentario. */
function jpegConMetadatos(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    ...segmento(0xe0, texto("JFIF\0")), // APP0: se queda
    ...segmento(0xe1, texto("Exif\0\0GPSLatitude -17.78 GPSLongitude -63.18")), // APP1 EXIF
    ...segmento(0xe1, texto("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>ubicacion</x:xmpmeta>")), // APP1 XMP
    ...segmento(0xed, texto("Photoshop 3.0")), // APP13
    ...segmento(0xfe, texto("comentario con datos")), // COM
    ...segmento(0xdb, [0, ...Array(64).fill(1)]), // DQT: se queda
    ...segmento(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]), // SOF0: se queda
    ...segmento(0xda, [1, 1, 0, 0, 0x3f, 0]), // SOS
    0x12, 0x34, 0xff, 0x00, 0x56, // datos comprimidos
    0xff, 0xd9, // EOI
  ]);
}

const comoTexto = (b: Uint8Array) => new TextDecoder("latin1").decode(b);

describe("quitarMetadatosJpeg", () => {
  it("borra EXIF (con GPS), XMP, APP13 y comentarios", () => {
    const limpio = quitarMetadatosJpeg(jpegConMetadatos());
    const t = comoTexto(limpio);
    expect(t).not.toContain("Exif");
    expect(t).not.toContain("GPS");
    expect(t).not.toContain("xmpmeta");
    expect(t).not.toContain("Photoshop");
    expect(t).not.toContain("comentario");
  });

  it("deja la imagen intacta (cabecera, tablas y datos comprimidos)", () => {
    const original = jpegConMetadatos();
    const limpio = quitarMetadatosJpeg(original);
    expect(esJpeg(limpio)).toBe(true);
    expect(comoTexto(limpio)).toContain("JFIF");
    const cola = original.subarray(original.length - 15);
    expect(Array.from(limpio.subarray(limpio.length - 15))).toEqual(Array.from(cola));
    expect(limpio.length).toBeLessThan(original.length);
  });

  it("no cambia un JPG que ya está limpio", () => {
    const limpio = quitarMetadatosJpeg(jpegConMetadatos());
    expect(Array.from(quitarMetadatosJpeg(limpio))).toEqual(Array.from(limpio));
  });

  it("rechaza archivos que no son JPG o están dañados", () => {
    expect(() => quitarMetadatosJpeg(new Uint8Array(texto("\x89PNG...")))).toThrow();
    expect(() => quitarMetadatosJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]))).toThrow();
  });
});

// ---------------------------------------------------------------
// Navegador dentro de Instagram / TikTok
// ---------------------------------------------------------------
describe("appQueEnvuelve", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148 Instagram 300.0.0", "Instagram"],
    ["Mozilla/5.0 (Linux; Android 13; SM-A135F) Chrome/120 Mobile Safari/537.36 Instagram 310.0", "Instagram"],
    ["Mozilla/5.0 (Linux; Android 12) Chrome/110 Mobile Safari/537.36 trill_310 BytedanceWebview/d8a21c6", "TikTok"],
    ["Mozilla/5.0 (iPhone) Mobile/15E148 musical_ly_33.0.0 JsSdk/2.0", "TikTok"],
    ["Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]", "Facebook"],
  ])("detecta %s", (ua, app) => {
    expect(appQueEnvuelve(ua)).toBe(app);
  });

  it("no molesta en navegadores normales", () => {
    expect(appQueEnvuelve("Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36")).toBeNull();
    expect(appQueEnvuelve("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17.0 Mobile/15E148 Safari/604.1")).toBeNull();
  });

  it("arma el enlace para abrir en el navegador de Android", () => {
    expect(esAndroid("Mozilla/5.0 (Linux; Android 13)")).toBe(true);
    expect(enlaceAbrirEnNavegador("https://tago.example/ingresar?x=1")).toBe(
      "intent://tago.example/ingresar?x=1#Intent;scheme=https;end",
    );
  });
});

// ---------------------------------------------------------------
// Horario del plan
// ---------------------------------------------------------------
describe("convertirHorario", () => {
  it("usa la hora de Bolivia (UTC-4)", () => {
    expect(convertirHorario("2026-12-20", "15:00", "19:00")).toEqual({
      inicio: "2026-12-20T15:00:00-04:00",
      fin: "2026-12-20T19:00:00-04:00",
    });
  });

  it("si termina después de medianoche, el fin es del día siguiente", () => {
    expect(convertirHorario("2026-12-31", "21:00", "01:30").fin).toBe("2027-01-01T01:30:00-04:00");
  });

  it("suma días cruzando meses y años", () => {
    expect(sumarDias("2026-02-28", 1)).toBe("2026-03-01");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("validarPlan", () => {
  const plan = {
    actividad: "concierto",
    lugar: "  Estadio   Tahuichi ",
    lugar_detalle: "Puerta 3",
    vestimenta: "casual",
    fecha: "2026-12-20",
    desde: "15:00",
    hasta: "19:00",
  };

  it("con un lugar de la lista no hace falta escribirlo", () => {
    const r = validarPlan({ ...plan, lugar: "", lugar_aprobado: "11111111-1111-4111-8111-111111111111" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.datos.lugar_aprobado).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("sin lugar de la lista hay que escribir uno, y no puede ser un hotel", () => {
    const vacio = validarPlan({ ...plan, lugar: "" });
    expect(vacio.ok).toBe(false);
    if (!vacio.ok) expect(vacio.errores.lugar).toBeDefined();
    const hotel = validarPlan({ ...plan, lugar: "Hotel Inventado" });
    expect(hotel.ok).toBe(false);
  });

  it("la vestimenta es obligatoria y de la lista cerrada", () => {
    expect(validarPlan({ ...plan, vestimenta: undefined }).ok).toBe(false);
    expect(validarPlan({ ...plan, vestimenta: "disfraz" }).ok).toBe(false);
    for (const v of ["casual", "elegante_sport", "formal", "de_gala"]) {
      expect(validarPlan({ ...plan, vestimenta: v }).ok).toBe(true);
    }
  });

  it("otro detalle: hasta 240 letras, sin contacto ni hoteles", () => {
    expect(validarPlan({ ...plan, otro_detalle: "a".repeat(240) }).ok).toBe(true);
    for (const otro_detalle of ["a".repeat(241), "llamame al 71234567", "después vamos al motel"]) {
      const r = validarPlan({ ...plan, otro_detalle });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.otro_detalle).toBeDefined();
    }
  });

  it("acepta un plan completo y limpia los textos", () => {
    const r = validarPlan(plan);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.datos.lugar).toBe("Estadio Tahuichi");
      expect(r.datos.inicio).toBe("2026-12-20T15:00:00-04:00");
    }
  });

  it("rechaza actividades fuera de la lista, lugar vacío y horas inválidas", () => {
    const r = validarPlan({ ...plan, actividad: "otro", lugar: " ", desde: "25:00" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.actividad).toBeDefined();
      expect(r.errores.lugar).toBeDefined();
      expect(r.errores.desde).toBeDefined();
    }
  });
});

describe("destinoSeguro (a dónde volver después de entrar)", () => {
  it("permite solo páginas propias", () => {
    expect(destinoSeguro("/admin")).toBe("/admin");
    expect(destinoSeguro("/cuenta/perfil")).toBe("/cuenta/perfil");
    expect(destinoSeguro("/eventos")).toBe("/eventos");
    expect(destinoSeguro("https://malo.example")).toBe("/inicio");
    expect(destinoSeguro("//malo.example")).toBe("/inicio");
    expect(destinoSeguro("/admin//malo.example")).toBe("/inicio");
    expect(destinoSeguro("/administrador-falso")).toBe("/inicio");
    expect(destinoSeguro("/eventosfalsos")).toBe("/inicio");
    expect(destinoSeguro(null)).toBe("/inicio");
  });
});

describe("etiquetaPlan (qué ve cada uno)", () => {
  const YO = "yo";
  const base = {
    cliente_id: YO,
    companero_id: null,
    estado: "solicitada" as const,
    lugar_estado: "aprobado" as const,
    inicio: new Date(Date.now() + 86_400_000).toISOString(),
  };

  it("una cancelación se ve igual para todos, sin motivo", () => {
    const cancelado = { ...base, estado: "cancelada" as const, companero_id: "otro" };
    expect(etiquetaPlan(cancelado, YO, null).texto).toBe("Plan cancelado");
    expect(etiquetaPlan(cancelado, "otro", "aceptada").texto).toBe("Plan cancelado");
  });

  it("a una hora del inicio, un plan abierto ya se ve cerrado", () => {
    const enUnaHora = { ...base, inicio: new Date(Date.now() + 60 * 60_000).toISOString() };
    expect(etiquetaPlan(enUnaHora, YO, null).texto).toBe("No conseguimos compañero esta vez.");
    expect(etiquetaPlan(enUnaHora, "compa", null).texto).toBe("Plan cancelado");
    const enDosHoras = { ...base, inicio: new Date(Date.now() + 120 * 60_000).toISOString() };
    expect(etiquetaPlan(enDosHoras, YO, null).texto).toBe("Buscando compañero");
  });

  it("si venció, el cliente ve \"No conseguimos compañero esta vez.\"; con otro motivo, \"Plan cancelado\"", () => {
    const cancelado = { ...base, estado: "cancelada" as const };
    expect(etiquetaPlan({ ...cancelado, vencida: true }, YO, null).texto).toBe("No conseguimos compañero esta vez.");
    expect(etiquetaPlan({ ...cancelado, vencida: false }, YO, null).texto).toBe("Plan cancelado");
  });

  it("el cliente ve si el lugar está en revisión o si se busca compañero", () => {
    expect(etiquetaPlan({ ...base, lugar_estado: "pendiente" }, YO, null).texto).toMatch(/revisando el lugar/);
    expect(etiquetaPlan(base, YO, null).texto).toBe("Buscando compañero");
  });

  it("el compañero ve su respuesta, y si eligieron a otra persona", () => {
    expect(etiquetaPlan(base, "compa", null).texto).toBe("Nuevo plan para vos");
    expect(etiquetaPlan(base, "compa", "aceptada").texto).toMatch(/esperando/);
    const aceptado = { ...base, estado: "aceptada" as const, companero_id: "otro" };
    expect(etiquetaPlan(aceptado, "compa", "aceptada").texto).toBe("El cliente eligió a otra persona");
    expect(etiquetaPlan(aceptado, "otro", "aceptada").texto).toBe("Plan confirmado");
  });
});

// ---------------------------------------------------------------
// Teléfonos, enlaces y redes en los textos (revisión, punto 1)
// ---------------------------------------------------------------
describe("tieneDatosDeContacto", () => {
  it.each([
    "Estadio Tahuichi Aguilera",
    "Calle 21 de Mayo 1556",
    "música, fútbol",
    "Sábados de 14 a 22",
    "Av. Banzer, 4to anillo",
    "Salón Los Jardines, km 9",
  ])("deja pasar: %s", (t) => {
    expect(tieneDatosDeContacto(t)).toBe(false);
  });

  it.each([
    "71234567",
    "7 123 4567",
    "7-123-45-67",
    "+591 71234567",
    "www.algo.com",
    "https://algo.bo/x",
    "wa.me/59171234567",
    "juanito.com",
    "@juan_99",
    "juan@correo.test",
    "mi insta",
    "pasame tu WhatsApp",
    "TikTok de baile",
  ])("rechaza: %s", (t) => {
    expect(tieneDatosDeContacto(t)).toBe(true);
  });
});

describe("validarPerfil y validarPlan rechazan datos de contacto", () => {
  it("en nombre, intereses y horario", () => {
    const companero = {
      rol: "companero",
      nombre: "Persona 71234567",
      intereses: "cine, @usuario",
      idiomas: ["es"],
      celular: "71234567",
      emergencia_nombre: "Contacto Inventado",
      emergencia_celular: "33456789",
      mayor_de_edad: "si",
      actividades: ["cine"],
      precio_hora_bs: "80",
      horario: "escribime por wsp",
    };
    const r = validarPerfil(companero);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.nombre).toMatch(/teléfonos/);
      expect(r.errores.intereses).toMatch(/teléfonos/);
      expect(r.errores.horario).toMatch(/teléfonos/);
    }
  });

  it("en lugar y detalle del plan", () => {
    const r = validarPlan({
      actividad: "cine",
      lugar: "Cine Center, www.cine.bo",
      lugar_detalle: "llamame 7 123 4567",
      fecha: "2026-12-20",
      desde: "15:00",
      hasta: "17:00",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.lugar).toBeDefined();
      expect(r.errores.lugar_detalle).toBeDefined();
    }
  });
});

// ---------------------------------------------------------------
// Horarios normales vs. teléfonos (segunda revisión)
// ---------------------------------------------------------------
describe("tieneDatosDeContacto con horarios", () => {
  it.each([
    "14.00 - 22.00",
    "8.30-12.30",
    "14-18 / 19-22",
    "14:00-22:00",
    "Lunes a viernes 18.30 – 23.00",
    "sábados 9h00-13h00, domingos 14-18",
  ])("acepta el horario: %s", (t) => {
    expect(tieneDatosDeContacto(t)).toBe(false);
  });

  it.each(["700-12-345", "7 0 0 1 2 3 4 5", "70.01.23.45", "7.001.2345", "70–01–23–45", "sábados 14-18, al 700-12-345"])(
    "sigue detectando el teléfono: %s",
    (t) => {
      expect(tieneDatosDeContacto(t)).toBe(true);
    },
  );
});

// ---------------------------------------------------------------
// Tarifa fija y comisión (mensaje 2). La prueba de base compara con la base.
// ---------------------------------------------------------------
describe("calcularTarifa", () => {
  it.each([
    [30, 130],
    [180, 130],
    [181, 165],
    [210, 165],
    [240, 165],
    [360, 235],
    [480, 305],
  ])("%i minutos: Bs %i", (minutos, bs) => {
    expect(calcularTarifa(minutos)).toBe(bs);
  });
});

describe("desgloseCliente", () => {
  it("con comisión 0 no muestra desglose", () => {
    expect(desgloseCliente(165, 0)).toEqual({ companeroBs: 165, servicioBs: 0, totalBs: 165, mostrarDesglose: false });
  });
  it("con comisión, el compañero cobra lo mismo y el cliente paga la diferencia", () => {
    expect(desgloseCliente(165, 20)).toEqual({ companeroBs: 165, servicioBs: 20, totalBs: 185, mostrarDesglose: true });
  });
});

describe("cuantoFalta (panel de planes)", () => {
  const ahora = Date.UTC(2030, 5, 10, 14, 0);
  const en = (min: number) => new Date(ahora + min * 60_000).toISOString();
  it.each([
    [-5, "ya empezó"],
    [0, "ya empezó"],
    [45, "faltan 45 min"],
    [120, "faltan 2 h"],
    [200, "faltan 3 h 20 min"],
    [60 * 72, "faltan 3 días"],
  ])("%i minutos: %s", (min, texto) => {
    expect(cuantoFalta(en(min), ahora)).toBe(texto);
  });
});
