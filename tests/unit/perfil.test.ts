import { describe, expect, it } from "vitest";
import { faltantesPerfil, revisarFoto, separarIntereses, validarPerfil } from "@/lib/perfil/esquema";

// Datos inventados. Nunca personas reales.
const cliente = {
  rol: "cliente",
  nombre: " Persona  Inventada ",
  intereses: "música, fútbol, Música,  cine ",
  idiomas: ["es", "en"],
  celular: "+591 7123 4567",
  emergencia_nombre: "Contacto Inventado",
  emergencia_celular: "33456789",
  mayor_de_edad: "si",
};

const companero = {
  ...cliente,
  rol: "companero",
  actividades: ["concierto", "cine"],
  horario: "Sábados de 14 a 22",
};

describe("separarIntereses", () => {
  it("separa por comas, limpia espacios y quita repetidos", () => {
    expect(separarIntereses("música, fútbol, Música,  cine ,,")).toEqual(["música", "fútbol", "cine"]);
    expect(separarIntereses("")).toEqual([]);
  });
});

describe("validarPerfil", () => {
  it("acepta un cliente completo y limpia los datos", () => {
    const r = validarPerfil(cliente);
    expect(r).toEqual({
      ok: true,
      datos: {
        rol: "cliente",
        nombre: "Persona Inventada",
        intereses: ["música", "fútbol", "cine"],
        idiomas: ["es", "en"],
        celular: "71234567",
        emergencia_nombre: "Contacto Inventado",
        emergencia_celular: "33456789",
        mayor_de_edad: true,
      },
    });
  });

  it("acepta un compañero completo", () => {
    const r = validarPerfil(companero);
    expect(r.ok).toBe(true);
    if (r.ok && r.datos.rol === "companero") {
      expect(r.datos).not.toHaveProperty("precio_hora_bs"); // la tarifa es fija
      expect(r.datos.actividades).toEqual(["concierto", "cine"]);
    }
  });

  it("al compañero le exige actividades y horario (ya no precio)", () => {
    const r = validarPerfil({ ...cliente, rol: "companero" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.actividades).toBeDefined();
      expect(r.errores.horario).toBeDefined();
      expect(Object.keys(r.errores)).not.toContain("precio_hora_bs");
    }
  });

  it("no acepta el rol admin ni roles inventados", () => {
    for (const rol of ["admin", "otro", undefined]) {
      const r = validarPerfil({ ...cliente, rol });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.rol).toBeDefined();
    }
  });

  it("rechaza actividades e idiomas fuera de la lista", () => {
    const r = validarPerfil({ ...companero, actividades: ["otro"], idiomas: ["xx"] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.actividades).toBeDefined();
      expect(r.errores.idiomas).toBeDefined();
    }
  });

  it("pide al menos un idioma", () => {
    const r = validarPerfil({ ...cliente, idiomas: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.idiomas).toBeDefined();
  });

  it("exige ser mayor de 18", () => {
    const r = validarPerfil({ ...cliente, mayor_de_edad: undefined });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.mayor_de_edad).toMatch(/18/);
  });

  it("el contacto de emergencia tiene que tener otro número", () => {
    const r = validarPerfil({ ...cliente, emergencia_celular: "71234567" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.emergencia_celular).toBeDefined();
  });

  it("acepta un fijo como contacto de emergencia, pero no como celular propio", () => {
    expect(validarPerfil({ ...cliente, emergencia_celular: "33456789" }).ok).toBe(true);
    const r = validarPerfil({ ...cliente, celular: "33456789", emergencia_celular: "71234567" });
    expect(r.ok).toBe(false);
  });

  it("limita la cantidad y el largo de los intereses", () => {
    const muchos = Array.from({ length: 11 }, (_, i) => `interes${i}`).join(",");
    expect(validarPerfil({ ...cliente, intereses: muchos }).ok).toBe(false);
    expect(validarPerfil({ ...cliente, intereses: "a".repeat(31) }).ok).toBe(false);
    expect(validarPerfil({ ...cliente, intereses: "" }).ok).toBe(true);
  });

  it("rechaza un formulario vacío sin romperse", () => {
    expect(validarPerfil({}).ok).toBe(false);
  });
});

describe("revisarFoto", () => {
  it("acepta JPG, PNG y WEBP de hasta 1 MB", () => {
    expect(revisarFoto({ type: "image/jpeg", size: 200_000 })).toBeNull();
    expect(revisarFoto({ type: "image/webp", size: 1024 * 1024 })).toBeNull();
  });

  it("rechaza otros tipos, archivos vacíos y muy pesados", () => {
    expect(revisarFoto({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(revisarFoto({ type: "application/pdf", size: 1000 })).not.toBeNull();
    expect(revisarFoto({ type: "image/jpeg", size: 0 })).not.toBeNull();
    expect(revisarFoto({ type: "image/jpeg", size: 1024 * 1024 + 1 })).not.toBeNull();
  });
});

describe("faltantesPerfil", () => {
  const completo = {
    rol: "cliente",
    nombre: "Persona Inventada",
    foto_path: "id/rostro.jpg",
    idiomas: ["es"],
    mayor_de_edad: true,
    horario: null,
    tieneDatosPrivados: true,
    cantidadActividades: 0,
    tienePermisos: true,
  };

  it("un cliente completo no tiene faltantes", () => {
    expect(faltantesPerfil(completo)).toEqual([]);
  });

  it("un perfil recién creado tiene todo pendiente", () => {
    const nuevo = {
      ...completo,
      nombre: "",
      foto_path: null,
      idiomas: [],
      mayor_de_edad: false,
      tieneDatosPrivados: false,
      tienePermisos: false,
    };
    expect(faltantesPerfil(nuevo)).toHaveLength(6);
  });

  it("al compañero le pide actividades y horario (ya no precio)", () => {
    expect(faltantesPerfil({ ...completo, rol: "companero" })).toEqual([
      "las actividades a las que te sumás",
      "tu horario",
    ]);
  });

  it("pide los tres permisos", () => {
    expect(faltantesPerfil({ ...completo, tienePermisos: false })).toEqual([
      "aceptar las reglas, el uso de tus datos y compartir tu ubicación",
    ]);
  });
});
