import { describe, expect, it } from "vitest";
import { normalizarCelular, validarInteresado } from "@/lib/interesados/esquema";

// Datos inventados. Nunca personas reales.
const valido = {
  tipo: "cliente",
  nombre: "  Persona   Inventada ",
  celular: "+591 712-34567",
  actividad: "concierto",
  zona: "Equipetrol",
  monto_bs: "120",
  es_mayor_de_edad: "si",
  acepta_contacto: "si",
};

describe("normalizarCelular", () => {
  it("quita espacios, guiones y el +591", () => {
    expect(normalizarCelular("+591 712-34567")).toBe("71234567");
    expect(normalizarCelular("591 61234567")).toBe("61234567");
    expect(normalizarCelular("7 123 4567")).toBe("71234567");
  });
});

describe("validarInteresado", () => {
  it("acepta un formulario completo y limpia los datos", () => {
    const r = validarInteresado(valido);
    expect(r).toEqual({
      ok: true,
      datos: {
        tipo: "cliente",
        nombre: "Persona Inventada",
        celular: "71234567",
        actividad: "concierto",
        zona: "Equipetrol",
        monto_bs: 120,
        es_mayor_de_edad: true,
        acepta_contacto: true,
      },
    });
  });

  it("acepta compañeros", () => {
    const r = validarInteresado({ ...valido, tipo: "companero" });
    expect(r.ok).toBe(true);
  });

  it("rechaza si no confirma que es mayor de 18", () => {
    const r = validarInteresado({ ...valido, es_mayor_de_edad: undefined });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.es_mayor_de_edad).toMatch(/18/);
  });

  it("rechaza si no da permiso de contacto", () => {
    const r = validarInteresado({ ...valido, acepta_contacto: undefined });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.acepta_contacto).toBeDefined();
  });

  it("rechaza actividades fuera de la lista cerrada", () => {
    for (const actividad of ["otro", "cena romántica", "hotel", ""]) {
      const r = validarInteresado({ ...valido, actividad });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.actividad).toBeDefined();
    }
  });

  it("rechaza tipos que no existen", () => {
    const r = validarInteresado({ ...valido, tipo: "admin" });
    expect(r.ok).toBe(false);
  });

  it("rechaza celulares que no son bolivianos", () => {
    for (const celular of ["12345678", "7123456", "712345678", "abc"]) {
      const r = validarInteresado({ ...valido, celular });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.celular).toBeDefined();
    }
  });

  it("rechaza montos fuera de rango o con decimales", () => {
    for (const monto_bs of ["5", "5001", "80.50", "-10", "", "cien"]) {
      const r = validarInteresado({ ...valido, monto_bs });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.monto_bs).toBeDefined();
    }
  });

  it("rechaza nombre o zona vacíos", () => {
    const r = validarInteresado({ ...valido, nombre: "   ", zona: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.nombre).toBeDefined();
      expect(r.errores.zona).toBeDefined();
    }
  });

  it("rechaza un formulario vacío sin romperse", () => {
    const r = validarInteresado({});
    expect(r.ok).toBe(false);
  });
});
