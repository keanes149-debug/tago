// Reglas del negocio que la app necesita mostrar. La fuente de verdad es la
// tabla `configuracion` de la base (supabase/migrations/20261218000000_reglas_negocio.sql):
// ahí se calcula y se guarda el monto de cada plan. Una prueba revisa que
// estos valores sean iguales a los de la base.
export const reglas = {
  tarifa: {
    /** Lo que cuesta un plan de hasta `horasIncluidas` horas. */
    baseBs: 130,
    horasIncluidas: 3,
    /** Cada hora extra (una hora empezada se cobra entera). */
    horaExtraBs: 35,
  },
  /** Comisión del servicio. Pendiente de decidir: con 0 no se muestra. La paga el cliente. */
  comisionBs: 0,
  /** Horario en que hay alguien del equipo (hora de Bolivia). 8:00 sí, 22:00 ya no. */
  atencion: { desde: "08:00", hasta: "22:00" },
  /** Horas mínimas entre publicar y empezar. */
  anticipacionMinimaHoras: 2,
  /** Si el plan empieza en menos de estas horas, solo se publica dentro del horario de atención. */
  ventanaAtencionHoras: 12,
  /** Una hora antes del inicio, un plan sin compañero elegido se cancela solo. */
  cierreAntesDelInicioMinutos: 60,
} as const;
