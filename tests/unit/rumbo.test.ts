import { describe, expect, it } from "vitest";
import { type EstadoParaRumbo, pasoQueFalta, pasoSiguiente, siguientePantalla } from "@/lib/cuenta/rumbo";
import { validarPaso } from "@/lib/perfil/esquema";

// Datos inventados.
const clienteCompleto: EstadoParaRumbo = {
  rol: "cliente",
  nombre: "Lucía Prueba",
  mayor_de_edad: true,
  tienePermisos: true,
  foto: true,
  idiomas: 1,
  datosPrivados: true,
  actividades: 0,
  horario: false,
  estado: "verificado",
};
const companeroCompleto: EstadoParaRumbo = { ...clienteCompleto, rol: "companero", actividades: 2, horario: true };

describe("siguientePantalla (a dónde va cada uno al entrar)", () => {
  it("una cuenta completa va directo a su pantalla principal", () => {
    expect(siguientePantalla(clienteCompleto)).toBe("/cuenta");
    expect(siguientePantalla(companeroCompleto)).toBe("/eventos");
  });

  it("sin tipo de cuenta empieza por la presentación", () => {
    expect(siguientePantalla({ ...clienteCompleto, rol: null })).toBe("/cuenta/bienvenida");
  });

  it("el administrador va a su panel", () => {
    expect(siguientePantalla({ ...clienteCompleto, rol: "admin" })).toBe("/admin");
  });

  it("sin nombre, sin 18+ o sin los permisos va a Datos y permisos", () => {
    expect(siguientePantalla({ ...clienteCompleto, nombre: " " })).toBe("/cuenta/datos");
    expect(siguientePantalla({ ...clienteCompleto, mayor_de_edad: false })).toBe("/cuenta/datos");
    expect(siguientePantalla({ ...companeroCompleto, tienePermisos: false })).toBe("/cuenta/datos");
  });

  it("si falta un paso del perfil, va a ese paso, en orden", () => {
    expect(siguientePantalla({ ...clienteCompleto, foto: false, idiomas: 0 })).toBe("/cuenta/perfil/foto");
    expect(siguientePantalla({ ...clienteCompleto, idiomas: 0 })).toBe("/cuenta/perfil/gustos");
    expect(siguientePantalla({ ...clienteCompleto, datosPrivados: false })).toBe("/cuenta/perfil/contacto");
    expect(siguientePantalla({ ...companeroCompleto, horario: false })).toBe("/cuenta/perfil/eventos");
    expect(siguientePantalla({ ...companeroCompleto, actividades: 0 })).toBe("/cuenta/perfil/eventos");
  });

  it("al cliente no le pide eventos ni horario", () => {
    expect(pasoQueFalta({ ...clienteCompleto, actividades: 0, horario: false })).toBeNull();
  });

  it("completo pero sin verificar va a la verificación; el compañero sin verificar no ve eventos", () => {
    expect(siguientePantalla({ ...clienteCompleto, estado: "pendiente" })).toBe("/cuenta/verificacion");
    expect(siguientePantalla({ ...companeroCompleto, estado: "pendiente" })).toBe("/cuenta/verificacion");
    expect(siguientePantalla({ ...companeroCompleto, estado: "suspendido" })).toBe("/cuenta");
    expect(siguientePantalla({ ...companeroCompleto, estado: "rechazado" })).toBe("/cuenta");
  });

  it("orden de los pasos del perfil", () => {
    expect(pasoSiguiente("cliente", "foto")).toBe("gustos");
    expect(pasoSiguiente("cliente", "contacto")).toBeNull();
    expect(pasoSiguiente("companero", "contacto")).toBe("eventos");
    expect(pasoSiguiente("companero", "eventos")).toBeNull();
  });
});

describe("validarPaso (el perfil se guarda paso a paso)", () => {
  it("datos: nombre y 18+", () => {
    expect(validarPaso("datos", { nombre: "Lucía", mayor_de_edad: "si" }).ok).toBe(true);
    const r = validarPaso("datos", { nombre: "Lucía" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.mayor_de_edad).toMatch(/18/);
    expect(validarPaso("datos", { nombre: "Lu 71234567", mayor_de_edad: "si" }).ok).toBe(false);
  });

  it("gustos: al menos un idioma de la lista; intereses opcionales y sin contacto", () => {
    expect(validarPaso("gustos", { idiomas: ["es"], intereses: "" }).ok).toBe(true);
    expect(validarPaso("gustos", { idiomas: [] }).ok).toBe(false);
    expect(validarPaso("gustos", { idiomas: ["xx"] }).ok).toBe(false);
    expect(validarPaso("gustos", { idiomas: ["es"], intereses: "música, @mi_insta" }).ok).toBe(false);
  });

  it("contacto: celular boliviano y un contacto de emergencia con otro número", () => {
    const bien = { celular: "71234567", emergencia_nombre: "Mamá Prueba", emergencia_celular: "33456789" };
    expect(validarPaso("contacto", bien).ok).toBe(true);
    expect(validarPaso("contacto", { ...bien, emergencia_celular: "71234567" }).ok).toBe(false);
    expect(validarPaso("contacto", { ...bien, celular: "123" }).ok).toBe(false);
  });

  it("eventos: actividades de la lista cerrada y horario sin teléfonos", () => {
    expect(validarPaso("eventos", { actividades: ["boda"], horario: "sábados de 14 a 22" }).ok).toBe(true);
    expect(validarPaso("eventos", { actividades: ["otro"], horario: "sábados" }).ok).toBe(false);
    expect(validarPaso("eventos", { actividades: [], horario: "sábados" }).ok).toBe(false);
    expect(validarPaso("eventos", { actividades: ["boda"], horario: "llamame al 71234567" }).ok).toBe(false);
  });
});
